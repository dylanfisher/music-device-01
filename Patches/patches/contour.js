import { ART, TAU, clamp, mix, mod, idx, hsl, hz, deg, line, dot, box, text, wash } from '../core/kit.js';

export default {
  id: 'contour',
  order: 40,
  volume: 2.3,
  tab: 'Contour',
  title: 'Contour: draw a hill, hear an arpeggio',
  group: 'in between',
  color: '#ffd35c',
  what: 'Slide a finger across the pads to draw a line of hills. The arpeggio climbs and falls along it, always landing on notes from the chord you picked in the bottom row. Press a peak again to leave a gap. You can also draw on the wide screen, which is smoother.',
  sound: 'Bright glassy plucks, with a second quieter voice trailing behind.',
  fun: 'You shape a tune with one swipe, and it can never hit a wrong note.',
  best: 'Moving parts and hooks',
  learn: 'Easy',
  learnWhy: 'draw first, adjust later',
  cost: 'Light',
  costWhy: 'short plucks and an echo',
  legend: [
    ['#ffd35c', 'The brightest pad in each column is the note, higher is higher'],
    ['#7a3d66', 'The hill below it is only there to show the shape'],
    ['#fff', 'White is playing now'],
    ['#5cc8ff', 'Bottom row: eight chords. The bright pair is in use'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        {
          name: 'Rate',
          value: 0.65,
          show: v => ['1/4', '1/8 dot', '1/8', '1/16', '1/32'][idx(v, 5)],
          help: 'How fast it walks along the hill. More ticks along the bottom means faster',
          push: { label: () => `Direction: ${['right', 'left', 'both', 'random'][me.dir]}`, run: () => (me.dir = (me.dir + 1) % 4) },
        },
        {
          name: 'Length',
          value: 0.35,
          show: v => `${mix(0.08, 1.2, v).toFixed(2)} s`,
          help: 'How long each pluck rings. The markers stretch',
          push: { label: () => (me.acc ? 'Accents: on' : 'Accents: off'), run: () => (me.acc = !me.acc) },
        },
        {
          name: 'Range',
          value: 0.5,
          show: v => `${1 + idx(v, 4)} oct`,
          help: 'How many octaves fit between valley and peak. Lines show the notes',
          push: { label: () => `Octave: ${['normal', 'up', 'down'][me.oct]}`, run: () => (me.oct = (me.oct + 1) % 3) },
        },
        {
          name: 'Steps',
          value: 1,
          show: v => `${2 + Math.round(v * 14)}`,
          help: 'How much of the hill to use before going around',
          push: { label: 'Shift hill one step', run: () => me.h.unshift(me.h.pop()) },
        },
        {
          name: 'Smooth',
          value: 0,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Wears the hill down toward a gentle slope',
          push: {
            label: 'Keep this shape',
            run: () => {
              me.h = me.h.map((_, i) => me.at(i));
              dev.setKnob(4, 0);
            },
          },
        },
        {
          name: 'Follower',
          value: 0.3,
          show: v => (idx(v, 9) ? `${idx(v, 9)} behind` : 'Off'),
          help: 'A second voice, this many steps behind. Drawn as a thin line',
          push: { label: () => (me.invert ? 'Follower: mirrored' : 'Follower: same way'), run: () => (me.invert = !me.invert) },
        },
        {
          name: 'Tone',
          value: 0.5,
          show: v => `${Math.round(300 * 2 ** (v * 4.6))} Hz`,
          help: 'Brightness. The sky warms up',
          push: { label: () => `Wave: ${['glass', 'reed', 'round'][me.wave]}`, run: () => (me.wave = (me.wave + 1) % 3) },
        },
        {
          name: 'Echo',
          value: 0.4,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Repeats. Shown as ridges behind the hill',
          push: { label: () => `Echo: ${['3 steps', '2 steps', '5 steps'][me.late]}`, run: () => (me.late = (me.late + 1) % 3) },
        },
      ],

      buttons: {
        a: { label: 'Flip', run: () => (me.h = me.h.map(v => (v < 0 ? v : 1 - v))), help: 'Turns peaks into valleys' },
        b: { label: 'Drift', run: () => (me.drift = !me.drift), lit: () => me.drift, help: 'The hill creeps one step sideways on every pass' },
        c: { label: 'Next chord', run: () => (me.chord = (me.chord + 1) % 8), help: 'Moves to the next chord' },
      },
      layout: ['shift', 'a', 'b', 'c'],
      save: ['h', 'chord', 'dir', 'oct', 'acc', 'invert', 'wave', 'late', 'drift'],

      h: [],
      chord: 0,
      n: -1,
      fl: 0,
      dir: 0,
      oct: 0,
      acc: false,
      invert: false,
      wave: 0,
      late: 0,
      drift: false,
      dirn: 1,
      chords: [
        [0, 2, 4, 6],
        [5, 7, 9, 11],
        [3, 5, 7, 9],
        [4, 6, 8, 10],
        [2, 4, 6, 8],
        [6, 8, 10, 12],
        [0, 3, 4, 7],
        [0, 1, 4, 7],
      ],
      cn: ['Am7', 'Fmaj7', 'Dm7', 'Em7', 'Cmaj7', 'G7', 'Asus4', 'Asus2'],
      init() {
        const a = dev.rnd(0.7, 1.6),
          b = dev.rnd(0, 6),
          e = dev.rnd(0.2, 0.5);
        this.h = Array.from({ length: 16 }, (_, i) => clamp(0.5 + 0.38 * Math.sin((i / 16) * TAU * a + b) + e * 0.5 * Math.sin(i * 1.9 + b * 2)));
      },
      steps() {
        return 2 + Math.round(K[3] * 14);
      },
      at(i) {
        const v = this.h[i];
        if (v < 0) return v;
        let s = 0,
          w = 0;
        for (let d = -4; d <= 4; d++) {
          const q = this.h[mod(i + d, 16)];
          if (q < 0) continue;
          const g = Math.exp((-d * d) / 6);
          s += q * g;
          w += g;
        }
        return mix(v, s / w, K[4]);
      },
      tones() {
        const t = [],
          o = 1 + idx(K[2], 4);
        for (let k = 0; k < o; k++) this.chords[this.chord].forEach(d => t.push(deg(d) + 12 * k));
        t.push(this.chords[this.chord][0] < 7 ? deg(this.chords[this.chord][0]) + 12 * o : 0);
        return [...new Set(t)].sort((a, b) => a - b);
      },
      midi(v) {
        const t = this.tones();
        return 45 + [0, 12, -12][this.oct] + t[Math.round(clamp(v) * (t.length - 1))];
      },
      pluck(v, vel, t, second) {
        const m = this.midi(v),
          f = hz(m + (second ? 12 : 0)),
          L = mix(0.08, 1.2, K[1]),
          c = 300 * 2 ** (K[6] * 4.6);
        dev.tone({
          f,
          type: ['triangle', 'sawtooth', 'sine'][this.wave],
          v: (this.wave === 1 ? 0.09 : 0.17) * vel,
          a: 0.003,
          d: L,
          cut: Math.max(200, c * 0.4),
          cut0: c,
          q: 3,
          pan: second ? 0.45 : -0.2,
          t,
        });
        if (this.wave === 0) dev.tone({ f: f * 3, v: 0.03 * vel * K[6] * 2, d: L * 0.35, a: 0.002, pan: second ? 0.45 : -0.2, t });
      },
      note(t) {
        const N = this.steps();
        let i;
        if (this.dir === 3) i = Math.floor(dev.rnd(0, N));
        else {
          i = this.n + (this.dir === 1 ? -1 : this.dir === 2 ? this.dirn : 1);
          if (this.dir === 2 && (i >= N || i < 0)) {
            this.dirn *= -1;
            i = clamp(this.n + this.dirn, 0, N - 1);
          }
          const w = i >= N || i < 0;
          i = mod(i, N);
          if (w && this.drift) this.h.unshift(this.h.pop());
        }
        this.n = i;
        this.t0 = dev.real;
        this.fl = 1;
        const v = this.at(i),
          a = this.acc ? (i % 4 ? 0.45 : 1.15) : 0.85;
        if (v >= 0) this.pluck(v, a, t);
        const b = idx(K[5], 9);
        if (b) {
          const q = this.at(mod(i - b, N));
          if (q >= 0) this.pluck(this.invert ? 1 - q : q, 0.42, t, 1);
        }
      },
      step() {
        const r = [4, 3, 2, 1, 0.5][idx(K[0], 5)];
        if (r === 0.5) {
          this.note(0);
          this.note(dev.tickSec() / 2);
        } else if (mod(dev.tick, r) === 0) this.note(0);
      },
      frame(dt) {
        this.fl = Math.max(0, this.fl - dt * 5);
        dev.fx({ wet: K[7] * 0.55, time: dev.tickSec() * [3, 2, 5][this.late], feedback: 0.2 + K[7] * 0.4 });
      },
      set(x, v, quiet) {
        this.h[x] = clamp(v);
        if (!quiet) this.pluck(clamp(v), 0.6, 0);
      },
      press(x, y) {
        if (y === 7) {
          this.chord = x >> 1;
          [0, 0.5, 1].forEach((v, i) => this.pluck(v, 0.6, i * 0.05));
          return;
        }
        const v = (6 - y) / 6;
        if (this.h[x] >= 0 && Math.round(this.h[x] * 6) === 6 - y) {
          this.h[x] = -1;
          return;
        }
        this.set(x, v);
      },
      slide(x, y, a, b) {
        if (y === 7) {
          if (b === 7 && x >> 1 !== a >> 1) this.press(x, 7);
          return;
        }
        if (b === 7) return;
        const v = (6 - y) / 6,
          v0 = (6 - b) / 6,
          d = Math.abs(x - a);
        for (let i = 1; i <= d; i++) this.set(a + Math.sign(x - a) * i, mix(v0, v, i / d), i < d);
        if (!d) this.set(x, v);
      },
      touch(u, v, first) {
        const x = clamp(Math.floor(u), 0, 15),
          q = clamp(1 - (v - 0.12) / 0.78);
        if (!first && this.tx != null && this.tx !== x) {
          const d = Math.abs(x - this.tx);
          for (let i = 1; i < d; i++) this.set(this.tx + Math.sign(x - this.tx) * i, mix(this.tv, q, i / d), true);
        }
        this.set(x, q, !first && this.tx === x);
        this.tx = x;
        this.tv = q;
      },
      pad(x, y) {
        if (y === 7) {
          const on = x >> 1 === this.chord;
          return hsl(202, on ? 95 : 55, on ? 64 : 18);
        }
        const v = this.at(x),
          out = x >= this.steps();
        if (v < 0) return x === this.n ? hsl(320, 10, 24) : null;
        const t = Math.round(v * 6),
          r = 6 - y;
        if (r > t) return null;
        if (r === t) return out ? hsl(45, 30, 20) : x === this.n && this.fl > 0.1 ? '#ffffff' : hsl(45, 98, 60);
        return out ? null : hsl(318 - (t - r) * 8, 45, x === this.n ? 30 : 15 + r * 1.2);
      },
      screen(c) {
        wash(c, hsl(258, 45, 14 + K[6] * 8), hsl(mix(290, 350, K[6]), 45, 24 + K[6] * 8), hsl(mix(320, 384, K[6]), 62, 34 + K[6] * 14));
        const Y = v => mix(338, 46, v),
          N = this.steps(),
          t = this.tones();
        t.forEach((_, i) => box(c, 0, Y(i / (t.length - 1)) - 1, 1920, 2, 'rgba(255,255,255,.16)'));
        const ridge = (off, sc, col) => {
          c.fillStyle = col;
          c.beginPath();
          c.moveTo(-80, ART);
          for (let i = -1; i <= 16; i++) {
            const v = Math.max(0, this.at(mod(i - off, 16)));
            const x = i * 120 + 60,
              y = Y(v * sc);
            if (i < 0) c.lineTo(x, y);
            else {
              const pv = Math.max(0, this.at(mod(i - 1 - off, 16)));
              c.bezierCurveTo(x - 60, Y(pv * sc), x - 60, y, x, y);
            }
          }
          c.lineTo(2000, ART);
          c.fill();
        };
        if (K[7] > 0.03) {
          c.globalAlpha = Math.min(1, K[7] * 1.2) * 0.5;
          ridge(2, 0.98, '#a24e86');
          c.globalAlpha = Math.min(1, K[7] * 1.2) * 0.6;
          ridge(1, 0.94, '#7f3a74');
          c.globalAlpha = 1;
        }
        ridge(0, 1, '#4a1f4f');
        if (N < 16) box(c, N * 120, 0, 1920 - N * 120, ART, 'rgba(10,4,16,.6)');
        const b = idx(K[5], 9);
        if (b)
          line(
            c,
            Array.from({ length: N }, (_, i) => {
              const q = Math.max(0, this.at(mod(i - b, N)));
              return [i * 120 + 60, Y(this.invert ? 1 - q : q)];
            }),
            '#5cc8ff',
            4,
          );
        for (let i = 0; i < N; i++) {
          const v = this.at(i);
          if (v < 0) continue;
          const x = i * 120 + 60,
            y = Y(v),
            on = i === this.n && this.fl > 0.05;
          box(c, x, y - 4, mix(20, 118, K[1]), 8, on ? '#fff' : '#ffd35c');
          dot(c, x, y, on ? 15 + this.fl * 9 : 12, on ? '#fff' : '#ffd35c');
        }
        {
          const n = [4, 16 / 3, 8, 16, 32][idx(K[0], 5)];
          for (let i = 0; i < n; i++) box(c, (i * 1920) / n + 4, 350, 6, 18, '#ffd9a0');
        }
        text(c, this.cn[this.chord], 22, 54, '#fff', 46, 'left', 700);
      },
    };
    return me;
  },
};
