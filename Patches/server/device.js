// The live Visor: runs the device, serves the 3D page and answers the MCP.
// npm start opens it in the browser. Everything stays on this computer.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, watch, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Device, describeNote, bytesTo64 } from '../core/device.js';
import { perform, padText } from '../core/commands.js';
import { shape } from '../core/validate.js';
import { files, loadFile, FOLDER } from './patches.js';
import { job } from './job.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), SESSIONS = process.env.VISOR_SESSIONS || join(ROOT, 'sessions'), PORT = +(process.env.VISOR_PORT || 4848), URL_ = `http://localhost:${PORT}/`;
const openPage = () => spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [URL_], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
const args = process.argv.slice(2);

/* ---------- the stereo input: the last ten seconds the page heard ---------- */
const input = {
  rate: 0, size: 0, at: 0, got: 0, ring: null, from: null,
  start(rate, who) { this.rate = rate; this.size = Math.floor(rate * 10); this.ring = [new Float32Array(this.size), new Float32Array(this.size)]; this.at = this.got = 0; this.from = who; },
  stop() { this.ring = this.from = null; },
  feed(b) { if (!this.ring) return; const f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.byteLength & ~7))); for (let i = 0; i < f.length; i += 2) { this.ring[0][this.at] = f[i]; this.ring[1][this.at] = f[i + 1]; this.at = (this.at + 1) % this.size; } this.got += f.length / 2; },
  take(sec) { if (!this.ring) return null; const n = Math.min(this.size, Math.floor(sec * this.rate)); if (this.got < n) return null; const s = (this.at - n + this.size) % this.size; return { rate: this.rate, channels: this.ring.map(r => Float32Array.from({ length: n }, (_, i) => r[(s + i) % this.size])) }; },
};

/* ---------- patches from disk ---------- */
const problems = new Map(), owner = new Map(); // file -> what is wrong with it, file -> patch id
const claim = (file, def) => { const other = [...owner].find(([f, id]) => id === def.id && f !== file); if (other) throw new Error(`id "${def.id}" is already used by ${other[0]}`); owner.set(file, def.id); };
const defs = [];
for (const f of files()) try { const def = await loadFile(f), bad = shape(def); if (bad.length) throw new Error(bad.join('; ')); claim(f, def); defs.push(def); } catch (e) { problems.set(f, e.message); console.error(`${f} was skipped: ${e.message}`); }
if (!defs.length) { console.error('No patch could be loaded.'); process.exit(1); }
defs.sort((a, b) => a.order - b.order);

let pending = [];
const d = new Device(defs, { onEvent: e => pending.push(e) }); d.input = input;

const info = () => d.slots.map(({ def: q }) => Object.fromEntries(['id', 'tab', 'title', 'group', 'color', 'what', 'sound', 'fun', 'best', 'learn', 'learnWhy', 'cost', 'costWhy', 'legend', 'recordable'].map(k => [k, q[k]])));
const timers = new Map(), versions = new Map();
/** An edited patch is tried out elsewhere first. The live one only changes if it passes. */
async function edited(file) {
  const v = (versions.get(file) || 0) + 1; versions.set(file, v);
  try {
    if (!existsSync(join(FOLDER, file))) { problems.delete(file); const id = owner.get(file); owner.delete(file); if (id && d.slots.some(s => s.id === id)) d.remove(id); }
    else {
      const r = await job({ task: 'check', file }); if (versions.get(file) !== v) return;
      if (!r.ok) throw new Error(r.errors.join('; '));
      const def = await loadFile(file), was = owner.get(file); claim(file, def); if (was && was !== def.id) { d.replace(def); d.remove(was); } else d.replace(def);
      problems.delete(file); console.log(`${file} updated`);
    }
  } catch (e) { if (versions.get(file) !== v) return; problems.set(file, e.message); console.error(`${file}: ${e.message}`); }
  toAll({ k: 'patches', list: info(), problems: listProblems() });
}
const listProblems = () => [...problems].map(([file, message]) => ({ file, message }));
watch(FOLDER, (_, file) => { if (!file?.endsWith('.js') || file.startsWith('_')) return; clearTimeout(timers.get(file)); timers.set(file, setTimeout(() => edited(file), 150)); });

/* ---------- saved sessions ---------- */
const slug = n => { const s = String(n || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (!s) throw new Error('Give the session a name with letters or numbers'); return s; };
const sessionFile = n => join(SESSIONS, n + '.json');
const store = (n, data = JSON.stringify(d.save())) => { mkdirSync(SESSIONS, { recursive: true }); writeFileSync(sessionFile(n) + '.tmp', data); renameSync(sessionFile(n) + '.tmp', sessionFile(n)); };
const sessions = () => (existsSync(SESSIONS) ? readdirSync(SESSIONS).filter(f => f.endsWith('.json') && f !== '_last.json').map(f => f.slice(0, -5)).sort() : []);
let lastSaved = ''; const keep = () => { try { const now = JSON.stringify(d.save()); if (now !== lastSaved) { store('_last', now); lastSaved = now; } } catch (e) { console.error('Could not save:', e.message); } };
if (existsSync(sessionFile('_last')) && !args.includes('--fresh')) try { d.load(JSON.parse(readFileSync(sessionFile('_last')))); } catch (e) { console.error('The last session could not be restored:', e.message); }
setInterval(keep, 5000);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { keep(); process.exit(0); });

