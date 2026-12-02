#!/usr/bin/env node
// Linha de comando do Jabuti.
//   node bin/jabuti.js                  -> REPL interativo
//   node bin/jabuti.js arquivo.jab      -> executa um arquivo
//   node bin/jabuti.js --ast arquivo    -> mostra a árvore sintática
//   node bin/jabuti.js --tokens arquivo -> mostra os tokens
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Interpreter } from '../src/interpreter.js';
import { parse } from '../src/parser.js';
import { tokenize } from '../src/lexer.js';
import { JabutiError } from '../src/errors.js';
import { format } from '../src/values.js';

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code, s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = (s) => c('31', s), dim = (s) => c('2', s), green = (s) => c('32', s), bold = (s) => c('1', s);

const args = process.argv.slice(2);
const flag = args.find((a) => a.startsWith('--'));
const file = args.find((a) => !a.startsWith('--'));

if (flag === '--help' || flag === '-h') {
  console.log(`${bold('🐢 Jabuti')} — linguagem de programação em português

Uso:
  jabuti                  abre o REPL interativo
  jabuti arquivo.jab      executa um arquivo
  jabuti --ast arquivo    mostra a árvore sintática (AST)
  jabuti --tokens arquivo mostra os tokens`);
  process.exit(0);
}

let warnedTurtle = false;
const turtle = () => {
  if (!warnedTurtle) { console.log(dim('🐢 (a tartaruga gráfica só desenha no playground do navegador)')); warnedTurtle = true; }
};

function report(err, source) {
  if (err instanceof JabutiError) console.error(red(err.format(source)));
  else console.error(red(`Erro interno: ${err.message}`));
}

if (file) {
  let source;
  try { source = readFileSync(file, 'utf8'); } catch {
    console.error(red(`Não encontrei o arquivo: ${file}`));
    process.exit(1);
  }
  try {
    if (flag === '--tokens') {
      for (const t of tokenize(source)) console.log(`${String(t.line).padStart(3)}:${String(t.col).padEnd(3)} ${t.type.padEnd(8)} ${JSON.stringify(t.value)}`);
    } else if (flag === '--ast') {
      console.log(JSON.stringify(parse(source), (k, v) => (k === 'line' || k === 'col' ? undefined : v), 2));
    } else {
      new Interpreter({ print: (s) => console.log(s), turtle }).run(source);
    }
  } catch (err) {
    report(err, source);
    process.exit(1);
  }
} else {
  // ---------- REPL ----------
  console.log(`${bold('🐢 Jabuti')} ${dim('— digite código e Enter. Linhas com { continuam até fechar. ".sair" para sair.')}`);
  const interp = new Interpreter({ print: (s) => console.log(s), turtle });
  const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: green('jabuti> ') });
  let buffer = '';
  const depth = (s) => [...s].reduce((d, ch) => d + (ch === '{' || ch === '[' || ch === '(') - (ch === '}' || ch === ']' || ch === ')'), 0);

  rl.prompt();
  rl.on('line', (line) => {
    if (!buffer && ['.sair', 'sair', '.exit'].includes(line.trim())) { rl.close(); return; }
    buffer += `${line}\n`;
    if (depth(buffer) > 0) { rl.setPrompt(dim('    ... ')); rl.prompt(); return; }
    const source = buffer;
    buffer = '';
    rl.setPrompt(green('jabuti> '));
    try {
      const ast = parse(source);
      const last = ast.body.at(-1);
      const value = interp.run(ast);
      // Mostra o valor de expressões soltas (exceto chamadas a escreva)
      const isPrint = last?.type === 'ExprStmt' && last.expr.type === 'Call' && last.expr.callee.name === 'escreva';
      if (last?.type === 'ExprStmt' && !isPrint && last.expr.type !== 'Assign') console.log(dim(format(value, true)));
    } catch (err) {
      report(err, source);
    }
    rl.prompt();
  });
  rl.on('close', () => { console.log(dim('\nAté mais! 🐢')); process.exit(0); });
}
