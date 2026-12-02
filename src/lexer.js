// Analisador léxico: transforma o código-fonte em uma lista de tokens.
import { syntaxError, suggest } from './errors.js';

export const KEYWORDS = new Set([
  'var', 'const', 'funcao', 'retorne', 'se', 'senao', 'enquanto', 'para', 'em', 'de', 'ate', 'passo',
  'pare', 'continue', 'verdadeiro', 'falso', 'nulo', 'e', 'ou', 'nao',
]);

// Aceita também as versões acentuadas, que são o jeito natural de escrever
const ALIASES = { 'função': 'funcao', 'senão': 'senao', 'até': 'ate', 'não': 'nao' };

const PUNCT = [
  '**=', '**', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '=>',
  '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '{', '}', '[', ']', ',', '.', ':', ';', '!',
];

const isDigit = (c) => c >= '0' && c <= '9';
const isIdentStart = (c) => /[\p{L}_]/u.test(c);
const isIdentPart = (c) => /[\p{L}\p{N}_]/u.test(c);

export function tokenize(source) {
  const tokens = [];
  let i = 0, line = 1, col = 1, newlineBefore = false;

  const peek = (o = 0) => source[i + o];
  const advance = () => {
    const c = source[i++];
    if (c === '\n') { line++; col = 1; } else col++;
    return c;
  };
  const push = (type, value, pos, raw) => {
    tokens.push({ type, value, line: pos.line, col: pos.col, nl: newlineBefore, raw });
    newlineBefore = false;
  };

  while (i < source.length) {
    const c = peek();
    const pos = { line, col };

    if (c === '\n') { advance(); newlineBefore = true; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { advance(); continue; }
    if (c === '#') { while (i < source.length && peek() !== '\n') advance(); continue; }

    if (isDigit(c)) {
      let s = '';
      while (isDigit(peek()) || peek() === '_') { const d = advance(); if (d !== '_') s += d; }
      if (peek() === '.' && isDigit(peek(1))) {
        s += advance();
        while (isDigit(peek())) s += advance();
      }
      push('number', Number(s), pos, s);
      continue;
    }

    if (c === '"' || c === "'") {
      // Textos aceitam interpolação: "Olá, {nome}!"  (use \{ para um { literal)
      const quote = advance();
      const parts = [];
      let s = '';
      const unclosed = () => syntaxError('Texto sem aspas de fechamento', pos).withHint(`Feche o texto com ${quote}`);
      while (peek() !== quote) {
        if (i >= source.length || peek() === '\n') throw unclosed();
        let ch = advance();
        if (ch === '\\') {
          const esc = advance();
          ch = { n: '\n', t: '\t', '\\': '\\', '"': '"', "'": "'", '{': '{', '}': '}' }[esc];
          if (ch === undefined) throw syntaxError(`Sequência de escape desconhecida: \\${esc}`, { line, col: col - 2 });
        } else if (ch === '{') {
          const exprPos = { line, col };
          let depth = 1, expr = '';
          while (true) {
            if (i >= source.length || peek() === '\n') throw unclosed();
            const e = advance();
            if (e === '{') depth++;
            if (e === '}' && --depth === 0) break;
            expr += e;
          }
          if (!expr.trim()) throw syntaxError('Interpolação vazia: {}', exprPos).withHint('Coloque uma expressão dentro das chaves, ex.: {nome}');
          if (s) parts.push(s);
          s = '';
          parts.push({ expr, line: exprPos.line, col: exprPos.col });
          continue;
        }
        s += ch;
      }
      advance();
      if (s || !parts.length) parts.push(s);
      if (parts.length === 1 && typeof parts[0] === 'string') push('string', parts[0], pos);
      else push('template', parts, pos);
      continue;
    }

    if (isIdentStart(c)) {
      let s = '';
      while (i < source.length && isIdentPart(peek())) s += advance();
      const word = ALIASES[s] ?? s;
      push(KEYWORDS.has(word) ? 'keyword' : 'ident', word, pos, s);
      continue;
    }

    const op = PUNCT.find((p) => source.startsWith(p, i));
    if (op) {
      for (let k = 0; k < op.length; k++) advance();
      push('punct', op, pos);
      continue;
    }

    const err = syntaxError(`Caractere inesperado '${c}'`, pos);
    if (c === '&') err.withHint("Para 'e' lógico, escreva a palavra e");
    if (c === '|') err.withHint("Para 'ou' lógico, escreva a palavra ou");
    throw err;
  }

  tokens.push({ type: 'eof', value: null, line, col, nl: true });
  return tokens;
}

export function keywordSuggestion(word) {
  return suggest(word, [...KEYWORDS]);
}