/* ---------- what clients can ask for ---------- */
let hardware = false;
const summary = () => { const s = d.state(); return { ...s, held: s.held.map(([x, y]) => [x + 1, y + 1]), page: URL_, pagesOpen: [...clients].length, realHardwareMode: hardware, stereoInput: !!input.ring, patchFileProblems: listProblems() }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
let shotId = 0; const shots = new Map();
const told = l => l.map(e => (d.slots.filter(s => s.on).length > 1 ? { patch: e.patch, ...describeNote(e) } : describeNote(e))); // with several patches on, says whose note it was
const TOOLS = {
  status: summary,
  patches: () => ({ current: d.cur.id, kept: d.kept(), patches: info().map(p => ({ id: p.id, title: p.title, group: p.group, what: p.what })), problems: listProblems() }),
  async do({ commands = [] }) {
    const from = d.seq; let spent = 0;
    for (const [i, c] of commands.entries()) try {
      if (c.wait !== undefined) { const s = Math.min(30, +c.wait * d.tickSec()); if (!(s >= 0) || (spent += s) > 60) throw new Error('wait is a number of steps, and a list can wait 60 seconds in all'); await wait(s * 1000); } else perform(d, c, 'mcp');
    } catch (e) { throw new Error(`Command ${i + 1}: ${e.message}${i ? '. The ones before it were done' : ''}`); }
    await wait(60); const s = summary();
    return { patch: s.patch, playing: s.playing, step: s.step, knobs: s.knobs.map(k => `${k.name}: ${k.shows}`), buttons: s.buttons.map(b => b.label), held: s.held, notes: told(d.log.filter(e => e.seq > from).slice(0, 60)), kept: s.kept, faults: s.faults };
  },
  notes: ({ seconds = 5, limit = 200 }) => { const l = d.log.filter(e => e.t >= d.real - seconds); return { now: +d.real.toFixed(2), count: l.length, notes: told(l.slice(-limit)) }; },
  async look({ what = 'all', view, width = 1200 }) {
    if (what !== 'model') { const { picture } = await import('./render.js'), b = d.state().buttons; return { png: picture({ ops: d.screen(), pads: [...d.pads()], words: b.map(q => q.label), lights: b.map(q => q.light) }, { show: what, width }).toString('base64'), pads: padText(d.pads()) }; }
    const c = [...clients].at(-1); if (!c) throw new Error(`The 3D model is drawn by the page, and it isn't open. Open ${URL_} first, or look at "all" instead`);
    const id = ++shotId; c.send(JSON.stringify({ k: 'shot', id, view, width }));
    const png = await new Promise((ok, no) => { shots.set(id, ok); setTimeout(() => { if (shots.delete(id)) no(new Error('The page did not answer. Reload it and try again')); }, 6000); }); return { png };
  },
  rehearse: o => job({ ...o, task: 'rehearse' }, 60),
  check: async ({ patch }) => (patch ? job({ task: 'check', id: patch }) : Promise.all(files().map(file => job({ task: 'check', file }).catch(e => ({ file, ok: false, errors: [e.message], warnings: [] }))))),
  sessions({ action = 'list', name }) {
    if (action === 'save') { store(slug(name)); return { saved: slug(name), sessions: sessions() }; }
    if (action === 'load') { const n = slug(name); if (!sessions().includes(n)) throw new Error(`There is no session called "${n}". Saved: ${sessions().join(', ') || 'none'}`); keep(); d.load(JSON.parse(readFileSync(sessionFile(n)))); return { loaded: n }; }
    return { sessions: sessions() };
  },
  hardware({ on }) { hardware = !!on; return { realHardwareMode: hardware }; },
  open: () => { if (!clients.size) openPage(); return { page: URL_, alreadyOpen: clients.size > 0 }; },
};

/* ---------- web server ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const OPEN = [['/web/', 'web'], ['/core/', 'core'], ['/vendor/three/', 'node_modules/three/build'], ['/vendor/fonts/', 'node_modules/@fontsource']];
const mine = h => [`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(h); // only pages served from here may talk to it
const clients = new Set();
let lastUse = Date.now();
const server = http.createServer(async (q, r) => {
  const out = (code, body, type = 'application/json') => { r.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); r.end(body); };
  if (!mine(q.headers.host) || (q.headers.origin && !mine(q.headers.origin.replace('http://', '')))) return out(403, '{"error":"Only this computer can use the Visor"}');
  const path = new URL(q.url, URL_).pathname; lastUse = Date.now();
  if (path.startsWith('/api/')) {
    if (q.method !== 'POST') return out(405, '{"error":"Use POST"}');
    const tool = path.slice(5); if (!Object.hasOwn(TOOLS, tool)) return out(404, JSON.stringify({ error: `No tool called ${tool}` }));
    try { let b = ''; for await (const c of q) { b += c; if (b.length > 1e6) throw new Error('That request is too big'); } return out(200, JSON.stringify({ result: await TOOLS[tool](b ? JSON.parse(b) : {}) })); } catch (e) { return out(400, JSON.stringify({ error: e.message })); }
  }
  let file = path === '/' ? join(ROOT, 'web/index.html') : null;
  for (const [a, b] of OPEN) if (path.startsWith(a)) { const base = join(ROOT, b), f = normalize(join(base, decodeURIComponent(path.slice(a.length)))); if (f.startsWith(base + '/')) file = f; }
  try { if (!file) throw 0; out(200, await readFile(file), TYPES[extname(file)] || 'application/octet-stream'); } catch { out(404, 'Not found', 'text/plain'); }
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1e7, verifyClient: ({ origin, req }) => mine(req.headers.host) && (!origin || mine(origin.replace('http://', ''))) });
wss.on('error', () => {});
const wire = e => (e.k === 'buffer' ? { ...e, channels: e.channels.map(q => { const i = new Int16Array(q.length); for (let n = 0; n < i.length; n++) i[n] = Math.round(q[n] * 32767); return bytesTo64(new Uint8Array(i.buffer)); }) } : e);
const toAll = m => { const s = JSON.stringify(m); for (const c of clients) c.send(s); };
let clientId = 0;
wss.on('connection', c => {
  const who = 'page' + ++clientId; clients.add(c); lastPads = lastState = '';
  c.send(JSON.stringify({ k: 'hello', patches: info(), problems: listProblems(), sessions: sessions(), hardware, now: d.real, strips: d.slots.filter(s => s.on).map(s => ({ patch: s.id, volume: s.def.volume ?? 1, fx: s.fxNow })), voices: [...d.open.values()], buffers: [...d.buffers.values()].map(wire) }));
  c.on('message', (raw, bin) => {
    if (bin) return input.from === who && input.feed(raw);
    let m; try { m = JSON.parse(raw); } catch { return; }
    try {
      if (m.do) perform(d, m.do, who);
      else if (m.input) m.input.rate ? input.start(m.input.rate, who) : input.stop();
      else if (m.shot) { shots.get(m.shot)?.(m.png); shots.delete(m.shot); }
      else if (m.hardware !== undefined) { hardware = !!m.hardware; toAll({ k: 'hardware', on: hardware }); }
      else if (m.session) { const r = TOOLS.sessions(m.session); toAll({ k: 'sessions', list: sessions(), did: r }); }
      soon = true;
    } catch (e) { c.send(JSON.stringify({ k: 'error', message: e.message })); }
  });
  c.on('close', () => { clients.delete(c); d.liftAll(who); if (input.from === who) input.stop(); lastUse = Date.now(); });
  c.on('error', () => c.terminate());
});

/* ---------- the clock ---------- */
let last = performance.now(), padAt = 0, screenAt = 0, stateAt = 0, lastPads = '', lastScreen = '', lastState = '', soon = false;
// on the real synth lights run at 10% and the wiring carries about 20 updates a second, so faint colors get coarse
const LIGHT = 0.1, asLed = v => (v < 0 ? v : [16, 8, 0].reduce((a, s) => a | (Math.min(255, Math.round(Math.round(((v >> s) & 255) * LIGHT) / LIGHT)) << s), 0));
setInterval(() => {
  const t = performance.now(), dt = Math.min(0.25, (t - last) / 1000); last = t; d.advance(dt);
  if (pending.length) { if (clients.size) toAll({ k: 'sound', now: d.real, list: pending.map(wire) }); pending = []; }
  if (!clients.size) return;
  if (t - padAt >= (hardware ? 50 : 15)) { padAt = t; const p = hardware ? d.pads().map(asLed) : d.pads(), s = p.join(); if (s !== lastPads) { lastPads = s; toAll({ k: 'pads', p, held: [...d.held.keys()] }); } }
  if (t - screenAt >= 32) { screenAt = t; const s = JSON.stringify(d.screen()); if (s !== lastScreen || !lastState) { lastScreen = s; for (const c of clients) if (c.bufferedAmount < 1e6) c.send(`{"k":"screen","ops":${s}}`); } }
  if (soon || t - stateAt >= 90) { soon = false; stateAt = t; const { step, voices, ...s } = d.state(), q = JSON.stringify(s); if (q !== lastState) { lastState = q; toAll({ k: 'state', s }); } }
}, 4);
// started by the MCP: close down after an hour with no page and no requests
if (args.includes('--idle')) setInterval(() => { if (!clients.size && Date.now() - lastUse > 3600e3) { keep(); process.exit(0); } }, 60e3);

server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') throw e;
  const there = await fetch(URL_ + 'api/status', { method: 'POST' }).then(r => r.ok, () => false);
  console.log(there ? `The Visor is already running at ${URL_}` : `Something else is using port ${PORT}. Try VISOR_PORT=4849 npm start`);
  if (there && args.includes('--open')) openPage(); setTimeout(() => process.exit(there ? 0 : 1), 200);
});
server.listen(PORT, '127.0.0.1', () => { console.log(`The Visor is running at ${URL_} with ${defs.length} patches`); if (args.includes('--open')) openPage(); });
