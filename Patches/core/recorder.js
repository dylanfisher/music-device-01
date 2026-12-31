// The screen a patch draws on. It takes the everyday canvas calls and stores them as a plain list,
// so the same picture can be shown in the browser, saved as a PNG by the server, or drawn on the real synth.
import { color24, hex } from './kit.js';

const CALLS = ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo',
  'arc', 'ellipse', 'rect', 'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'translate', 'rotate', 'scale'];
const PROPS = ['fillStyle', 'strokeStyle', 'lineWidth', 'lineJoin', 'lineCap', 'font', 'textAlign', 'globalAlpha'];
export const OPS = [...CALLS, ...PROPS, 'linear', 'radial', 'stop'];
const N = Object.fromEntries(OPS.map((k, i) => [k, i]));

class Gradient {
  constructor(rec, id) { this.rec = rec; this.id = id; }
  addColorStop(at, col) { this.rec.put('stop', this.id, at, paint(col)); }
}
const paint = v => (typeof v === 'string' && v.startsWith('hsl(') ? hex(color24(v)) : v);

export class Recorder {
  constructor() { this.ops = []; this.grads = 0; this.depth = 0; this.now = {}; this.stack = []; Object.preventExtensions(this); }
  put(name, ...args) {
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (typeof a !== 'number') continue;
      if (!Number.isFinite(a)) throw new Error(`screen: ${name} was given ${a}`);
      args[i] = Math.round(a * 1000) / 1000;
    }
    this.ops.push([N[name], ...args]);
  }
  createLinearGradient(...a) { const id = this.grads++; this.put('linear', id, ...a); return new Gradient(this, id); }
  createRadialGradient(...a) { const id = this.grads++; this.put('radial', id, ...a); return new Gradient(this, id); }
}
for (const k of CALLS) Recorder.prototype[k] = function (...a) {
  if (k === 'save') { this.depth++; this.stack.push({ ...this.now }); }
  if (k === 'restore') {
    if (!this.depth) throw new Error('screen: restore() without save()');
    this.depth--; this.now = this.stack.pop();
  }
  if ((k === 'arc' && a[2] < 0) || (k === 'ellipse' && (a[2] < 0 || a[3] < 0))) throw new Error(`screen: ${k} was given a negative radius`);
  this.put(k, ...a);
};
for (const k of PROPS) Object.defineProperty(Recorder.prototype, k, {
  get() { return this.now[k]; },
  set(v) {
    if (this.now[k] === v) return; // unchanged settings are not sent again
    this.now[k] = v;
    this.put(k, v instanceof Gradient ? { g: v.id } : paint(v));
  },
});

/** Draws a recorded list on any real canvas. */
export function replay(ops, ctx) {
  const grads = [];
  ctx.save();
  for (const [n, ...a] of ops) {
    const k = OPS[n];
    if (n < CALLS.length) ctx[k](...a);
    else if (k === 'linear') grads[a[0]] = ctx.createLinearGradient(...a.slice(1));
    else if (k === 'radial') grads[a[0]] = ctx.createRadialGradient(...a.slice(1));
    else if (k === 'stop') grads[a[0]].addColorStop(a[1], a[2]);
    else ctx[k] = a[0] && a[0].g !== undefined ? grads[a[0].g] : a[0];
  }
  ctx.restore();
}
