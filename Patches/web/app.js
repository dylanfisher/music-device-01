// The page: shows the device that runs on the server, and sends it every press, turn and touch.
import * as model from './model.js';
import { Synth } from './synth.js';

const $ = i => document.getElementById(i), put = (id, s) => { const e = $(id); if (e && e.textContent !== s) e.textContent = s; };
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
let patches = [], problems = [], state = null, shown = '', fonts = 0, three = false, latest = {}, oops = '';

/* ---------- connection ---------- */
let ws = null, up = false;
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }, act = c => send({ do: c });
function connect() {
  ws = new WebSocket(`ws://${location.host}/ws`); ws.binaryType = 'arraybuffer';
  ws.onopen = () => { up = true; alerts(); if (mic) send({ input: { rate: ac.sampleRate } }); };
  ws.onclose = () => { up = false; alerts(); synth?.sync([]); setTimeout(connect, 1000); };
  ws.onmessage = e => { const m = JSON.parse(e.data); ON[m.k]?.(m); };
}
const ON = {
  hello(m) { patches = m.patches; problems = m.problems; live.clear(); for (const v of m.voices) live.set(v.id, v); store.clear(); for (const b of m.buffers) keepBuffer(b); strips.clear(); for (const s of m.strips) strips.set(s.patch, s); shown = ''; state = null; offset = null; list(); sessions(m.sessions); hardware(m.hardware); alerts(); if (synth) fill(); },
  patches(m) { patches = m.list; problems = m.problems; shown = ''; list(); alerts(); if (state) details(); },
  pads(m) { latest.pads = m; }, screen(m) { latest.ops = m.ops; }, state(m) { state = m.s; latest.state = true; details(); },
  sound: play, hardware: m => hardware(m.on), sessions(m) { sessions(m.list, m.did.saved || m.did.loaded); },
  error(m) { oops = m.message; alerts(); setTimeout(() => { oops = ''; alerts(); }, 6000); },
  shot(m) { let png = null; try { paint(); png = model.photo(m.view, m.width); } catch {} if (png) send({ shot: m.id, png }); },
};
function alerts() {
  const l = []; if (!up) l.push('The Visor is not running. Start it with "npm start" in the Patches folder. This page reconnects by itself.'); if (oops) l.push(oops);
  for (const p of problems) l.push(`${p.file} was not loaded: ${p.message}`);
  for (const f of state?.faults || []) l.push(`Mistake in ${f.patch}, ${f.hook}: ${f.message}${f.where ? ` (${f.where})` : ''}`);
  const s = l.join('\n'), a = $('alert'); if (a.dataset.s !== s) { a.dataset.s = s; a.replaceChildren(...l.map(t => make('p', { textContent: t }))); }
}

/* ---------- sound ---------- */
let ac = null, synth = null, hear = false, offset = null;
const strips = new Map(), live = new Map(), store = new Map(), LATE = 0.045; // events play this long after they happen, which hides uneven delivery
function keepBuffer(b) { b.channels = b.channels.map(s => { const u = Uint8Array.from(atob(s), c => c.charCodeAt(0)), i = new Int16Array(u.buffer); return Float32Array.from(i, v => v / 32767); }); store.set(b.name, b); }
function play({ now, list }) {
  if (synth) { const o = ac.currentTime - now; offset = offset === null || Math.abs(o - offset) > 0.3 ? o : Math.min(offset + 0.0002, o); }
  for (const e of list) {
    if (e.k === 'buffer') keepBuffer(e); if (e.k === 'on') live.set(e.id, { ...e }); if (e.k === 'set' && live.has(e.id)) Object.assign(live.get(e.id), e.ch); if (e.k === 'off') live.delete(e.id);
    if (e.k === 'patch') strips.set(e.patch, { patch: e.patch, volume: e.volume, fx: { ...e.fx } }); if (e.k === 'fx') Object.assign(strips.get(e.patch).fx, e.ch);
    if (synth && (hear || !['tone', 'noise', 'sample'].includes(e.k))) synth.handle(e, (e.t ?? now) + offset + LATE);
  }
}
function fill() { for (const b of store.values()) synth.handle({ ...b, k: 'buffer' }); for (const s of strips.values()) synth.handle({ ...s, k: 'patch' }); synth.sync([...live.values()]); synth.sound(hear); }
$('sound').onclick = async () => {
  try { if (!ac) ac = new AudioContext(); if (!synth) { synth = new Synth(ac); fill(); } } catch { put('sound', 'No sound here'); return; }
  hear = !hear; if (hear) await ac.resume(); offset = null; synth.sound(hear); $('sound').setAttribute('aria-pressed', hear); put('sound', hear ? 'Sound is on' : 'Sound is off');
};

