import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/parser.js';

// Representação compacta da AST de uma expressão, para comparar precedência
function show(n) {
  switch (n.type) {
    case 'Literal': return JSON.stringify(n.value);
    case 'Identifier': return n.name;
    case 'Binary': case 'Logical': return `(${show(n.left)} ${n.op} ${show(n.right)})`;
    case 'Unary': return `(${n.op} ${show(n.arg)})`;
    case 'Assign': return `(${show(n.target)} ${n.op} ${show(n.value)})`;
    case 'Call': return `${show(n.callee)}(${n.args.map(show).join(', ')})`;
    case 'Member': return `${show(n.object)}.${n.prop}`;
    case 'Index': return `${show(n.object)}[${show(n.index)}]`;
    default: return n.type;
  }
}
const expr = (src) => show(parse(src).body[0].expr);

describe('precedência e associatividade', () => {
  const cases = [
    ['1 + 2 * 3', '(1 + (2 * 3))'],
    ['(1 + 2) * 3', '((1 + 2) * 3)'],
    ['2 ** 3 ** 2', '(2 ** (3 ** 2))'],
    ['-2 ** 2', '(- (2 ** 2))'],
    ['a - b - c', '((a - b) - c)'],
    ['a ou b e c', '(a ou (b e c))'],
    ['nao a == b', '(nao (a == b))'],
    ['x = y = 3', '(x = (y = 3))'],
    ['a < b == c > d', '((a < b) == (c > d))'],
    ['l.f(1)[0].g', 'l.f(1)[0].g'],
    ['x += 1 * 2', '(x += (1 * 2))'],
  ];
  for (const [src, expected] of cases) test(src, () => assert.equal(expr(src), expected));
});

describe('instruções', () => {
  test('nova linha separa instruções antes de ( e [', () => {
    const ast = parse('var a = b\n(c)');
    assert.equal(ast.body.length, 2);
  });

  test('senao se encadeado', () => {
    const ast = parse('se a { } senao se b { } senao { }');
    const inner = ast.body[0].otherwise.body[0];
    assert.equal(inner.type, 'If');
    assert.ok(inner.otherwise);
  });

  test('laços para ... de/ate/passo e para ... em com índice', () => {
    const [range, each] = parse('para i de 10 ate 0 passo -2 { }\npara x, i em lista { }').body;
    assert.equal(range.type, 'ForRange');
    assert.equal(show(range.step), '(- 2)');
    assert.equal(each.type, 'ForEach');
    assert.equal(each.index, 'i');
  });

  test('lambdas em três formas e dicionário com atalho', () => {
    const body = parse('x => x\n(a, b) => a + b\nfuncao(n) { retorne n }\n{ nome, idade: 3 }').body;
    assert.deepEqual(body.slice(0, 3).map((s) => s.expr.type), ['Function', 'Function', 'Function']);
    assert.deepEqual(body[1].expr.params, ['a', 'b']);
    assert.deepEqual(body[3].expr.entries.map(([k]) => k), ['nome', 'idade']);
  });
});

describe('erros de sintaxe com dicas', () => {
  const err = (src) => { try { parse(src); } catch (e) { return e; } assert.fail(`deveria falhar: ${src}`); };

  test('sugere a palavra-chave correta', () => {
    const e = err('enquato x < 3 { }');
    assert.match(e.hint, /enquanto/);
  });
  test('= em condição', () => assert.match(err('se x = 1 { }').hint, /==/));
  test('bloco não fechado aponta onde abriu', () => {
    const e = err('funcao f() {\n  escreva(1)\n');
    assert.equal(e.line, 1);
    assert.match(e.message, /nunca fechado/);
  });
  test('palavra reservada como nome', () => assert.match(err('var se = 1').hint, /reservada/));
  test('senao solto', () => assert.match(err('senao { }').message, /senao/));
  test('posição correta dentro da interpolação', () => {
    const e = err('var x = 1\nescreva("ab {x +}")');
    assert.equal(e.line, 2);
    assert.equal(e.col, 17);
  });
});
