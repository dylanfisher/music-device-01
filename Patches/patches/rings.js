import { ROWS, TAU, hsl, HUE, line, dot, eachStrip, pluck, five } from '../core/kit.js';

const LEN = [16, 16, 12, 10, 9, 7, 6, 5];

export default {
  id: 'rings',
  order: 90,
  volume: 1.5,
  recordable: true,
  tab: 'Rings',
  title: 'Rings: eight loops of different lengths',
  group: 'experimental',
  color: '#ffb27a',
  what: 'Each row of pads is one loop, but the rows have different lengths, from 16 steps down to 5. They slide in and out of phase, so the pattern takes a very long time to repeat exactly. Press a pad to shift that row so it starts there.',
  sound: 'Short plucks, with buzzy odd rows and rounder even ones.',
  fun: 'It keeps finding combinations you did not plan, because the rows never line up the same way for long.',
  best: 'Slowly shifting patterns',
  learn: 'Easy',
  learnWhy: 'one row, one loop',
  cost: 'Light',
  costWhy: 'eight short voices and a clock',
  legend: [
    ['#ff7a4d', 'A bright pad plays a sound. Every row has its own color'],
    ['#5a3a2e', 'A dim pad is a silent step inside the loop'],
    ['#fff', 'White is the step playing right now'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: LEN.map((n, i) => ({
        name: `Row ${i + 1}`,
        value: [4, 7, 5, 3, 4, 3, 2, 2][i] / n,
        show: v => `${Math.round(v * n)} of ${n}`,
        help: 'How many steps play, spread evenly. The screen shows the loop as a circle',
        color: hsl(HUE[i], 95, 66),
      })),

      buttons: {
        a: {
          label: 'Line up',
          run: () => {
            me.rot = LEN.map(() => 0);
            dev.restart();
          },
          help: 'Starts every loop from its first step together',
        },
      },
      layout: ['shift', 'patch', 'play', 'rec'],
      save: ['rot'],

      init() {
        this.rot = LEN.map(() => Math.floor(dev.rnd(0, 4)));
        this.fl = LEN.map(() => 0);
      },
      on(r, s) {
        const n = LEN[r],
          p = Math.round(K[r] * n);
        return (((((s - this.rot[r]) % n) + n) % n) * p) % n < p;
      },
      step() {
        for (let r = 0; r < ROWS; r++) {
          const s = dev.tick % LEN[r];
          if (this.on(r, s)) {
            this.fl[r] = 1;
            pluck(dev, five(11 - r + (s % 3 ? 0 : 2), 40), 0.55, r > 5 ? 0.5 : 0.24, r % 2 ? 'square' : 'triangle', 900 + r * 260);
          }
        }
      },
      frame(dt) {
        this.fl = this.fl.map(v => Math.max(0, v - dt * 5));
      },
      press(x, y) {
        if (x < LEN[y]) this.rot[y] = x;
        pluck(dev, five(11 - y, 40), 0.6);
      },
      pad(x, y) {
        const n = LEN[y];
        if (x >= n) return null;
        const h = HUE[y],
          here = dev.tick % n === x;
        if (here) return this.on(y, x) ? '#ffffff' : '#9a958c';
        return this.on(y, x) ? hsl(h, 95, 58) : hsl(h, 45, 20);
      },
      strip(c, i) {
        const n = LEN[i],
          h = HUE[i],
          cx = 86,
          cy = 124,
          R = 66,
          P = [];
        for (let s = 0; s < n; s++) {
          const a = (s / n) * TAU - TAU / 4,
            x = cx + R * Math.cos(a),
            y = cy + R * Math.sin(a);
          if (this.on(i, s)) P.push([x, y]);
        }
        if (P.length > 1) {
          c.fillStyle = hsl(h, 80, 14 + this.fl[i] * 26);
          c.beginPath();
          P.forEach((p, j) => (j ? c.lineTo(...p) : c.moveTo(...p)));
          c.closePath();
          c.fill();
          line(c, [...P, P[0]], hsl(h, 90, 55), 4);
        }
        for (let s = 0; s < n; s++) {
          const a = (s / n) * TAU - TAU / 4,
            x = cx + R * Math.cos(a),
            y = cy + R * Math.sin(a),
            o = this.on(i, s);
          dot(c, x, y, o ? 9 : 5, o ? hsl(h, 95, 62) : '#4b4a46');
        }
        const a = ((dev.tick % n) / n) * TAU - TAU / 4;
        line(
          c,
          [
            [cx, cy],
            [cx + R * Math.cos(a), cy + R * Math.sin(a)],
          ],
          '#fff',
          4,
        );
      },
      screen(c) {
        eachStrip(c, (q, i) => this.strip(q, i));
      },
    };
    return me;
  },
};
