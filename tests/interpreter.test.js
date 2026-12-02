import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { run, Interpreter } from '../src/interpreter.js';
import { JabutiError } from '../src/errors.js';

const out = (src, opts) => run(src, opts).join('\n');
const fails = (src, re, opts) => assert.throws(() => run(src, opts), (e) => e instanceof JabutiError && re.test(e.message + (e.hint ?? '')));

describe('valores e operadores', () => {
  test('aritmética, textos e listas', () => {
    assert.equal(out('escreva(7 / 2, 7 % 3, -7 % 3, 2 ** 10, 0.1 + 0.2)'), '3.5 1 2 1024 0.3');
    assert.equal(out('escreva("a" + 1, "ab" * 3, [1] + [2], [0] * 3)'), 'a1 ababab [1, 2] [0, 0, 0]');
    assert.equal(out('escreva(1 < 2, "a" < "b", [1, [2]] == [1, [2]], {a: 1} == {a: 1}, 1 != 1)'), 'verdadeiro verdadeiro verdadeiro verdadeiro falso');
  });

  test('lógica com curto-circuito devolve o valor', () => {
    assert.equal(out('escreva(nulo ou "padrão", 0 e explode(), nao "")'), 'padrão 0 verdadeiro');
  });

  test('interpolação aceita expressões e formata valores', () => {
    assert.equal(out('var l = [1, "a"]\nescreva("l={l} t={tamanho(l)} ok={1 < 2}")'), 'l=[1, "a"] t=2 ok=verdadeiro');
  });
});

describe('controle de fluxo', () => {
  test('se / senao se / senao', () => {
    const src = (n) => `var n = ${n}\nse n > 10 { escreva("grande") } senao se n > 5 { escreva("médio") } senao { escreva("pequeno") }`;
    assert.equal(out(src(20)), 'grande');
    assert.equal(out(src(7)), 'médio');
    assert.equal(out(src(1)), 'pequeno');
  });

  test('para de/ate é inclusivo, aceita passo e ordem decrescente', () => {
    assert.equal(out('var l = []\npara i de 1 ate 4 { adicione(l, i) }\nescreva(l)'), '[1, 2, 3, 4]');
    assert.equal(out('var l = []\npara i de 10 ate 0 passo -5 { adicione(l, i) }\nescreva(l)'), '[10, 5, 0]');
    assert.equal(out('var l = []\npara i de 3 ate 1 { adicione(l, i) }\nescreva(l)'), '[3, 2, 1]');
  });

  test('para em percorre listas, textos e dicionários', () => {
    assert.equal(out('para x, i em ["a", "b"] { escreva(i, x) }'), '0 a\n1 b');
    assert.equal(out('var s = ""\npara c em "abc" { s = c + s }\nescreva(s)'), 'cba');
    assert.equal(out('para k, v em { a: 1, b: 2 } { escreva(k, v) }'), 'a 1\nb 2');
  });

  test('pare e continue', () => {
    assert.equal(out('var s = 0\npara i de 1 ate 100 { se i % 2 == 0 { continue }\n se i > 9 { pare }\n s += i }\nescreva(s)'), '25');
    assert.equal(out('var i = 0\nenquanto verdadeiro { i += 1\n se i == 5 { pare } }\nescreva(i)'), '5');
  });
});

