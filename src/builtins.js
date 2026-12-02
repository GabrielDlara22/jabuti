// Biblioteca padrão do Jabuti: funções nativas + tartaruga gráfica.
import { runtimeError } from './errors.js';
import { format, typeOf, equals } from './values.js';

function check(name, value, expected, position = 1) {
  const t = typeOf(value);
  if (!expected.split('|').includes(t)) {
    throw runtimeError(`${name}() esperava ${expected.replace('|', ' ou ')} no argumento ${position}, mas recebeu ${t}`, null);
  }
  return value;
}

export const DOCS = {
  escreva: 'escreva(valor, ...) — mostra valores na saída',
  tamanho: 'tamanho(lista|texto|dicionário) — quantidade de itens',
  tipo: 'tipo(valor) — nome do tipo do valor',
  texto: 'texto(valor) — converte para texto',
  numero: 'numero(texto) — converte texto em número',
  adicione: 'adicione(lista, item) — adiciona no fim e devolve a lista',
  remova: 'remova(lista, indice?) — remove e devolve o item (padrão: o último)',
  insira: 'insira(lista, indice, item) — insere em uma posição',
  contem: 'contem(lista|texto|dicionário, valor) — verdadeiro se contém',
  indice: 'indice(lista|texto, valor) — posição do valor ou -1',
  intervalo: 'intervalo(inicio, fim, passo?) — lista de números (fim exclusivo)',
  mapeie: 'mapeie(lista, f) — nova lista aplicando f em cada item',
  filtre: 'filtre(lista, f) — itens em que f devolve verdadeiro',
  reduza: 'reduza(lista, f, inicial) — acumula os itens com f(acc, item)',
  ordene: 'ordene(lista, f?) — nova lista ordenada (f opcional define a chave)',
  inverta: 'inverta(lista|texto) — ordem invertida',
  junte: 'junte(lista, separador?) — junta os itens em um texto',
  divida: 'divida(texto, separador?) — quebra o texto em uma lista',
  fatie: 'fatie(lista|texto, inicio, fim?) — pedaço (fim exclusivo)',
  maiusculo: 'maiusculo(texto)', minusculo: 'minusculo(texto)', apare: 'apare(texto) — remove espaços das pontas',
  substitua: 'substitua(texto, de, para) — troca todas as ocorrências',
  chaves: 'chaves(dicionário)', valores: 'valores(dicionário)',
  soma: 'soma(lista)', minimo: 'minimo(lista | a, b, ...)', maximo: 'maximo(lista | a, b, ...)',
  abs: 'abs(n)', raiz: 'raiz(n)', piso: 'piso(n)', teto: 'teto(n)', arredonde: 'arredonde(n, casas?)',
  seno: 'seno(graus)', cosseno: 'cosseno(graus)', aleatorio: 'aleatorio(min, max) — inteiro aleatório (inclusivo)',
  escolha: 'escolha(lista) — item aleatório', tempo: 'tempo() — milissegundos desde 1970',
  frente: 'frente(passos) — 🐢 anda para frente desenhando', tras: 'tras(passos) — 🐢 anda para trás',
  direita: 'direita(graus) — 🐢 gira à direita', esquerda: 'esquerda(graus) — 🐢 gira à esquerda',
  levante: 'levante() — 🐢 para de desenhar', abaixe: 'abaixe() — 🐢 volta a desenhar',
  cor: 'cor(nome|#hex) — 🐢 cor da linha', espessura: 'espessura(n) — 🐢 grossura da linha',
  va: 'va(x, y) — 🐢 vai até a posição', circulo: 'circulo(raio) — 🐢 desenha um círculo',
  fundo: 'fundo(cor) — 🐢 cor do fundo da tela', limpe: 'limpe() — 🐢 apaga o desenho',
  posicao: 'posicao() — 🐢 { x, y, direcao }', arcoiris: 'arcoiris(i) — cor do arco-íris para o número i',
};

