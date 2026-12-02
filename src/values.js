// Representação e utilitários dos valores da linguagem.

export class JabutiFunction {
  constructor(name, params, body, closure) {
    this.name = name;
    this.params = params;
    this.body = body;
    this.closure = closure;
  }
}

export function typeOf(v) {
  if (v === null || v === undefined) return 'nulo';
  if (typeof v === 'number') return 'número';
  if (typeof v === 'string') return 'texto';
  if (typeof v === 'boolean') return 'lógico';
  if (Array.isArray(v)) return 'lista';
  if (v instanceof Map) return 'dicionário';
  if (v instanceof JabutiFunction || typeof v === 'function') return 'função';
  return 'desconhecido';
}

export function isTruthy(v) {
  return !(v === null || v === undefined || v === false || v === 0 || v === '');
}

export function equals(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equals(x, b[i]));
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [k, v] of a) if (!b.has(k) || !equals(v, b.get(k))) return false;
    return true;
  }
  return false;
}

function formatNumber(n) {
  if (Number.isNaN(n)) return 'NaN';
  if (!Number.isFinite(n)) return n > 0 ? 'infinito' : '-infinito';
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(10)));
}

/** Converte qualquer valor em texto. Dentro de listas, textos aparecem entre aspas. */
export function format(v, nested = false, seen = new Set()) {
  if (v === null || v === undefined) return 'nulo';
  if (typeof v === 'boolean') return v ? 'verdadeiro' : 'falso';
  if (typeof v === 'number') return formatNumber(v);
  if (typeof v === 'string') return nested ? JSON.stringify(v) : v;
  if (seen.has(v)) return '[...]';
  if (Array.isArray(v)) {
    seen.add(v);
    const s = `[${v.map((x) => format(x, true, seen)).join(', ')}]`;
    seen.delete(v);
    return s;
  }
  if (v instanceof Map) {
    if (!v.size) return '{}';
    seen.add(v);
    const s = `{ ${[...v].map(([k, x]) => `${/^[\p{L}_][\p{L}\p{N}_]*$/u.test(k) ? k : JSON.stringify(k)}: ${format(x, true, seen)}`).join(', ')} }`;
    seen.delete(v);
    return s;
  }
  if (v instanceof JabutiFunction) return `<funcao ${v.name ?? 'anônima'}>`;
  if (typeof v === 'function') return `<funcao nativa ${v.jabutiName ?? ''}>`.replace(' >', '>');
  return String(v);
}

/** Converte valores Jabuti em JSON simples (usado pelo playground). */
export function toPlain(v) {
  if (Array.isArray(v)) return v.map(toPlain);
  if (v instanceof Map) return Object.fromEntries([...v].map(([k, x]) => [k, toPlain(x)]));
  if (v instanceof JabutiFunction || typeof v === 'function') return format(v);
  return v;
}
