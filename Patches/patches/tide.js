import { TAU, clamp, mix, hsl, dot, eachStrip, STRIP_W, pluck, five } from '../core/kit.js';

const BUOY = [
  [2, 2],
  [6, 5],
  [9, 1],
  [13, 4],
  [4, 6],
  [11, 6],
];

export default {
  id: 'tide',
  order: 100,
  volume: 1.4,
  recordable: true,
  tab: 'Tide',
  title: 'Tide: ripples that ring when they touch',
  group: 'experimental',
  color: '#62d3f2',
  what: 'The pads are a pool of water. Press anywhere to drop a stone, and a ripple spreads across the grid. Whenever a ripple reaches one of the six orange buoys, that buoy plays its note, so where you press decides the melody. All eight screens join into one wide view of the sea. Keep Backbeat on behind it, and its loud kicks and snares drop stones too.',
  sound: 'Soft, pure bell tones that ring out over the water.',
  fun: 'You play by choosing where a ripple starts, so distance becomes rhythm.',
  best: 'Calm, open melodies',
  learn: 'Easy',
  learnWhy: 'press anywhere',
  cost: 'Medium',
  costWhy: 'every pad is recalculated for every ripple',
  legend: [
    ['#35b6e8', 'Blue shows the height of the water, and white is a crest'],
    ['#ff6b4a', 'Orange pads are buoys, each with its own note'],
    ['#0d3a52', 'Dark blue is still water'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        { name: 'Drops', value: 0.45, show: v => (v < 0.03 ? 'Off' : `${(v * 8).toFixed(1)}/bar`), help: 'How often a stone falls by itself' },
        {
          name: 'Speed',
          value: 0.45,
          show: v => `${Math.round(mix(2, 14, v))} pads/s`,
          help: 'How fast ripples travel, so how far apart the notes are',
        },
        { name: 'Fade', value: 0.55, show: v => `${mix(1, 6, v).toFixed(1)} s`, help: 'How long a ripple lasts' },
        { name: 'Swell', value: 0.4, show: v => `${Math.round(v * 100)}%`, help: 'Slow waves underneath, a soft drone' },
        { name: 'Width', value: 0.4, show: v => `${mix(1.5, 6, v).toFixed(1)} pads`, help: 'Distance between crests' },
        { name: 'Tone', value: 0.55, show: v => `${Math.round(mix(400, 5000, v))} Hz`, help: 'How bright the notes are' },
        {
          name: 'Root',
          value: 0.4,
          show: v => ['C', 'D', 'E', 'F', 'G', 'A', 'B'][Math.min(6, Math.floor(v * 7))],
          help: 'The key everything is tuned to',
        },
        { name: 'Hold', value: 0.5, show: v => `${mix(0.2, 2.5, v).toFixed(1)} s`, help: 'How long each note rings' },
      ],

      buttons: { a: { label: 'Calm', run: () => (me.d = []), help: 'Stills the water' } },
      layout: ['shift', 'patch', 'a', 'rec'],
      save: [],

      // what Tide does when another patch says something
      hears: {
        'backbeat.kick': m => m.v > 0.9 && me.drop(3, 6),
        'backbeat.snare': m => m.v > 0.9 && me.drop(12, 2),
      },

      init() {
        this.d = [];
        this.lit = BUOY.map(() => 0);
        [
          [4, 3],
          [12, 5],
        ].forEach(p => this.drop(...p));
      },
      drop(x, y) {
        this.d.push({ x, y, t: dev.now, h: BUOY.map(() => false) });
        if (this.d.length > 7) this.d.shift();
      },
      h(x, y) {
        const sp = mix(2, 14, K[1]),
          fa = mix(1, 6, K[2]),
          wl = mix(1.5, 6, K[4]);
        let v = Math.sin(x * 0.5 + dev.now * 1.1 + y * 0.3) * 0.25 * K[3];
        for (const d of this.d) {
          const a = dev.now - d.t,
            r = Math.hypot(x - d.x, y - d.y),
            q = a * sp - r;
          if (q > 0 && q < wl * 2.2) v += Math.sin((q / wl) * TAU) * Math.exp((-a / fa) * 1.6) * (1 - q / (wl * 2.2)) * 1.3;
        }
        return v;
      },
      step() {
        if (dev.tick % 16 === 0 || dev.random() < K[0] * 0.12) if (K[0] > 0.03) this.drop(Math.floor(dev.rnd(0, 16)), Math.floor(dev.rnd(0, 8)));
      },
      frame(dt) {
        const sp = mix(2, 14, K[1]),
          fa = mix(1, 6, K[2]);
        this.d = this.d.filter(d => dev.now - d.t < fa * 1.8);
        this.lit = this.lit.map(v => Math.max(0, v - dt * 1.6));
        for (const d of this.d)
          BUOY.forEach((b, i) => {
            if (!d.h[i] && (dev.now - d.t) * sp >= Math.hypot(b[0] - d.x, b[1] - d.y)) {
              d.h[i] = true;
              this.lit[i] = 1;
              const a = Math.exp((-(dev.now - d.t) / fa) * 1.6);
              if (a > 0.08)
                pluck(
                  dev,
                  five([5, 7, 8, 10, 12, 14][i], [36, 38, 40, 41, 43, 45, 47][Math.min(6, Math.floor(K[6] * 7))] + 9),
                  0.7 * a,
                  mix(0.2, 2.5, K[7]),
                  'sine',
                  mix(400, 5000, K[5]),
                );
            }
          });
      },
      press(x, y) {
        this.drop(x, y);
      },
      pad(x, y) {
        const b = BUOY.findIndex(p => p[0] === x && p[1] === y);
        if (b >= 0) return hsl(mix(12, 30, this.lit[b]), 100, mix(50, 88, this.lit[b]));
        const v = this.h(x, y);
        return hsl(198, mix(75, 95, clamp(v)), clamp(17 + v * 52, 8, 94));
      },
      strip(c, i) {
        const g = c.createLinearGradient(0, 0, 0, 246);
        g.addColorStop(0, '#04202e');
        g.addColorStop(1, '#0b4a63');
        c.fillStyle = g;
        c.fillRect(0, 0, STRIP_W, 246);
        dot(c, (5.6 - i) * STRIP_W, 54, 30, '#ffd9a8');
        [
          [0.35, '#11708f', 95],
          [0.7, '#1f9cc4', 130],
          [1, '#62d3f2', 168],
        ].forEach(([m, col, y0], L) => {
          c.fillStyle = col;
          c.beginPath();
          c.moveTo(-8, 246);
          for (let p = -8; p <= STRIP_W + 8; p += 8) {
            const gx = ((i + p / STRIP_W) / 8) * 15.9;
            let v = this.h(gx, 1.5 + L * 2.4);
            c.lineTo(p, y0 - v * 46 - Math.sin(gx * 0.9 + dev.now * (0.6 + L * 0.3) + L) * 5);
          }
          c.lineTo(STRIP_W + 8, 246);
          c.fill();
        });
      },
      screen(c) {
        eachStrip(c, (q, i) => this.strip(q, i), { stretch: true });
      },
    };
    return me;
  },
};
