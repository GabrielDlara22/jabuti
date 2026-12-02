// Interpretador que percorre a AST (tree-walking) com escopos léxicos e closures.
import { parse } from './parser.js';
import { runtimeError, suggest, JabutiError } from './errors.js';
import { createBuiltins } from './builtins.js';
import { format, typeOf, isTruthy, equals, JabutiFunction } from './values.js';

class BreakSignal {}
class ContinueSignal {}
class ReturnSignal { constructor(value) { this.value = value; } }
const BREAK = new BreakSignal();
const CONTINUE = new ContinueSignal();

export class Env {
  constructor(parent = null) {
    this.vars = new Map();
    this.consts = new Set();
    this.parent = parent;
  }
  define(name, value, constant, node) {
    if (this.vars.has(name) && this.parent) {
      throw runtimeError(`'${name}' já foi declarada neste bloco`, node).withHint(`Para mudar o valor, use apenas ${name} = ...`);
    }
    this.vars.set(name, value);
    if (constant) this.consts.add(name); else this.consts.delete(name);
  }
  find(name) {
    for (let e = this; e; e = e.parent) if (e.vars.has(name)) return e;
    return null;
  }
  names() {
    const all = new Set();
    for (let e = this; e; e = e.parent) for (const k of e.vars.keys()) all.add(k);
    return [...all];
  }
}

export class Interpreter {
  constructor({ print = (s) => console.log(s), turtle = () => {}, maxSteps = Infinity, maxDepth = 800, random = Math.random } = {}) {
    this.print = print;
    this.steps = 0;
    this.maxSteps = maxSteps;
    this.maxDepth = maxDepth;
    this.depth = 0;
    this.globals = new Env();
    this.builtins = createBuiltins({ print, turtle, random, call: (fn, args, node) =>
        // Callbacks de mapeie/filtre podem ignorar argumentos extras (como o índice)
        this.callFunction(fn, fn instanceof JabutiFunction ? args.slice(0, fn.params.length) : args, node) });
    for (const [name, fn] of Object.entries(this.builtins)) this.globals.vars.set(name, fn);
  }

  run(source) {
    const ast = typeof source === 'string' ? parse(source) : source;
    let last = null;
    this.depth = 0;
    try {
      for (const stmt of ast.body) last = this.exec(stmt, this.globals);
    } catch (err) {
      if (err instanceof BreakSignal || err instanceof ContinueSignal) throw runtimeError("'pare'/'continue' fora de um laço", null);
      if (err instanceof ReturnSignal) throw runtimeError("'retorne' fora de uma função", null);
      if (err instanceof RangeError && !(err instanceof JabutiError)) {
        throw runtimeError('A recursão ficou profunda demais (estouro de pilha)', null).withHint('Confira se a sua função recursiva tem um caso base que para a recursão');
      }
      throw err;
    }
    return last;
  }

  tick(node) {
    if (++this.steps > this.maxSteps) {
      throw runtimeError(`O programa passou do limite de ${this.maxSteps.toLocaleString('pt-BR')} passos`, node)
        .withHint('Talvez exista um laço infinito. Confira a condição do seu enquanto');
    }
  }

  // ---------- Instruções ----------
  execBlock(stmts, env) {
    for (const s of stmts) this.exec(s, env);
  }

  exec(node, env) {
    this.tick(node);
    switch (node.type) {
      case 'ExprStmt': return this.eval(node.expr, env);
      case 'VarDecl':
        env.define(node.name, node.init ? this.eval(node.init, env) : null, node.constant, node);
        return null;
      case 'FuncDecl':
        env.define(node.name, new JabutiFunction(node.name, node.params, node.body, env), false, node);
        return null;
      case 'Block': this.execBlock(node.body, new Env(env)); return null;
      case 'If':
        if (isTruthy(this.eval(node.test, env))) this.execBlock(node.then.body, new Env(env));
        else if (node.otherwise) this.execBlock(node.otherwise.body, new Env(env));
        return null;
      case 'While':
        while (isTruthy(this.eval(node.test, env))) {
          this.tick(node);
          if (this.loopBody(node.body, new Env(env))) break;
        }
        return null;
      case 'ForRange': return this.forRange(node, env);
      case 'ForEach': return this.forEach(node, env);
      case 'Return': throw new ReturnSignal(node.value ? this.eval(node.value, env) : null);
      case 'Break': throw BREAK;
      case 'Continue': throw CONTINUE;
      default: throw runtimeError(`Instrução desconhecida: ${node.type}`, node);
    }
  }

