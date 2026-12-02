// Parser descendente recursivo + Pratt (precedência de operadores). Gera a AST.
import { tokenize, keywordSuggestion } from './lexer.js';
import { syntaxError } from './errors.js';

// Precedência dos operadores binários (maior = mais forte)
const BINARY = {
  ou: 2, e: 3,
  '==': 5, '!=': 5,
  '<': 6, '<=': 6, '>': 6, '>=': 6,
  '+': 7, '-': 7,
  '*': 8, '/': 8, '%': 8,
  '**': 10,
};
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '**=']);
const UNARY_PREC = 9;

const describe = (t) => {
  if (t.type === 'eof') return 'o fim do código';
  if (t.type === 'string' || t.type === 'template') return 'um texto';
  if (t.type === 'number') return `o número ${t.raw ?? t.value}`;
  return `'${t.raw ?? t.value}'`;
};

export function parse(source) {
  const tokens = tokenize(source);
  let i = 0;

  const peek = (o = 0) => tokens[Math.min(i + o, tokens.length - 1)];
  const at = (value, type) => {
    const t = peek();
    return t.value === value && (type ? t.type === type : t.type === 'punct' || t.type === 'keyword');
  };
  const next = () => tokens[i++];
  const pos = (t) => ({ line: t.line, col: t.col });

  function expect(value, context) {
    if (at(value)) return next();
    const t = peek();
    const err = syntaxError(`Esperava '${value}'${context ? ` ${context}` : ''}, mas encontrei ${describe(t)}`, pos(t));
    if (value === '{' && t.type === 'punct' && t.value === ':') err.withHint('Em Jabuti, blocos usam chaves: se x > 1 { ... }');
    if (value === ')' && t.type !== 'eof') err.withHint('Faltou fechar um parêntese ou uma vírgula entre os argumentos?');
    if (value === '}' && t.type === 'eof') err.withHint('Algum bloco { ficou sem a chave de fechamento }');
    throw err;
  }

  function expectIdent(what) {
    const t = peek();
    if (t.type === 'ident') return next();
    const err = syntaxError(`Esperava ${what}, mas encontrei ${describe(t)}`, pos(t));
    if (t.type === 'keyword') err.withHint(`'${t.value}' é uma palavra reservada da linguagem e não pode ser usada como nome`);
    throw err;
  }

  // ---------- Declarações ----------
  function program() {
    const body = [];
    while (peek().type !== 'eof') body.push(statement());
    return { type: 'Program', body };
  }

  function block() {
    const open = expect('{', 'para abrir o bloco');
    const body = [];
    while (!at('}')) {
      if (peek().type === 'eof') {
        throw syntaxError('Bloco aberto e nunca fechado', pos(open)).withHint('Adicione } no fim do bloco que começa aqui');
      }
      body.push(statement());
    }
    next();
    return { type: 'Block', body, ...pos(open) };
  }

  function statement() {
    const t = peek();
    let node;
    if (t.type === 'keyword') {
      switch (t.value) {
        case 'var': case 'const': node = varDecl(); break;
        case 'funcao':
          if (peek(1).type === 'ident') { node = funcDecl(); break; }
          node = exprStatement(); break;
        case 'retorne': node = returnStmt(); break;
        case 'se': node = ifStmt(); break;
        case 'enquanto': node = whileStmt(); break;
        case 'para': node = forStmt(); break;
        case 'pare': next(); node = { type: 'Break', ...pos(t) }; break;
        case 'continue': next(); node = { type: 'Continue', ...pos(t) }; break;
        case 'senao':
          throw syntaxError("'senao' sem um 'se' antes", pos(t)).withHint("O 'senao' precisa vir logo depois do bloco } de um 'se'");
        default: node = exprStatement();
      }
    } else {
      node = exprStatement();
    }
    while (at(';')) next();
    return node;
  }

  function varDecl() {
    const kw = next();
    const name = expectIdent('o nome da variável');
    let init = null;
    if (at('=')) { next(); init = expression(); }
    else if (kw.value === 'const') throw syntaxError(`A constante '${name.value}' precisa de um valor`, pos(name)).withHint(`const ${name.value} = ...`);
    return { type: 'VarDecl', name: name.value, constant: kw.value === 'const', init, ...pos(kw) };
  }

  function params() {
    expect('(', 'antes dos parâmetros');
    const list = [];
    while (!at(')')) {
      const p = expectIdent('o nome de um parâmetro');
      if (list.includes(p.value)) throw syntaxError(`Parâmetro '${p.value}' repetido`, pos(p));
      list.push(p.value);
      if (!at(')')) expect(',', 'entre os parâmetros');
    }
    next();
    return list;
  }

  function funcDecl() {
    const kw = next();
    const name = next();
    return { type: 'FuncDecl', name: name.value, params: params(), body: block(), ...pos(kw) };
  }

  function returnStmt() {
    const kw = next();
    const t = peek();
    const bare = at('}') || at(';') || t.type === 'eof' || t.nl;
    return { type: 'Return', value: bare ? null : expression(), ...pos(kw) };
  }

  function condition() {
    const test = expression();
    if (test.type === 'Assign' && test.op === '=') {
      throw syntaxError('Atribuição (=) usada como condição', test).withHint('Para comparar valores, use ==');
    }
    return test;
  }

  function ifStmt() {
    const kw = next();
    const test = condition();
    const then = block();
    let otherwise = null;
    if (at('senao')) {
      next();
      otherwise = at('se') ? { type: 'Block', body: [ifStmt()], ...pos(peek()) } : block();
    }
    return { type: 'If', test, then, otherwise, ...pos(kw) };
  }

  function whileStmt() {
    const kw = next();
    return { type: 'While', test: condition(), body: block(), ...pos(kw) };
  }

  function forStmt() {
    const kw = next();
    const name = expectIdent('o nome da variável do laço');
    if (at('de')) {
      next();
      const from = expression();
      expect('ate', "no laço 'para ... de ... ate ...'");
      const to = expression();
      let step = null;
      if (at('passo')) { next(); step = expression(); }
      return { type: 'ForRange', name: name.value, from, to, step, body: block(), ...pos(kw) };
    }
    let index = null;
    if (at(',')) { next(); index = expectIdent('o nome da segunda variável').value; }
    if (!at('em')) {
      throw syntaxError(`Esperava 'de' ou 'em' depois de 'para ${name.value}'`, pos(peek()))
        .withHint(`Use "para ${name.value} de 1 ate 10 { ... }" ou "para ${name.value} em lista { ... }"`);
    }
    next();
    return { type: 'ForEach', name: name.value, index, iterable: expression(), body: block(), ...pos(kw) };
  }

  function exprStatement() {
    const t = peek();
    const expr = expression();
    // Ex.: "enquato x < 3 {" -> identificador seguido de algo que não faz sentido
    if (expr.type === 'Identifier' && !peek().nl && peek().type !== 'eof' && !at('}') && !at(';')) {
      const err = syntaxError(`Não entendi o que vem depois de '${expr.name}'`, pos(peek()));
      const kw = keywordSuggestion(expr.name);
      if (kw) err.withHint(`Você quis dizer '${kw}'?`);
      throw err;
    }
    return { type: 'ExprStmt', expr, ...pos(t) };
  }

  // ---------- Expressões (Pratt) ----------
  function expression() {
    return assignment();
  }

  function assignment() {
    const left = binary(0);
    if (peek().type === 'punct' && ASSIGN.has(peek().value)) {
      const op = next();
      if (!['Identifier', 'Index', 'Member'].includes(left.type)) {
        throw syntaxError('Só é possível atribuir a variáveis, itens de lista ou campos', pos(op))
          .withHint(op.value === '=' ? 'Para comparar, use ==' : null);
      }
      const value = assignment();
      return { type: 'Assign', op: op.value, target: left, value, ...pos(op) };
    }
    return left;
  }

  function binary(minPrec) {
    let left = unary();
    while (true) {
      const t = peek();
      const prec = (t.type === 'punct' || t.type === 'keyword') ? BINARY[t.value] : undefined;
      if (prec === undefined || prec <= minPrec) break;
      next();
      // ** é associativo à direita
      const right = t.value === '**' ? binary(prec - 1) : binary(prec);
      const type = t.value === 'e' || t.value === 'ou' ? 'Logical' : 'Binary';
      left = { type, op: t.value, left, right, ...pos(t) };
    }
    return left;
  }

  function unary() {
    const t = peek();
    if (at('-') || at('nao') || at('!')) {
      next();
      const op = t.value === '!' ? 'nao' : t.value;
      return { type: 'Unary', op, arg: binary(op === 'nao' ? 4 : UNARY_PREC), ...pos(t) };
    }
    return postfix(primary());
  }

  function postfix(expr) {
    while (true) {
      const t = peek();
      if (t.nl && (at('(') || at('['))) break; // nova linha começa nova instrução
      if (at('(')) {
        next();
        const args = [];
        while (!at(')')) {
          args.push(expression());
          if (!at(')')) expect(',', 'entre os argumentos');
        }
        next();
        expr = { type: 'Call', callee: expr, args, ...pos(t) };
      } else if (at('[')) {
        next();
        const index = expression();
        expect(']', 'para fechar o índice');
        expr = { type: 'Index', object: expr, index, ...pos(t) };
      } else if (at('.')) {
        next();
        const prop = peek();
        if (prop.type !== 'ident' && prop.type !== 'keyword') throw syntaxError('Esperava o nome de um campo depois do ponto', pos(prop));
        next();
        expr = { type: 'Member', object: expr, prop: prop.value, ...pos(prop) };
      } else break;
    }
    return expr;
  }

  function isArrowAhead() {
    // ( a, b ) =>   — procura o ) correspondente e verifica se vem =>
    let depth = 0;
    for (let k = i; k < tokens.length; k++) {
      const t = tokens[k];
      if (t.type !== 'punct') { if (depth === 0) return false; continue; }
      if (t.value === '(') depth++;
      else if (t.value === ')' && --depth === 0) return tokens[k + 1]?.value === '=>' && tokens[k + 1]?.type === 'punct';
    }
    return false;
  }

  function arrowBody() {
    if (at('{')) return block();
    const t = peek();
    const value = expression();
    return { type: 'Block', body: [{ type: 'Return', value, ...pos(t) }], ...pos(t) };
  }

  function primary() {
    const t = peek();
    switch (t.type) {
      case 'number': next(); return { type: 'Literal', value: t.value, ...pos(t) };
      case 'string': next(); return { type: 'Literal', value: t.value, ...pos(t) };
      case 'template': next(); return template(t);
      case 'ident':
        next();
        if (at('=>')) { next(); return { type: 'Function', name: null, params: [t.value], body: arrowBody(), ...pos(t) }; }
        return { type: 'Identifier', name: t.value, ...pos(t) };
      case 'keyword':
        if (t.value === 'verdadeiro' || t.value === 'falso') { next(); return { type: 'Literal', value: t.value === 'verdadeiro', ...pos(t) }; }
        if (t.value === 'nulo') { next(); return { type: 'Literal', value: null, ...pos(t) }; }
        if (t.value === 'funcao') {
          next();
          const name = peek().type === 'ident' ? next().value : null;
          return { type: 'Function', name, params: params(), body: block(), ...pos(t) };
        }
        break;
      case 'punct':
        if (t.value === '(') {
          if (isArrowAhead()) {
            const ps = params();
            expect('=>');
            return { type: 'Function', name: null, params: ps, body: arrowBody(), ...pos(t) };
          }
          next();
          const e = expression();
          expect(')', 'para fechar o parêntese');
          return e;
        }
        if (t.value === '[') return listLiteral();
        if (t.value === '{') return dictLiteral();
        break;
    }
    const err = syntaxError(`Não esperava ${describe(t)} aqui`, pos(t));
    if (t.type === 'eof') err.withHint('O código terminou no meio de uma expressão. Faltou completar algo?');
    if (t.value === '=') err.withHint('Para comparar valores, use ==');
    if (t.value === 'senao') err.withHint("O 'senao' precisa vir logo depois do bloco } de um 'se'");
    throw err;
  }

  function template(t) {
    const parts = t.value.map((p) => {
      if (typeof p === 'string') return { type: 'Literal', value: p, ...pos(t) };
      // Faz o parse da expressão interpolada, corrigindo as posições de erro
      try {
        const sub = parse(p.expr);
        if (sub.body.length !== 1 || sub.body[0].type !== 'ExprStmt') throw syntaxError('Só expressões podem ir dentro de {}', { line: 1, col: 1 });
        return sub.body[0].expr;
      } catch (err) {
        if (err.line != null) { err.col = (err.line === 1 ? p.col + err.col - 1 : err.col); err.line = p.line + err.line - 1; }
        throw err;
      }
    });
    return { type: 'Template', parts, ...pos(t) };
  }

  function listLiteral() {
    const open = next();
    const items = [];
    while (!at(']')) {
      if (peek().type === 'eof') throw syntaxError('Lista aberta e nunca fechada', pos(open)).withHint('Adicione ] no fim da lista');
      items.push(expression());
      if (!at(']')) expect(',', 'entre os itens da lista');
    }
    next();
    return { type: 'List', items, ...pos(open) };
  }

  function dictLiteral() {
    const open = next();
    const entries = [];
    while (!at('}')) {
      const k = peek();
      let key;
      if (k.type === 'ident' || k.type === 'string' || k.type === 'keyword') key = String(next().value);
      else if (k.type === 'number') key = String(next().value);
      else throw syntaxError(`Esperava o nome de um campo, mas encontrei ${describe(k)}`, pos(k));
      // Atalho: { nome } equivale a { nome: nome }
      if (at(',') || at('}')) {
        entries.push([key, { type: 'Identifier', name: key, ...pos(k) }]);
      } else {
        expect(':', `depois do campo '${key}'`);
        entries.push([key, expression()]);
      }
      if (!at('}')) expect(',', 'entre os campos');
    }
    next();
    return { type: 'Dict', entries, ...pos(open) };
  }

  return program();
}
