// Checks or rehearses a patch in its own process, so an endless loop or a crash can't touch the live device.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fork } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { files, loadFile, loadAll, FOLDER } from './patches.js';
import { tryOut, shape } from '../core/validate.js';
import { Device, describeNote } from '../core/device.js';
import { perform, padText } from '../core/commands.js';

const SELF = fileURLToPath(import.meta.url), OUT = fileURLToPath(new URL('../renders/', import.meta.url));

/** Runs one job elsewhere and gives up after a while. */
export const job = (task, seconds = 30) => new Promise((ok, no) => {
  const p = fork(SELF, ['--job'], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] }); let err = '', done = false;
  const end = (f, v) => { if (done) return; done = true; clearTimeout(t); f(v); p.kill('SIGKILL'); };
  const t = setTimeout(() => end(no, new Error(`Stopped after ${seconds} seconds. The patch may have an endless loop`)), seconds * 1000);
  p.stderr.on('data', b => (err += b)); p.on('message', m => (m.error ? end(no, new Error(m.error)) : end(ok, m.result)));
  p.on('error', e => end(no, e)); p.on('exit', (c, s) => end(no, new Error(`The job stopped early (${s || c}). ${err.split('\n').find(l => /^\w*(Error|Exception)\b/.test(l)) || err.slice(-300)}`))); p.send({ ...task, limit: seconds });
});

async function find(id) {
  const broken = [];
  for (const f of files()) try { const def = await loadFile(f); if (def.id === id) return { def, file: f }; } catch (e) { broken.push(`${f}: ${e.message}`); }
  throw new Error(`There is no patch called "${id}"${broken.length ? `. These files don't load: ${broken.join('; ')}` : ''}`);
}

const TASKS = {
  async check({ file, id }) {
    if (!file) file = (await find(id)).file;
    let def; try { def = await loadFile(file); } catch (e) { return { file, ok: false, errors: [`The file does not load: ${e.message}`], warnings: [] }; }
    return { file, id: def.id, ...tryOut(def, readFileSync(join(FOLDER, file), 'utf8'), (await loadAll()).good.filter(q => q.id !== def.id)) };
  },
  async rehearse({ patch, with: beside = [], seed = 1, bpm = 104, steps = 64, knobs = {}, script = [], pictures = [], sound = false, wav: keep = false, maxNotes = 120 }) {
    const { def } = await find(patch), bad = shape(def); if (bad.length) throw new Error(bad.join('; '));
    const others = []; for (const id of new Set(beside)) if (id !== patch) { const o = (await find(id)).def, wrong = shape(o); if (wrong.length) throw new Error(`${id}: ${wrong.join('; ')}`); others.push(o); }
    const all = []; let d = null; // the first events arrive while the device is still being made
    d = new Device([def, ...others], { seed, onEvent: e => all.push({ ...e, t: e.t ?? d?.real ?? 0 }) }); for (const o of others) d.keep(o.id);
    d.bpm = bpm; for (const [k, v] of Object.entries(knobs)) perform(d, { knob: +k, to: v });
    const secs = steps * d.tickSec(), todo = script.map((c, i) => ({ c, i, t: (c.at ?? 0) * d.tickSec() })).sort((a, b) => a.t - b.t || a.i - b.i), looks = [...new Set(pictures)].slice(0, 6).map(s => ({ s, t: s * d.tickSec() })), shots = [];
    const words = () => d.state().buttons, snap = async step => { const { picture } = await import('./render.js'), b = words(); shots.push({ step, png: picture({ ops: d.screen(), pads: [...d.pads()], words: b.map(q => q.label), lights: b.map(q => q.light) }).toString('base64') }); };
    while (d.real < secs) {
      while (todo.length && todo[0].t <= d.real + 1e-6) { const { c, i } = todo.shift(); try { perform(d, c); } catch (e) { throw new Error(`Script line ${i + 1}: ${e.message}`); } }
      d.frame(); d.pads(); if (Math.round(d.real * 60) % 6 === 0) d.screen();
      while (looks.length && looks[0].t <= d.real) await snap(looks.shift().s);
    }
    const notes = all.filter(e => ['tone', 'noise', 'sample', 'on', 'off'].includes(e.k)), out = { patch, seed, bpm, steps, seconds: +secs.toFixed(2), noteCount: notes.filter(e => e.k !== 'off').length, notes: notes.slice(0, maxNotes).map(e => (others.length ? { patch: e.patch, ...describeNote(e) } : describeNote(e))), notesLeftOut: Math.max(0, notes.length - maxNotes), pads: padText(d.pads()), knobs: d.state().knobs.map(k => `${k.name}: ${k.shows}`), faults: d.faults(), ...(others.length && { messages: d.talk.slice(-100) }) };
    if (sound || keep) {
      const { audio, wav } = await import('./render.js'), long = Math.min(60, secs + 1), a = await audio(all, long); out.levels = { ...a.levels, measured_seconds: +long.toFixed(1) };
      if (keep) { mkdirSync(OUT, { recursive: true }); out.wav = join(OUT, `${patch}-${String(seed).replace(/[^\w-]/g, '')}.wav`); writeFileSync(out.wav, wav(a)); }
    }
    return { ...out, shots };
  },
};
// A second thread ends this process when time is up, even if the patch never stops and the server is already gone.
const deadline = s => new Worker(`setTimeout(() => process.kill(${process.pid}, 'SIGKILL'), ${(s + 2) * 1000})`, { eval: true }).unref();
if (process.argv.includes('--job')) process.on('message', async t => { deadline(t.limit ?? 30); let m; try { m = { result: await TASKS[t.task](t) }; } catch (e) { m = { error: e.message }; } process.send(m); });