  /** Executa o corpo de um laço. Retorna true se encontrou 'pare'. */
  loopBody(block, env) {
    try {
      this.execBlock(block.body, env);
    } catch (sig) {
      if (sig === BREAK) return true;
      if (sig === CONTINUE) return false;
      throw sig;
    }
    return false;
  }

  forRange(node, env) {
    const from = this.expectNumber(this.eval(node.from, env), node.from, "início do 'para'");
    const to = this.expectNumber(this.eval(node.to, env), node.to, "fim do 'para'");
    const step = node.step ? this.expectNumber(this.eval(node.step, env), node.step, 'passo') : (from <= to ? 1 : -1);
    if (step === 0) throw runtimeError('O passo do laço não pode ser zero', node.step);
    for (let v = from; step > 0 ? v <= to : v >= to; v += step) {
      this.tick(node);
      const scope = new Env(env);
      scope.vars.set(node.name, v);
      if (this.loopBody(node.body, scope)) break;
    }
    return null;
  }

  forEach(node, env) {
    const it = this.eval(node.iterable, env);
    let entries;
    if (Array.isArray(it)) entries = it.map((v, k) => [v, k]);
    else if (typeof it === 'string') entries = [...it].map((v, k) => [v, k]);
    else if (it instanceof Map) entries = [...it.entries()].map(([k, v]) => [k, v]);
    else throw runtimeError(`Não dá para percorrer ${typeOf(it)} com 'para ... em'`, node.iterable).withHint('Use uma lista, um texto ou um dicionário');
    for (const [value, second] of entries) {
      this.tick(node);
      const scope = new Env(env);
      scope.vars.set(node.name, value);
      if (node.index) scope.vars.set(node.index, second);
      if (this.loopBody(node.body, scope)) break;
    }
    return null;
  }

  // ---------- Expressões ----------
  eval(node, env) {
    switch (node.type) {
      case 'Literal': return node.value;
      case 'Template': return node.parts.map((p) => format(this.eval(p, env))).join('');
      case 'Identifier': return this.lookup(node, env);
      case 'List': return node.items.map((it) => this.eval(it, env));
      case 'Dict': return new Map(node.entries.map(([k, v]) => [k, this.eval(v, env)]));
      case 'Function': return new JabutiFunction(node.name, node.params, node.body, env);
      case 'Unary': return this.unary(node, env);
      case 'Logical': {
        const l = this.eval(node.left, env);
        if (node.op === 'e') return isTruthy(l) ? this.eval(node.right, env) : l;
        return isTruthy(l) ? l : this.eval(node.right, env);
      }
      case 'Binary': return this.binary(node.op, this.eval(node.left, env), this.eval(node.right, env), node);
      case 'Assign': return this.assign(node, env);
      case 'Index': return this.index(this.eval(node.object, env), this.eval(node.index, env), node);
      case 'Member': return this.member(this.eval(node.object, env), node);
      case 'Call': return this.call(node, env);
      default: throw runtimeError(`Expressão desconhecida: ${node.type}`, node);
    }
  }

  lookup(node, env) {
    const scope = env.find(node.name);
    if (scope) return scope.vars.get(node.name);
    const err = runtimeError(`'${node.name}' não foi definida`, node);
    const similar = suggest(node.name, env.names());
    if (similar) err.withHint(`Você quis dizer '${similar}'?`);
    else err.withHint(`Declare antes de usar: var ${node.name} = ...`);
    throw err;
  }

