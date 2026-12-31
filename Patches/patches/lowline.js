import { ART, clamp, mix, mod, idx, hsl, hz, SC, deg, NAME, box, text, wash } from '../core/kit.js';

export default {
  id: 'lowline',
  order: 30,
  volume: 1.8,
  tab: 'Lowline',
  title: 'Lowline: a bassline that follows your chords',
  group: 'traditional',
  color: '#ffa45c',
  what: 'The top row holds eight chords, one per pair of pads. The seven rows below are a bassline, one note per step. Change a chord and the whole bassline moves with it. Press a bass note again to make it slide into the next one, and once more to clear it.',
  sound: 'A rubbery filtered bass with soft organ chords behind it.',
  fun: 'Change one chord and the same bassline tells a different story.',
  best: 'The backbone of a track',
  learn: 'Medium',
  learnWhy: 'two layers to keep in mind',
  cost: 'Light',
  costWhy: 'one bass voice and four chord notes',
  legend: [
    ['#c86bff', 'Top row: chords. Each chord has its own color, and the brightest is playing'],
    ['#ff8f3d', 'Orange pads are bass notes'],
    ['#ff4f8b', 'Pink notes slide into the next'],
    ['#4a3a55', 'Dim rows are notes that belong to the chord, so they are safe choices'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        {
          name: 'Cutoff',
          value: 0.35,
          show: v => `${Math.round(90 * 2 ** (v * 5))} Hz`,
          help: 'Bass brightness. The ribbon glows hotter',
          push: { label: () => (me.square ? 'Wave: square' : 'Wave: saw'), run: () => (me.square = !me.square) },
        },
        {
          name: 'Bite',
          value: 0.45,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Sharp edge on the filter. The ribbon gets a hard rim',
          push: { label: () => (me.up ? 'Octave: up' : 'Octave: normal'), run: () => (me.up ^= 1) },
        },
        {
          name: 'Sweep',
          value: 0.5,
          show: v => `${Math.round(v * 100)}%`,
          help: 'How far the filter moves on each note. The front of each note swells',
          push: { label: () => (me.down ? 'Sweep: opens' : 'Sweep: closes'), run: () => (me.down = !me.down) },
        },
        {
          name: 'Decay',
          value: 0.4,
          show: v => `${Math.round(mix(80, 900, v))} ms`,
          help: 'Note length. The ribbon stretches',
          push: { label: () => (me.tied ? 'Notes: joined' : 'Notes: separate'), run: () => (me.tied = !me.tied) },
        },
        {
          name: 'Glide',
          value: 0.4,
          show: v => `${Math.round(mix(15, 220, v))} ms`,
          help: 'How slowly slides travel. The bends get softer',
          push: { label: () => (me.all ? 'Slide: every note' : 'Slide: pink only'), run: () => (me.all = !me.all) },
        },
        {
          name: 'Chords',
          value: 0.5,
          show: v => (v < 0.02 ? 'Off' : `${Math.round(v * 100)}%`),
          help: 'Chord volume. The color bands fill up',
          push: { label: () => `Change: ${['each bar', 'half bar', 'two bars'][me.pace]}`, run: () => (me.pace = (me.pace + 1) % 3) },
        },
        {
          name: 'Bloom',
          value: 0.6,
          show: v => `${mix(0.2, 3, v).toFixed(1)} s`,
          help: 'How long each chord rings. A line grows under each chord',
          push: { label: () => (me.stab ? 'Rhythm: stabs' : 'Rhythm: held'), run: () => (me.stab = !me.stab) },
        },
        {
          name: 'Key',
          value: 0.34,
          show: v => NAME[idx(v, 12)],
          help: 'Moves everything up or down together',
          push: { label: () => `Mood: ${['minor', 'dorian', 'major'][me.mode]}`, run: () => (me.mode = (me.mode + 1) % 3) },
        },
      ],

      buttons: {
        a: {
          label: 'Vary',
          run: () => {
            for (let i = 0; i < 3; i++) {
              const s = 1 + Math.floor(dev.rnd(0, 15));
              me.n[s] = dev.random() < 0.3 ? -1 : Math.floor(dev.rnd(0, 7));
              me.sl[s] = dev.random() < 0.3 ? 1 : 0;
            }
          },
          help: 'Changes three bass steps, never the first',
        },
        b: {
          label: () => (me.dry ? 'Bass in' : 'Bass out'),
          run: () => (me.dry = !me.dry),
          lit: () => me.dry,
          help: 'Drops the bass so only chords play, then brings it back',
        },
        c: { label: 'Rotate', run: () => me.ch.push(me.ch.shift()), help: 'Starts the chords from the next one along' },
      },
      layout: ['shift', 'a', 'b', 'play'],
      save: ['n', 'sl', 'ch', 'square', 'up', 'down', 'tied', 'all', 'pace', 'stab', 'mode', 'dry'],

      fl: 0,
      cf: 0,
      square: false,
      up: 0,
      down: false,
      tied: false,
      all: false,
      pace: 0,
      stab: false,
      mode: 0,
      dry: false,
      sc() {
        return SC[['Minor', 'Dorian', 'Major'][this.mode]];
      },
      key0() {
        return idx(K[7], 12);
      },
      bar() {
        return dev.tick < 0 ? 0 : mod(Math.floor(dev.tick / [16, 8, 32][this.pace]), 8);
      },
      init() {
        this.n = Array.from({ length: 16 }, (_, s) => (s === 0 ? 0 : dev.random() < (s % 2 ? 0.4 : 0.68) ? dev.pick([0, 0, 2, 4, 4, 6, 3, 5]) : -1));
        while (this.n.filter(q => q >= 0).length < 8) this.n[Math.floor(dev.rnd(1, 16))] = dev.pick([0, 2, 4]);
        this.sl = this.n.map(() => (dev.random() < 0.22 ? 1 : 0));
        this.ch = [0, 0, 0, 0, 0, 0, 0, 0].map((_, i) => (i === 0 ? 0 : dev.pick([0, 2, 3, 4, 5, 6])));
        this.ch[7] = dev.pick([4, 6]);
        for (let i = 1; i < 7; i++) while (this.ch[i] === this.ch[i - 1] || this.ch[i] === this.ch[i + 1]) this.ch[i] = dev.pick([0, 2, 3, 4, 5, 6]);
      },
      chordName(d) {
        const s = this.sc(),
          r = deg(d, s),
          t = deg(d + 2, s) - r,
          f = deg(d + 4, s) - r;
        return NAME[mod(r + this.key0(), 12)] + (f === 6 ? '°' : t === 3 ? 'm' : '');
      },
      m(d, ch) {
        return 33 + (this.key0() % 12) + (this.up ? 12 : 0) + deg(d + ch, this.sc()) - (ch > 3 ? 12 : 0);
      },
      bass(d, ch, next, slide) {
        const f = hz(this.m(d, ch)),
          L = mix(0.08, 0.9, K[3]),
          step = dev.tickSec(),
          c = 90 * 2 ** (K[0] * 5),
          pk = clamp(c * (1 + K[2] * 7), 80, 7000);
        this.fl = 1;
        const h = slide || this.tied ? step * 0.95 : Math.min(L * 0.3, step * 0.7);
        dev.tone({
          f,
          f0: this.from || f,
          slide: Math.min(mix(0.015, 0.22, K[4]), step),
          type: this.square ? 'square' : 'sawtooth',
          v: 0.23,
          a: 0.004,
          h,
          d: slide || this.tied ? 0.05 : L * 0.8,
          cut0: this.down ? c : pk,
          cut: this.down ? pk : c,
          sweep: Math.max(0.06, L * 0.7),
          q: 1 + K[1] * 13,
          meter: 0.24,
        });
        this.from = slide ? f : 0;
      },
      chord(ch, v = 1, t = 0) {
        this.cf = 1;
        if (K[5] < 0.02) return;
        const L = this.stab ? 0.18 : mix(0.2, 3, K[6]);
        [0, 2, 4, 6].forEach((q, i) => {
          let m = 57 + (this.key0() % 12) + deg(ch + q, this.sc());
          if (m > 72) m -= 12;
          dev.tone({
            f: hz(m),
            type: 'triangle',
            v: 0.085 * K[5] * v,
            a: this.stab ? 0.006 : 0.05,
            h: L * 0.3,
            d: L,
            t: t + i * (this.stab ? 0 : 0.012),
            pan: (i - 1.5) * 0.35,
            cut: 1500,
          });
          dev.tone({ f: hz(m) * 2, v: 0.022 * K[5] * v, a: 0.02, h: L * 0.2, d: L * 0.7, t, pan: (1.5 - i) * 0.35 });
        });
      },
      step() {
        const s = mod(dev.tick, 16),
          b = this.bar(),
          ch = this.ch[b],
          P = [16, 8, 32][this.pace];
        if (this.stab ? [3, 6, 11, 14].includes(s) : mod(dev.tick, P) === 0) this.chord(ch);
        if (!this.dry && this.n[s] >= 0) {
          const nx = this.n[(s + 1) % 16];
          this.bass(this.n[s], ch, nx, (this.sl[s] || this.all) && nx >= 0);
        } else this.from = 0;
      },
      frame(dt) {
        this.fl = Math.max(0, this.fl - dt * 5);
        this.cf = Math.max(0, this.cf - dt * 1.5);
        dev.fx({ wet: 0.12, time: dev.tickSec() * 3, feedback: 0.3 });
      },
      press(x, y) {
        if (y === 0) {
          const i = x >> 1;
          this.ch[i] = (this.ch[i] + 1) % 7;
          this.chord(this.ch[i], 0.9);
          return;
        }
        const d = 7 - y;
        if (this.n[x] === d) {
          if (!this.sl[x]) this.sl[x] = 1;
          else {
            this.n[x] = -1;
            this.sl[x] = 0;
            return;
          }
        } else {
          this.n[x] = d;
          this.sl[x] = 0;
        }
        this.from = 0;
        this.bass(d, this.ch[this.bar()]);
      },
      slide(x, y, a) {
        if (y > 0 && x !== a) {
          this.n[x] = 7 - y;
          this.sl[x] = 0;
        }
      },
      touch(u, v, first) {
        if (first) v < 0.28 ? this.press(Math.floor(u), 0) : this.press(Math.floor(u), clamp(7 - Math.floor((1 - (v - 0.28) / 0.72) * 7), 1, 7));
      },
      pad(x, y) {
        const s = mod(dev.tick, 16),
          here = dev.tick >= 0 && s === x;
        if (y === 0) {
          const i = x >> 1,
            on = i === this.bar();
          return hsl(200 + this.ch[i] * 24, on ? 95 : 65, on ? 62 + this.cf * 14 : 24);
        }
        const d = 7 - y;
        if (this.n[x] === d) return here && this.fl > 0.2 ? '#ffffff' : this.dry ? hsl(28, 30, 22) : this.sl[x] ? hsl(338, 95, 60) : hsl(27, 95, 55);
        if (here) return hsl(280, 12, 26);
        return [0, 2, 4].includes(d) ? hsl(285, 30, 10) : null;
      },
      screen(c) {
        wash(c, '#1c0f2b', '#3a1431');
        const b = this.bar(),
          Y = d => 338 - d * 31,
          gx = mix(12, 70, K[4]);
        for (let i = 0; i < 8; i++) {
          const h = 200 + this.ch[i] * 24,
            on = i === b;
          box(c, i * 240 + 4, 8, 232, 84, hsl(h, on ? 70 : 45, on ? 40 + this.cf * 10 : 16));
          box(c, i * 240 + 4, 92 - 84 * K[5], 8, 84 * K[5], hsl(h, 90, 66));
          box(c, i * 240 + 4, 95, 232 * (this.stab ? 0.08 : K[6]), 7, hsl(h, 90, 66));
          text(c, this.chordName(this.ch[i]), i * 240 + 122, 70, on ? '#fff' : hsl(h, 60, 74), 58, 'center', 700);
        }
        [0, 2, 4].forEach(d => box(c, 0, Y(d) - 1, 1920, 3, 'rgba(255,255,255,.08)'));
        const w = mix(34, 230, K[3]),
          heat = mix(18, 48, K[0]),
          fat = mix(10, 24, K[2]);
        for (let s = 0; s < 16; s++) {
          const d = this.n[s];
          if (d < 0) continue;
          const x = s * 120 + 8,
            nx = this.n[(s + 1) % 16],
            sl = (this.sl[s] || this.all) && nx >= 0,
            y = Y(d),
            here = dev.tick >= 0 && mod(dev.tick, 16) === s,
            W0 = sl || this.tied ? 112 : Math.min(w, 112);
          c.globalAlpha = this.dry ? 0.25 : 1;
          c.fillStyle = here ? '#fff' : sl ? hsl(338, 95, 40 + heat * 0.45) : hsl(heat, 96, 40 + K[0] * 18);
          c.beginPath();
          const h0 = this.down ? 6 : fat,
            h1 = this.down ? fat : sl ? 8 : 3;
          c.moveTo(x, y - h0);
          c.lineTo(x + W0, y - h1);
          c.lineTo(x + W0, y + h1);
          c.lineTo(x, y + h0);
          c.closePath();
          c.fill();
          if (K[1] > 0.05) {
            c.strokeStyle = '#ffe9b8';
            c.lineWidth = K[1] * 6;
            c.stroke();
          }
          if (sl && s < 15) {
            const y2 = Y(nx);
            c.strokeStyle = hsl(338, 95, 62);
            c.lineWidth = 9;
            c.beginPath();
            c.moveTo(x + W0 - gx, y);
            c.bezierCurveTo(x + W0, y, x + 120 - gx * 0.4, y2, x + 122, y2);
            c.stroke();
          }
          c.globalAlpha = 1;
        }
        if (dev.tick >= 0) box(c, (mod(dev.tick, 16) + dev.phase) * 120, 100, 6, ART - 100, '#fff');
      },
    };
    return me;
  },
};
