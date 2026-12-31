// Finds mistakes in a patch, in words. shape() reads it, tryOut() plays it hard.
import { Device, say, describeNote } from './device.js';
import { color24, clamp } from './kit.js';

export const GROUPS = ['traditional', 'in between', 'experimental'];
export const HOOKS = ['init', 'restore', 'leave', 'step', 'frame', 'swing', 'press', 'release', 'slide', 'touch', 'untouch', 'knob', 'midiIn', 'pad', 'screen'];
const JOBS = ['shift', 'patch', 'back', 'play', 'rec', 'clear', 'fresh', 'dice', 'fast', 'keep'];
const close = (a, b) => { // one letter wrong, missing, extra, or swapped
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (a[i] === b[i] && i < a.length) i++; let j = 0; while (a.at(-1 - j) === b.at(-1 - j) && j < Math.min(a.length, b.length) - i) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j); return (x.length <= 1 && y.length <= 1) || (x.length === 2 && x === y[1] + y[0]);
};

export function shape(def) {
  const bad = [], want = (ok, m) => { if (!ok) bad.push(m); return ok; };
  if (!want(def && typeof def === 'object', 'The file must "export default" an object')) return bad;
  want(/^[a-z][a-z0-9-]*$/.test(def.id || ''), 'id must be lowercase letters, numbers and dashes');
  want(Number.isFinite(def.order), 'order must be a number. It sets the place in the list');
  for (const k of ['tab', 'title', 'what']) want(typeof def[k] === 'string' && def[k], `${k} is missing`);
  want(GROUPS.includes(def.group), `group must be one of: ${GROUPS.join(', ')}`);
  want(def.volume === undefined || def.volume > 0, 'volume must be above 0');
  const col = (v, m) => { try { color24(v); } catch (e) { bad.push(`${m}: ${e.message}`); } }; col(def.color, 'color');
  want(def.legend === undefined || (Array.isArray(def.legend) && def.legend.every(q => Array.isArray(q) && q.length === 2)), 'legend must be a list of [color, meaning]');
  if (!want(typeof def.make === 'function', 'make(dev) is missing')) return bad;
  let d; try { d = new Device([def], { seed: 1 }); } catch (e) { bad.push(`make() failed: ${e.message}`); return bad; }
  const p = d.cur.p;
  if (!want(p && Array.isArray(p.knobs) && p.knobs.length === 8, 'make() must return 8 knobs')) return bad;
  p.knobs.forEach((k, i) => {
    const n = `knob ${i + 1}`;
    want(k.value >= 0 && k.value <= 1, `${n}: value must be from 0 to 1`); want(typeof k.show === 'function', `${n}: show(v) is missing`);
    for (const q of ['name', 'help']) try { want(typeof say(k[q]) === 'string' && say(k[q]), `${n}: ${q} is missing`); } catch (e) { bad.push(`${n}: ${q} failed: ${e.message}`); }
    if (k.push) { want(typeof k.push.run === 'function', `${n}: push.run is missing`); try { want(typeof say(k.push.label) === 'string', `${n}: push.label is missing`); } catch (e) { bad.push(`${n}: push.label failed: ${e.message}`); } }
    if (typeof k.show === 'function') for (const v of [0, 0.5, 1]) try { want(typeof k.show(v) === 'string', `${n}: show(${v}) must give text`); } catch (e) { bad.push(`${n}: show(${v}) failed: ${e.message}`); }
  });
  for (const k of ['pad', 'screen']) want(typeof p[k] === 'function', `${k}() is missing`);
  for (const k of HOOKS) want(p[k] === undefined || typeof p[k] === 'function', `${k} is a name the device calls, so it has to be a function`);
  for (const k of Object.keys(p)) if (typeof p[k] === 'function' && !HOOKS.includes(k) && !def.make.toString().includes(`.${k}(`)) { const h = HOOKS.find(h => h.length > 3 && p[h] === undefined && close(k, h)); if (h) bad.push(`${k}() is never called. Did you mean ${h}()?`); }
  for (const k of Object.keys(p.buttons || {})) { want(['a', 'b', 'c'].includes(k), `buttons.${k}: only a, b and c are used`); want(typeof p.buttons[k].run === 'function' && p.buttons[k].label && p.buttons[k].help, `buttons.${k} needs label, run and help`); }
  want(p.layout === undefined || (p.layout.length === 4 && p.layout.every(a => JOBS.includes(a) || p.buttons?.[a])), `layout must list 4 jobs from: ${[...JOBS, ...Object.keys(p.buttons || {})].join(', ')}`);
  if (want(p.hears === undefined || (p.hears && typeof p.hears === 'object'), 'hears must be a list of messages and what to do, like { "backbeat.kick": m => ... }')) for (const [k, h] of Object.entries(p.hears || {})) {
    want(/^(\*|[a-z][a-z0-9-]*)\.[a-z][\w-]*$/i.test(k), `hears "${k}": write it as patch.message, or *.message for any patch`); want(typeof h === 'function', `hears "${k}" must be a function`); want(!k.startsWith(def.id + '.'), `hears "${k}": a patch doesn't hear itself`);
  }
  want(Array.isArray(p.save), 'save must list the names of the fields to keep, or be []');
  for (const k of p.save || []) if (want(k in p, `save: there is no field called "${k}"`)) want(!(p[k] instanceof Map || p[k] instanceof Set || typeof p[k] === 'function'), `save: "${k}" can't be stored. Use plain lists, numbers and text`);
  return bad;
}

