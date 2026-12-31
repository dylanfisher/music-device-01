// Makes pictures and WAV files from the device with no browser open.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { OfflineAudioContext } from 'node-web-audio-api';
import { fileURLToPath } from 'node:url';
import { replay } from '../core/recorder.js';
import { hex, ROWS, COLS, SCREEN_W, SCREEN_H } from '../core/kit.js';
import { Synth } from '../web/synth.js';

for (const w of [500, 600, 700]) GlobalFonts.registerFromPath(fileURLToPath(new URL(`../node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-${w}-normal.woff2`, import.meta.url)), 'Barlow Semi Condensed');

/** The wide screen above the lit pads and the four small screens, as one PNG. */
export function picture({ ops, pads, words = [], lights = [] }, { width = 1200, show = 'all' } = {}) {
  const screenOnly = show === 'screen', k = width / SCREEN_W, sh = SCREEN_H * k, cell = width / COLS, ph = cell * ROWS, H = screenOnly ? sh : show === 'pads' ? ph : sh + 12 + ph + 56;
  const cv = createCanvas(Math.round(width), Math.round(H)), c = cv.getContext('2d'); c.fillStyle = '#1c1a18'; c.fillRect(0, 0, width, H);
  if (show !== 'pads') { c.save(); c.scale(k, k); c.beginPath(); c.rect(0, 0, SCREEN_W, SCREEN_H); c.clip(); replay(ops, c); c.restore(); }
  if (!screenOnly) {
    const y0 = show === 'pads' ? 0 : sh + 12;
    pads.forEach((v, i) => { c.fillStyle = v < 0 ? '#3a3835' : hex(v); c.beginPath(); c.roundRect((i % COLS) * cell + 3, y0 + Math.floor(i / COLS) * cell + 3, cell - 6, cell - 6, cell * 0.12); c.fill(); });
    if (show !== 'pads') words.forEach((w, i) => { const x = (i * width) / 4 + 6; c.fillStyle = lights[i] || '#2d2a28'; c.beginPath(); c.arc(x + 20, y0 + ph + 30, 14, 0, 7); c.fill(); c.fillStyle = '#e9f6ff'; c.font = '600 24px "Barlow Semi Condensed"'; c.fillText(w, x + 46, y0 + ph + 38, width / 4 - 60); });
  }
  return cv.toBuffer('image/png');
}

/** Plays a list of events into memory. Returns the two channels and how loud they are. */
export async function audio(events, seconds, { rate = 44100, from = 0 } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), syn = new Synth(ctx);
  let count = 0; for (const e of [...events].sort((a, b) => (a.t ?? 0) - (b.t ?? 0))) { const t = Math.max(0, (e.t ?? from) - from); if (t < seconds) { syn.handle(e, t); count++; } }
  const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1);
  let peak = 0, sum = 0, quiet = 0; const win = Math.floor(rate / 20);
  for (let i = 0; i < L.length; i += win) { let s = 0; for (let j = i; j < Math.min(L.length, i + win); j++) { const a = Math.max(Math.abs(L[j]), Math.abs(R[j])); if (a > peak) peak = a; s += (L[j] ** 2 + R[j] ** 2) / 2; } sum += s; if (s / win < 1e-7) quiet += win; }
  const db = v => (v > 1e-9 ? +(20 * Math.log10(v)).toFixed(1) : -120);
  return { L, R, rate, levels: { events: count, peak_dB: db(peak), average_dB: db(Math.sqrt(sum / L.length)), silent_percent: Math.round((100 * quiet) / L.length), clipping: peak > 1 } };
}
export function wav({ L, R, rate }) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
  return b;
}
