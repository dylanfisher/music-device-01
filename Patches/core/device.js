// The Visor itself, with no browser in it: clock, pads, knobs, buttons, screen and saved work.
// The preview server, the tests and the MCP all run this same file. One day the Pi can too.
import { clamp, mod, hz, noteName, color24, COLS, ROWS, KNOBS, ART, SCREEN_W, SCREEN_H, box, text } from './kit.js';
import { Recorder } from './recorder.js';

export const FRAME = 1 / 60; // time always moves in equal frames, so a run can be repeated exactly
const MAX_VOICES = 32, MAX_KEPT = 3, MAX_MAIL = 200, LOG = 4000, LOOP = 32;
export const FX = { wet: 0.15, time: 0.33, feedback: 0.35, drive: 0, driveCut: 9000 };

export const say = v => (typeof v === 'function' ? v() : v);
export function seeded(seed) {
  let a = 2166136261;
  for (const q of String(seed)) a = Math.imul(a ^ q.charCodeAt(0), 16777619);
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- saved work ---------- */
const pack = v => {
  if (ArrayBuffer.isView(v)) { const q = new Int16Array(v.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(clamp(v[i], -1, 1) * 32767); return { $audio: bytesTo64(new Uint8Array(q.buffer)) }; }
  if (Array.isArray(v)) return v.map(pack);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, q]) => [k, pack(q)]));
  return v === undefined ? null : v;
};
const unpack = v => {
  if (Array.isArray(v)) return v.map(unpack);
  if (v && typeof v === 'object') {
    if (typeof v.$audio === 'string') { const b = Uint8Array.from(atob(v.$audio), c => c.charCodeAt(0)), q = new Int16Array(b.buffer); return Float32Array.from(q, n => n / 32767); }
    return Object.fromEntries(Object.entries(v).map(([k, q]) => [k, unpack(q)]));
  }
  return v;
};
export function bytesTo64(b) { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }

export class Device {
  constructor(patches, { seed = Date.now(), onEvent = () => {} } = {}) {
    if (!patches.length) throw new Error('There are no patches to load');
    Object.assign(this, { seed, onEvent, pos: -1, now: 0, real: 0, at: 0, run: true, bpm: 104, fast: false, shift: false,
      left: 0, seq: 0, voiceId: 0, rec: false, mail: [], talk: [], answering: false });
    this.rnd = seeded(seed + 'device');
    this.held = new Map(); this.open = new Map(); this.buffers = new Map(); this.log = [];
    this.pushed = Array(KNOBS).fill(-9); this.hits = Array(4).fill(-9);
    this.waiting = []; // things due a little later, such as lifting a finger after a tap
    this.input = null; // the stereo input: { rate, take(seconds) -> [left, right] or null }
    this.slots = patches.map(def => this.makeSlot(def));
    this.cur = null;
    this.choose(this.slots[0].id);
  }