/** Plays a patch for a while using every control, and reports what went wrong and what looks odd. */
export function tryOut(def, source = '', others = []) {
  const errors = shape(def), warnings = []; if (errors.length) return { ok: false, errors, warnings };
  for (const [re, m] of [[/\bMath\.random\b/, 'Math.random() makes runs impossible to repeat. Use dev.random(), dev.rnd() or dev.pick()'], [/\b(Date\.now|performance\.now|new Date)\b/, 'Use dev.now or dev.real for time, not the computer clock'], [/\b(document|window|setTimeout|setInterval|requestAnimationFrame|AudioContext)\b\s*[.(]/, 'Patches run without a browser. Use the step and frame hooks, and dev for sound'], [/^import .* from '(?!(\.\.\/)+core\/kit\.js|\.\/)/m, 'Import only from ../core/kit.js']]) if (re.test(source)) errors.push(m);
  const run = seed => {
    const notes = [], d = new Device([def], { seed, onEvent: e => { if (['tone', 'noise', 'sample', 'on'].includes(e.k)) notes.push(e); } }), go = n => { for (let i = 0; i < n; i++) { d.frame(); if (i % 4 === 0) { d.pads(); if (i % 8 === 0) d.screen(); } } };
    d.pads(); d.screen(); // a picture can be needed before any time has passed
    go(240); const alone = notes.length, p = d.cur.p;
    for (let y = 0; y < 8; y++) for (let x = y % 2; x < 16; x += 2) { d.press(x, y); d.frame(); d.pads(); if (x < 15) { d.slide(x + 1, y, x, y); d.lift(x + 1, y); } else d.lift(x, y); }
    [[0, 0], [15, 0], [0, 7], [15, 7], [7, 3]].forEach(q => d.press(...q)); go(20); [[0, 0], [15, 0], [0, 7], [15, 7], [7, 3]].forEach(q => d.lift(...q));
    for (const [u, v] of [[0, 0], [15.99, 0.99], [8, 0.5], [0, 0.99]]) { d.touch(u, v, true); d.touch(clamp(u + 1, 0, 15.9), 0.5, false); d.untouch(); go(4); }
    for (let i = 0; i < 8; i++) { const was = d.cur.K[i]; for (const v of [0, 1, 0.5, was]) { d.setKnob(i, v); go(12); } d.pushKnob(i); go(8); d.pushKnob(i); }
    for (const v of [0, 1]) { for (let i = 0; i < 8; i++) d.setKnob(i, v); go(60); d.act('fresh'); go(60); }
    for (const b of Object.keys(p.buttons || {})) { d.act(b); go(20); d.act(b); go(20); }
    d.midi({ type: 'on', note: 60, velocity: 100, channel: 1 }); go(5); d.midi({ type: 'off', note: 60, velocity: 0, channel: 1 }); d.run = false; go(30); d.run = true; go(60);
    return { d, notes, alone };
  };
  const t = Date.now(), one = run('check'), ms = Date.now() - t, frames = one.d.real * 60, two = run('check');
  for (const f of one.d.faults()) errors.push(`${f.hook}: ${f.message}${f.where ? ` (${f.where})` : ''}${f.count > 1 ? `, ${f.count} times` : ''}`);
  const line = l => JSON.stringify(l.map(describeNote)); if (line(one.notes) !== line(two.notes)) errors.push('Two runs with the same seed gave different notes. Something is random or shared outside dev');
  const { d } = one, saved = JSON.stringify(d.save()), d2 = new Device([def], { seed: 'other' }); d2.load(JSON.parse(saved)); d2.pads(); d2.screen(); if (JSON.stringify(d2.save()) !== saved) errors.push('Saving and loading does not give the same pattern back. Look at save and restore()');
  for (const f of d2.faults()) errors.push(`after loading, ${f.hook}: ${f.message}`);
  let after = 0; d.stop(d.cur); if ((after = d.open.size)) errors.push(`${after} held sounds were left on`);
  const ears = Object.keys(d.cur.p.hears || {}).filter(k => k[0] !== '*'), missing = [...new Set(ears.map(k => k.split('.')[0]))].filter(id => { // plays it next to each patch it listens to
    const o = others.find(q => q.id === id); if (!o || shape(o).length) return true;
    const e = new Device([def, o], { seed: 'check' }); e.keep(id); for (let i = 0; i < 1200; i++) { e.frame(); if (i % 4 === 0) e.pads(); if (i % 40 === 0) { e.press(i % 16, (i / 40) % 8); e.lift(i % 16, (i / 40) % 8); } }
    for (const f of e.faults()) if (f.patch === def.id) errors.push(`next to ${id}, ${f.hook}: ${f.message}${f.where ? ` (${f.where})` : ''}`);
    const sent = e.slot(id).sent; for (const k of ears) if (k.startsWith(id + '.') && !sent.has(k.slice(id.length + 1))) warnings.push(`It listens for ${k}, which ${id} didn't send while being tried. It sent: ${[...sent].join(', ') || 'nothing'}`);
    return false;
  });
  if (missing.length) warnings.push(`It listens to ${missing.join(', ')}, which can't be loaded here. It works without, but nothing will arrive`);
  if (!d.cur.p.save.length) warnings.push('save is empty, so only knobs and button jobs are kept');
  if (!one.notes.length) warnings.push('It never made a sound'); else if (!one.alone) warnings.push('It is silent until someone plays it');
  const ops = d.screen().length; if (ops > 6000) warnings.push(`The screen needs ${ops} drawing steps. Above 6000 it may stutter`);
  if (ms / frames > 3) warnings.push(`Each moment takes ${(ms / frames).toFixed(1)} ms to work out. Keep it under 3 for the Pi`);
  return { ok: !errors.length, errors, warnings, notes: one.notes.length };
}
