import test from 'node:test';
import assert from 'node:assert/strict';
import { Device, describeNote } from '../core/device.js';
import { perform } from '../core/commands.js';
import { shape, tryOut } from '../core/validate.js';
import { loadAll } from '../server/patches.js';

const { good, bad } = await loadAll();
const knobs = () => Array.from({ length: 8 }, (_, i) => ({ name: 'K' + i, value: 0.5, show: v => String(v), help: 'h' }));
export const simple = (hooks = {}, def = {}) => ({ id: 'simple', order: 1, tab: 'S', title: 'S', group: 'traditional', color: '#ffffff', what: 'w', make: dev => ({ knobs: knobs(), save: [], pad: () => null, screen() {}, ...(typeof hooks === 'function' ? hooks(dev) : hooks) }), ...def });
const go = (d, n) => { for (let i = 0; i < n; i++) { d.frame(); d.pads(); } };

test('every patch file loads, with its own id and order', () => {
  assert.deepEqual(bad, []); assert.equal(good.length, 13);
  assert.equal(new Set(good.map(p => p.id)).size, 13); assert.equal(new Set(good.map(p => p.order)).size, 13);
});
test('every patch survives switching, in any order, with pads held and time paused', () => {
  const d = new Device(good, { seed: 4 });
  for (let i = 0; i < 80; i++) { d.choose(good[(i * 5) % 13].id); d.press(i % 16, i % 8); if (i % 7 === 0) d.run = !d.run; go(d, 20); d.screen(); d.state(); }
  assert.deepEqual(d.faults(), []); assert.ok(d.open.size <= 9);
});
test('held sounds end when the patch changes', () => {
  const d = new Device(good, { seed: 1 }); d.choose('fourths'); d.press(3, 3); go(d, 10); assert.ok(d.open.size); d.choose('tide'); assert.equal(d.open.size, 0); assert.equal(d.held.size, 0);
});
test('a mistake in a patch is reported and everything else keeps working', () => {
  const d = new Device([simple({ frame() { null.x; }, pad() { throw new Error('pad broke'); }, screen(c) { c.save(); c.nope(); } }), ...good], { seed: 1 });
  go(d, 100); assert.ok(d.screen().length > 20); const f = d.faults(); assert.deepEqual(f.map(q => q.hook).sort(), ['frame', 'pad', 'screen']); assert.ok(f[0].count > 1);
  d.choose('tide'); go(d, 100); assert.ok(d.pads().some(v => v >= 0));
});
test('bad numbers are caught before they reach the sound engine', () => {
  const heard = [], d = new Device([simple(dev => ({ step() { dev.tone({ f: 440, v: NaN }); dev.tone({ f: 0 }); } }))], { onEvent: e => heard.push(e.k) }); go(d, 60);
  assert.ok(!heard.includes('tone')); assert.match(d.faults()[0].message, /v is NaN/);
});
test('steps carry their exact time, so rhythm does not wobble', () => {
  const t = [], d = new Device([simple(dev => ({ step() { dev.tone({ f: 440 }); } }))], { onEvent: e => e.k === 'tone' && t.push(e.t) }); go(d, 600);
  for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i] - t[i - 1] - 15 / 104) < 1e-6);
});
test('taps, slides and touches made with commands always let go', () => {
  const log = [], d = new Device([simple({ press: (x, y) => log.push('p' + x + y), release: (x, y) => log.push('r' + x + y), slide: (x, y) => log.push('s' + x + y), untouch: () => log.push('u') })]);
  perform(d, { tap: [[1, 1], [3, 1]] }); perform(d, { slide: [[1, 8], [4, 8]] }); perform(d, { touch: [[0, 0], [1, 1]] }); go(d, 90);
  assert.deepEqual(log, ['p00', 'p20', 'p07', 's17', 's27', 's37', 'r00', 'r20', 'r37', 'u']); assert.equal(d.held.size, 0);
  for (const c of [{ tap: [17, 1] }, { knob: 9, to: 0 }, { knob: 1 }, { button: 5 }, { dance: 1 }, { patch: 'nope' }]) assert.throws(() => perform(d, c));
});
test('the loop recorder repeats pads every 32 steps', () => {
  const log = [], d = new Device([simple({ press: () => log.push(d.tick) })]); go(d, 30); d.act('rec'); d.press(1, 1); d.lift(1, 1); d.act('rec'); const first = log[0]; go(d, 60 * 10); assert.deepEqual(log.slice(0, 3), [first, first + 32, first + 64]);
});
test('Shift gives every patch the same second jobs', () => {
  const d = new Device(good, { seed: 1 });
  for (const p of good) { d.choose(p.id); d.shift = false; const a = d.cur.layout; assert.equal(a[0], 'shift'); d.shift = true; assert.equal(d.job(0), 'shift'); assert.ok(['patch', 'back'].includes(d.job(1))); for (let i = 0; i < 4; i++) assert.ok(d.actions[d.job(i)]); }
});
test('a session saves and loads for every patch', () => {
  const d = new Device(good, { seed: 1 }); for (const p of good) { d.choose(p.id); d.press(5, 3); d.lift(5, 3); d.setKnob(2, 0.77); go(d, 30); }
  const s = JSON.parse(JSON.stringify(d.save())), e = new Device(good, { seed: 9 }); e.load(s); assert.deepEqual(JSON.parse(JSON.stringify(e.save())), s); assert.deepEqual(e.faults(), []); assert.throws(() => e.load({}));
});
test('swapping in an edited patch keeps its pattern', () => {
  const d = new Device(good, { seed: 1 }); d.press(4, 0); d.lift(4, 0); const g = JSON.stringify(d.cur.p.g); d.setKnob(0, 0.9); d.replace({ ...good[0], tab: 'New' }); assert.equal(d.cur.def.tab, 'New'); assert.equal(JSON.stringify(d.cur.p.g), g); assert.equal(d.cur.K[0], 0.9);
});
test('the checker names common mistakes', () => {
  const says = (def, re) => assert.match([...shape(def), ...(shape(def).length ? [] : tryOut(def).errors)].join('\n'), re);
  says({}, /make\(dev\) is missing/); says(simple({}, { color: 'red' }), /is not a color/); says(simple({ relase() {} }), /Did you mean release/); says(simple({ save: ['zip'] }), /no field called "zip"/); says(simple({ layout: ['shift', 'a', 'b', 'c'] }), /layout must list/);
  says(simple(() => ({ step() { this.n = Math.random(); }, get save() { return ['n']; }, n: 0, restore() { this.n = 5; } })), /does not give the same pattern/);
  let shared = 0; says(simple(dev => ({ step() { dev.tone({ f: 100 + shared++ }); } })), /same seed gave different notes/);
  assert.equal(tryOut(simple()).ok, true);
});
test('note names read well', () => assert.deepEqual(describeNote({ k: 'tone', f: 440, v: 0.2, d: 0.3, step: 2, t: 1 }), { step: 2, time: 1, kind: 'tone', note: 'A4', loudness: 0.2, seconds: 0.3 }));

