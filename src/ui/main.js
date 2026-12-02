import { highlight } from './highlight.js';
import { DOCS } from '../builtins.js';

const $ = (s) => document.querySelector(s);
const STORAGE_KEY = 'jabuti:codigo';

const code = $('#code');
const hl = $('#highlight');
const gutter = $('#gutter');
const consoleEl = $('#console');
const statusEl = $('#status');

// ---------- Editor ----------
let errorLine = null;

function refresh() {
  hl.innerHTML = highlight(code.value);
  const lines = code.value.split('\n').length;
  gutter.innerHTML = Array.from({ length: lines }, (_, i) => `<div${i + 1 === errorLine ? ' class="err"' : ''}>${i + 1}</div>`).join('');
  try { localStorage.setItem(STORAGE_KEY, code.value); } catch { /* sem storage */ }
}

function updateCursor() {
  const before = code.value.slice(0, code.selectionStart).split('\n');
  $('#cursor').textContent = `Ln ${before.length}, Col ${before.at(-1).length + 1}`;
}

function setCode(text) {
  code.value = text;
  errorLine = null;
  refresh();
  updateCursor();
}

function insert(text, selectOffset = text.length) {
  const { selectionStart: s, selectionEnd: e } = code;
  code.setRangeText(text, s, e, 'end');
  code.selectionStart = code.selectionEnd = s + selectOffset;
  refresh();
}

const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"' };

code.addEventListener('input', () => { errorLine = null; refresh(); updateCursor(); });
code.addEventListener('click', updateCursor);
code.addEventListener('keyup', updateCursor);
code.addEventListener('keydown', (e) => {
  const { selectionStart: s, selectionEnd: end, value } = code;
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runCode(); return; }
  if (e.key === 'Tab') { e.preventDefault(); insert('  '); return; }
  if (e.key === 'Enter') {
    // Mantém a indentação e indenta depois de {
    e.preventDefault();
    const lineStart = value.lastIndexOf('\n', s - 1) + 1;
    const indent = value.slice(lineStart, s).match(/^\s*/)[0];
    const prev = value[s - 1], next = value[s];
    if (prev === '{' && next === '}') insert(`\n${indent}  \n${indent}`, indent.length + 3);
    else insert(`\n${indent}${prev === '{' ? '  ' : ''}`);
    return;
  }
  if (PAIRS[e.key] && s === end) {
    if (e.key === '"' && value[s] === '"') { e.preventDefault(); code.selectionStart = code.selectionEnd = s + 1; return; }
    e.preventDefault();
    insert(e.key + PAIRS[e.key], 1);
    return;
  }
  if ([')', ']', '}'].includes(e.key) && value[s] === e.key && s === end) {
    e.preventDefault();
    code.selectionStart = code.selectionEnd = s + 1;
    return;
  }
  if (e.key === 'Backspace' && s === end && PAIRS[value[s - 1]] === value[s]) {
    e.preventDefault();
    code.setRangeText('', s - 1, s + 1, 'end');
    refresh();
  }
});

// ---------- Console ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function clearConsole() { consoleEl.innerHTML = ''; }
function log(text, cls) {
  const span = document.createElement('span');
  if (cls) span.className = cls;
  span.textContent = `${text}\n`;
  consoleEl.append(span);
}
function logError(message) {
  const html = esc(message).split('\n').map((l) => (l.startsWith('💡') ? `<span class="hint">${l}</span>` : l)).join('\n');
  const span = document.createElement('span');
  span.className = 'err';
  span.innerHTML = `${html}\n`;
  consoleEl.append(span);
}
$('#clear-console').addEventListener('click', clearConsole);

// ---------- Tela da tartaruga ----------
const canvas = $('#canvas');
const sprite = $('#sprite');
const ctx = canvas.getContext('2d');
const sctx = sprite.getContext('2d');
const SIZE = 600;
const DPR = Math.min(2, window.devicePixelRatio || 1);
for (const c of [canvas, sprite]) { c.width = SIZE * DPR; c.height = SIZE * DPR; }
ctx.scale(DPR, DPR);
sctx.scale(DPR, DPR);
ctx.lineCap = 'round';