  /* ---------- patches ---------- */
  makeSlot(def) {
    const slot = { id: def.id, def, ready: false, faults: new Map(), pads: Array(COLS * ROWS).fill(-1), K: [], layout: [], rng: seeded(this.seed + def.id),
      on: false, keep: false, n: -1, zero: 0, phase: 0, level: 0, loop: [], fxNow: { ...FX }, sent: new Set() };
    slot.d = this.handle(slot);
    slot.p = def.make(slot.d);
    slot.K.push(...slot.p.knobs.map(k => k.value));
    slot.layout = [...(slot.p.layout || ['shift', 'patch', 'play', 'rec'])];
    return slot;
  }
  slot(id) {
    const s = this.slots.find(s => s.id === id);
    if (!s) throw new Error(`There is no patch called "${id}". Patches: ${this.slots.map(s => s.id).join(', ')}`);
    return s;
  }
  /** Brings a patch to the front. The one that was there stops, unless it is kept on. */
  choose(id) {
    const next = this.slot(id), old = this.cur;
    if (old?.on) { if (old.keep && old !== next) this.liftHeld(); else this.stop(old); }
    this.cur = next; this.rec = false; this.pushed.fill(-9);
    if (!next.on) this.start(next);
  }
  /** Keeps a patch playing while another one is in front, or lets it go again. */
  keep(id, on = true) {
    const s = this.slot(id);
    if (on && !s.keep && this.kept().length >= MAX_KEPT) throw new Error(`Only ${MAX_KEPT} patches can be kept on. Let go of one first: ${this.kept().join(', ')}`);
    s.keep = !!on;
    if (on && !s.on) this.start(s); else if (!on && s.on && s !== this.cur) this.stop(s);
  }
  kept() { return this.slots.filter(s => s.keep).map(s => s.id); }
  start(s) {
    const first = !this.slots.some(q => q.on); // with others already playing, it joins their clock
    if (first) { this.pos = -1; this.mail = []; }
    Object.assign(s, { on: true, n: Math.floor(this.pos), zero: 0, phase: 0, loop: [], fxNow: { ...FX } });
    this.emit({ k: 'patch', volume: s.def.volume ?? 1, fx: { ...s.fxNow } }, s);
    if (!s.ready) { this.guard(s, 'init', () => s.p.init?.()); s.ready = true; }
    if (first) this.pos += this.swingOf(s);
  }
  /** Lets go of everything a patch is holding, and ends it. */
  stop(s) {
    if (s === this.cur) this.liftHeld();
    this.guard(s, 'leave', () => s.p.leave?.());
    for (const [id, v] of [...this.open]) if (v.patch === s.id) this.voiceOff(id, 0.15);
    s.on = false; s.loop = []; this.emit({ k: 'stop' }, s);
  }
  liftHeld() { for (const k of [...this.held.keys()]) this.lift(...k.split(',').map(Number)); }
  /** Swaps in an edited patch and carries its knobs, pattern and place in time over. */
  replace(def) {
    const i = this.slots.findIndex(s => s.id === def.id), fresh = this.makeSlot(def);
    if (i < 0) { this.slots.push(fresh); this.sort(); return; }
    const old = this.slots[i], { on, keep, n, zero, loop } = old, work = this.saveSlot(old);
    if (on) this.stop(old);
    this.slots[i] = fresh; Object.assign(fresh, { on, keep, n, zero, loop });
    if (this.cur === old) this.cur = fresh;
    if (on) this.emit({ k: 'patch', volume: def.volume ?? 1, fx: { ...fresh.fxNow } }, fresh);
    if (old.ready) { this.guard(fresh, 'init', () => fresh.p.init?.()); fresh.ready = true; }
    this.loadSlot(fresh, work);
    this.sort();
  }
  remove(id) {
    if (this.slots.length < 2) throw new Error('The last patch cannot be removed');
    const s = this.slot(id); s.keep = false;
    if (this.cur === s) this.choose(this.slots.find(q => q !== s).id); else if (s.on) this.stop(s);
    this.slots = this.slots.filter(q => q !== s);
  }
  sort() { this.slots.sort((a, b) => a.def.order - b.def.order || a.id.localeCompare(b.id)); }

