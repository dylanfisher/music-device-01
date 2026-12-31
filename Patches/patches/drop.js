import { clamp, mix, hsl, HUE, line, dot, eachStrip, STRIP_W, pluck, five } from '../core/kit.js';

export default {
  id: 'drop',
  order: 130,
  volume: 2.5,
  recordable: true,
  tab: 'Drop',
  title: 'Drop: rhythm from bouncing balls',
  group: 'experimental',
  color: '#ffb27a',
  what: 'Eight balls fall down the grid, one for each pair of columns. Each plays its note when it lands. A high drop takes longer to come back than a low one, so the rhythm comes from gravity, not from a clock. Press a pad to drop that ball from that height.',
  sound: 'Round plucks that get brighter the higher the drop.',
  fun: 'You set heights, and gravity sets the rhythm.',
  best: 'Rhythms with no grid',
  learn: 'Easy',
  learnWhy: 'high is slow, low is fast',
  cost: 'Light',
  costWhy: 'eight short voices',
  legend: [
    ['#ff7ab8', 'Each ball has its own color, matching the screen above it'],
    ['#fff', 'The bottom row flashes white when a ball lands'],
    ['#4a2338', 'A fading trail shows where the ball has just been'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: HUE.map((h, i) => ({
        name: ['A', 'C', 'D', 'E', 'G', 'A', 'C', 'D'][i] + (i < 5 ? ' low' : ' high'),
        value: [1, 0.82, 0.66, 0.9, 0.5, 0.74, 0.4, 0.58][i],
        show: v => `${(v * 7).toFixed(1)} pads`,
        help: 'How high this ball bounces. The screen traces its path',
        color: hsl(HUE[i], 95, 66),
      })),

      buttons: {
        a: {
          label: 'Together',
          run: () => {
            me.t = HUE.map(() => 0);
          },
          help: 'Drops every ball at the same moment',
        },
      },
      layout: ['shift', 'patch', 'a', 'rec'],
      save: [],

      init() {
        this.t = HUE.map(() => dev.rnd(0, 0.6));
        this.fl = HUE.map(() => 0);
        this.tr = HUE.map(() => []);
      },
      per(i) {
        return 0.3 + Math.sqrt(K[i]) * 1.1;
      },
      y(i, t = this.t[i]) {
        const q = t / this.per(i);
        return K[i] * 7 * 4 * q * (1 - q);
      },
      step() {},
      frame(dt) {
        for (let i = 0; i < 8; i++) {
          this.fl[i] = Math.max(0, this.fl[i] - dt * 4);
          if (dev.run && K[i] > 0.03) {
            this.t[i] += (dt * dev.bpm) / 104;
            if (this.t[i] >= this.per(i)) {
              this.t[i] %= this.per(i);
              this.fl[i] = 1;
              pluck(dev, five(i + 5, 33), 0.35 + K[i] * 0.4, 0.5, 'triangle', 1200 + K[i] * 3000);
            }
          }
        }
      },
      press(x, y) {
        const i = x >> 1;
        dev.setKnob(i, clamp((7 - y) / 7, 0.05, 1));
        this.t[i] = this.per(i) / 2;
      },
      pad(x, y) {
        const i = x >> 1,
          b = this.y(i),
          r = 7 - y;
        if (r === 0 && this.fl[i] > 0.1) return hsl(HUE[i], 60, mix(40, 97, this.fl[i]));
        const d = Math.abs(b - r);
        if (d < 0.55) return hsl(HUE[i], 95, 64);
        const back = this.y(i, Math.max(0, this.t[i] - 0.12));
        if (Math.abs(back - r) < 0.6) return hsl(HUE[i], 55, 24);
        if (r === 0) return hsl(HUE[i], 30, 15);
        return null;
      },
      strip(c, i) {
        const h = HUE[i],
          P = [];
        for (let x = 0; x <= 172; x += 4) {
          let t = this.t[i] - (150 - x) / 90,
            p = this.per(i);
          t = ((t % p) + p) % p;
          P.push([x, 226 - this.y(i, t) * 28]);
        }
        line(
          c,
          P.filter(p => p[0] <= 150),
          hsl(h, 60, 34),
          4,
        );
        dot(c, 150, 226 - this.y(i) * 28, 14, hsl(h, 95, 64));
        c.fillStyle = this.fl[i] > 0.1 ? '#fff' : hsl(h, 50, 40);
        c.fillRect(0, 238, STRIP_W, 5);
      },
      screen(c) {
        eachStrip(c, (q, i) => this.strip(q, i));
      },
    };
    return me;
  },
};
