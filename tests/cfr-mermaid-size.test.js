'use strict';

const test = require('node:test');
const assert = require('node:assert');
const {
  lerMarcas,
  gravarMarcas,
  tamanhoParaDispositivo
} = require('../main.js');

/* ---------------------------------------------------------------- leitura */

test('lerMarcas: bloco sem marca — sem tamanho, alinhamento padrão', () => {
  assert.deepStrictEqual(lerMarcas(['flowchart LR', '  A --> B']), {
    tamanho: null,
    tamanhoMobile: null,
    alinhamento: 'center'
  });
});

test('lerMarcas: lê o percentual da marca', () => {
  assert.strictEqual(lerMarcas(['%% cfr-size: 50 %%', 'flowchart LR']).tamanho, 50);
});

test('lerMarcas: aceita a marca em qualquer linha do bloco', () => {
  assert.strictEqual(lerMarcas(['flowchart LR', '%% cfr-size: 75 %%']).tamanho, 75);
});

test('lerMarcas: tolera espaçamento irregular', () => {
  assert.strictEqual(lerMarcas(['  %%cfr-size:25%%  ']).tamanho, 25);
});

test('lerMarcas: ignora tamanho fora da faixa', () => {
  assert.strictEqual(lerMarcas(['%% cfr-size: 150 %%']).tamanho, null);
  assert.strictEqual(lerMarcas(['%% cfr-size: 0 %%']).tamanho, null);
});

test('lerMarcas: ignora tamanho não numérico', () => {
  assert.strictEqual(lerMarcas(['%% cfr-size: grande %%']).tamanho, null);
});

test('lerMarcas: não confunde comentário comum do usuário', () => {
  assert.deepStrictEqual(lerMarcas(['%% este diagrama é do módulo 2 %%']), {
    tamanho: null,
    tamanhoMobile: null,
    alinhamento: 'center'
  });
});

test('lerMarcas: lê o alinhamento sozinho, sem tamanho', () => {
  assert.deepStrictEqual(lerMarcas(['%% cfr-align: right %%', 'flowchart LR']), {
    tamanho: null,
    tamanhoMobile: null,
    alinhamento: 'right'
  });
});

test('lerMarcas: lê tamanho e alinhamento juntos', () => {
  const marcas = lerMarcas(['%% cfr-size: 50 %%', '%% cfr-align: left %%', 'flowchart LR']);
  assert.deepStrictEqual(marcas, { tamanho: 50, tamanhoMobile: null, alinhamento: 'left' });
});

test('lerMarcas: aceita alinhamento escrito em português', () => {
  assert.strictEqual(lerMarcas(['%% cfr-align: esquerda %%']).alinhamento, 'left');
  assert.strictEqual(lerMarcas(['%% cfr-align: direita %%']).alinhamento, 'right');
  assert.strictEqual(lerMarcas(['%% cfr-align: centro %%']).alinhamento, 'center');
});

test('lerMarcas: alinhamento desconhecido cai no padrão', () => {
  assert.strictEqual(lerMarcas(['%% cfr-align: diagonal %%']).alinhamento, 'center');
});

/* ----------------------------------------------------------------- escrita */

const NOTA = [
  '# Título', //          0
  '', //                  1
  '```mermaid', //        2
  'flowchart LR', //      3
  '  A --> B', //         4
  '```', //               5
  '', //                  6
  'texto depois' //       7
].join('\n');

test('gravarMarcas: insere o tamanho logo após a cerca de abertura', () => {
  const saida = gravarMarcas(NOTA, 2, 5, { tamanho: 50 });
  assert.strictEqual(saida.split('\n')[3], '%% cfr-size: 50 %%');
  assert.ok(saida.includes('flowchart LR'));
  assert.ok(saida.startsWith('# Título'));
  assert.ok(saida.endsWith('texto depois'));
});

test('gravarMarcas: atualiza o tamanho existente sem duplicar', () => {
  const comMarca = gravarMarcas(NOTA, 2, 5, { tamanho: 50 });
  const atualizado = gravarMarcas(comMarca, 2, 6, { tamanho: 30 });
  const ocorrencias = atualizado.split('\n').filter((l) => /cfr-size/.test(l));
  assert.strictEqual(ocorrencias.length, 1);
  assert.strictEqual(ocorrencias[0], '%% cfr-size: 30 %%');
});