/* ---------- MIDI and audio input ---------- */
let midi = null, mic = null;
$('midi').onclick = async () => {
  if (midi) { for (const i of midi.inputs.values()) i.onmidimessage = null; midi = null; return toggle('midi', false, 'Connect MIDI'); }
  try { midi = await navigator.requestMIDIAccess(); } catch { return ON.error({ message: 'This browser did not allow MIDI' }); }
  const hook = () => { let n = 0; for (const i of midi?.inputs.values() || []) { n++; i.onmidimessage = heard; } if (midi) toggle('midi', true, n ? `MIDI: ${n} connected` : 'MIDI: nothing plugged in'); }; midi.onstatechange = hook; hook();
};
function heard({ data: [s, a, b = 0] }) { const channel = (s & 15) + 1, k = s >> 4; if (k === 9 && b) act({ midi: { type: 'on', note: a, velocity: b, channel } }); else if (k === 8 || k === 9) act({ midi: { type: 'off', note: a, velocity: 0, channel } }); else if (k === 11) act({ midi: { type: 'cc', cc: a, value: b, channel } }); }
const WORKLET = `registerProcessor('take',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(4096);this.n=0}process([i]){const l=i[0],r=i[1]||l;if(l)for(let k=0;k<l.length;k++){this.b[this.n++]=l[k];this.b[this.n++]=r[k];if(this.n===4096){this.port.postMessage(this.b.slice());this.n=0}}return true}})`;
$('input').onclick = async () => {
  if (mic) { mic.stream.getTracks().forEach(t => t.stop()); mic.src.disconnect(); mic.node.port.onmessage = null; mic = null; send({ input: { rate: 0 } }); return toggle('input', false, 'Use audio input'); }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } } }); if (!ac) ac = new AudioContext(); await ac.resume();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })); await ac.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    const src = ac.createMediaStreamSource(stream), node = new AudioWorkletNode(ac, 'take', { numberOfOutputs: 0 }); src.connect(node); mic = { stream, src, node }; send({ input: { rate: ac.sampleRate } }); node.port.onmessage = e => { if (ws.readyState === 1) ws.send(e.data.buffer); }; toggle('input', true, 'Audio input is on');
  } catch (e) { ON.error({ message: `The audio input could not start: ${e.message}` }); }
};
function toggle(id, on, label) { $(id).setAttribute('aria-pressed', on); if (label) put(id, label); }

