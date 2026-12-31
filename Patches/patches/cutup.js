import { ART, TAU, clamp, mix, mod, hsl, hz, box, text } from '../core/kit.js';

const RATE = 22050;
const SLICE = 0.3;

export default {
  id: 'cutup',
  order: 50,
  volume: 2.6,
  tab: 'Cutup',
  title: 'Cutup: slice what you just played and rearrange it',
  group: 'in between',
  color: '#ffcf40',
  what: 'The synth captures one bar from the stereo input and cuts it into eight colored slices. Left to right on the pads is time, and the row chooses which slice plays. A straight diagonal is the original. Move one pad and you have a remix. With no input connected, the phrase is invented for you.',
  sound: 'Plucked strings and knocks, chopped from a short recording.',
  fun: 'Something you played a moment ago comes back as something you would never have played.',
  best: 'Remixing guitar, voice or records',
  learn: 'Medium',
  learnWhy: 'the diagonal is your map',
  cost: 'Medium',
  costWhy: 'needs clean, quick stereo recording',
  legend: [
    ['linear-gradient(90deg,#ff5a3c,#ffcf40,#33c9a0,#5aa8ff,#e066c0)', 'Each row has its own color, matching that slice on the screen'],
    ['#fff', 'White is the slice playing now'],
    ['#c3c5c1', 'Unlit means nothing plays there. A column with no light is silent'],
    ['#2b3338', 'A faint diagonal shows the original order'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        {
          name: 'Pitch',
          value: 0.5,
          show: v => {
            const n = Math.round((v - 0.5) * 24);
            return n ? `${n > 0 ? '+' : '−'}${Math.abs(n)} semi` : 'Original';
          },
          help: 'Speeds slices up or down, like tape. The waves squeeze',
          push: { label: 'Back to original', run: () => dev.setKnob(0, 0.5) },
        },
        {
          name: 'Length',
          value: 0.5,
          show: v => `${Math.round(mix(15, 100, v))}%`,
          help: 'How much of each slice you hear. The rest is cut off',
          push: { label: () => (me.tie ? 'Tails: ring on' : 'Tails: cut'), run: () => (me.tie = !me.tie) },
        },
        {
          name: 'Reverse',
          value: 0.15,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Chance that a slice plays backward. Its wave turns around',
          push: { label: () => (me.back ? 'All: backward' : 'All: forward'), run: () => (me.back = !me.back) },
        },
        {
          name: 'Stutter',
          value: 0.2,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Chance that a slice repeats fast. Shows as thin copies',
          push: { label: 'Stutter now', run: () => (me.force = 4) },
        },
        {
          name: 'Wander',
          value: 0,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Chance that a different slice sneaks in for one pass',
          push: {
            label: 'Swap two for good',
            run: () => {
              const a = Math.floor(dev.rnd(0, 16)),
                b = dev.pick(me.order.map((v, i) => (v !== me.order[a] ? i : -1)).filter(i => i >= 0)) ?? a;
              [me.order[a], me.order[b]] = [me.order[b], me.order[a]];
            },
          },
        },
        {
          name: 'Width',
          value: 0.4,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Throws slices left and right. Waves shift up and down',
          push: { label: () => (me.pong ? 'Path: ping-pong' : 'Path: scattered'), run: () => (me.pong = !me.pong) },
        },
        {
          name: 'Filter',
          value: 0.8,
          show: v => `${Math.round(200 * 2 ** (v * 5.6))} Hz`,
          help: 'Removes highs or lows. The waves get thinner',
          push: { label: () => (me.hp ? 'Cuts: lows' : 'Cuts: highs'), run: () => (me.hp = !me.hp) },
        },
        {
          name: 'Echo',
          value: 0.25,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Repeats behind the slices, drawn as small faded copies',
          push: { label: () => `Echo: ${['3 steps', '4 steps', '1 step'][me.eTime]}`, run: () => (me.eTime = (me.eTime + 1) % 3) },
        },
      ],

      buttons: {
        a: {
          label: 'Capture',
          run: () => me.grab(),
          lit: () => me.flash > 0,
          help: 'Records the last bar from the input, or invents one when nothing is plugged in',
        },
        b: {
          label: 'Shuffle',
          run: () => {
            me.order = me.order.map((v, i) => (dev.random() < 0.45 ? Math.floor(dev.rnd(0, 8)) : v));
          },
          help: 'Moves about half the slices',
        },
        c: { label: 'Straight', run: () => (me.order = Array.from({ length: 16 }, (_, i) => i % 8)), help: 'Back to the phrase as it was played' },
      },
      layout: ['shift', 'a', 'b', 'c'],
      save: ['L', 'R', 'order', 'z', 'back', 'tie', 'hp', 'pong', 'eTime'],

      hue: [8, 30, 47, 96, 162, 205, 258, 318],
      order: [],
      z: [],
      back: false,
      tie: false,
      hp: false,
      pong: false,
      eTime: 0,
      at: -1,
      fl: 0,
      eff: null,
      roll(i) {
        this.z[i] = {
          w: dev.random(),
          r: Math.floor(dev.rnd(0, 8)),
          b: dev.random(),
          s: dev.random(),
          n: dev.pick([2, 3, 4]),
          p: dev.rnd(-0.9, 0.9),
        };
      },
      plan(i) {
        let r = this.order[i];
        if (r < 0) return null;
        const z = this.z[i];
        if (z.w < K[4]) r = z.r;
        return { r, rev: this.back !== z.b < K[2], st: z.s < K[3] ? z.n : 1, pan: K[5] * (this.pong ? (i % 2 ? 0.9 : -0.9) : z.p) };
      },
      init() {
        if (!this.L) this.grab();
        for (let i = 0; i < 16; i++) this.roll(i);
        this.order = Array.from({ length: 16 }, (_, i) => i % 8);
        [3, 6, 10, 11, 13, 15].forEach(i => {
          if (dev.random() < 0.75) this.order[i] = Math.floor(dev.rnd(0, 8));
        });
        if (dev.random() < 0.6) this.order[7] = -1;
      },
      // takes the last bar from the stereo input, or makes one up when nothing is plugged in
      grab() {
        const heard = dev.capture(SLICE * 8);
        [this.L, this.R] = heard ? this.fit(heard) : this.invent();
        this.flash = 1;
        this.restore();
      },
      // changes a recording to this patch's length and speed, with its loudest point at a steady level
      fit({ rate, channels }) {
        const n = Math.floor(SLICE * 8 * RATE),
          pk = Math.max(0.02, ...channels.map(q => q.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
        return channels.map(q => Float32Array.from({ length: n }, (_, i) => ((q[Math.floor((i * rate) / RATE)] || 0) * 0.8) / pk));
      },
      // a stereo bar of plucked strings and knocks
      invent() {
        const n = Math.floor(SLICE * 8 * RATE),
          L = new Float32Array(n),
          R = new Float32Array(n),
          sc = [0, 3, 5, 7, 10, 12, 15, 17],
          root = dev.pick([43, 45, 48, 50]);
        const string = (at, m, v, p) => {
          const N = Math.round(RATE / hz(m)),
            b = Float32Array.from({ length: N }, () => dev.random() * 2 - 1);
          for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) b[i] = (b[i] + b[(i + 1) % N]) / 2;
          for (let i = 0, j = 0; at + i < n && i < RATE * 1.1; i++) {
            const q = b[j];
            b[j] = (b[j] + b[(j + 1) % N]) * 0.4975;
            j = (j + 1) % N;
            L[at + i] += q * v * (1 - p);
            R[at + i] += q * v * p;
          }
        };
        const knock = (at, f, v, nz) => {
          let ph = 0;
          for (let i = 0; i < RATE * 0.12 && at + i < n; i++) {
            const t = i / RATE;
            ph += (TAU * (f * (1 + 2 * Math.exp(-t * 60)))) / RATE;
            const q = (Math.sin(ph) * (1 - nz) + (dev.random() * 2 - 1) * nz) * Math.exp(-t * 34) * v;
            L[at + i] += q;
            R[at + i] += q;
          }
        };
        let w = dev.pick([2, 3, 4]);
        for (let s = 0; s < 8; s++) {
          const at = Math.floor(s * SLICE * RATE);
          if (s % 4 === 0) {
            knock(at, 62, 0.7, 0.03);
            string(at, root - 12 + dev.pick([0, 0, 7]), 0.45, 0.5);
          }
          if (s % 4 === 2) knock(at, 190, 0.4, 0.45);
          if (s % 2) knock(at + Math.floor((SLICE * RATE) / 2), 420, 0.14, 0.75);
          w = clamp(w + dev.pick([-2, -1, 1, 1, 2]), 0, 7);
          if (dev.random() < 0.85) string(at, root + 12 + sc[w], 0.6, dev.rnd(0.3, 0.7));
          if (dev.random() < 0.4)
            string(at + Math.floor((SLICE * RATE) / 2), root + 12 + sc[clamp(w + dev.pick([-1, 1, 2]), 0, 7)], 0.45, dev.rnd(0.3, 0.7));
        }
        let pk = 0;
        for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
        for (let i = 0; i < n; i++) {
          L[i] *= 0.8 / pk;
          R[i] *= 0.8 / pk;
        }
        return [L, R];
      },
      // peaks for drawing, and the sound itself, from whatever is in L and R
      restore() {
        this.pk = Array.from({ length: 8 }, (_, s) =>
          Array.from({ length: 48 }, (_, q) => {
            let m = 0;
            const a = Math.floor((s + q / 48) * SLICE * RATE);
            for (let i = 0; i < (SLICE * RATE) / 48; i++) m = Math.max(m, Math.abs(this.L[a + i] || 0));
            return m;
          }),
        );
        dev.buffer('phrase', RATE, [this.L, this.R]);
      },
      play(r, o = {}) {
        const { rev = this.back, st = 1, pan = 0, t = 0 } = o,
          slot = dev.tickSec() * 2;
        this.fl = 1;
        const rate = 2 ** (Math.round((K[0] - 0.5) * 24) / 12),
          len = (slot / st) * mix(0.15, 1, K[1]) * (this.tie && st === 1 ? 2 : 1),
          heard = Math.min(len, (SLICE * (this.tie ? 2 : 1) - 0.01) / rate);
        for (let i = 0; i < st; i++)
          dev.sample('phrase', {
            offset: r * SLICE,
            slice: SLICE,
            rev,
            rate,
            t: t + (i * slot) / st,
            v: 0.55 * (1 - i * 0.12),
            a: 0.004,
            h: Math.max(0, heard - 0.03),
            d: 0.03,
            type: this.hp ? 'highpass' : 'lowpass',
            cut: Math.min(this.hp ? 3000 : 10000, 200 * 2 ** (K[6] * 5.6) * (this.hp ? 0.25 : 1)),
            q: 0.8,
            pan,
            meter: i ? 0 : 0.24,
          });
      },
      step() {
        if (mod(dev.tick, 2)) return;
        const i = mod(dev.tick / 2, 16);
        if (this.at >= 0) this.roll(this.at);
        this.at = i;
        this.eff = this.plan(i);
        if (!this.eff) return;
        if (this.force) {
          this.eff.st = this.force;
          this.force = 0;
        }
        this.play(this.eff.r, this.eff);
      },
      frame(dt) {
        this.fl = Math.max(0, this.fl - dt * 3);
        this.flash = Math.max(0, (this.flash || 0) - dt * 1.5);
        dev.fx({ wet: K[7] * 0.55, time: dev.tickSec() * [3, 4, 1][this.eTime], feedback: 0.2 + K[7] * 0.4 });
      },
      press(x, y) {
        if (this.order[x] === y) {
          this.order[x] = -1;
          return;
        }
        this.order[x] = y;
        this.play(y);
      },
      slide(x, y, a) {
        if (x !== a) {
          this.order[x] = y;
        } else if (this.order[x] !== y) this.order[x] = y;
      },
      touch(u, v, first) {
        if (first) {
          if (v < 0.4) this.play(Math.floor(u / 2));
          else {
            const x = Math.floor(u);
            this.order[x] = mod(this.order[x] + 1, 8);
            this.play(this.order[x]);
          }
        }
      },
      pad(x, y) {
        const o = this.order[x] === y,
          h = this.hue[y];
        if (x === this.at && this.eff && this.fl > 0.05 && this.eff.r === y) return '#ffffff';
        if (o) return hsl(h, 92, 58);
        if (x % 8 === y) return hsl(205, 14, 13);
        return null;
      },
      screen(c) {
        box(c, 0, 0, 1920, ART, '#0e1416');
        const up = v => mix(0.35, 1, this.hp ? 1 - K[6] * 0.6 : K[6]),
          sq = 2 ** (-(K[0] - 0.5) * 2),
          amp = up();
        const wave = (r, x, w, y, h, col, rev, cutAt = 1, st = 1) => {
          c.fillStyle = col;
          const n = Math.max(6, Math.round(w / 6));
          for (let i = 0; i < n; i++) {
            let q = ((i / n) * st) % 1;
            if (q > cutAt) continue;
            q = Math.min(0.999, q / sq);
            const p = this.pk[r][Math.floor((rev ? 1 - q - 0.0001 : q) * 48)] || 0,
              a = Math.max(2, p * h * amp);
            c.fillRect(x + (i * w) / n, y - a / 2, w / n - 2, a);
          }
        };
        for (let r = 0; r < 8; r++) {
          const on = this.eff && this.eff.r === r && this.fl > 0.05;
          box(c, r * 240 + 3, 6, 234, 116, hsl(this.hue[r], on ? 60 : 45, on ? 30 : 14));
          wave(r, r * 240 + 12, 216, 64, 100, on ? '#fff' : hsl(this.hue[r], 92, 62), 0, 1);
        }
        c.lineWidth = 3;
        this.order.forEach((_, i) => {
          const e = (i === this.at && this.eff) || this.plan(i);
          if (!e) return;
          const r = e.r,
            x1 = r * 240 + 120,
            x2 = i * 120 + 60,
            on = i === this.at;
          c.globalAlpha = on ? 1 : 0.38;
          c.strokeStyle = on ? '#fff' : hsl(this.hue[r], 80, 55);
          c.lineWidth = on ? 6 : 3;
          c.beginPath();
          c.moveTo(x1, 122);
          c.bezierCurveTo(x1, 170, x2, 150, x2, 198);
          c.stroke();
        });
        c.globalAlpha = 1;
        this.order.forEach((r, i) => {
          const on = i === this.at && this.eff,
            e = on || this.plan(i);
          box(c, i * 120 + 2, 198, 116, 168, i % 4 ? '#151d20' : '#1b2529');
          if (!e) return;
          const q = e.r,
            dy = e.pan * 34,
            g = mix(0.15, 1, K[1]);
          if (on) box(c, i * 120 + 2, 198, 116, 168, hsl(this.hue[q], 70, 34));
          wave(q, i * 120 + 6, 108, 282 + dy, 130, on ? '#fff' : hsl(this.hue[q], 90, 60), e.rev, g, e.st);
          if (K[7] > 0.03) {
            c.globalAlpha = K[7] * 0.5;
            wave(q, i * 120 + 18, 108, 282 + dy + 44, 60, hsl(this.hue[q], 70, 55), e.rev, g, e.st);
            c.globalAlpha = 1;
          }
        });
        if (this.flash > 0) {
          c.globalAlpha = this.flash * 0.35;
          box(c, 0, 6, 1920, 116, '#ff5a3c');
          c.globalAlpha = 1;
          text(c, 'Captured', 960, 78, '#fff', 44);
        }
      },
    };
    return me;
  },
};