/* ---------- patches playing together ---------- */
const named = (id, hooks, def = {}) => simple(hooks, { id, order: id.charCodeAt(0), ...def });
test('a kept patch plays on behind another, on the same clock, and ends when let go', () => {
  const notes = [], beat = id => named(id, dev => ({ step() { dev.tone({ f: 440 }); } })), d = new Device([beat('a'), beat('b'), named('c')], { onEvent: e => e.k === 'tone' && notes.push(e) });
  go(d, 100); d.act('keep'); const was = d.tick; d.choose('b'); go(d, 200); assert.ok(was > 5 && d.tick > was);
  const at = id => notes.filter(e => e.patch === id).map(e => e.t.toFixed(6)), a = new Set(at('a')); assert.ok(at('b').length > 15); assert.ok(at('b').every(t => a.has(t)));
  d.choose('c'); go(d, 5); const b = at('b').length; d.keep('a', false); const n = notes.length; go(d, 100); assert.equal(at('b').length, b); assert.equal(notes.length, n); assert.equal(d.slot('a').on, false);
});
test('held sounds, loops, swing and effects stay with their own patch', () => {
  const ev = [], log = [], hold = id => named(id, dev => ({ init() { dev.voice({ f: 200 }); dev.fx({ wet: id === 'a' ? 0.5 : 0.1 }); }, press: () => log.push(id), swing: () => (id === 'a' ? 0.5 : 0), step() { dev.tone({ f: 300 }); } }));
  const d = new Device([hold('a'), hold('b')], { onEvent: e => ev.push(e) }); d.keep('a'); d.act('rec'); d.press(1, 1); d.lift(1, 1); d.act('rec'); d.choose('b'); assert.equal(d.open.size, 2); go(d, 700); assert.ok(log.filter(q => q === 'a').length >= 2 && !log.includes('b'));
  assert.equal(d.slot('a').fxNow.wet, 0.5); assert.equal(d.slot('b').fxNow.wet, 0.1); const t = id => ev.filter(e => e.k === 'tone' && e.patch === id && e.step === 21)[0].t; assert.ok(Math.abs(t('a') - t('b') - 0.5 * d.tickSec()) < 1e-6);
  d.keep('a', false); assert.deepEqual([...d.open.values()].map(v => v.patch), ['b']);
});
test('only so many patches can be kept on', () => { const d = new Device(good, { seed: 1 }); for (const p of good.slice(0, 3)) d.keep(p.id); assert.throws(() => d.keep(good[3].id), /Only 3/); });
test('messages reach whoever listens, at the exact moment, as separate copies', () => {
  const got = [], times = {}, d = new Device([
    named('a', dev => ({ step() { if (dev.tick === 4) dev.send('hit', { list: [1] }); } })),
    named('b', dev => ({ hears: { 'a.hit': (m, i) => { got.push(['b', m.list.length, i.from]); m.list.push(2); dev.tone({ f: 440 }); } } })),
    named('c', { hears: { '*.hit': m => got.push(['c', m.list.length]) } }), named('z', { hears: { 'a.hit': () => got.push(['z']) } }),
  ], { onEvent: e => e.k === 'tone' && (times[e.patch] = e.t) });
  d.keep('b'); d.keep('c'); go(d, 60); assert.deepEqual(got, [['b', 1, 'a'], ['c', 1]]); assert.ok(Math.abs(times.b - 5 * d.tickSec()) < 1e-6); assert.deepEqual(d.talk[0].heard, ['b', 'c']);
});
test('two patches that answer each other keep time instead of locking up', () => {
  let n = 0; const d = new Device([named('a', dev => ({ press: () => dev.send('x'), hears: { 'b.x': () => { n++; dev.send('x'); } } })), named('b', dev => ({ hears: { 'a.x': () => dev.send('x') } }))]); d.keep('b'); go(d, 10); d.press(0, 0); go(d, 173); assert.ok(n > 5 && n < 14, String(n)); assert.deepEqual(d.faults(), []);
  const f = new Device([named('a', dev => ({ step() { for (let i = 0; i < 300; i++) dev.send('x'); } }))]); go(f, 20); assert.match(f.faults()[0].message, /messages between patches/);
});
test('a patch can play another one that knows nothing about it', () => {
  const log = [], d = new Device([named('a', dev => ({ press() { const b = dev.other('b'); log.push(b.on); b.tap(2, 3); b.knob(1, 0.9); b.midi({ type: 'on', note: 60 }); dev.other('nope').tap(0, 0); } })), named('b', { press: (x, y) => log.push(`p${x}${y}`), release: (x, y) => log.push(`r${x}${y}`), midiIn: m => log.push(m.note) })]);
  d.press(0, 0); go(d, 20); assert.deepEqual(log, [false]); d.lift(0, 0); d.keep('b'); d.press(0, 0); go(d, 20); assert.deepEqual(log.slice(1), [true, 'p23', 60, 'r23']); assert.equal(d.slot('b').K[1], 0.9); assert.deepEqual(d.faults(), []);
});
test('a mistake in a listener is blamed on the listener', () => { const d = new Device([named('a', dev => ({ step: () => dev.send('x') })), named('b', { hears: { 'a.x': () => null.y } })]); d.keep('b'); go(d, 40); assert.deepEqual(d.faults().map(f => [f.patch, f.hook]), [['b', 'hears a.x']]); });
test('kept patches are saved, and an edited one keeps running', () => {
  const d = new Device(good, { seed: 1 }); d.keep('backbeat'); d.choose('tide'); go(d, 60); const s = JSON.parse(JSON.stringify(d.save())), e = new Device(good, { seed: 2 }); e.load(s); assert.deepEqual(e.kept(), ['backbeat']); assert.equal(e.cur.id, 'tide'); assert.ok(e.slot('backbeat').on);
  const n = d.slot('backbeat').n; d.replace({ ...good.find(p => p.id === 'backbeat') }); go(d, 60); assert.ok(d.slot('backbeat').on && d.slot('backbeat').n > n); assert.equal(d.cur.id, 'tide'); d.remove('backbeat'); assert.deepEqual(d.kept(), []); assert.deepEqual(d.faults(), []);
});
test('Backbeat drops stones in Tide, and only while it is kept on', () => {
  const stones = on => { const d = new Device(good, { seed: 3 }); if (on) d.keep('backbeat'); d.choose('tide'); d.setKnob(0, 0); let n = 0; const drop = d.cur.p.drop; d.cur.p.drop = function (...a) { n++; return drop.apply(this, a); }; go(d, 600); assert.deepEqual(d.faults(), []); return n; }; assert.equal(stones(false), 0); assert.ok(stones(true) > 5);
});
test('the checker tries listeners and spots a message that never comes', () => {
  const a = named('a', dev => ({ step: () => dev.send('kick') })), on = h => tryOut(named('b', { hears: h }), '', [a]); assert.match(on({ 'a.kik': () => {} }).warnings.join(), /didn't send.*It sent: kick/); assert.match(on({ 'a.kick': () => null.x }).errors.join(), /next to a, hears a.kick/); assert.match(on({ kick: () => {} }).errors.join(), /write it as patch.message/); assert.equal(on({ 'a.kick': () => {} }).ok, true);
});
