// Erros da linguagem com posição no código e mensagem amigável em português.

export class JabutiError extends Error {
  constructor(message, pos, kind = 'Erro') {
    super(message);
    this.name = 'JabutiError';
    this.kind = kind; // 'Erro de sintaxe' | 'Erro de execução'
    this.line = pos?.line ?? null;
    this.col = pos?.col ?? null;
    this.hint = null;
  }

  withHint(hint) {
    this.hint = hint;
    return this;
  }

  /** Formata no estilo dos compiladores modernos, com a linha e um ^ apontando o erro. */
  format(source) {
    let out = `${this.kind}: ${this.message}`;
    if (this.line != null && source != null) {
      const text = source.split('\n')[this.line - 1] ?? '';
      const gutter = String(this.line).length;
      out += `\n ${' '.repeat(gutter)} ┌─ linha ${this.line}, coluna ${this.col}`;
      out += `\n ${this.line} │ ${text}`;
      out += `\n ${' '.repeat(gutter)} │ ${' '.repeat(Math.max(0, this.col - 1))}^`;
    }
    if (this.hint) out += `\n💡 ${this.hint}`;
    return out;
  }
}

export const syntaxError = (msg, pos) => new JabutiError(msg, pos, 'Erro de sintaxe');
export const runtimeError = (msg, pos) => new JabutiError(msg, pos, 'Erro de execução');

/** Distância de edição (Levenshtein), usada para sugerir nomes parecidos. */
export function distance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length];
}

export function suggest(name, candidates) {
  let best = null, bestD = Infinity;
  for (const c of candidates) {
    const d = distance(name.toLowerCase(), c.toLowerCase());
    if (d < bestD) { best = c; bestD = d; }
  }
  const limit = name.length <= 3 ? 1 : 2;
  return bestD <= limit ? best : null;
}
