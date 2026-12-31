// The page in a real Chrome. Skipped when Chrome isn't installed.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), PORT = 4862, U = `http://localhost:${PORT}/`, T = mkdtempSync(join(tmpdir(), 'visor-')), env = { ...process.env, VISOR_PORT: String(PORT), VISOR_SESSIONS: T };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }).catch(() => null), skip = !browser && 'Chrome is not installed';
let server, page; const errors = [];
const boot = () => new Promise(ok => { server = spawn(process.execPath, [join(ROOT, 'server/device.js')], { env, stdio: 'pipe' }); server.stdout.on('data', b => /running/.test(b) && ok()); });
const api = async (t, a = {}) => (await (await fetch(U + 'api/' + t, { method: 'POST', body: JSON.stringify(a) })).json()).result, status = () => api('status');
const until = async (f, ms = 8000) => { const t = Date.now(); for (;;) { const v = await f().catch(() => 0); if (v) return v; if (Date.now() - t > ms) throw new Error('waited too long for ' + f); await new Promise(r => setTimeout(r, 60)); } };
/** Finds where every control sits on the page, by asking the model what is under each point. */
const map = () => page.evaluate(async () => { const m = await import('/web/model.js'), b = document.getElementById('view').getBoundingClientRect(), hits = {}; for (let y = b.top + 4; y < b.bottom; y += 7) for (let x = b.left + 200; x < b.right - 200; x += 7) { const u = m.pick({ clientX: x, clientY: y }), k = u.pad ? 'pad' + u.pad : u.knob != null ? 'knob' + u.knob : u.btn != null ? 'btn' + u.btn : u.screen ? (u.screen[1] < 1 ? 'art' : 'label' + u.under) : ''; if (k) (hits[k] ||= []).push([x, y]); } return Object.fromEntries(Object.entries(hits).map(([k, l]) => [k, l.reduce((a, h) => [a[0] + h[0] / l.length, a[1] + h[1] / l.length], [0, 0])])); });
before(async () => { if (skip) return; await boot(); page = await browser.newPage({ viewport: { width: 1280, height: 1100 } }); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && !/WebSocket|ERR_CONNECTION/.test(m.text()) && errors.push(m.text())); await page.goto(U); await until(() => page.evaluate(() => document.getElementById('name').textContent)); await page.waitForTimeout(500); });
after(async () => { await browser?.close(); server?.kill(); rmSync(T, { recursive: true, force: true }); });

test('every patch shows its words, knobs and buttons', { skip }, async () => {
  for (const { id, title } of (await api('patches')).patches) { await page.click(`#tabs button[data-id="${id}"]`); await until(async () => (await page.textContent('#name')) === title); assert.equal(await page.locator('#strips > div').count(), 8); assert.equal(await page.locator('#asg > div').count(), 4); assert.equal((await status()).patch, id); }
});
test('pads, knobs, buttons and the screen work with a mouse on the 3D model', { skip }, async () => {
  await page.click('#tabs button[data-id="contour"]'); await until(async () => (await status()).patch === 'contour'); await page.waitForTimeout(300); const spots = await map(), at = async w => { assert.ok(spots[w], 'could not find ' + w); return spots[w]; };
  const a = await at('pad3,4'), b = await at('pad8,2'); await page.mouse.move(...a); await page.mouse.down(); await until(async () => JSON.stringify((await status()).held) === '[[4,5]]'); await page.mouse.move(...b, { steps: 12 }); await until(async () => JSON.stringify((await status()).held) === '[[9,3]]'); await page.mouse.up(); await until(async () => !(await status()).held.length);
  const k = await at('knob1'), was = (await status()).knobs[1].value; await page.mouse.move(...k); await page.mouse.down(); await page.mouse.move(k[0] + 60, k[1], { steps: 6 }); await page.mouse.up(); await until(async () => (await status()).knobs[1].value > was + 0.15);
  const push = (await status()).knobs[5].push; await page.mouse.click(...(await at('knob5'))); await until(async () => (await status()).knobs[5].push !== push); await page.mouse.click(...(await at('btn0'))); await until(async () => (await status()).shift); await page.mouse.click(...(await at('btn0'))); await until(async () => !(await status()).shift);
  const work = async () => (await api('look', { what: 'pads' })).pads.join('|'), before = await work(); await page.mouse.click(...(await at('art'))); await until(async () => (await work()) !== before);
});
test('the keyboard plays pads', { skip }, async () => {
  await page.focus('#view'); await page.keyboard.press('ArrowRight'); await page.keyboard.down(' '); await until(async () => JSON.stringify((await status()).held) === '[[10,5]]'); await page.keyboard.up(' '); await until(async () => !(await status()).held.length);
});
test('sound reaches the speakers', { skip }, async () => {
  await page.evaluate(() => { const C = AudioNode.prototype.connect; window.__a = []; AudioNode.prototype.connect = function (n, ...r) { if (n === this.context.destination) { const m = this.context.createAnalyser(); C.call(this, m); window.__a.push(m); } return C.call(this, n, ...r); }; });
  await page.click('#tabs button[data-id="backbeat"]'); await page.click('#sound'); const loud = () => page.evaluate(() => { const d = new Float32Array(2048); window.__a[0].getFloatTimeDomainData(d); return Math.max(...d) > 0.01; }); for (const id of ['backbeat', 'flock', 'cutup']) { await page.click(`#tabs button[data-id="${id}"]`); await page.waitForTimeout(400); await until(loud); }
});
test('Keep on works from the page', { skip }, async () => {
  await page.click('#tabs button[data-id="backbeat"]'); await until(async () => (await status()).patch === 'backbeat'); await page.click('#keep'); await until(async () => (await status()).kept.includes('backbeat')); await page.click('#tabs button[data-id="tide"]'); await until(() => page.evaluate(() => document.querySelector('#tabs button.kept')?.dataset.id === 'backbeat' && document.getElementById('keep').textContent === 'Keep on'));
  await until(() => page.evaluate(() => { const d = new Float32Array(2048); window.__a[0].getFloatTimeDomainData(d); return Math.max(...d) > 0.01; })); await api('do', { commands: [{ keep: 'backbeat', on: false }] });
});
test('Cutup captures what comes in through the audio input', { skip }, async () => {
  await page.click('#input'); await until(async () => (await status()).stereoInput); await page.waitForTimeout(3000); await api('do', { commands: [{ patch: 'cutup' }, { job: 'a' }] }); assert.deepEqual((await status()).faults, []); await api('sessions', { action: 'save', name: 'in' });
  const { readFileSync } = await import('node:fs'), w = JSON.parse(readFileSync(join(T, 'in.json'))).patches.cutup.work; assert.equal(w.L.$audio, w.R.$audio); // the fake microphone is mono, an invented phrase never is
  await page.click('#input'); await until(async () => !(await status()).stereoInput);
});
test('the MCP can photograph the 3D view', { skip }, async () => { const r = await api('look', { what: 'model', view: 'back' }); assert.ok(r.png.length > 20000); });
test('the page reconnects after a restart', { skip }, async () => {
  await new Promise(r => { server.on('exit', r); server.kill('SIGTERM'); }); await until(async () => /not running/.test(await page.textContent('#alert'))); await boot(); await until(async () => (await page.textContent('#alert')) === ''); await page.click('#tabs button[data-id="rings"]'); await until(async () => (await status()).patch === 'rings');
});
test('it fits a phone', { skip }, async () => { await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); });
test('nothing went wrong in the browser along the way', { skip }, () => assert.deepEqual(errors, []));