/* ---------- words and sliders ---------- */
const COLOR = { traditional: '#ffd27a', 'in between': '#ffa070', experimental: '#ff7f93' }, cap = s => s[0].toUpperCase() + s.slice(1);
function list() {
  $('tabs').replaceChildren(...Object.keys(COLOR).filter(g => patches.some(p => p.group === g)).map(g => { const d = make('div', {}, make('span', { textContent: cap(g) }), make('div', {}, ...patches.filter(p => p.group === g).map(p => { const b = make('button', { textContent: p.tab }); b.dataset.id = p.id; return b; }))); d.style.setProperty('--c', COLOR[g]); return d; }));
  $('cmp').replaceChildren(...patches.map(p => { const cell = (l, ...k) => { const t = make('td', {}, make('span', {}, ...k)); t.dataset.l = l; return t; }, two = (a, b) => (a ? [make('b', { textContent: a }), b ? ', ' + b : ''] : ['']); return make('tr', {}, make('th', { scope: 'row', textContent: p.tab }), cell('Where it sits', cap(p.group)), cell('Best for', p.best || ''), cell('To learn', ...two(p.learn, p.learnWhy)), cell('To build', ...two(p.cost, p.costWhy))); }));
}
function details() {
  const s = state, p = patches.find(q => q.id === s.patch); if (!p) return;
  if (shown !== s.patch) {
    shown = s.patch; for (const b of $('tabs').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.id === s.patch);
    put('where', `Patch ${patches.indexOf(p) + 1} of ${patches.length}: ${p.group}`); put('name', p.title); put('what', p.what);
    for (const [id, a, b] of [['snd', 'How it sounds. ', p.sound], ['fun', 'Why it is fun. ', p.fun]]) $(id).replaceChildren(...(b ? [make('b', { textContent: a }), b] : []));
    $('key').replaceChildren(...(p.legend || []).map(([c, t]) => { const i = make('i'); i.style.background = c; return make('li', {}, i, make('span', { textContent: t })); }));
    $('strips').replaceChildren(...s.knobs.map((k, j) => { const l = make('label', { id: 'n' + j, htmlFor: 'k' + j }), b = make('button', { id: 'u' + j }); b.hidden = k.push === null; return make('div', {}, l, make('output', { id: 'o' + j }), make('input', { id: 'k' + j, type: 'range', min: 0, max: 1000 }), make('p', { id: 'h' + j }), b); }));
    $('asg').replaceChildren(...s.buttons.map((b, j) => make('div', {}, make('button', { id: 'b' + j }), make('p', { id: 'd' + j }), make('label', { htmlFor: 'a' + j }, `Button ${j + 1} does`, make('select', { id: 'a' + j }, ...s.jobs.map(q => make('option', { value: q.id, textContent: q.label })))))));
  }
  s.knobs.forEach((k, i) => { put('n' + i, k.name); put('o' + i, k.shows); put('h' + i, k.help); put('u' + i, 'Push: ' + k.push); const r = $('k' + i); if (r !== document.activeElement || !sliding) r.value = Math.round(k.value * 1000); });
  s.buttons.forEach((b, i) => { put('b' + i, b.label); put('d' + i, `${b.second ? 'With Shift: ' : ''}${b.help}.`); $('b' + i).classList.toggle('lit', !!b.light); const a = $('a' + i); if (a !== document.activeElement) a.value = b.assigned; });
  const kept = s.kept.includes(s.patch); toggle('keep', kept, kept ? 'Kept on' : 'Keep on'); for (const b of $('tabs').querySelectorAll('button')) { const k = s.kept.includes(b.dataset.id); b.classList.toggle('kept', k); b.title = k ? 'Kept on: plays behind the others' : ''; }
  put('play', s.playing ? 'Pause' : 'Play'); put('bpm', String(Math.round(s.bpm))); if ($('tempo') !== document.activeElement) $('tempo').value = s.bpm; alerts();
}
let sliding = false; addEventListener('pointerdown', e => (sliding = e.target.type === 'range')); addEventListener('pointerup', () => (sliding = false));
const hardware = on => toggle('hw', on);
function sessions(names, note) { $('slist').replaceChildren(...(names.length ? names.map(n => make('option', { textContent: n })) : [make('option', { textContent: 'None yet', value: '' })])); if (note) $('slist').value = note; }
$('tabs').onclick = e => { const id = e.target.closest('button')?.dataset.id; if (id) act({ patch: id }); };
$('strips').oninput = e => act({ knob: +e.target.id.slice(1) + 1, to: e.target.value / 1000 });
$('strips').onclick = e => { const b = e.target.closest('button'); if (b) act({ push: +b.id.slice(1) + 1 }); };
$('asg').onclick = e => { const b = e.target.closest('button'); if (b) act({ button: +b.id.slice(1) + 1 }); };
$('asg').onchange = e => { act({ assign: +e.target.id.slice(1) + 1, job: e.target.value }); e.target.blur(); };
$('play').onclick = () => act({ play: !state?.playing }); $('again').onclick = () => act({ job: 'fresh' }); $('tempo').oninput = e => { put('bpm', e.target.value); act({ bpm: +e.target.value }); };
$('keep').onclick = () => act({ job: 'keep' });
$('hw').onclick = () => send({ hardware: $('hw').getAttribute('aria-pressed') !== 'true' });
$('ssave').onclick = () => { send({ session: { action: 'save', name: $('sname').value } }); }; $('sload').onclick = () => { if ($('slist').value) send({ session: { action: 'load', name: $('slist').value } }); };
$('views').replaceChildren(...Object.entries(model.VIEWS).map(([v, [n]]) => { const b = make('button', { textContent: n }); b.onclick = () => model.view(v); return b; }));
$('fr').onclick = e => { const f = e.target.dataset?.f; if (!f || !three) return; model.showFrame(f); for (const b of $('fr').children) b.setAttribute('aria-pressed', b.dataset.f === f); };

