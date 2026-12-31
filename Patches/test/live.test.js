// The real server and MCP, on a spare port, with a throwaway copy of the patches.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), PORT = 4861, T = mkdtempSync(join(tmpdir(), 'visor-')), P = join(T, 'patches');
cpSync(join(ROOT, 'core'), join(T, 'core'), { recursive: true }); cpSync(join(ROOT, 'patches'), P, { recursive: true }); writeFileSync(join(T, 'package.json'), '{"type":"module"}');
const env = { ...process.env, VISOR_PORT: String(PORT), VISOR_PATCHES: P, VISOR_SESSIONS: join(T, 'sessions') }, sleep = ms => new Promise(r => setTimeout(r, ms));
let server, mcp; const boot = async () => { server = spawn(process.execPath, [join(ROOT, 'server/device.js')], { env, stdio: 'pipe' }); await new Promise((ok, no) => { server.stdout.on('data', b => /running/.test(b) && ok()); server.on('exit', no); }); };
const stop = () => new Promise(r => { server.removeAllListeners('exit'); server.on('exit', r); server.kill('SIGTERM'); });
const use = async (name, args = {}) => { const r = await mcp.callTool({ name: 'visor_' + name, arguments: args }); const t = r.content.filter(c => c.type === 'text').map(c => c.text), v = (() => { try { return JSON.parse(t[0]); } catch { return t[0]; } })(); return { error: r.isError, v, images: r.content.filter(c => c.type === 'image') }; };
const until = async (f, ms = 8000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited too long'); await sleep(100); } };
before(async () => { await boot(); mcp = new Client({ name: 'test', version: '1' }); await mcp.connect(new StdioClientTransport({ command: process.execPath, args: [join(ROOT, 'server/mcp.js')], env })); });
after(async () => { await mcp.close(); await stop(); rmSync(T, { recursive: true, force: true }); });

test('the MCP lists its tools and the patches', async () => {
  assert.deepEqual((await mcp.listTools()).tools.map(t => t.name).sort(), ['check', 'do', 'hardware_mode', 'look', 'notes', 'open', 'patches', 'rehearse', 'sessions', 'status'].map(n => 'visor_' + n)); assert.equal((await use('patches')).v.patches.length, 13);
});
test('playing it changes the device and returns the notes', async () => {
  const r = await use('do', { commands: [{ patch: 'fourths' }, { bpm: 120 }, { press: [[3, 4], [5, 4], [8, 4]] }, { knob: 5, to: 0.8 }, { wait: 2 }] }); assert.ok(!r.error, r.v); assert.equal(r.v.patch, 'fourths'); assert.equal(r.v.held.length, 3); assert.ok(r.v.notes.filter(n => n.kind === 'held').length >= 3);
  assert.equal((await use('do', { commands: [{ release: 'all' }] })).v.held.length, 0); const bad = await use('do', { commands: [{ tap: [1, 1] }, { knob: 12, to: 0 }] }); assert.ok(bad.error); assert.match(bad.v, /Command 2: There is no knob 12/);
});
test('pictures work with no page open, and the 3D view says what it needs', async () => {
  const r = await use('look'); assert.equal(Buffer.from(r.images[0].data, 'base64').subarray(1, 4).toString(), 'PNG'); const m = await use('look', { what: 'model' }); assert.ok(m.error); assert.match(m.v, /isn't open/);
});
test('a rehearsal repeats exactly and leaves the live device alone', async () => {
  const was = (await use('status')).v.patch, a = { patch: 'cutup', steps: 48, seed: 'x', script: [{ at: 8, tap: [2, 3] }, { at: 16, knob: 1, to: 0.9 }], pictures: [20], sound: true }, one = await use('rehearse', a), two = await use('rehearse', a);
  assert.ok(!one.error, one.v); assert.deepEqual(one.v.notes, two.v.notes); assert.deepEqual(one.v.pads, two.v.pads); assert.ok(one.v.noteCount > 10); assert.equal(one.images.length, 1); assert.ok(one.v.levels.average_dB > -50); assert.equal((await use('status')).v.patch, was);
});
test('a good edit goes live, a bad one does not', async () => {
  const f = join(P, 'tide.js'), src = readFileSync(f, 'utf8'); await use('do', { commands: [{ patch: 'tide' }] });
  writeFileSync(f, src.replace("tab: 'Tide'", "tab: 'Tide two'")); await until(async () => (await use('status')).v.tab === 'Tide two');
  for (const [bad, re] of [[src.replace('make(dev) {', 'make(dev) { oops('), /does not load/], [src.replace('step() {', 'step() { nothere();'), /nothere is not defined/]]) { writeFileSync(f, bad); await until(async () => (await use('status')).v.patchFileProblems.some(p => re.test(p.message))); assert.equal((await use('status')).v.tab, 'Tide two'); }
  writeFileSync(f, src); await until(async () => { const s = (await use('status')).v; return s.tab === 'Tide' && !s.patchFileProblems.length; }); assert.deepEqual((await use('status')).v.faults, []);
});
test('an endless loop is stopped and the live device keeps going', async () => {
  const f = join(P, 'stuck.js'); writeFileSync(f, readFileSync(join(P, 'drop.js'), 'utf8').replace("id: 'drop'", "id: 'stuck'").replace('step() {}', 'step() { for (;;); }')); const { job } = await import('../server/job.js'); process.env.VISOR_PATCHES = P;
  await assert.rejects(job({ task: 'check', file: 'stuck.js' }, 2), /endless loop/); const t = (await use('status')).v.step; await sleep(400); assert.ok((await use('status')).v.step > t); rmSync(f);
});
test('a stuck job ends by itself when whoever started it is gone', async () => {
  const f = join(P, 'stuck.js'); writeFileSync(f, readFileSync(join(P, 'drop.js'), 'utf8').replace("id: 'drop'", "id: 'stuck'").replace('step() {}', 'step() { for (;;); }')); const { fork } = await import('node:child_process');
  const p = fork(join(ROOT, 'server/job.js'), ['--job'], { env, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }), gone = new Promise(r => p.on('exit', (c, s) => r(s))); p.send({ task: 'check', file: 'stuck.js', limit: 0.5 }); setTimeout(() => p.disconnect(), 300); assert.equal(await gone, 'SIGKILL'); rmSync(f);
});
test('a new file adds a patch, and deleting it removes it', async () => {
  const f = join(P, 'extra.js'); writeFileSync(f, readFileSync(join(P, 'drop.js'), 'utf8').replace("id: 'drop'", "id: 'extra'")); await until(async () => (await use('patches')).v.patches.some(p => p.id === 'extra')); rmSync(f); await until(async () => (await use('patches')).v.patches.length === 13);
});
test('sessions save, load and survive a restart', async () => {
  await use('do', { commands: [{ patch: 'lowline' }, { knob: 1, to: 0.91 }] }); assert.equal((await use('sessions', { action: 'save', name: 'My Set!' })).v.saved, 'my-set'); await use('do', { commands: [{ knob: 1, to: 0.1 }] });
  await use('sessions', { action: 'load', name: 'my set' }); assert.equal((await use('status')).v.knobs[0].value, 0.91); await stop(); assert.ok(existsSync(join(T, 'sessions/_last.json'))); await boot(); const s = (await use('status')).v; assert.equal(s.patch, 'lowline'); assert.equal(s.knobs[0].value, 0.91); assert.ok((await use('sessions', { action: 'load', name: '../x' })).error);
});
test('a page that disappears lets go of its pads, and other websites are refused', async () => {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`); await new Promise(r => ws.on('open', r)); ws.send('{"do":{"press":[[2,2]]}}'); await until(async () => (await use('status')).v.held.length === 1); ws.terminate(); await until(async () => (await use('status')).v.held.length === 0);
  const evil = new WebSocket(`ws://localhost:${PORT}/ws`, { origin: 'http://example.com' }); await assert.rejects(new Promise((ok, no) => { evil.on('open', ok); evil.on('error', no); })); assert.equal((await fetch(`http://localhost:${PORT}/api/status`, { method: 'POST', headers: { origin: 'http://example.com' } })).status, 403); assert.equal((await fetch(`http://localhost:${PORT}/web/..%2fpackage.json`)).status, 404);
});
test('patches kept on play together through the MCP, live and in rehearsal', async () => {
  const r = await use('do', { commands: [{ patch: 'backbeat' }, { play: true }, { keep: true }, { patch: 'tide' }, { wait: 16 }] }); assert.ok(!r.error, r.v); assert.deepEqual(r.v.kept, ['backbeat']); assert.ok(r.v.notes.some(n => n.patch === 'backbeat')); assert.deepEqual(r.v.faults, []);
  await use('do', { commands: [{ keep: 'backbeat', on: false }] }); assert.deepEqual((await use('status')).v.kept, []);
  const h = await use('rehearse', { patch: 'tide', with: ['backbeat'], steps: 32, sound: true }); assert.ok(!h.error, h.v); assert.ok(h.v.messages.some(m => m.name === 'kick' && m.heard.includes('tide'))); assert.equal(h.v.levels.clipping, false);
});
