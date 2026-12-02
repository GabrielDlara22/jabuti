// Executa o código em uma thread separada: a página nunca trava, e o botão "Parar" funciona até em laços infinitos.
import { Interpreter } from '../interpreter.js';
import { parse } from '../parser.js';
import { JabutiError } from '../errors.js';

self.onmessage = ({ data: { code } }) => {
  const start = performance.now();
  let out = [], draw = [];
  let lastFlush = start;

  const flush = (force = false) => {
    const now = performance.now();
    if (!force && out.length < 500 && draw.length < 4000 && now - lastFlush < 60) return;
    if (out.length || draw.length) self.postMessage({ type: 'batch', out, draw });
    out = []; draw = [];
    lastFlush = now;
  };

  const interp = new Interpreter({
    print: (s) => { out.push(s); flush(); },
    turtle: (cmd) => { draw.push(cmd); flush(); },
    maxSteps: 50_000_000,
  });

  try {
    const ast = parse(code);
    self.postMessage({ type: 'ast', ast });
    interp.run(ast);
    flush(true);
    self.postMessage({ type: 'done', ms: performance.now() - start, steps: interp.steps });
  } catch (err) {
    flush(true);
    if (err instanceof JabutiError) {
      self.postMessage({ type: 'error', message: err.format(code), line: err.line, ms: performance.now() - start });
    } else {
      self.postMessage({ type: 'error', message: `Erro interno do interpretador: ${err.message}`, line: null });
    }
  }
};