  unary(node, env) {
    const v = this.eval(node.arg, env);
    if (node.op === 'nao') return !isTruthy(v);
    return -this.expectNumber(v, node, "o operador '-'");
  }

  binary(op, a, b, node) {
    switch (op) {
      case '+':
        if (typeof a === 'number' && typeof b === 'number') return a + b;
        if (typeof a === 'string' || typeof b === 'string') return format(a) + format(b);
        if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
        throw this.typeError('somar', a, b, node);
      case '-': case '*': case '/': case '%': case '**': {
        if (op === '*' && typeof a === 'string' && typeof b === 'number') return a.repeat(Math.max(0, Math.floor(b)));
        if (op === '*' && Array.isArray(a) && typeof b === 'number') return Array.from({ length: Math.max(0, Math.floor(b)) }, () => a).flat();
        if (typeof a !== 'number' || typeof b !== 'number') {
          throw this.typeError({ '-': 'subtrair', '*': 'multiplicar', '/': 'dividir', '%': 'calcular o resto de', '**': 'elevar' }[op], a, b, node);
        }
        if ((op === '/' || op === '%') && b === 0) throw runtimeError('Divisão por zero', node).withHint('Confira se o divisor pode ser 0 antes de dividir');
        if (op === '-') return a - b;
        if (op === '*') return a * b;
        if (op === '/') return a / b;
        if (op === '%') return ((a % b) + b) % b;
        return a ** b;
      }
      case '==': return equals(a, b);
      case '!=': return !equals(a, b);
      case '<': case '<=': case '>': case '>=': {
        const ok = (typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string');
        if (!ok) throw this.typeError('comparar', a, b, node);
        if (op === '<') return a < b;
        if (op === '<=') return a <= b;
        if (op === '>') return a > b;
        return a >= b;
      }
    }
    throw runtimeError(`Operador desconhecido ${op}`, node);
  }

  typeError(verb, a, b, node) {
    const err = runtimeError(`Não dá para ${verb} ${typeOf(a)} com ${typeOf(b)}`, node);
    if ((typeof a === 'string') !== (typeof b === 'string')) err.withHint('Use numero(x) para converter texto em número');
    return err;
  }

  expectNumber(v, node, what) {
    if (typeof v !== 'number') throw runtimeError(`Esperava um número para ${what}, mas recebi ${typeOf(v)}`, node);
    return v;
  }

  assign(node, env) {
    const { target, op } = node;
    const compute = (current) => {
      const value = this.eval(node.value, env);
      return op === '=' ? value : this.binary(op.slice(0, -1), current, value, node);
    };

    if (target.type === 'Identifier') {
      const scope = env.find(target.name);
      if (!scope) {
        const err = runtimeError(`'${target.name}' não foi declarada`, target);
        const similar = suggest(target.name, env.names());
        throw err.withHint(similar ? `Você quis dizer '${similar}'?` : `Declare primeiro: var ${target.name} = ...`);
      }
      if (scope.consts.has(target.name)) throw runtimeError(`'${target.name}' é uma constante e não pode mudar`, target).withHint('Use var em vez de const se o valor precisa mudar');
      if (scope === this.globals && target.name in this.builtins && scope.vars.get(target.name) === this.builtins[target.name]) {
        throw runtimeError(`'${target.name}' é uma função da linguagem e não pode ser substituída`, target);
      }
      const v = compute(scope.vars.get(target.name));
      scope.vars.set(target.name, v);
      return v;
    }

    const obj = this.eval(target.object, env);
    if (target.type === 'Index') {
      const key = this.eval(target.index, env);
      if (Array.isArray(obj)) {
        const i = this.listIndex(obj, key, target);
        return (obj[i] = compute(obj[i]));
      }
      if (obj instanceof Map) {
        const k = format(key);
        const v = compute(obj.get(k) ?? null);
        obj.set(k, v);
        return v;
      }
      throw runtimeError(`Não dá para alterar itens de ${typeOf(obj)}`, target);
    }
    // Member
    if (!(obj instanceof Map)) throw runtimeError(`Só dicionários têm campos, mas recebi ${typeOf(obj)}`, target);
    const v = compute(obj.get(target.prop) ?? null);
    obj.set(target.prop, v);
    return v;
  }

  listIndex(list, key, node) {
    if (typeof key !== 'number' || !Number.isInteger(key)) throw runtimeError(`Índice de lista precisa ser um número inteiro, mas recebi ${typeOf(key)}`, node);
    const i = key < 0 ? list.length + key : key;
    if (i < 0 || i >= list.length) {
      throw runtimeError(`Índice ${key} fora da lista (tamanho ${list.length})`, node)
        .withHint(list.length ? `Os índices válidos vão de 0 a ${list.length - 1} (ou de -1 a -${list.length})` : 'A lista está vazia');
    }
    return i;
  }

  index(obj, key, node) {
    if (Array.isArray(obj)) return obj[this.listIndex(obj, key, node)];
    if (typeof obj === 'string') return [...obj][this.listIndex([...obj], key, node)];
    if (obj instanceof Map) return obj.get(format(key)) ?? null;
    throw runtimeError(`Não dá para usar [ ] em ${typeOf(obj)}`, node);
  }

  member(obj, node) {
    if (obj instanceof Map) return obj.get(node.prop) ?? null;
    if (node.prop === 'tamanho' && (Array.isArray(obj) || typeof obj === 'string')) return [...obj].length;
    throw runtimeError(`${typeOf(obj)} não tem o campo '${node.prop}'`, node)
      .withHint(this.builtins[node.prop] ? `Para chamar a função, use ${node.prop}(...)` : null);
  }

  call(node, env) {
    let fn, args = [];
    const { callee } = node;
    // Sintaxe de método: lista.adicione(4) vira adicione(lista, 4)
    if (callee.type === 'Member') {
      const obj = this.eval(callee.object, env);
      const own = obj instanceof Map ? obj.get(callee.prop) : undefined;
      if (own !== undefined && own !== null) fn = own;
      else if (this.builtins[callee.prop]) { fn = this.builtins[callee.prop]; args.push(obj); }
      else fn = this.member(obj, callee);
    } else {
      fn = this.eval(callee, env);
    }
    for (const a of node.args) args.push(this.eval(a, env));
    return this.callFunction(fn, args, node, callee);
  }

  callFunction(fn, args, node, callee) {
    if (typeof fn === 'function') {
      try {
        return fn(...args) ?? null;
      } catch (err) {
        if (err instanceof JabutiError && err.line == null) { err.line = node?.line ?? null; err.col = node?.col ?? null; }
        throw err;
      }
    }
    if (!(fn instanceof JabutiFunction)) {
      const name = callee?.type === 'Identifier' ? `'${callee.name}'` : 'isso';
      throw runtimeError(`Não dá para chamar ${name}: é ${typeOf(fn)}, não uma função`, node);
    }
    if (args.length > fn.params.length) {
      throw runtimeError(`A função ${fn.name ?? 'anônima'} recebe ${fn.params.length} argumento(s), mas recebeu ${args.length}`, node);
    }
    if (++this.depth > this.maxDepth) {
      throw runtimeError(`Recursão profunda demais (mais de ${this.maxDepth} chamadas)`, node)
        .withHint('Confira se a sua função recursiva tem um caso base que para a recursão');
    }
    const scope = new Env(fn.closure);
    fn.params.forEach((p, k) => scope.vars.set(p, k < args.length ? args[k] : null));
    try {
      this.execBlock(fn.body.body, scope);
      return null;
    } catch (sig) {
      if (sig instanceof ReturnSignal) return sig.value;
      if (sig === BREAK || sig === CONTINUE) throw runtimeError("'pare'/'continue' fora de um laço", node);
      throw sig;
    } finally {
      this.depth--;
    }
  }
}

/** Atalho: roda um programa e devolve tudo que foi escrito. */
export function run(source, options = {}) {
  const output = [];
  const interp = new Interpreter({ print: (s) => output.push(s), ...options });
  interp.run(source);
  return output;
}
