// Everything a patch may import: small maths, color, music and drawing helpers.
// Nothing here knows about a browser, so patches can run anywhere.

export const COLS = 16, ROWS = 8, KNOBS = 8;
export const SCREEN_W = 1920, SCREEN_H = 480;
export const ART = 372; // patches draw above this line, the device writes knob names and values below it
export const TAU = Math.PI * 2;

/* ---------- maths ---------- */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const mod = (a, n) => ((a % n) + n) % n;
/** Turns a knob value from 0 to 1 into a whole number from 0 to n-1. */
export const idx = (v, n) => Math.min(n - 1, Math.floor(v * n));
/** Fades every number in a list toward 0, for flashes. */
export const cool = (a, dt, rate) => { for (let i = 0; i < a.length; i++) a[i] = Math.max(0, a[i] - dt * rate); };

/* ---------- color ---------- */
export const hsl = (h, s, l) => `hsl(${mod(h, 360).toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%)`;
/** Eight colors that stay apart from each other, one per row or knob. */
export const HUE = [8, 28, 46, 150, 176, 200, 268, 328];

/** '#rgb', '#rrggbb' or 'hsl(h s% l%)' to a 24-bit number. Anything else throws. */
const seen = new Map();
export function color24(s) {
  let v = seen.get(s);
  if (v !== undefined) return v;
  v = parse(s);
  if (seen.size > 4000) seen.clear();
  seen.set(s, v);
  return v;
}
function parse(s) {
  if (typeof s !== 'string') throw new Error(`a color must be text or null, got ${s}`);
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (m) return parseInt(m[1].length === 3 ? [...m[1]].map(q => q + q).join('') : m[1], 16);
  m = /^hsl\((-?[\d.]+)[ ,]+([\d.]+)%[ ,]+([\d.]+)%\)$/.exec(s);
  if (!m) throw new Error(`"${s}" is not a color. Use '#rrggbb' or hsl(h, s, l)`);
  const h = mod(+m[1], 360) / 30, S = clamp(m[2] / 100), l = clamp(m[3] / 100), a = S * Math.min(l, 1 - l);
  const f = n => { const k = (n + h) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}
export const hex = n => '#' + n.toString(16).padStart(6, '0');

/* ---------- music ---------- */
export const hz = midi => 440 * 2 ** ((midi - 69) / 12);
export const SC = {
  Minor: [0, 2, 3, 5, 7, 8, 10], Major: [0, 2, 4, 5, 7, 9, 11], Dorian: [0, 2, 3, 5, 7, 9, 10],
  Five: [0, 3, 5, 7, 10], All: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};
/** Semitones above the root for step d of a scale. d may be negative or run past the octave. */
export const deg = (d, scale = SC.Minor) => scale[mod(d, scale.length)] + 12 * Math.floor(d / scale.length);
export const NAME = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = midi => NAME[mod(Math.round(midi), 12)] + (Math.floor(Math.round(midi) / 12) - 1);

/* ---------- drawing, on the 1920 x 480 screen ---------- */
const FONT = (n, w = 600) => `${w} ${n}px "Barlow Semi Condensed",sans-serif`;
export const line = (c, pts, col, w = 4) => {
  c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke();
};
export const dot = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fill(); };
export const box = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
export const text = (c, s, x, y, col, size = 32, align = 'center', weight = 600, maxWidth) => {
  c.fillStyle = col; c.font = FONT(size, weight); c.textAlign = align;
  if (maxWidth) c.fillText(s, x, y, maxWidth); else c.fillText(s, x, y);
};
/** Fills the picture area with a top to bottom blend. */
export const wash = (c, ...stops) => {
  const g = c.createLinearGradient(0, 0, 0, ART);
  stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
  c.fillStyle = g; c.fillRect(0, 0, SCREEN_W, ART);
};
/** For patches that draw one picture per knob. draw(c, i) gets its own 172 x 246 area.
    stretch makes the pictures meet the top and bottom edges, so they can join into one view. */
export const STRIP_W = 172, STRIP_H = 246;
export function eachStrip(c, draw, { stretch = false } = {}) {
  const w = SCREEN_W / 8, k = w / STRIP_W;
  box(c, 0, 0, SCREEN_W, ART, '#000000');
  for (let i = 0; i < 8; i++) {
    c.save();
    c.translate(i * w, stretch ? 0 : (ART - STRIP_H * k) / 2);
    c.scale(k, stretch ? ART / STRIP_H : k);
    c.beginPath(); c.rect(0, 0, STRIP_W, STRIP_H); c.clip();
    draw(c, i);
    c.restore();
  }
}

/* ---------- ready-made sound ---------- */
/** A plain plucked note. dev is the device handle a patch gets. */
export const pluck = (dev, f, vel = 0.6, len = 0.3, type = 'triangle', cut = 2400) =>
  dev.tone({ f, type, v: vel * 0.3, a: 0.006, d: len, cut0: cut, cut: Math.max(120, cut * 0.25), sweep: len, meter: vel * 0.5 });
/** Pitch in Hz of step n on a five-note scale above a root note. */
export const five = (n, root = 45) => hz(root + deg(n, SC.Five));
