// Realce de sintaxe para o editor (tolerante a código incompleto).
import { KEYWORDS } from '../lexer.js';
import { DOCS } from '../builtins.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const KW = new Set([...KEYWORDS, 'função', 'senão', 'até', 'não']);
const LITERALS = new Set(['verdadeiro', 'falso', 'nulo']);

const RULES = [
  ['comment', /#[^\n]*/y],
  ['string', /"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/y],
  ['number', /\d[\d_]*(?:\.\d+)?/y],
  ['word', /[\p{L}_][\p{L}\p{N}_]*/uy],
  ['op', /=>|\*\*|[=!<>]=|[-+*/%<>=!]/y],
  ['punct', /[()[\]{},.:;]/y],
  ['space', /\s+/y],
  ['other', /./uy],
];

function stringHtml(s) {
  // Destaca as interpolações {expr} dentro dos textos
  return esc(s).replace(/(\\\{)|\{([^}\n]*)\}?/g, (m, escaped, inner) =>
    escaped ? m : `<span class="t-interp">{${inner}${m.endsWith('}') ? '}' : ''}</span>`);
}

export function highlight(code) {
  let html = '', i = 0;
  while (i < code.length) {
    for (const [type, re] of RULES) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (!m) continue;
      const text = m[0];
      if (type === 'word') {
        const next = code.slice(i + text.length).match(/^\s*\(/);
        if (KW.has(text)) html += `<span class="${LITERALS.has(text) ? 't-lit' : 't-kw'}">${text}</span>`;
        else if (DOCS[text] && next) html += `<span class="t-builtin">${text}</span>`;
        else if (next) html += `<span class="t-fn">${text}</span>`;
        else html += esc(text);
      } else if (type === 'string') html += `<span class="t-str">${stringHtml(text)}</span>`;
      else if (type === 'space' || type === 'other') html += esc(text);
      else html += `<span class="t-${type}">${esc(text)}</span>`;
      i += text.length;
      break;
    }
  }
  return `${html}\n`;
}
