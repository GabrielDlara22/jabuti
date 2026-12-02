import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize } from '../src/lexer.js';

const types = (src) => tokenize(src).map((t) => `${t.type}:${JSON.stringify(t.value)}`);

describe('lexer', () => {
  test('números, textos, palavras e operadores', () => {
    assert.deepEqual(types('var x = 1_000.5 ** 2'), [
      'keyword:"var"', 'ident:"x"', 'punct:"="', 'number:1000.5', 'punct:"**"', 'number:2', 'eof:null',
    ]);
  });

  test('aceita acentos nas palavras-chave e nos nomes', () => {
    const toks = tokenize('função até senão não ação');
    assert.deepEqual(toks.slice(0, 4).map((t) => [t.type, t.value]), [
      ['keyword', 'funcao'], ['keyword', 'ate'], ['keyword', 'senao'], ['keyword', 'nao'],
    ]);
    assert.deepEqual([toks[4].type, toks[4].value], ['ident', 'ação']);
  });

  test('ignora comentários e registra posição e quebra de linha', () => {
    const toks = tokenize('# comentário\n  x # outro\ny');
    assert.equal(toks[0].value, 'x');
    assert.equal(toks[0].line, 2);
    assert.equal(toks[0].col, 3);
    assert.equal(toks[1].nl, true);
  });

  test('textos com escapes e interpolação', () => {
    assert.equal(tokenize('"a\\n\\"b\\"\\{c}"')[0].value, 'a\n"b"{c}');
    const t = tokenize('"Olá, {nome}! {1 + 2}"')[0];
    assert.equal(t.type, 'template');
    assert.equal(t.value[0], 'Olá, ');
    assert.equal(t.value[1].expr, 'nome');
    assert.equal(t.value[3].expr, '1 + 2');
  });

  test('erros léxicos com dicas', () => {
    assert.throws(() => tokenize('"sem fim'), /sem aspas de fechamento/);
    assert.throws(() => tokenize('a && b'), (e) => /Caractere inesperado/.test(e.message) && /e/.test(e.hint));
    assert.throws(() => tokenize('"\\q"'), /escape desconhecida/);
    assert.throws(() => tokenize('"{}"'), /Interpolação vazia/);
  });
});