  /** Runs patch code. A mistake is written down and the device carries on. */
  guard(slot, hook, fn, fallback) {
    try { return fn(); } catch (e) {
      const message = e?.message || String(e), key = hook + message, f = slot.faults.get(key);
      if (f) f.count++;
      else if (slot.faults.size < 20) slot.faults.set(key, { patch: slot.id, hook, message, count: 1, at: +this.real.toFixed(2), where: (e?.stack || '').split('\n').find(l => l.includes('/patches/'))?.trim().replace(/^at /, '').replace(/file:.*\/patches\//, 'patches/').replace(/\?v=[\d.]+/, '') });
      return fallback;
    }
  }

  /** What a patch sees as "dev". */
  handle(slot) {
    const D = this, live = () => slot.on;
    const check = (what, o) => { for (const k in o) if (typeof o[k] === 'number' && !Number.isFinite(o[k])) throw new Error(`${what}: ${k} is ${o[k]}`); return o; };
    const sound = (k, o, v) => { check(k, o); if (!live()) return; slot.level = Math.min(1, slot.level + (o.meter ?? v * 0.8)); D.emit({ k, ...o, t: D.at + (o.t || 0) }, slot); };
    return {
      K: slot.K,
      get tick() { return slot.n - slot.zero; }, get phase() { return slot.phase; }, get now() { return D.now; }, get real() { return D.real; },
      get run() { return D.run; }, get bpm() { return D.bpm; }, get level() { return slot.level; },
      tickSec: () => D.tickSec(),
      restart: () => { slot.zero = slot.n; },
      setKnob: (i, v) => D.setKnob(i, v, slot),
      random: () => slot.rng(),
      rnd: (a, b) => a + slot.rng() * (b - a),
      pick: list => list[Math.floor(slot.rng() * list.length)],
      /** One note that ends by itself. */
      tone(o) { if (!(o.f > 0)) throw new Error(`tone: f must be a pitch in Hz, got ${o.f}`); sound('tone', o, o.v ?? 0.25); },
      /** A short burst of hiss. */
      noise(o) { sound('noise', o, o.v ?? 0.2); },
      /** Stores a recording under a name: channels is [left, right]. */
      buffer(name, rate, channels) { const b = { k: 'buffer', name: `${slot.id}/${name}`, rate, channels }; D.buffers.set(b.name, b); D.emit(b, slot); },
      /** Plays part of a stored recording. */
      sample(name, o) { if (!D.buffers.has(`${slot.id}/${name}`)) throw new Error(`sample: nothing is stored as "${name}"`); sound('sample', { ...o, name: `${slot.id}/${name}` }, o.v ?? 0.5); },
      /** A held sound. Change it with set() and end it with off(). */
      voice(o) {
        check('voice', o);
        if (!live()) return { on: false, set() {}, off() {} };
        if ([...D.open.values()].filter(v => v.patch === slot.id).length >= MAX_VOICES) throw new Error(`voice: more than ${MAX_VOICES} sounds are held at once. Is something missing off()?`);
        const id = ++D.voiceId;
        slot.level = Math.min(1, slot.level + (o.meter ?? (o.v ?? 0.1) * 0.8));
        const ev = { k: 'on', id, ...o, t: D.at, patch: slot.id };
        D.open.set(id, ev); D.emit({ ...ev }, slot);
        return {
          get on() { return D.open.has(id); },
          set(ch, tau = 0.04) {
            const v = D.open.get(id); if (!v) return;
            check('voice', ch); const out = {};
            for (const q in ch) if (typeof ch[q] === 'number' && typeof v[q] === 'number' ? Math.abs(ch[q] - v[q]) > Math.abs(v[q]) * 1e-4 : ch[q] !== v[q]) out[q] = v[q] = ch[q];
            if (Object.keys(out).length) D.emit({ k: 'set', id, ch: out, tau, t: D.at }, slot);
          },
          off: (release = 0.1) => D.voiceOff(id, release),
        };
      },
      /** Echo and overdrive for the whole patch. */
      fx(o) {
        check('fx', o); if (!live()) return; const out = {};
        for (const q in o) { if (!(q in FX)) throw new Error(`fx: there is no "${q}". Use ${Object.keys(FX).join(', ')}`); if (Math.abs(o[q] - slot.fxNow[q]) > 1e-4) out[q] = slot.fxNow[q] = o[q]; }
        if (Object.keys(out).length) D.emit({ k: 'fx', ch: out, t: D.at }, slot);
      },
      /** The last few seconds from the stereo input as { rate, channels }, or null when nothing is plugged in. */
      capture: seconds => D.input?.take(seconds) || null,
      /** Tells the other running patches that something happened. Whoever listens decides what to do with it. */
      send(name, data = {}) {
        if (!/^[a-z][\w-]*$/i.test(name || '')) throw new Error(`send: "${name}" is not a good name. Use letters, numbers and dashes`);
        if (!slot.on) return;
        const copy = structuredClone(data); slot.sent.add(name); D.post(() => D.pass(slot.id, name, copy));
      },
      /** Plays another patch, as a hand would. Nothing happens while that patch isn't running. */
      other(id) {
        if (id === slot.id) throw new Error('other: a patch cannot play itself this way');
        const find = () => D.slots.find(s => s.id === id && s.on), to = fn => { if (slot.on && find()) D.post(() => { const s = find(); if (s) fn(s); }); };
        return {
          get on() { return !!find(); },
          tap(x, y, hold = 0.12) { D.padAt(x, y); to(s => { D.guard(s, 'press', () => s.p.press?.(x, y)); D.later(hold, () => { if (s.on) D.guard(s, 'release', () => s.p.release?.(x, y)); }); }); },
          knob(i, v) { D.knobAt(i); check('knob', { v }); to(s => D.setKnob(i, v, s)); },
          push(i) { D.knobAt(i); to(s => D.pushKnob(i, s)); },
          midi(m) { check('midi', m); to(s => D.midi({ ...m }, s)); },
        };
      },
    };
  }
  voiceOff(id, release) { const v = this.open.get(id); if (!v) return; this.open.delete(id); this.emit({ k: 'off', id, release, t: this.at }, this.slot(v.patch)); }

  emit(ev, slot) {
    Object.assign(ev, { seq: ++this.seq, patch: slot.id, step: slot.n - slot.zero });
    if (['tone', 'noise', 'sample', 'on', 'off'].includes(ev.k)) { this.log.push({ ...ev }); if (this.log.length > LOG) this.log.splice(0, LOG / 4); }
    this.onEvent(ev);
  }

  /* ---------- time ---------- */
  tickSec() { return 15 / this.bpm / (this.fast ? 2 : 1); }
  /** Moves real time forward by dt seconds, in whole frames. */
  advance(dt) { this.left += dt; let n = 0; while (this.left >= FRAME - 1e-9) { this.left -= FRAME; this.frame(); n++; } return n; }
  frame() {
    const dt = FRAME;
    this.real += dt; this.at = this.real;
    if (this.waiting.length) { const due = this.waiting.filter(w => w.t <= this.real); this.waiting = this.waiting.filter(w => w.t > this.real); for (const w of due) w.fn(); }
    const on = this.slots.filter(s => s.on);
    if (this.run) {
      this.now += dt; this.pos += dt / this.tickSec();
      for (const s of on) {
        while (this.pos >= this.due(s, s.n + 1)) {
          s.n++; this.at = this.when(this.due(s, s.n)); // the exact moment this step was due
          this.guard(s, 'step', () => s.p.step?.());
          this.playLoop(s);
        }
        const a = this.due(s, s.n); s.phase = clamp((this.pos - a) / (this.due(s, s.n + 1) - a));
      }
      this.deliver();
    }
    for (const s of on) { this.at = this.real; this.guard(s, 'frame', () => s.p.frame?.(dt)); s.level *= 0.93; }
    this.deliver();
  }
  swingOf(s) { return clamp(this.guard(s, 'swing', () => s.p.swing?.() || 0, 0), 0, 0.9); }
  /** Where step n of a patch falls on the shared clock. Swing makes even steps longer and odd steps shorter. */
  due(s, n) { return n + (mod(n, 2) ? this.swingOf(s) : 0); }
  when(pos) { return this.real - (this.pos - pos) * this.tickSec(); }
  /** The step the patch in front is on. */
  get tick() { return this.cur ? this.cur.n - this.cur.zero : -1; }

  /* ---------- patches talking to each other ---------- */
  /** Sent now, it arrives now. Sent while answering a message, it waits for the next step, so two patches can't lock up. */
  post(go) {
    if (this.mail.length >= MAX_MAIL) throw new Error(`More than ${MAX_MAIL} messages between patches are waiting. Are two patches answering each other too often?`);
    this.mail.push({ go, at: this.at, due: this.answering ? Math.floor(this.pos) + 1 : null });
  }
  deliver() {
    if (!this.mail.length) return;
    const ready = this.mail.filter(m => m.due === null || m.due <= this.pos); this.mail = this.mail.filter(m => !ready.includes(m));
    this.answering = true;
    for (const m of ready) { this.at = m.due === null ? m.at : this.when(m.due); m.go(); }
    this.answering = false; this.at = this.real;
  }
  /** Hands a message to every running patch that listens for it. */
  pass(from, name, data) {
    const heard = [];
    for (const s of this.slots) if (s.on && s.id !== from) for (const key of [`${from}.${name}`, `*.${name}`]) {
      const h = s.p.hears?.[key]; if (!h) continue;
      heard.push(s.id); this.guard(s, `hears ${key}`, () => h.call(s.p, structuredClone(data), { from, name }));
    }
    this.talk.push({ time: +this.at.toFixed(3), from, name, heard }); if (this.talk.length > 500) this.talk.splice(0, 100);
  }

  later(seconds, fn) { this.waiting.push({ t: this.real + seconds, fn }); }

  /* ---------- fingers ---------- */
  padAt(x, y) { if (!(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < COLS && y >= 0 && y < ROWS)) throw new Error(`There is no pad at column ${x + 1}, row ${y + 1}. The grid is ${COLS} columns by ${ROWS} rows`); }
  note(x, y, up) { const { n, loop } = this.cur; if (this.rec) loop.push({ t: mod(n, LOOP), x, y, up: !!up, at: n }); }
  press(x, y, who = 'local') {
    this.padAt(x, y); const key = x + ',' + y; if (this.held.has(key)) return;
    this.note(x, y); this.held.set(key, who); this.at = this.real;
    this.guard(this.cur, 'press', () => this.cur.p.press?.(x, y));
  }
  lift(x, y) {
    this.padAt(x, y); if (!this.held.delete(x + ',' + y)) return;
    this.note(x, y, true); this.guard(this.cur, 'release', () => this.cur.p.release?.(x, y));
  }
  /** A finger moves from pad (a, b) to pad (x, y) without lifting. */
  slide(x, y, a, b, who = 'local') {
    this.padAt(x, y); this.padAt(a, b); this.held.delete(a + ',' + b); this.held.set(x + ',' + y, who);
    if (this.rec) { this.note(a, b, true); this.note(x, y); }
    this.guard(this.cur, 'slide', () => this.cur.p.slide?.(x, y, a, b));
  }
  liftAll(who) { for (const [k, w] of [...this.held]) if (w === who) this.lift(...k.split(',').map(Number)); }
  playLoop(s) {
    for (const e of [...s.loop]) if (e.t === mod(s.n, LOOP) && s.n - e.at >= 8)
      this.guard(s, e.up ? 'release' : 'press', () => (e.up ? s.p.release?.(e.x, e.y) : s.p.press?.(e.x, e.y)));
  }
  /** u runs 0 to 16 across the picture, v runs 0 to 1 down it. first is true when the finger lands. */
  touch(u, v, first) { const p = this.cur.p; this.guard(this.cur, 'touch', () => p.touch?.(clamp(u, 0, 15.999), clamp(v, 0, 0.999), !!first)); }
  untouch() { this.guard(this.cur, 'untouch', () => this.cur.p.untouch?.()); }
  midi(m, s = this.cur) { this.guard(s, 'midiIn', () => s.p.midiIn?.(m)); }

  /* ---------- knobs ---------- */
  knobAt(i) { if (!(Number.isInteger(i) && i >= 0 && i < KNOBS)) throw new Error(`There is no knob ${i + 1}. Knobs run from 1 to ${KNOBS}`); }
  setKnob(i, v, slot = this.cur) {
    this.knobAt(i); if (!Number.isFinite(v)) throw new Error(`Knob ${i + 1} was given ${v}. Use a number from 0 to 1`);
    slot.K[i] = clamp(v); this.guard(slot, 'knob', () => slot.p.knob?.(i));
  }
  pushKnob(i, s = this.cur) {
    this.knobAt(i); const push = s.p.knobs[i].push; if (!push) return false;
    this.guard(s, `knob ${i + 1} push`, () => push.run()); if (s === this.cur) this.pushed[i] = this.real; return true;
  }

  /* ---------- front buttons ---------- */
  get actions() {
    const D = this, p = this.cur.p, near = n => this.slots[mod(this.slots.indexOf(this.cur) + n, this.slots.length)].id, A = {
      shift: { label: 'Shift', run: () => { D.shift = !D.shift; }, lit: () => D.shift && '#ffffff', help: 'Gives the other three buttons a second job, and makes knobs turn finely' },
      patch: { label: 'Next', run: () => D.choose(near(1)), help: 'Goes to the next patch' },
      back: { label: 'Previous', run: () => D.choose(near(-1)), help: 'Goes to the previous patch' },
      play: { label: () => (D.run ? 'Pause' : 'Play'), run: () => { D.run = !D.run; }, lit: () => D.run && '#3fd68a', help: 'Stops or starts time' },
      rec: { label: () => (D.rec ? 'Recording' : 'Record'), run: () => { D.rec = !D.rec; if (D.rec) D.cur.loop = []; }, lit: () => (D.rec ? '#ff3b30' : D.cur.loop.length && '#ff9d3b'), help: 'Records the pads you press and repeats them every two bars' },
      clear: { label: 'Clear loop', run: () => { const l = D.cur.loop; D.cur.loop = []; D.rec = false; for (const e of l) if (!e.up) D.guard(D.cur, 'release', () => p.release?.(e.x, e.y)); }, help: 'Forgets the pads you recorded' },
      fresh: { label: 'New', run: () => D.guard(D.cur, 'init', () => p.init?.()), help: 'Makes a new pattern' },
      dice: { label: 'Surprise', run: () => { for (let i = 0; i < KNOBS; i++) D.setKnob(i, 0.1 + D.rnd() * 0.8); }, help: 'Turns every knob to a random place' },
      keep: { label: () => (D.cur.keep ? 'Kept on' : 'Keep on'), run: () => D.keep(D.cur.id, !D.cur.keep), lit: () => D.cur.keep && '#c3a6ff', help: 'Keeps this patch playing when you go to another one, so they can play together' },
      fast: { label: 'Double', run: () => { D.fast = !D.fast; }, lit: () => D.fast && '#62d3f2', help: 'Runs at twice the speed' },
    };
    for (const k of ['a', 'b', 'c']) if (p.buttons?.[k]) { const b = p.buttons[k]; A[k] = { ...b, run: () => D.guard(D.cur, `button ${k}`, () => b.run()), lit: () => b.lit?.() && '#ffd27a' }; }
    return A;
  }
  /** What front button i does right now. While Shift is on, buttons 2 to 4 have second jobs. */
  job(i) {
    const L = this.cur.layout, a = L[i], has = k => this.cur.p.buttons?.[k];
    if (!this.shift || a === 'shift') return a;
    if (i === 1) return a === 'patch' ? 'back' : 'patch';
    if (i === 2) return !L.includes('play') ? 'play' : a === 'play' && has('a') && !L.includes('a') ? 'a' : 'dice';
    if (i === 3) return a === 'rec' ? 'clear' : 'fresh';
    return a;
  }
  pushButton(i) {
    if (!(Number.isInteger(i) && i >= 0 && i < 4)) throw new Error(`There is no button ${i + 1}. Buttons run from 1 to 4`);
    this.hits[i] = this.real; return this.act(this.job(i));
  }
  act(name) { const a = this.actions[name]; if (!a) throw new Error(`"${name}" is not a button job here. Jobs: ${Object.keys(this.actions).join(', ')}`); a.run(); return name; }
  assign(i, name) { if (!this.actions[name]) throw new Error(`"${name}" is not a button job here`); if (!(i >= 0 && i < 4)) throw new Error('Buttons run from 1 to 4'); this.cur.layout[i] = name; }

  /* ---------- what shows ---------- */
  /** 128 colors as 24-bit numbers, left to right then back to front. -1 is an unlit pad. */
  pads() {
    const s = this.cur;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      s.pads[i] = this.guard(s, 'pad', () => { const c = s.p.pad(x, y); return c ? color24(c) : -1; }, s.pads[i]);
    }
    return s.pads;
  }
  /** The wide screen as a list of drawing steps: the patch's picture, then knob names and values. */
  screen() {
    const s = this.cur, c = new Recorder();
    c.save(); c.beginPath(); c.rect(0, 0, SCREEN_W, ART); c.clip(); box(c, 0, 0, SCREEN_W, ART, '#000000');
    const deep = c.depth, drawn = this.guard(s, 'screen', () => { s.p.screen(c); if (c.depth !== deep) throw new Error('screen: save() and restore() do not pair up'); return true; }, false);
    if (!drawn) while (c.depth > deep) c.restore();
    c.restore();
    box(c, 0, ART, SCREEN_W, SCREEN_H - ART, '#050505');
    const w = SCREEN_W / KNOBS;
    s.p.knobs.forEach((k, i) => this.guard(s, `knob ${i + 1} text`, () => {
      const x = i * w + w / 2, on = this.real - this.pushed[i] < 1.1, col = k.color || s.def.color;
      if (on) box(c, i * w + 6, ART + 4, w - 12, 90, col);
      if (i) box(c, i * w - 1, ART + 16, 2, 70, '#2c2c2c');
      const ink = on ? '#120d08' : '#e8e2d6', put = (t, y, q, n, m) => text(c, t, x, y, q, n, 'center', m, 212);
      if (on) { const [a, b] = say(k.push.label).split(': '); if (b) { put(a, ART + 38, ink, 34, 600); put(b, ART + 80, ink, 42, 700); } else put(a, ART + 62, ink, 38, 700); }
      else { put(say(k.name), ART + 38, ink, 34, 600); put(k.show(s.K[i]), ART + 82, col, 46, 700); }
    }));
    return c.ops;
  }
  /** Everything else worth knowing, as plain data. */
  state() {
    const s = this.cur, p = s.p, A = this.actions, g = (h, f) => this.guard(s, h, f, '?');
    return {
      patch: s.id, tab: s.def.tab, playing: this.run, bpm: this.bpm, double: this.fast, shift: this.shift, step: this.tick, recording: this.rec, loopLength: s.loop.length, kept: this.kept(),
      knobs: p.knobs.map((k, i) => ({ name: g('knob text', () => say(k.name)), value: +s.K[i].toFixed(4), shows: g('knob text', () => k.show(s.K[i])), help: g('knob text', () => say(k.help)), push: k.push ? g('knob text', () => say(k.push.label)) : null, down: this.real - this.pushed[i] < 0.16 })),
      buttons: s.layout.map((a, i) => { const j = this.job(i), b = A[j]; return { assigned: a, job: j, label: g('button text', () => say(b.label)), help: g('button text', () => say(b.help)), light: g('button light', () => b.lit?.() || null) || null, second: this.shift && a !== 'shift', down: this.real - this.hits[i] < 0.18 }; }),
      jobs: Object.keys(A).filter(k => s.def.recordable || (k !== 'rec' && k !== 'clear') || s.layout.includes(k)).map(k => ({ id: k, label: g('button text', () => say({ ...A[k] }.label)) })),
      held: [...this.held.keys()].map(k => k.split(',').map(Number)), voices: this.open.size,
      faults: this.faults(),
    };
  }
  faults() { return this.slots.flatMap(s => [...s.faults.values()]); }

  /* ---------- saving ---------- */
  saveSlot(s) { return { knobs: [...s.K], layout: [...s.layout], work: s.ready ? pack(Object.fromEntries((s.p.save || []).map(k => [k, s.p[k]]))) : null }; }
  loadSlot(s, o) {
    o?.knobs?.forEach((v, i) => { if (i < KNOBS && Number.isFinite(v)) s.K[i] = clamp(v); });
    if (o?.work) {
      if (!s.ready) { this.guard(s, 'init', () => s.p.init?.()); s.ready = true; }
      const w = unpack(o.work); for (const k of s.p.save || []) if (k in w) s.p[k] = w[k];
      this.guard(s, 'restore', () => s.p.restore?.());
    }
    const jobs = ['shift', 'patch', 'back', 'play', 'rec', 'clear', 'fresh', 'dice', 'fast', 'keep', ...Object.keys(s.p.buttons || {})];
    o?.layout?.forEach((a, i) => { if (i < 4 && jobs.includes(a)) s.layout[i] = a; });
  }
  save() { return { version: 1, current: this.cur.id, kept: this.kept(), bpm: this.bpm, patches: Object.fromEntries(this.slots.map(s => [s.id, this.saveSlot(s)])) }; }
  load(data) {
    if (data?.version !== 1) throw new Error('This is not a saved Visor session');
    for (const s of this.slots) { if (s.on) this.stop(s); s.keep = false; }
    for (const s of this.slots) if (data.patches[s.id]) this.loadSlot(s, data.patches[s.id]);
    if (Number.isFinite(data.bpm)) this.bpm = clamp(data.bpm, 40, 240);
    this.choose(this.slots.some(s => s.id === data.current) ? data.current : this.slots[0].id);
    for (const id of (data.kept || []).filter(id => this.slots.some(s => s.id === id)).slice(0, MAX_KEPT)) this.keep(id);
  }
}

/* ---------- reading the note log ---------- */
export function describeNote(e) {
  const o = { step: e.step, time: +e.t.toFixed(3), kind: e.k === 'on' ? 'held' : e.k };
  if (e.f && e.k !== 'noise') { const m = 69 + 12 * Math.log2(e.f / 440); o.note = noteName(m); if (Math.abs(m - Math.round(m)) > 0.05) o.cents = Math.round((m - Math.round(m)) * 100); }
  if (e.v !== undefined) o.loudness = +e.v.toFixed(3);
  if (e.k === 'on' || e.k === 'off') o.id = e.id;
  if (e.k === 'sample') { o.from = +(e.offset ?? 0).toFixed(2); if (e.rev) o.backward = true; }
  if (e.d !== undefined) o.seconds = +((e.a ?? 0) + (e.h ?? 0) + e.d).toFixed(2);
  return o;
}
export { hz };