export function createBuiltins({ print, turtle, random = Math.random, call }) {
  const t = { x: 0, y: 0, angle: 90, down: true, color: '#7ee787', width: 2 };
  const rad = (g) => (g * Math.PI) / 180;

  const move = (dist) => {
    const nx = t.x + dist * Math.cos(rad(t.angle));
    const ny = t.y + dist * Math.sin(rad(t.angle));
    if (t.down) turtle({ op: 'line', x1: t.x, y1: t.y, x2: nx, y2: ny, color: t.color, width: t.width });
    t.x = nx; t.y = ny;
    turtle({ op: 'turtle', x: t.x, y: t.y, angle: t.angle });
  };

  const listArgs = (name, args) => {
    const list = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    if (!list.length) throw runtimeError(`${name}() precisa de pelo menos um valor`, null);
    list.forEach((v, i) => check(name, v, 'número', i + 1));
    return list;
  };

  const fns = {
    escreva: (...args) => { print(args.map((a) => format(a)).join(' ')); },
    tamanho: (v) => {
      if (Array.isArray(v) || typeof v === 'string') return [...v].length;
      if (v instanceof Map) return v.size;
      throw runtimeError(`tamanho() não funciona com ${typeOf(v)}`, null);
    },
    tipo: (v) => typeOf(v),
    texto: (v) => format(v),
    numero: (v) => {
      if (typeof v === 'number') return v;
      const n = Number(String(v).trim().replace(',', '.'));
      if (v === null || String(v).trim() === '' || Number.isNaN(n)) throw runtimeError(`Não consegui converter ${format(v, true)} em número`, null);
      return n;
    },

    // Listas
    adicione: (l, item) => { check('adicione', l, 'lista'); l.push(item); return l; },
    remova: (l, i = -1) => {
      check('remova', l, 'lista');
      if (!l.length) throw runtimeError('remova() em uma lista vazia', null);
      const k = i < 0 ? l.length + i : i;
      if (k < 0 || k >= l.length) throw runtimeError(`Índice ${i} fora da lista (tamanho ${l.length})`, null);
      return l.splice(k, 1)[0];
    },
    insira: (l, i, item) => { check('insira', l, 'lista'); l.splice(i, 0, item); return l; },
    contem: (c, v) => {
      if (Array.isArray(c)) return c.some((x) => equals(x, v));
      if (typeof c === 'string') return c.includes(format(v));
      if (c instanceof Map) return c.has(format(v));
      throw runtimeError(`contem() não funciona com ${typeOf(c)}`, null);
    },
    indice: (c, v) => {
      if (Array.isArray(c)) return c.findIndex((x) => equals(x, v));
      check('indice', c, 'texto');
      return c.indexOf(format(v));
    },
    intervalo: (a, b, passo) => {
      if (b === undefined) { b = a; a = 0; }
      check('intervalo', a, 'número', 1); check('intervalo', b, 'número', 2);
      const s = passo ?? (a <= b ? 1 : -1);
      if (s === 0) throw runtimeError('intervalo() com passo zero', null);
      const out = [];
      for (let v = a; s > 0 ? v < b : v > b; v += s) { out.push(v); if (out.length > 1e6) throw runtimeError('intervalo() grande demais', null); }
      return out;
    },
    mapeie: (l, f) => { check('mapeie', l, 'lista'); check('mapeie', f, 'função', 2); return l.map((x, i) => call(f, [x, i])); },
    filtre: (l, f) => { check('filtre', l, 'lista'); check('filtre', f, 'função', 2); return l.filter((x, i) => isTruthyLocal(call(f, [x, i]))); },
    reduza: (l, f, inicial = null) => {
      check('reduza', l, 'lista'); check('reduza', f, 'função', 2);
      return l.reduce((acc, x) => call(f, [acc, x]), inicial);
    },
    ordene: (l, f) => {
      check('ordene', l, 'lista');
      const key = f ? (x) => call(f, [x]) : (x) => x;
      return l.map((x) => [key(x), x]).sort(([a], [b]) => {
        if (typeof a === 'number' && typeof b === 'number') return a - b;
        return format(a).localeCompare(format(b), 'pt-BR');
      }).map(([, x]) => x);
    },
    inverta: (v) => (typeof v === 'string' ? [...v].reverse().join('') : [...check('inverta', v, 'lista')].reverse()),
    junte: (l, sep = '') => check('junte', l, 'lista').map((x) => format(x)).join(sep),
    divida: (s, sep) => {
      check('divida', s, 'texto');
      return sep === undefined ? s.trim().split(/\s+/).filter(Boolean) : s.split(sep);
    },
    fatie: (v, a, b) => {
      if (typeof v === 'string') return [...v].slice(a, b ?? undefined).join('');
      return check('fatie', v, 'lista').slice(a, b ?? undefined);
    },
    soma: (l) => check('soma', l, 'lista').reduce((s, x) => s + check('soma', x, 'número'), 0),
    minimo: (...a) => Math.min(...listArgs('minimo', a)),
    maximo: (...a) => Math.max(...listArgs('maximo', a)),

    // Textos
    maiusculo: (s) => check('maiusculo', s, 'texto').toLocaleUpperCase('pt-BR'),
    minusculo: (s) => check('minusculo', s, 'texto').toLocaleLowerCase('pt-BR'),
    apare: (s) => check('apare', s, 'texto').trim(),
    substitua: (s, de, para) => check('substitua', s, 'texto').split(format(de)).join(format(para)),

    // Dicionários
    chaves: (d) => [...check('chaves', d, 'dicionário').keys()],
    valores: (d) => [...check('valores', d, 'dicionário').values()],

    // Matemática
    abs: (n) => Math.abs(check('abs', n, 'número')),
    raiz: (n) => {
      if (check('raiz', n, 'número') < 0) throw runtimeError('raiz() de número negativo', null);
      return Math.sqrt(n);
    },
    piso: (n) => Math.floor(check('piso', n, 'número')),
    teto: (n) => Math.ceil(check('teto', n, 'número')),
    arredonde: (n, casas = 0) => { const f = 10 ** casas; return Math.round(check('arredonde', n, 'número') * f) / f; },
    seno: (g) => Math.sin(rad(check('seno', g, 'número'))),
    cosseno: (g) => Math.cos(rad(check('cosseno', g, 'número'))),
    aleatorio: (min = 0, max = 1) => {
      check('aleatorio', min, 'número', 1); check('aleatorio', max, 'número', 2);
      return Math.floor(random() * (Math.floor(max) - Math.ceil(min) + 1)) + Math.ceil(min);
    },
    escolha: (l) => {
      check('escolha', l, 'lista');
      if (!l.length) throw runtimeError('escolha() em uma lista vazia', null);
      return l[Math.floor(random() * l.length)];
    },
    tempo: () => Date.now(),

    // 🐢 Tartaruga gráfica
    frente: (d) => move(check('frente', d, 'número')),
    tras: (d) => move(-check('tras', d, 'número')),
    direita: (g) => { t.angle -= check('direita', g, 'número'); turtle({ op: 'turtle', x: t.x, y: t.y, angle: t.angle }); },
    esquerda: (g) => { t.angle += check('esquerda', g, 'número'); turtle({ op: 'turtle', x: t.x, y: t.y, angle: t.angle }); },
    levante: () => { t.down = false; },
    abaixe: () => { t.down = true; },
    cor: (c) => { t.color = check('cor', c, 'texto'); },
    espessura: (n) => { t.width = Math.max(0.5, check('espessura', n, 'número')); },
    va: (x, y) => {
      check('va', x, 'número', 1); check('va', y, 'número', 2);
      if (t.down) turtle({ op: 'line', x1: t.x, y1: t.y, x2: x, y2: y, color: t.color, width: t.width });
      t.x = x; t.y = y;
      turtle({ op: 'turtle', x, y, angle: t.angle });
    },
    circulo: (r) => {
      check('circulo', r, 'número');
      const steps = Math.max(12, Math.min(120, Math.round(Math.abs(r) / 2)));
      const side = (2 * Math.PI * Math.abs(r)) / steps;
      for (let k = 0; k < steps; k++) { move(side); t.angle += 360 / steps; }
    },
    fundo: (c) => { turtle({ op: 'background', color: check('fundo', c, 'texto') }); },
    limpe: () => { Object.assign(t, { x: 0, y: 0, angle: 90 }); turtle({ op: 'clear' }); },
    posicao: () => new Map([['x', round2(t.x)], ['y', round2(t.y)], ['direcao', ((t.angle % 360) + 360) % 360]]),
    arcoiris: (i) => `hsl(${((check('arcoiris', i, 'número') * 12) % 360 + 360) % 360}, 90%, 62%)`,
  };

  for (const [name, f] of Object.entries(fns)) f.jabutiName = name;
  return fns;
}

const round2 = (n) => Math.round(n * 100) / 100;
const isTruthyLocal = (v) => !(v === null || v === undefined || v === false || v === 0 || v === '');