test('gravarMarcas: arredonda e limita o tamanho à faixa', () => {
  assert.ok(gravarMarcas(NOTA, 2, 5, { tamanho: 49.6 }).includes('%% cfr-size: 50 %%'));
  assert.ok(gravarMarcas(NOTA, 2, 5, { tamanho: 500 }).includes('%% cfr-size: 100 %%'));
  assert.ok(gravarMarcas(NOTA, 2, 5, { tamanho: 1 }).includes('%% cfr-size: 10 %%'));
});

test('gravarMarcas: não mexe em outro bloco da mesma nota', () => {
  const duas = NOTA + '\n\n```mermaid\nflowchart TD\n  C --> D\n```';
  const saida = gravarMarcas(duas, 9, 12, { tamanho: 40 });
  const linhas = saida.split('\n');
  assert.strictEqual(linhas[10], '%% cfr-size: 40 %%');
  assert.strictEqual(linhas.filter((l) => /cfr-size/.test(l)).length, 1);
});

test('gravarMarcas: preserva quebra de linha CRLF', () => {
  const crlf = NOTA.replace(/\n/g, '\r\n');
  const saida = gravarMarcas(crlf, 2, 5, { tamanho: 50 });
  assert.ok(saida.includes('\r\n'));
  assert.ok(!/[^\r]\n/.test(saida));
});

test('gravarMarcas: intervalo inválido devolve o texto intacto', () => {
  assert.strictEqual(gravarMarcas(NOTA, 99, 120, { tamanho: 50 }), NOTA);
  assert.strictEqual(gravarMarcas(NOTA, 5, 2, { tamanho: 50 }), NOTA);
});

test('gravarMarcas: preserva comentário do usuário dentro do bloco', () => {
  const comComentario = NOTA.replace('flowchart LR', '%% do módulo 2 %%\nflowchart LR');
  const saida = gravarMarcas(comComentario, 2, 6, { tamanho: 60 });
  assert.ok(saida.includes('%% do módulo 2 %%'));
  assert.ok(saida.includes('%% cfr-size: 60 %%'));
});

/* ------------------------------------------- as duas chaves são independentes */

test('gravarMarcas: alinhar NÃO apaga o tamanho já gravado', () => {
  const comTamanho = gravarMarcas(NOTA, 2, 5, { tamanho: 50 });
  const alinhado = gravarMarcas(comTamanho, 2, 6, { alinhamento: 'right' });
  const marcas = lerMarcas(alinhado.split('\n').slice(2, 8));
  assert.deepStrictEqual(marcas, { tamanho: 50, tamanhoMobile: null, alinhamento: 'right' });
});

test('gravarMarcas: redimensionar NÃO apaga o alinhamento já gravado', () => {
  const alinhado = gravarMarcas(NOTA, 2, 5, { alinhamento: 'left' });
  const comTamanho = gravarMarcas(alinhado, 2, 6, { tamanho: 25 });
  const marcas = lerMarcas(comTamanho.split('\n').slice(2, 8));
  assert.deepStrictEqual(marcas, { tamanho: 25, tamanhoMobile: null, alinhamento: 'left' });
});

test('gravarMarcas: centralizar REMOVE a linha de alinhamento e mantém o tamanho', () => {
  const ambos = gravarMarcas(gravarMarcas(NOTA, 2, 5, { tamanho: 50 }), 2, 6, {
    alinhamento: 'left'
  });
  const centralizado = gravarMarcas(ambos, 2, 7, { alinhamento: 'center' });
  assert.ok(!/cfr-align/.test(centralizado));
  assert.ok(centralizado.includes('%% cfr-size: 50 %%'));
  assert.strictEqual(lerMarcas(centralizado.split('\n').slice(2, 8)).alinhamento, 'center');
});

test('gravarMarcas: alinhamento em português é reescrito na forma canônica', () => {
  const emPortugues = NOTA.replace('flowchart LR', '%% cfr-align: esquerda %%\nflowchart LR');
  const saida = gravarMarcas(emPortugues, 2, 6, { alinhamento: 'right' });
  assert.ok(saida.includes('%% cfr-align: right %%'));
  assert.ok(!/esquerda/.test(saida));
  assert.strictEqual(saida.split('\n').filter((l) => /cfr-align/.test(l)).length, 1);
});

