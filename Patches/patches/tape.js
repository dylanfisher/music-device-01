import { clamp, mix, hsl, HUE, SC, eachStrip, pluck } from '../core/kit.js';

export default {
  id: 'tape',
  order: 120,
  volume: 4.2,
  recordable: true,
  tab: 'Tape',
  title: 'Tape: eight loops at their own speeds',
  group: 'in between',
  color: '#ffb27a',
  what: 'Each row is a short recording cut into 16 slices. The knob sets how fast that row plays, including backward, so one loop can crawl while another races. Press a pad to jump that row to a different slice, like scrubbing a tape by hand.',
  sound: 'Eight different short voices, from drum to choir. The recordings are invented.',
  fun: 'Each row runs at its own speed, so you can pull one loop loose from the rest.',
  best: 'Loose, layered loops',
  learn: 'Medium',
  learnWhy: 'one knob per loop',
  cost: 'Medium',
  costWhy: 'eight recordings playing at once',
  legend: [
    ['#fff', 'White is where each tape is playing'],
    ['#ffb84d', 'Bright pads are loud slices'],
    ['#33291c', 'Dim pads are quiet ones'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: HUE.map((h, i) => ({
        name: ['Drums', 'Bass', 'Voice', 'Piano', 'Rain', 'Street', 'Bell', 'Choir'][i],
        value: [0.75, 0.75, 0.625, 0.875, 0.35, 0.25, 0.56, 0.69][i],
        show: v => {
          const r = (v - 0.5) * 4;
          return Math.abs(r) < 0.06 ? 'Stopped' : `${r < 0 ? '◀' : '▶'} ${Math.abs(r).toFixed(1)}×`;
        },
        help: 'Speed and direction. The screen scrolls its waveform',
        color: hsl(HUE[i], 95, 66),
      })),

      buttons: { a: { label: 'Reverse', run: () => K.forEach((v, i) => dev.setKnob(i, 1 - v)), help: 'Runs every loop the other way' } },
      layout: ['shift', 'patch', 'a', 'rec'],
      save: ['w', 'p'],

      init() {
        this.w = HUE.map((h, i) =>
          Array.from({ length: 16 }, (_, s) =>
            i === 0
              ? s % 4 === 0
                ? 1
                : s % 2
                  ? 0.25
                  : 0.55
              : clamp(0.5 + 0.45 * Math.sin(s * (0.5 + i * 0.23) + dev.rnd(0, 6)) + dev.rnd(-0.2, 0.2), 0.08),
          ),
        );
        this.p = HUE.map((_, i) => i * 2);
        this.fl = HUE.map(() => 0);
      },
      step() {},
      frame(dt) {
        for (let i = 0; i < 8; i++) {
          const r = (K[i] - 0.5) * 4;
          if (Math.abs(r) < 0.06 || !dev.run) continue;
          const a = Math.floor(this.p[i]);
          this.p[i] = (this.p[i] + ((r * dt * dev.bpm) / 60) * 4 * 0.5 + 16) % 16;
          const b = Math.floor(this.p[i]);
          if (a !== b) {
            const v = this.w[i][b % 16];
            if (v > 0.45)
              pluck(
                dev,
                [55, 55, 220, 330, 880, 140, 660, 262][i] *
                  (1 + (b % 4) * 0.0) *
                  2 ** (SC.Five[b % 5] / 12) *
                  (i < 2 ? 0.75 + 0.25 * Math.abs(r) : Math.abs(r) > 0.9 ? 1 : 0.5),
                v * 0.4,
                i === 0 ? 0.09 : 0.28,
                ['square', 'sawtooth', 'triangle', 'triangle', 'sine', 'sawtooth', 'sine', 'triangle'][i],
                [700, 500, 1600, 2600, 5000, 500, 5000, 1300][i],
              );
          }
        }
      },
      press(x, y) {
        this.p[y] = x;
      },
      pad(x, y) {
        if (Math.floor(this.p[y]) % 16 === x) return '#ffffff';
        const v = this.w[y][x];
        return hsl(HUE[y], mix(35, 95, v), mix(12, 60, v * v));
      },
      strip(c, i) {
        const h = HUE[i];
        for (let y = 6; y < 240; y += 6) {
          const s = (this.p[i] + (y - 123) / 30 + 32) % 16,
            a = Math.floor(s),
            f = s - a,
            v = mix(this.w[i][a], this.w[i][(a + 1) % 16], f) * (0.62 + 0.38 * Math.abs(Math.sin(s * 9.7 + i)));
          c.fillStyle = Math.abs(y - 123) < 4 ? '#fff' : hsl(h, 90, Math.abs(y - 123) < 40 ? 60 : 38);
          c.fillRect(86 - v * 72, y, v * 144, 3.5);
        }
        c.fillStyle = '#fff';
        c.fillRect(0, 121, 14, 5);
        c.fillRect(158, 121, 14, 5);
      },
      screen(c) {
        eachStrip(c, (q, i) => this.strip(q, i));
      },
    };
    return me;
  },
};