/* ---------- fingers on the model ---------- */
function hands(el) {
  const drags = new Map(), one = p => [p[0] + 1, p[1] + 1], hot = u => u.pad || u.knob != null || u.btn != null || u.screen, spot = s => [clamp(s[0], 0, 1), clamp(s[1], 0, 1)];
  // fingers on a control play it, fingers anywhere else still scroll the page
  el.addEventListener('touchstart', e => { if ([...e.changedTouches].some(t => hot(model.pick(t)))) e.preventDefault(); }, { passive: false });
  el.onpointerdown = e => {
    if (e.button) return; const u = model.pick(e), g = { x: e.clientX, y: e.clientY, go: 0, ...u }; if (u.screen && u.screen[1] > 1) { g.knob = u.under; g.screen = null; }
    try { el.setPointerCapture(e.pointerId); } catch {} drags.set(e.pointerId, g);
    if (g.pad) act({ press: [one(g.pad)] }); if (g.btn != null) act({ button: g.btn + 1 }); if (g.screen) act({ touchDown: spot(g.screen) });
  };
  el.onpointermove = e => {
    const g = drags.get(e.pointerId); if (!g) { if (e.pointerType === 'mouse') { const u = model.pick(e); el.style.cursor = u.knob != null ? 'ew-resize' : hot(u) ? 'pointer' : 'grab'; } return; }
    const dx = e.clientX - g.x, dy = e.clientY - g.y; g.x = e.clientX; g.y = e.clientY; g.go += Math.abs(dx) + Math.abs(dy);
    if (g.knob != null) { if (g.go > 5) act({ knob: g.knob + 1, by: (dx - dy) / (state?.shift ? 1100 : 220) }); }
    else if (g.pad) { const u = model.pick(e); if (u.pad && (u.pad[0] !== g.pad[0] || u.pad[1] !== g.pad[1])) { act({ move: [one(g.pad), one(u.pad)] }); g.pad = u.pad; } }
    else if (g.screen) { const u = model.pick(e); if (u.screen) act({ touchMove: spot(u.screen) }); }
    else if (g.btn == null) model.orbit(dx, dy);
  };
  el.onpointerup = el.onpointercancel = e => { const g = drags.get(e.pointerId); if (!g) return; drags.delete(e.pointerId); if (g.pad) act({ release: [one(g.pad)] }); if (g.screen) act({ touchUp: true }); if (g.knob != null && g.go <= 5 && e.type === 'pointerup' && state?.knobs[g.knob].push) act({ push: g.knob + 1 }); };
  let x = 8, y = 4, down = false; const lift = () => { if (down) { down = false; act({ release: [one([x, y])] }); } };
  el.onkeydown = e => {
    const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (m) { e.preventDefault(); const a = [x, y]; x = (x + m[0] + 16) % 16; y = (y + m[1] + 8) % 8; if (down) act({ move: [one(a), one([x, y])] }); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat && !down) { down = true; act({ press: [one([x, y])] }); } }
  };
  el.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') lift(); }; el.onblur = lift; cursor = () => model.showRing(x, y, document.activeElement === el && el.matches(':focus-visible'));
}
let cursor = () => {};

/* ---------- drawing ---------- */
function paint() { if (latest.pads) model.showPads(latest.pads.p, latest.pads.held); if (latest.ops) model.showScreen(latest.ops); if (latest.state && state) model.showState(state, fonts); latest = {}; cursor(); }
function draw() { paint(); model.render(); requestAnimationFrame(draw); }
try { const el = model.start($('stage')); $('wait').remove(); hands(el); three = true; requestAnimationFrame(draw); } catch (e) { console.error(e); put('wait', "This browser can't show the 3D view. You can still use the knobs and buttons below."); }
const F = '"Barlow Semi Condensed"'; Promise.all([500, 600, 700].map(w => document.fonts.load(`${w} 20px ${F}`))).then(() => { fonts = 1; latest.state = true; });
connect();