let background = '#0b1020';
let queue = [];
let qi = 0;
let drawn = 0;
let turtlePos = { x: 0, y: 0, angle: 90 };
let animating = false;

const sx = (x) => SIZE / 2 + x;
const sy = (y) => SIZE / 2 - y;

function resetCanvas(bg = '#0b1020') {
  background = bg;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

function drawTurtle(visible = true) {
  sctx.clearRect(0, 0, SIZE, SIZE);
  if (!visible) return;
  const { x, y, angle } = turtlePos;
  sctx.save();
  sctx.translate(sx(x), sy(y));
  sctx.rotate((-angle * Math.PI) / 180);
  sctx.fillStyle = '#7ee787';
  sctx.strokeStyle = '#0d3b24';
  sctx.lineWidth = 1.5;
  // cabeça, patas e casco
  for (const [px, py, r] of [[11, 0, 3.5], [4, 7, 2.5], [4, -7, 2.5], [-6, 7, 2.5], [-6, -7, 2.5]]) {
    sctx.beginPath(); sctx.arc(px, py, r, 0, Math.PI * 2); sctx.fill(); sctx.stroke();
  }
  sctx.fillStyle = '#ffd23f';
  sctx.beginPath(); sctx.ellipse(0, 0, 9, 7, 0, 0, Math.PI * 2); sctx.fill(); sctx.stroke();
  sctx.restore();
}

function apply(cmd) {
  switch (cmd.op) {
    case 'line':
      ctx.strokeStyle = cmd.color;
      ctx.lineWidth = cmd.width;
      ctx.beginPath();
      ctx.moveTo(sx(cmd.x1), sy(cmd.y1));
      ctx.lineTo(sx(cmd.x2), sy(cmd.y2));
      ctx.stroke();
      drawn++;
      break;
    case 'turtle': turtlePos = cmd; break;
    case 'background': resetCanvas(cmd.color); break;
    case 'clear': resetCanvas(background); turtlePos = { x: 0, y: 0, angle: 90 }; break;
  }
}

function animate() {
  const speed = Number($('#speed').value);
  const limit = speed === 0 ? Infinity : speed;
  let lines = 0;
  while (qi < queue.length && lines < limit) {
    if (queue[qi].op === 'line') lines++;
    apply(queue[qi++]);
  }
  drawTurtle();
  $('#draw-info').textContent = drawn ? `${drawn.toLocaleString('pt-BR')} linhas` : '';
  if (qi < queue.length) requestAnimationFrame(animate);
  else { animating = false; queue = []; qi = 0; }
}

function enqueue(cmds) {
  if (!cmds.length) return;
  for (const c of cmds) queue.push(c);
  if (!animating) { animating = true; requestAnimationFrame(animate); }
}

$('#save-png').addEventListener('click', () => {
  const out = document.createElement('canvas');
  out.width = canvas.width; out.height = canvas.height;
  const o = out.getContext('2d');
  o.drawImage(canvas, 0, 0);
  o.drawImage(sprite, 0, 0);
  const a = document.createElement('a');
  a.href = out.toDataURL('image/png');
  a.download = 'jabuti-desenho.png';
  a.click();
});

// ---------- Execução (Web Worker) ----------
let worker = null;
let usedTurtle = false;

function setRunning(running) {
  $('#run').hidden = running;
  $('#stop').hidden = !running;
}

function setStatus(text, cls = '') {
  statusEl.textContent = text;
  statusEl.className = `status ${cls}`;
}

function runCode() {
  worker?.terminate();
  clearConsole();
  errorLine = null;
  refresh();
  queue = []; qi = 0; drawn = 0;
  $('#draw-info').textContent = '';
  turtlePos = { x: 0, y: 0, angle: 90 };
  resetCanvas('#0b1020');
  drawTurtle();
  usedTurtle = false;
  setRunning(true);
  setStatus('executando…', 'running');

  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.type === 'batch') {
      data.out.forEach((line) => log(line));
      if (data.draw.length) {
        if (!usedTurtle) { usedTurtle = true; showTab('canvas'); }
        enqueue(data.draw);
      }
      consoleEl.scrollTop = consoleEl.scrollHeight;
    } else if (data.type === 'ast') {
      renderAst(data.ast);
    } else if (data.type === 'done') {
      setRunning(false);
      setStatus(`✓ ${formatMs(data.ms)} · ${data.steps.toLocaleString('pt-BR')} passos`, 'ok');
      if (!consoleEl.textContent && !usedTurtle) log('(o programa não escreveu nada — use escreva(...))', 'placeholder');
      worker.terminate(); worker = null;
    } else if (data.type === 'error') {
      setRunning(false);
      setStatus('✗ erro', 'err');
      logError(data.message);
      consoleEl.scrollTop = consoleEl.scrollHeight;
      if (data.line) { errorLine = data.line; refresh(); scrollToLine(data.line); }
      worker.terminate(); worker = null;
    }
  };
  worker.onerror = (e) => {
    setRunning(false);
    setStatus('✗ erro', 'err');
    logError(`Não foi possível iniciar o interpretador: ${e.message ?? 'erro desconhecido'}`);
  };
  worker.postMessage({ code: code.value });
}

