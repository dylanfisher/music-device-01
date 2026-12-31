import { ART, clamp, mix, mod, cool, hsl, box } from '../core/kit.js';

export default {
  id: 'backbeat',
  order: 10,
  volume: 1,
  tab: 'Backbeat',
  title: 'Backbeat: a drum step sequencer',
  group: 'traditional',
  color: '#ffb27a',
  what: 'Eight drums, sixteen steps. Each row of pads is one drum, with the kick at the bottom. Press a pad for a loud hit, again for a soft hit, and again to clear it. Slide along a row to fill it.',
  sound: 'Short, dry drums made from sine sweeps and noise.',
  fun: 'You hear every press on the next pass, and Ghosts adds quiet hits you would not have thought of.',
  best: 'Beats in a few seconds',
  learn: 'Easy',
  learnWhy: 'one row, one drum',
  cost: 'Light',
  costWhy: 'eight short voices and a clock',
  legend: [
    ['#ff7a4d', 'Bright pads are loud hits. Every drum has its own color'],
    ['#7a3a26', 'Darker pads are soft hits'],
    ['#fff', 'White pads are sounding right now'],
    ['#3b3f3e', 'Gray marks the step being played'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        {
          name: 'Kick',
          value: 0.35,
          show: v => `${Math.round(mix(38, 85, v))} Hz`,
          help: 'Pitch of the kick. The bottom shapes get shorter as it rises',
          push: { label: () => (me.mute[0] ? 'Unmute kick' : 'Mute kick'), run: () => (me.mute[0] ^= 1) },
        },
        {
          name: 'Snare',
          value: 0.4,
          show: v => `${Math.round(mix(60, 420, v))} ms`,
          help: 'How long the snare and clap ring. Their shapes stretch',
          push: { label: () => (me.mute[1] ? 'Unmute snares' : 'Mute snares'), run: () => (me.mute[1] ^= 1) },
        },
        {
          name: 'Hats',
          value: 0.25,
          show: v => `${Math.round(mix(25, 380, v))} ms`,
          help: 'Closed to open for hat and shaker',
          push: { label: () => (me.mute[2] ? 'Unmute hats' : 'Mute hats'), run: () => (me.mute[2] ^= 1) },
        },
        {
          name: 'Perc',
          value: 0.45,
          show: v => `${v >= 0.5 ? '+' : '−'}${Math.abs(Math.round((v - 0.5) * 24))} semi`,
          help: 'Tunes the tom, block and bell together',
          push: { label: () => (me.mute[3] ? 'Unmute perc' : 'Mute perc'), run: () => (me.mute[3] ^= 1) },
        },
        {
          name: 'Swing',
          value: 0.25,
          show: v => (v < 0.02 ? 'Straight' : `${Math.round(50 + v * 20)}%`),
          help: 'Delays every second step. The hits slide right',
          push: { label: 'Back to straight', run: () => dev.setKnob(4, 0) },
        },
        {
          name: 'Ghosts',
          value: 0.2,
          show: v => (v < 0.02 ? 'Off' : `${Math.round(v * 100)}%`),
          help: 'Adds quiet extra hits, drawn as outlines',
          push: {
            label: 'Keep these ghosts',
            run: () => {
              const G = me.g[me.bank];
              me.ghost.forEach((r, y) =>
                r.forEach((q, s) => {
                  if (me.isGhost(y, s)) G[y][s] = 1;
                }),
              );
            },
          },
        },
        {
          name: 'Crunch',
          value: 0.15,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Overdrive for the whole kit. The shapes grow teeth',
          push: { label: () => (me.dull ? 'Open the filter' : 'Muffle the kit'), run: () => (me.dull = !me.dull) },
        },
        {
          name: 'Length',
          value: 1,
          show: v => `${4 + Math.round(v * 12)} steps`,
          help: 'Where the pattern turns around. Steps past it go dark',
          push: { label: 'Back to 16', run: () => dev.setKnob(7, 1) },
        },
      ],

      buttons: {
        a: {
          label: 'Fill',
          run: () => (me.fill = 16 - mod(dev.tick, 16)),
          lit: () => me.fill > 0,
          help: 'Plays a rolling fill until the end of the bar',
        },
        b: { label: () => (me.bank ? 'Beat B' : 'Beat A'), run: () => (me.bank ^= 1), lit: () => me.bank, help: 'Switches between two stored beats' },
        c: {
          label: 'Vary',
          run: () => {
            const G = me.g[me.bank];
            for (let i = 0; i < 4; i++) {
              const y = Math.floor(dev.rnd(0, 7)),
                s = Math.floor(dev.rnd(0, 16));
              G[y][s] = G[y][s] ? 0 : dev.pick([1, 2]);
            }
          },
          help: 'Changes four random hits, never the kick',
        },
      },
      layout: ['shift', 'a', 'b', 'play'],
      save: ['g', 'bank', 'mute', 'ghost', 'dull'],

      names: ['Bell', 'Shaker', 'Block', 'Tom', 'Clap', 'Hat', 'Snare', 'Kick'],
      hue: [46, 150, 176, 200, 268, 328, 28, 8],
      grp: [3, 2, 3, 3, 1, 2, 1, 0],
      mute: [0, 0, 0, 0],
      dull: false,
      bank: 0,
      fill: 0,
      fl: Array(8).fill(0),
      ghost: [],
      len() {
        return 4 + Math.round(K[7] * 12);
      },
      swing() {
        return K[4] * 0.4;
      },
      init() {
        const T = [
          [
            '........o.......',
            'o.o.o.o.o.o.o.o.',
            '......x.......o.',
            '..............xo',
            '....x.......x...',
            'x.x.x.x.x.x.x.xo',
            '....x..o....x...',
            'x.....x.x.......',
          ],
          [
            '..o.......o.....',
            'oooooooooooooooo',
            '...x..x....x....',
            '..........x..x..',
            '............x...',
            '..x...x...x...x.',
            '....x.......x..o',
            'x..x....x..x....',
          ],
        ];
        const make = t => t.map((r, y) => [...r].map(q => (q === 'x' ? 2 : q === 'o' ? 1 : 0)));
        if (!this.g) this.g = T.map(make);
        else {
          const G = this.g[this.bank];
          for (let y = 0; y < 8; y++)
            for (let s = 0; s < 16; s++) {
              const on = [
                0.06,
                0.5,
                0.1,
                0.08,
                s % 8 === 4 ? 0.6 : 0.03,
                s % 2 ? 0.25 : 0.9,
                s % 8 === 4 ? 0.95 : 0.07,
                s === 0 ? 1 : s % 8 === 0 ? 0.7 : s % 2 ? 0.05 : 0.2,
              ][y];
              G[y][s] = dev.random() < on ? (dev.random() < 0.6 ? 2 : 1) : 0;
            }
        }
        this.ghost = T[0].map(() => Array.from({ length: 16 }, () => dev.random()));
        this.fl.fill(0);
      },
      isGhost(y, s) {
        return y !== 7 && !this.g[this.bank][y][s] && this.ghost[y][s] < K[5] * 0.45;
      },
      play(y, v, t = 0) {
        this.fl[y] = 1;
        const m = 2 ** ((K[3] - 0.5) * 2),
          L = 'drive';
        if (y === 7)
          dev.tone({ f: mix(38, 85, K[0]), f0: mix(150, 260, K[0]), slide: 0.07, v: 0.62 * v, a: 0.002, d: mix(0.42, 0.2, K[0]), t, bus: L });
        if (y === 6) {
          dev.noise({ v: 0.24 * v, d: mix(0.06, 0.42, K[1]), type: 'bandpass', f: 2400, q: 0.6, t, bus: L });
          dev.tone({ f: 185, f0: 270, v: 0.26 * v, d: 0.11, t, type: 'triangle', bus: L });
        }
        if (y === 5) dev.noise({ v: 0.11 * v, d: mix(0.025, 0.38, K[2]), f: 8200, t, pan: 0.2, bus: L });
        if (y === 4)
          for (let i = 0; i < 3; i++)
            dev.noise({
              v: 0.2 * v,
              d: i < 2 ? 0.02 : mix(0.06, 0.42, K[1]),
              type: 'bandpass',
              f: 1500,
              q: 1.4,
              t: t + i * 0.012,
              pan: -0.15,
              bus: L,
            });
        if (y === 3) dev.tone({ f: 118 * m, f0: 190 * m, slide: 0.1, v: 0.36 * v, d: 0.28, t, pan: -0.3, bus: L });
        if (y === 2) dev.tone({ f: 720 * m, f0: 980 * m, slide: 0.01, v: 0.17 * v, d: 0.06, t, type: 'triangle', pan: 0.35, bus: L });
        if (y === 1) dev.noise({ v: 0.08 * v, a: 0.018, d: mix(0.025, 0.25, K[2]), type: 'bandpass', f: 5200, q: 1.2, t, pan: -0.4, bus: L });
        if (y === 0) {
          dev.tone({ f: 540 * m, v: 0.07 * v, d: 0.3, t, type: 'triangle', pan: 0.4, bus: L });
          dev.tone({ f: 811 * m, v: 0.05 * v, d: 0.22, t, type: 'triangle', pan: 0.4, bus: L });
        }
      },
      /** Lets other patches know a drum was hit: 'kick', 'snare', 'hat' and so on, with its loudness. */
      tell(y, v) {
        dev.send(this.names[y].toLowerCase(), { v });
      },
      step() {
        const s = mod(dev.tick, this.len()),
          G = this.g[this.bank],
          hits = [];
        for (let y = 0; y < 8; y++) {
          if (this.mute[this.grp[y]]) continue;
          const v = G[y][s];
          const loud = v ? (v === 2 ? 1 : 0.42) : this.isGhost(y, s) ? 0.22 : 0;
          if (!loud) continue;
          this.play(y, loud);
          hits.push([y, loud]);
        }
        if (this.fill > 0) {
          this.fill--;
          const p = 1 - this.fill / 16;
          if (dev.random() < 0.5 + p * 0.4) this.play(p > 0.6 ? 3 : 6, 0.35 + p * 0.4);
          if (p > 0.5) this.play(p > 0.75 ? 6 : 2, 0.4, dev.tickSec() / 2);
        }
        if (mod(dev.tick, 64) === 0) this.ghost = this.ghost.map(r => r.map(q => (dev.random() < 0.2 ? dev.random() : q)));
        for (const h of hits) this.tell(...h);
      },
      frame(dt) {
        cool(this.fl, dt, 6);
        dev.fx({ wet: 0.04, time: 0.25, feedback: 0.2, drive: K[6], driveCut: this.dull ? 700 : mix(12000, 6500, K[6]) });
      },
      press(x, y) {
        const G = this.g[this.bank];
        this.paint = G[y][x] = [2, 0, 1][G[y][x]];
        if (!this.paint) return;
        const v = this.paint === 2 ? 1 : 0.42;
        this.play(y, v);
        this.tell(y, v);
      },
      slide(x, y) {
        this.g[this.bank][y][x] = this.paint;
      },
      touch(u, v, first) {
        if (first) {
          const y = clamp(Math.floor(v * 8), 0, 7);
          this.press(clamp(Math.floor(u), 0, 15), y);
        }
      },
      pad(x, y) {
        const v = this.g[this.bank][y][x],
          h = this.hue[y],
          L = this.len(),
          here = dev.tick >= 0 && mod(dev.tick, L) === x,
          m = this.mute[this.grp[y]];
        if (x >= L) return v ? hsl(h, 30, 12) : null;
        if (here && v && this.fl[y] > 0.15) return '#ffffff';
        if (v) return m ? hsl(h, 25, 18) : hsl(h, 95, v === 2 ? 58 : 28);
        if (here) return hsl(170, 8, 30);
        if (this.isGhost(y, x) && !m) return hsl(h, 50, 13);
        return null;
      },
      screen(c) {
        box(c, 0, 0, 1920, ART, '#141210');
        const L = this.len(),
          lh = ART / 8,
          ln = [null, K[2], 0, 0, K[1], K[2], K[1], 1 - K[0]];
        for (let s = 0; s < 16; s++) if (s % 4 === 0) box(c, s * 120, 0, 118, ART, s % 8 ? '#1b1816' : '#211d1a');
        for (let y = 0; y < 8; y++) {
          const m = this.mute[this.grp[y]],
            mid = (y + 0.5) * lh,
            h = this.hue[y];
          c.globalAlpha = 0.55;
          box(c, 0, y * lh + 1, 1920, lh - 2, hsl(h, m ? 8 : 42, this.fl[y] > 0.1 ? 22 : 13));
          c.globalAlpha = 1;
          for (let s = 0; s < 16; s++) {
            const v = this.g[this.bank][y][s],
              g = !v && this.isGhost(y, s);
            if (!v && !g) continue;
            const x = s * 120 + 6 + (s % 2 ? this.swing() * 120 : 0),
              w = [
                90,
                mix(30, 150, K[2]),
                36 + (1 - K[3]) * 20,
                80 + (1 - K[3]) * 30,
                mix(40, 170, K[1]),
                mix(26, 190, K[2]),
                mix(40, 190, K[1]),
                mix(210, 110, K[0]),
              ][y],
              a = v === 2 ? 21 : v === 1 ? 12 : 9,
              hit = dev.tick >= 0 && mod(dev.tick, L) === s && this.fl[y] > 0.1,
              teeth = K[6] * 7;
            c.globalAlpha = s >= L ? 0.18 : m ? 0.25 : 1;
            c.beginPath();
            c.moveTo(x, mid - a);
            for (let i = 1; i <= 12; i++) {
              const q = i / 12;
              c.lineTo(x + w * q, mid - a * (1 - q) ** 1.6 - (i % 2 ? teeth * (1 - q) : 0));
            }
            for (let i = 12; i >= 0; i--) {
              const q = i / 12;
              c.lineTo(x + w * q, mid + a * (1 - q) ** 1.6 + (i % 2 ? teeth * (1 - q) : 0));
            }
            c.closePath();
            if (g) {
              c.strokeStyle = hsl(h, 60, 50);
              c.lineWidth = 3;
              c.stroke();
            } else {
              c.fillStyle = hit ? '#fff' : hsl(h, 92, v === 2 ? 60 : 40);
              c.fill();
            }
            c.globalAlpha = 1;
          }
        }
        if (L < 16) {
          box(c, L * 120, 0, 1920 - L * 120, ART, 'rgba(0,0,0,.45)');
          box(c, L * 120 - 4, 0, 6, ART, '#ffb27a');
        }
        if (dev.tick >= 0) box(c, (mod(dev.tick, L) + dev.phase) * 120, 0, 6, ART, '#fff');
      },
    };
    return me;
  },
};
