// One set of commands for everything that plays the device: the page, the MCP and rehearsals.
// Counting starts at 1, as on the real synth: column 1, row 1 is the back left pad.
import { clamp, COLS, ROWS } from './kit.js';

const xy = p => { if (!Array.isArray(p) || p.length !== 2) throw new Error('A pad is written [column, row], for example [1, 8]'); return [p[0] - 1, p[1] - 1]; };
const pads = v => (Array.isArray(v?.[0]) ? v : [v]).map(xy);
const need = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${what} must be a number, got ${JSON.stringify(v)}`); return v; };
const point = p => [need(p?.[0], 'Touch x') * COLS, need(p?.[1], 'Touch y')];

export const COMMANDS = {
  press: (d, v, c, who) => { const list = pads(v); list.forEach(p => d.padAt(...p)); list.forEach(p => d.press(...p, who)); },
  release: (d, v) => { if (v === 'all') d.liftAll('mcp'); else pads(v).forEach(p => d.lift(...p)); },
  tap: (d, v, c, who) => { const list = pads(v); list.forEach(p => d.padAt(...p)); list.forEach(p => d.press(...p, who)); d.later(c.hold ?? 0.12, () => list.forEach(p => d.lift(...p))); },
  /** A finger drawn through a list of pads. The pads in between are filled in. */
  slide: (d, v, c, who) => {
    const at = pads(v); at.forEach(p => d.padAt(...p)); const path = [at[0]];
    for (let i = 1; i < at.length; i++) { const [a, b] = at[i - 1], [x, y] = at[i], n = Math.max(Math.abs(x - a), Math.abs(y - b)); for (let k = 1; k <= n; k++) path.push([Math.round(a + ((x - a) * k) / n), Math.round(b + ((y - b) * k) / n)]); }
    d.press(...path[0], who);
    path.slice(1).forEach((p, i) => d.later((i + 1) * 0.03, () => { if (d.held.has(path[i].join(','))) d.slide(...p, ...path[i], who); }));
    if (!c.stay) d.later(path.length * 0.03 + 0.05, () => d.lift(...path.at(-1)));
  },
  move: (d, v, c, who) => { const [a, b] = pads(v); d.slide(...b, ...a, who); },
  knob: (d, v, c) => { d.knobAt(v - 1); d.setKnob(v - 1, c.by !== undefined ? d.cur.K[v - 1] + need(c.by, 'by') : need(c.to, 'to')); },
  push: (d, v) => { if (!d.pushKnob(v - 1)) throw new Error(`Pushing knob ${v} does nothing in ${d.cur.id}`); },
  button: (d, v) => d.pushButton(v - 1),
  job: (d, v) => d.act(v),
  assign: (d, v, c) => d.assign(v - 1, c.job),
  /** Touches the picture on the wide screen: [x, y] from 0 to 1, or a list of points to draw through. */
  touch: (d, v) => {
    const at = (Array.isArray(v?.[0]) ? v : [v]).map(point); d.touch(...at[0], true);
    let k = 0; for (let i = 1; i < at.length; i++) { const [a, b] = at[i - 1], [x, y] = at[i], n = Math.max(1, Math.ceil(Math.abs(x - a) * 2)); for (let q = 1; q <= n; q++) d.later(++k * 0.02, () => d.touch(a + ((x - a) * q) / n, b + ((y - b) * q) / n, false)); }
    d.later(k * 0.02 + 0.08, () => d.untouch());
  },
  touchDown: (d, v) => d.touch(...point(v), true),
  touchMove: (d, v) => d.touch(...point(v), false),
  touchUp: d => d.untouch(),
  midi: (d, v) => d.midi(v),
  patch: (d, v) => { if (v !== d.cur.id) d.choose(v); },
  /** Keeps a patch playing behind the others: true for the one in front, or its id. { keep: 'tide', on: false } lets it go. */
  keep: (d, v, c) => { if (typeof v === 'string') d.keep(v, c.on ?? true); else d.keep(d.cur.id, !!v); },
  play: (d, v) => { d.run = !!v; },
  bpm: (d, v) => { d.bpm = clamp(need(v, 'bpm'), 40, 240); },
  double: (d, v) => { d.fast = !!v; },
  shift: (d, v) => { d.shift = !!v; },
};
/** Runs one command, such as { knob: 2, to: 0.5 }. */
export function perform(device, cmd, who = 'local') {
  const name = Object.keys(cmd || {}).find(k => k in COMMANDS);
  if (!name) throw new Error(`I don't know the command ${JSON.stringify(cmd)}. Commands: ${Object.keys(COMMANDS).join(', ')}`);
  device.at = device.real;
  COMMANDS[name](device, cmd[name], cmd, who);
  return name;
}

/** The pads as eight lines of text. A dot is an unlit pad, the rest are short color codes. */
export const padText = list => Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => { const v = list[y * COLS + x]; return v < 0 ? ' · ' : [16, 8, 0].map(s => ((v >> s) & 255) >> 4).map(q => q.toString(16)).join(''); }).join(' '));