function stopCode() {
  worker?.terminate();
  worker = null;
  setRunning(false);
  setStatus('■ interrompido', 'err');
  log('■ Execução interrompida.', 'info');
}

const formatMs = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);

function scrollToLine(line) {
  const editor = $('#editor');
  const lh = parseFloat(getComputedStyle(code).lineHeight);
  editor.scrollTop = Math.max(0, (line - 4) * lh);
}

$('#run').addEventListener('click', runCode);
$('#stop').addEventListener('click', stopCode);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runCode(); }
  if (e.key === 'Escape' && worker) stopCode();
});

// ---------- Árvore sintática ----------
const SKIP = new Set(['type', 'line', 'col']);

function astNode(node, label) {
  if (node === null || typeof node !== 'object') {
    const cls = typeof node === 'string' ? 'str' : 'val';
    const shown = typeof node === 'string' ? JSON.stringify(node) : String(node);
    return `<div class="leaf"><span class="key">${label}: </span><span class="${cls}">${esc(shown)}</span></div>`;
  }
  if (Array.isArray(node)) {
    if (!node.length) return `<div class="leaf"><span class="key">${label}: </span><span class="val">[]</span></div>`;
    const kids = node.map((n, i) => astNode(n, `${label}[${i}]`)).join('');
    return `<details open><summary><span class="key">${label}</span> <span class="muted">(${node.length})</span></summary>${kids}</details>`;
  }
  const entries = Object.entries(node).filter(([k]) => !SKIP.has(k));
  const where = node.line ? ` <span class="muted">L${node.line}</span>` : '';
  const title = node.type ? `<span class="node">${node.type}</span>` : '';
  const inline = entries.filter(([, v]) => v === null || typeof v !== 'object');
  const nested = entries.filter(([, v]) => v !== null && typeof v === 'object');
  const summaryInline = inline.map(([k, v]) => ` <span class="key">${k}=</span><span class="${typeof v === 'string' ? 'str' : 'val'}">${esc(typeof v === 'string' ? JSON.stringify(v) : String(v))}</span>`).join('');
  const body = nested.map(([k, v]) => astNode(v, k)).join('');
  const prefix = label ? `<span class="key">${label}: </span>` : '';
  return `<details open><summary>${prefix}${title}${summaryInline}${where}</summary>${body}</details>`;
}

function renderAst(ast) {
  $('#ast').innerHTML = ast.body.length ? astNode(ast, '') : '<p class="muted">Programa vazio.</p>';
}

// ---------- Abas ----------
function showTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.tab-body').forEach((b) => { b.hidden = b.dataset.body !== name; });
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