test('gravarMarcas: centralizar num bloco sem marca nenhuma não muda nada', () => {
  assert.strictEqual(gravarMarcas(NOTA, 2, 5, { alinhamento: 'center' }), NOTA);
});

test('gravarMarcas: chamada sem alterações devolve o texto intacto', () => {
  assert.strictEqual(gravarMarcas(NOTA, 2, 5, {}), NOTA);
});

/* ------------------------------------------------- tamanho por dispositivo */

test('lerMarcas: bloco sem chave mobile — tamanhoMobile é null', () => {
  assert.strictEqual(lerMarcas(['%% cfr-size: 50 %%']).tamanhoMobile, null);
});

test('lerMarcas: lê a chave mobile sem confundir com a chave comum', () => {
  const marcas = lerMarcas(['%% cfr-size: 50 %%', '%% cfr-size-mobile: 100 %%']);
  assert.deepStrictEqual(marcas, { tamanho: 50, tamanhoMobile: 100, alinhamento: 'center' });
});

test('lerMarcas: chave mobile sozinha não vira tamanho comum', () => {
  const marcas = lerMarcas(['%% cfr-size-mobile: 80 %%']);
  assert.deepStrictEqual(marcas, { tamanho: null, tamanhoMobile: 80, alinhamento: 'center' });
});

test('lerMarcas: chave mobile fora da faixa é ignorada', () => {
  assert.strictEqual(lerMarcas(['%% cfr-size-mobile: 500 %%']).tamanhoMobile, null);
});

test('tamanhoParaDispositivo: celular NÃO herda o tamanho do desktop', () => {
  const marcas = { tamanho: 50, tamanhoMobile: null, alinhamento: 'center' };
  assert.strictEqual(tamanhoParaDispositivo(marcas, true), null);
});

test('tamanhoParaDispositivo: mexer no desktop não muda o que o celular aplica', () => {
  const antes = { tamanho: 50, tamanhoMobile: 80, alinhamento: 'center' };
  const depois = { tamanho: 25, tamanhoMobile: 80, alinhamento: 'center' };
  assert.strictEqual(tamanhoParaDispositivo(antes, true), tamanhoParaDispositivo(depois, true));
  assert.notStrictEqual(tamanhoParaDispositivo(antes, false), tamanhoParaDispositivo(depois, false));
});

test('tamanhoParaDispositivo: mexer no celular não muda o que o desktop aplica', () => {
  const antes = { tamanho: 50, tamanhoMobile: 80, alinhamento: 'center' };
  const depois = { tamanho: 50, tamanhoMobile: 100, alinhamento: 'center' };
  assert.strictEqual(tamanhoParaDispositivo(antes, false), tamanhoParaDispositivo(depois, false));
});

test('tamanhoParaDispositivo: celular usa a chave dele quando existe', () => {
  const marcas = { tamanho: 50, tamanhoMobile: 100, alinhamento: 'center' };
  assert.strictEqual(tamanhoParaDispositivo(marcas, true), 100);
});

test('tamanhoParaDispositivo: desktop ignora a chave mobile mesmo existindo', () => {
  const marcas = { tamanho: 50, tamanhoMobile: 100, alinhamento: 'center' };
  assert.strictEqual(tamanhoParaDispositivo(marcas, false), 50);
});

test('tamanhoParaDispositivo: sem nada gravado, tamanho natural nos dois', () => {
  const marcas = { tamanho: null, tamanhoMobile: null, alinhamento: 'center' };
  assert.strictEqual(tamanhoParaDispositivo(marcas, true), null);
  assert.strictEqual(tamanhoParaDispositivo(marcas, false), null);
});

test('tamanhoParaDispositivo: celular com SÓ a chave mobile usa ela', () => {
  const marcas = { tamanho: null, tamanhoMobile: 80, alinhamento: 'center' };
  assert.strictEqual(tamanhoParaDispositivo(marcas, true), 80);
  assert.strictEqual(tamanhoParaDispositivo(marcas, false), null);
});