describe('funções', () => {
  test('recursão', () => {
    assert.equal(out('funcao fat(n) { se n <= 1 { retorne 1 }\n retorne n * fat(n - 1) }\nescreva(fat(10))'), '3628800');
  });

  test('closures guardam estado', () => {
    const src = `funcao contador() { var c = 0\n retorne () => { c += 1\n retorne c } }
var a = contador()\nvar b = contador()\na(); a()\nescreva(a(), b())`;
    assert.equal(out(src), '3 1');
  });

  test('funções de alta ordem e sintaxe de método encadeada', () => {
    assert.equal(out('escreva(intervalo(1, 6).filtre(x => x % 2 == 1).mapeie(x => x * 10).soma())'), '90');
    assert.equal(out('escreva(reduza([1, 2, 3], (a, b) => a + b, 10))'), '16');
    assert.equal(out('escreva(ordene(["banana", "Água", "abacaxi"]), ordene([3, 1, 2], x => -x))'), '["abacaxi", "Água", "banana"] [3, 2, 1]');
  });

  test('argumentos faltando viram nulo; sobrando é erro', () => {
    assert.equal(out('funcao f(a, b) { retorne b }\nescreva(f(1))'), 'nulo');
    fails('funcao f(a) { }\nf(1, 2)', /recebe 1 argumento/);
  });

  test('escopo de bloco e sombreamento', () => {
    assert.equal(out('var x = 1\nse verdadeiro { var x = 2\n escreva(x) }\nescreva(x)'), '2\n1');
  });

  test('dicionários são mutáveis e aceitam campos e índices', () => {
    assert.equal(out('var d = { a: 1 }\nd.b = 2\nd["c"] = 3\nd.a += 10\nescreva(d, chaves(d), d.nada)'), '{ a: 11, b: 2, c: 3 } ["a", "b", "c"] nulo');
  });
});

describe('erros de execução amigáveis', () => {
  test('sugestão para nome digitado errado', () => fails('var contador = 1\nescreva(contdor)', /Você quis dizer 'contador'/));
  test('constante não muda', () => fails('const a = 1\na = 2', /constante/));
  test('índice fora da lista', () => fails('[1, 2][5]', /fora da lista \(tamanho 2\)/));
  test('divisão por zero', () => fails('escreva(1 / 0)', /Divisão por zero/));
  test('tipos incompatíveis', () => fails('escreva("3" * "4")', /multiplicar texto com texto/));
  test('chamar algo que não é função', () => fails('var x = 3\nx()', /não uma função/));
  test('recursão infinita', () => fails('funcao f() { retorne f() }\nf()', /Recursão profunda/));
  test('laço infinito respeita o limite de passos', () => fails('enquanto verdadeiro { }', /limite de 1\.000 passos/, { maxSteps: 1000 }));
  test('redeclarar no mesmo bloco', () => fails('se verdadeiro { var a = 1\n var a = 2 }', /já foi declarada/));
  test('não substitui funções da linguagem', () => fails('escreva = 1', /função da linguagem/));
  test('erro em função nativa ganha a posição da chamada', () => {
    try { run('\n\nescreva(raiz(-1))'); assert.fail(); } catch (e) { assert.equal(e.line, 3); assert.match(e.format('\n\nescreva(raiz(-1))'), /linha 3/); }
  });
});

describe('tartaruga gráfica', () => {
  test('frente desenha linhas e direita gira', () => {
    const cmds = [];
    run('frente(100)\ndireita(90)\nfrente(50)\nlevante()\nfrente(10)\nescreva(posicao())', { turtle: (c) => cmds.push(c) });
    const lines = cmds.filter((c) => c.op === 'line');
    assert.equal(lines.length, 2);
    assert.deepEqual([Math.round(lines[0].x2), Math.round(lines[0].y2)], [0, 100]);
    assert.deepEqual([Math.round(lines[1].x2), Math.round(lines[1].y2)], [50, 100]);
  });

  test('posicao devolve dicionário', () => {
    assert.equal(out('frente(10)\nescreva(posicao())', { turtle: () => {} }), '{ x: 0, y: 10, direcao: 90 }');
  });
});

describe('REPL: estado persiste entre execuções', () => {
  test('variáveis continuam existindo', () => {
    const lines = [];
    const interp = new Interpreter({ print: (s) => lines.push(s) });
    interp.run('var x = 41');
    interp.run('x += 1');
    interp.run('escreva(x)');
    assert.deepEqual(lines, ['42']);
  });
});

describe('todos os exemplos rodam sem erro', () => {
  const dir = new URL('../exemplos/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.jab'));
  const index = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));

  test('index.json lista todos os arquivos', () => {
    assert.deepEqual(index.map((e) => e.arquivo).sort(), files.sort());
  });

  for (const f of files) {
    test(f, () => {
      const src = readFileSync(new URL(f, dir), 'utf8');
      let seed = 7;
      const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const output = run(src, { turtle: () => {}, random, maxSteps: 5_000_000 });
      assert.ok(output.length > 0, 'o exemplo deve escrever algo');
    });
  }
});