// ---------- Referência ----------
const SYNTAX = `var nome = "Ana"          # variável
const PI = 3.14            # constante

se idade >= 18 { ... }
senao se idade > 12 { ... }
senao { ... }

enquanto x < 10 { x += 1 }
para i de 1 ate 10 { ... }        # inclusivo
para i de 10 ate 0 passo -2 { ... }
para item em lista { ... }
para item, i em lista { ... }     # com índice
pare / continue

funcao soma(a, b) { retorne a + b }
var dobro = x => x * 2           # lambda
var f = (a, b) => { retorne a * b }

"Olá, {nome}!"                   # interpolação
[1, 2, 3]   lista[0]  lista[-1]
{ nome: "Ana", idade: 20 }   d.nome   d["nome"]

lista.filtre(x => x > 2).soma()  # estilo método
e  ou  nao   ==  !=  <  <=  **  %`;

function renderDocs() {
  const groups = {
    '📦 Básico': ['escreva', 'tamanho', 'tipo', 'texto', 'numero'],
    '📋 Listas': ['adicione', 'remova', 'insira', 'contem', 'indice', 'intervalo', 'mapeie', 'filtre', 'reduza', 'ordene', 'inverta', 'junte', 'fatie', 'soma', 'minimo', 'maximo', 'escolha'],
    '🔤 Textos': ['divida', 'maiusculo', 'minusculo', 'apare', 'substitua'],
    '📖 Dicionários': ['chaves', 'valores'],
    '🧮 Matemática': ['abs', 'raiz', 'piso', 'teto', 'arredonde', 'seno', 'cosseno', 'aleatorio', 'tempo'],
    '🐢 Tartaruga': ['frente', 'tras', 'direita', 'esquerda', 'levante', 'abaixe', 'cor', 'espessura', 'va', 'circulo', 'fundo', 'limpe', 'posicao', 'arcoiris'],
  };
  let html = `<h3>✍️ Sintaxe</h3><pre>${highlight(SYNTAX)}</pre>`;
  for (const [title, names] of Object.entries(groups)) {
    html += `<h3>${title}</h3><table>${names.map((n) => {
      const [sig, desc = ''] = DOCS[n].split(' — ');
      return `<tr><td><code class="t-builtin">${esc(sig)}</code></td><td class="muted">${esc(desc)}</td></tr>`;
    }).join('')}</table>`;
  }
  $('#docs').innerHTML = html;
}

// ---------- Exemplos ----------
async function loadExamples() {
  try {
    const list = await (await fetch('exemplos/index.json')).json();
    const select = $('#examples');
    for (const ex of list) select.add(new Option(ex.titulo, ex.arquivo));
    select.addEventListener('change', async () => {
      if (!select.value) return;
      const text = await (await fetch(`exemplos/${select.value}`)).text();
      setCode(text);
      select.value = '';
      runCode();
    });
  } catch { /* exemplos indisponíveis */ }
}

// ---------- Compartilhar (código no próprio link) ----------
const encode = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

$('#share').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#codigo=${encode(code.value)}`;
  history.replaceState(null, '', url);
  try { await navigator.clipboard.writeText(url); toast('Link copiado! Quem abrir vê o seu código 🔗'); } catch { toast('Link atualizado na barra de endereço'); }
});

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ---------- Início ----------
async function init() {
  renderDocs();
  loadExamples();
  resetCanvas();
  drawTurtle();
  const hash = location.hash.match(/codigo=([\w-]+)/);
  let initial = null;
  if (hash) { try { initial = decode(hash[1]); } catch { /* link inválido */ } }
  if (initial === null) { try { initial = localStorage.getItem(STORAGE_KEY); } catch { /* sem storage */ } }
  if (!initial) {
    try { initial = await (await fetch('exemplos/arvore.jab')).text(); } catch { initial = 'escreva("Olá, mundo! 🐢")\n'; }
  }
  setCode(initial);
  log('🐢 Bem-vindo ao Jabuti! Aperte ▶ Executar ou Ctrl+Enter.', 'info');
  log('   Escolha um exemplo no menu 📂 ou veja a aba 📚 Referência.', 'info');
  code.focus();
}

init();