test('gravarMarcas: gravar no celular NÃO altera o tamanho do desktop', () => {
  const comDesktop = gravarMarcas(NOTA, 2, 5, { tamanho: 50 });
  const comAmbos = gravarMarcas(comDesktop, 2, 6, { tamanhoMobile: 100 });
  const marcas = lerMarcas(comAmbos.split('\n').slice(2, 9));
  assert.deepStrictEqual(marcas, { tamanho: 50, tamanhoMobile: 100, alinhamento: 'center' });
});

test('gravarMarcas: gravar no desktop NÃO altera o tamanho do celular', () => {
  const comMobile = gravarMarcas(NOTA, 2, 5, { tamanhoMobile: 100 });
  const comAmbos = gravarMarcas(comMobile, 2, 6, { tamanho: 25 });
  const marcas = lerMarcas(comAmbos.split('\n').slice(2, 9));
  assert.deepStrictEqual(marcas, { tamanho: 25, tamanhoMobile: 100, alinhamento: 'center' });
});

test('gravarMarcas: chave mobile respeita faixa e arredondamento', () => {
  assert.ok(gravarMarcas(NOTA, 2, 5, { tamanhoMobile: 99.7 }).includes('%% cfr-size-mobile: 100 %%'));
  assert.ok(gravarMarcas(NOTA, 2, 5, { tamanhoMobile: 3 }).includes('%% cfr-size-mobile: 10 %%'));
});

test('gravarMarcas: reset apaga só a linha mobile e preserva o resto', () => {
  let texto = gravarMarcas(NOTA, 2, 5, { tamanho: 50 });
  texto = gravarMarcas(texto, 2, 6, { alinhamento: 'right' });
  texto = gravarMarcas(texto, 2, 7, { tamanhoMobile: 100 });
  const resetado = gravarMarcas(texto, 2, 8, { tamanhoMobile: null });

  assert.ok(!/cfr-size-mobile/.test(resetado));
  const marcas = lerMarcas(resetado.split('\n').slice(2, 9));
  assert.deepStrictEqual(marcas, { tamanho: 50, tamanhoMobile: null, alinhamento: 'right' });
});

test('gravarMarcas: reset sem chave mobile devolve o texto intacto', () => {
  const comDesktop = gravarMarcas(NOTA, 2, 5, { tamanho: 50 });
  assert.strictEqual(gravarMarcas(comDesktop, 2, 6, { tamanhoMobile: null }), comDesktop);
});

test('gravarMarcas: as três chaves convivem no mesmo bloco', () => {
  let texto = gravarMarcas(NOTA, 2, 5, { tamanho: 40 });
  texto = gravarMarcas(texto, 2, 6, { tamanhoMobile: 90 });
  texto = gravarMarcas(texto, 2, 7, { alinhamento: 'left' });

  const linhas = texto.split('\n');
  assert.strictEqual(linhas.filter((l) => /cfr-/.test(l)).length, 3);
  assert.strictEqual(linhas[2], '```mermaid');
  assert.ok(linhas.slice(3, 6).every((l) => /^%% cfr-/.test(l)));
  assert.ok(linhas.includes('flowchart LR'));
  assert.deepStrictEqual(lerMarcas(linhas.slice(2, 9)), {
    tamanho: 40,
    tamanhoMobile: 90,
    alinhamento: 'left'
  });
});

/* ------------------------------------------------------------------ idioma */

const { escolherIdioma } = require('../main.js');

test('escolherIdioma: português em qualquer variante', () => {
  assert.strictEqual(escolherIdioma('pt'), 'pt');
  assert.strictEqual(escolherIdioma('pt-BR'), 'pt');
  assert.strictEqual(escolherIdioma('PT'), 'pt');
});

test('escolherIdioma: qualquer outro idioma cai no inglês', () => {
  assert.strictEqual(escolherIdioma('en'), 'en');
  assert.strictEqual(escolherIdioma('es-ES'), 'en');
  assert.strictEqual(escolherIdioma(''), 'en');
  assert.strictEqual(escolherIdioma(null), 'en');
  assert.strictEqual(escolherIdioma(undefined), 'en');
});
