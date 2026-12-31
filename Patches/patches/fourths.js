import { ART, clamp, mix, mod, hsl, hz, SC, deg, NAME, line, dot, box, wash } from '../core/kit.js';

export default {
  id: 'fourths',
  order: 20,
  volume: 2,
  recordable: true,
  tab: 'Fourths',
  title: 'Fourths: a playable scale with a polyphonic synth',
  group: 'traditional',
  color: '#7fe0cf',
  what: 'Every pad is a note. One pad right is one semitone up, and one row up is five, so a chord keeps the same shape wherever you play it. Colored pads are in the scale. Hold pads for long notes, or slide to run from one to the next. It plays itself softly until you press a pad.',
  sound: 'Warm detuned saw waves through a filter, up to eight notes at once.',
  fun: 'One finger shape gives you the same chord in every key, so you can wander without theory.',
  best: 'Chords and melodies by hand',
  learn: 'Easy',
  learnWhy: 'stay on the lit pads',
  cost: 'Medium',
  costWhy: 'eight filtered voices at once',
  legend: [
    ['#ff6b4a', 'Orange is the home note of the key'],
    ['#2fb8a6', 'Teal pads are in the scale'],
    ['#c3c5c1', 'Unlit pads are outside it, but still play'],
    ['#fff2c4', 'Cream pads are sounding. The same note lights in every place it appears'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        {
          name: 'Attack',
          value: 0.12,
          show: v => `${(me.A(v) * 1000).toFixed(0)} ms`,
          help: 'How slowly a note arrives. First slope of the curve',
          push: { label: () => `Scale: ${me.scales[me.si]}`, run: () => (me.si = (me.si + 1) % 4) },
        },
        {
          name: 'Decay',
          value: 0.4,
          show: v => `${me.D(v).toFixed(1)} s`,
          help: 'How long it takes to settle after the peak',
          push: { label: () => `Key: ${NAME[me.root]}`, run: () => (me.root = (me.root + 5) % 12) },
        },
        {
          name: 'Sustain',
          value: 0.55,
          show: v => `${Math.round(v * 100)}%`,
          help: 'How loud it stays while you hold on',
          push: { label: () => `Octave: ${['normal', 'up', 'down'][me.oct]}`, run: () => (me.oct = (me.oct + 1) % 3) },
        },
        {
          name: 'Release',
          value: 0.4,
          show: v => `${me.R(v).toFixed(1)} s`,
          help: 'How long it fades after you let go',
          push: { label: 'Let go of everything', run: () => me.off() },
        },
        {
          name: 'Cutoff',
          value: 0.5,
          show: v => `${Math.round(me.C(v))} Hz`,
          help: 'Brightness. The hill in the middle moves',
          push: { label: () => (me.sweep ? 'Sweep: on' : 'Sweep: off'), run: () => (me.sweep = !me.sweep) },
        },
        {
          name: 'Peak',
          value: 0.25,
          show: v => `${Math.round(v * 100)}%`,
          help: 'A ringing bump at the cutoff',
          push: { label: () => `Wave: ${['saw', 'square', 'soft'][me.wave]}`, run: () => (me.wave = (me.wave + 1) % 3) },
        },
        {
          name: 'Spread',
          value: 0.4,
          show: v => `${Math.round(v * 30)} cents`,
          help: 'Detunes the two halves of each note. The dots split',
          push: { label: () => (me.vib ? 'Wobble: on' : 'Wobble: off'), run: () => (me.vib = !me.vib) },
        },
        {
          name: 'Space',
          value: 0.35,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Echo. Shows as fading copies of your notes',
          push: { label: () => (me.long ? 'Echo: long' : 'Echo: short'), run: () => (me.long = !me.long) },
        },
      ],

      buttons: {
        a: {
          label: 'Hold',
          run: () => {
            me.hold = !me.hold;
            if (!me.hold) me.off();
          },
          lit: () => me.hold,
          help: 'Notes stay on after you let go. Press a pad again to stop it',
        },
        b: {
          label: 'Demo',
          run: () => {
            me.demo = !me.demo;
            me.off();
          },
          lit: () => me.demo,
          help: 'Lets the patch play itself in the current key',
        },
        c: { label: 'Silence', run: () => me.off(), help: 'Stops every note' },
      },
      layout: ['shift', 'a', 'b', 'rec'],
      save: ['si', 'root', 'oct', 'wave', 'sweep', 'vib', 'long', 'hold', 'demo'],

      scales: ['Minor', 'Major', 'Dorian', 'Five'],
      si: 0,
      root: 2,
      oct: 0,
      wave: 0,
      sweep: true,
      vib: false,
      long: false,
      hold: false,
      demo: true,
      held: new Map(),
      past: [],
      A: v => 0.005 + v * v * 1.8,
      D: v => 0.05 + v * v * 3,
      R: v => 0.05 + v * v * 4,
      C: v => 140 * 2 ** (v * 6),
      init() {
        this.off();
        this.past = [];
        this.now = [0, 3, 4];
      },
      leave() {
        this.off();
      },
      midi(x, y) {
        return 36 + [0, 12, -12][this.oct] + x + (7 - y) * 5;
      },
      on(id, m, v = 1) {
        this.kill(id);
        if (this.held.size > 7) this.kill([...this.held.keys()][0]);
        const n = { m, t: dev.real, v },
          c = this.C(K[4]);
        this.held.set(id, n);
        this.past.push({ m, t: dev.real, e: null });
        n.p = this.past.at(-1);
        if (this.past.length > 60) this.past.shift();
        n.voice = dev.voice({
          f: hz(m),
          type: ['sawtooth', 'square', 'triangle'][this.wave],
          v: 0.085 * v,
          a: this.A(K[0]),
          d: this.D(K[1]),
          sustain: Math.max(0.001, K[2]),
          detune: K[6] * 15,
          spread: K[6] * 0.7,
          vib: this.vib ? 9 : 0,
          cut0: clamp(c * (this.sweep ? 2.6 : 1), 80, 11000),
          cut: clamp(c, 80, 11000),
          cutTime: 0.12 + K[1] * 0.6,
          q: 0.5 + K[5] * 9,
          meter: 0.12,
        });
      },
      kill(id) {
        const n = this.held.get(id);
        if (!n) return;
        this.held.delete(id);
        n.p.e = dev.real;
        n.voice.off(this.R(K[3]));
      },
      off() {
        [...this.held.keys()].forEach(i => this.kill(i));
      },
      step() {
        if (!this.demo) return;
        const sc = SC[this.scales[this.si]],
          b = 48 + this.root,
          s = mod(dev.tick, 16);
        if (s === 0 || (dev.tick > 0 && !this.held.has('d0') && s === 4)) {
          for (let i = 0; i < 4; i++) this.kill('d' + i);
          const d = dev.pick(this.now.filter(q => q !== this.last));
          this.last = d;
          [d - sc.length, d, d + 2, d + 4].forEach((q, i) => this.on('d' + i, b + deg(q, sc), 0.75));
        }
        if (s % 4 === 2) {
          this.kill('m');
          if (dev.random() < 0.75) this.on('m', b + 12 + deg(this.last + dev.pick([0, 1, 2, 4, 5]), sc), 0.8);
        }
      },
      frame() {
        for (const n of this.held.values()) {
          const age = dev.real - n.t;
          n.voice.set({ q: 0.5 + K[5] * 9, detune: K[6] * 15, vib: this.vib ? 9 : 0 });
          if (age > this.A(K[0]) + 0.4) n.voice.set({ cut: clamp(this.C(K[4]), 80, 11000) });
          if (age > this.A(K[0]) + this.D(K[1])) n.voice.set({ v: 0.085 * n.v * Math.max(0.001, K[2]) }, 0.06);
        }
        if (!dev.run && this.held.has('d0')) for (const i of ['d0', 'd1', 'd2', 'd3', 'm']) this.kill(i);
        dev.fx({ wet: K[7] * 0.55, time: this.long ? 0.62 : 0.24, feedback: 0.2 + K[7] * 0.35 });
      },
      press(x, y) {
        if (this.demo) {
          this.demo = false;
          this.off();
        }
        const id = x + ',' + y;
        if (this.hold && this.held.has(id)) return this.kill(id);
        this.on(id, this.midi(x, y));
      },
      release(x, y) {
        if (!this.hold) this.kill(x + ',' + y);
      },
      slide(x, y, a, b) {
        this.release(a, b);
        this.press(x, y);
      },
      midiIn(m) {
        if (m.type === 'on') {
          if (this.demo) {
            this.demo = false;
            this.off();
          }
          this.on('midi' + m.note, m.note, 0.4 + (m.velocity / 127) * 0.6);
        }
        if (m.type === 'off' && !this.hold) this.kill('midi' + m.note);
      },
      touch(u, v) {
        const i = Math.floor(u / 2);
        dev.setKnob(i, i === 2 || i === 5 ? 1 - v : (u / 2) % 1);
      },
      pad(x, y) {
        const m = this.midi(x, y);
        for (const n of this.held.values()) if (n.m === m) return hsl(46, 100, 84);
        const r = mod(m - this.root, 12);
        return r === 0 ? hsl(12, 95, 52) : SC[this.scales[this.si]].includes(r) ? hsl(172, 62, 25) : null;
      },
      screen(c) {
        wash(c, '#06302f', '#0a4643');
        const X = [20, 240, 480, 720],
          top = 40,
          bot = 330,
          a = 20 + K[0] * 200,
          sy = mix(bot, top, K[2]),
          d = Math.max(a + 10, 230 + K[1] * 230),
          r = 725 + K[3] * 225;
        for (let i = 1; i < 8; i++) box(c, i * 240 - 1, 0, 2, ART, 'rgba(255,255,255,.07)');
        c.fillStyle = '#167a6e';
        c.beginPath();
        c.moveTo(20, bot);
        c.lineTo(a, top);
        c.quadraticCurveTo(a + (d - a) * 0.25, sy, d, sy);
        c.lineTo(720, sy);
        c.quadraticCurveTo(720 + (r - 720) * 0.25, bot, r, bot);
        c.fill();
        c.strokeStyle = '#7fe0cf';
        c.lineWidth = 7;
        c.lineJoin = 'round';
        c.stroke();
        for (const n of this.held.values()) {
          const t = dev.real - n.t,
            A = this.A(K[0]),
            D = this.D(K[1]);
          let x, y;
          if (t < A) {
            x = mix(20, a, t / A);
            y = mix(bot, top, t / A);
          } else if (t < A + D) {
            const q = (t - A) / D;
            x = (1 - q) ** 2 * a + 2 * q * (1 - q) * (a + (d - a) * 0.25) + q * q * d;
            y = (1 - q) ** 2 * top + 2 * q * (1 - q) * sy + q * q * sy;
          } else {
            x = mix(d, 712, 1 - Math.exp(-(t - A - D) * 0.4));
            y = sy;
          }
          dot(c, x, y, 15, '#fff2c4');
        }
        const fx0 = 975,
          fw = 470,
          cx = fx0 + K[4] * fw,
          gain = x => {
            const q = (x - cx) / 70;
            return clamp((q < 0 ? 0.62 : 0.62 / (1 + q * q * 2.4)) + K[5] * 0.6 * Math.exp(-q * q * 3), 0, 1.05);
          };
        for (let i = 0; i < 30; i++) {
          const x = fx0 + i * 16;
          box(c, x, bot - gain(x) * 250 * (0.35 + 0.65 / (1 + i * 0.12)), 9, gain(x) * 250 * (0.35 + 0.65 / (1 + i * 0.12)), '#1d8f80');
        }
        line(
          c,
          Array.from({ length: 60 }, (_, i) => {
            const x = 960 + i * 8;
            return [x, bot - gain(x) * 265];
          }),
          '#ffb27a',
          7,
        );
        c.save();
        c.beginPath();
        c.rect(1446, 0, 474, ART);
        c.clip();
        const lo = 30,
          yy = m => mix(345, 25, clamp((m - lo) / 62)),
          et = this.long ? 0.62 : 0.24;
        for (const p of this.past) {
          const w = 130,
            x1 = 1890 - (dev.real - p.t) * w,
            x2 = 1890 - (p.e ? dev.real - p.e : 0) * w;
          for (let e = 0; e < 4; e++) {
            const al = e ? K[7] * 0.6 ** e : 1;
            if (al < 0.05) continue;
            const o = e * et * w,
              l = x1 + o,
              q = Math.min(1890, x2 + o);
            if (q < 1440 || l > 1890) continue;
            c.globalAlpha = al;
            const sp = K[6] * 9;
            box(c, l, yy(p.m) - 5 - sp, Math.max(8, q - l), 6, '#fff2c4');
            box(c, l, yy(p.m) + 2 + sp, Math.max(8, q - l), 6, '#ff8a5c');
          }
        }
        c.globalAlpha = 1;
        c.restore();
      },
    };
    return me;
  },
};
