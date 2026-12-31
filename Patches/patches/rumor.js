import { ART, TAU, clamp, mod, cool, hsl, hz, SC, deg, dot, box } from '../core/kit.js';

const TRAIT = [
  ['Forgets', 'drops notes'],
  ['Boasts', 'makes every leap bigger'],
  ['Mumbles', 'flattens notes together'],
  ['Chatters', 'adds extra notes'],
  ['Lags', 'starts late'],
  ['Twists', 'swaps the order'],
  ['Sighs', 'lets phrases sink'],
  ['Mishears', 'moves notes nearby'],
];

// the two loudest frequencies of each teller's vowel
const VOWEL = [
  [720, 1180],
  [520, 1850],
  [320, 880],
  [430, 2050],
  [600, 980],
  [390, 760],
  [660, 1700],
  [300, 2250],
];

export default {
  id: 'rumor',
  order: 70,
  volume: 2.6,
  tab: 'Rumor',
  title: 'Rumor: a melody that changes each time it is retold',
  group: 'experimental',
  color: '#ffb48a',
  what: 'Eight storytellers sit in a line across the screen. The first sings a short melody, the next repeats it but gets it a little wrong in their own way, and so on. After the eighth, the changed version goes back to the first. The pads show what the current teller is singing. Press pads to put new notes in their mouth.',
  sound: 'Eight sung voices, each with its own vowel and place from left to right.',
  fun: 'You set the personalities, start a story, and hear what it has become when it gets back.',
  best: 'Melodies that grow on their own',
  learn: 'Medium',
  learnWhy: 'one knob per personality',
  cost: 'Light',
  costWhy: 'one or two voices at a time',
  legend: [
    ['#ff9a5c', 'Notes the current teller sings, in that teller’s color. Higher is higher'],
    ['#fff2c4', 'Cream notes are ones this teller changed'],
    ['#fff', 'White is being sung now'],
    ['#2f3a3a', 'Dim pads show the melody as it was first told'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: Array.from({ length: 8 }, (_, i) => ({
        name: () => TRAIT[me.trait[i]][0],
        value: [0.3, 0.2, 0.3, 0.35, 0.25, 0.3, 0.2, 0.35][i],
        show: v => (v < 0.06 ? 'Exact' : `${Math.round(v * 8)} change${Math.round(v * 8) === 1 ? '' : 's'}`),
        help: () => `Teller ${i + 1} ${TRAIT[me.trait[i]][1]}. Turn for more or fewer changes`,
        push: {
          label: 'Change habit',
          run: () => {
            me.trait[i] = (me.trait[i] + 1) % 8;
            if (i === 0) me.ph[0] = me.wrong(me.src || me.orig, 0);
            me.chain(i);
            me.say(i);
          },
        },
      })),

      buttons: {
        a: { label: 'New story', run: () => me.tell(), help: 'Invents a fresh melody and starts from the first teller' },
        b: { label: 'Round', run: () => (me.round = !me.round), lit: () => me.round, help: 'The previous teller sings along, four steps late' },
        c: {
          label: 'Truth',
          run: () => {
            me.ph[0] = [...me.orig];
            me.chain(1);
            me.who = 0;
            me.pos = -1;
          },
          help: 'Goes back to the melody as it was first told',
        },
      },
      layout: ['shift', 'a', 'b', 'c'],
      save: ['trait', 'seed', 'ph', 'orig', 'src', 'who', 'laps', 'round'],

      hue: [14, 38, 86, 158, 190, 218, 272, 330],
      trait: [0, 1, 2, 3, 4, 5, 6, 7],
      seed: [],
      who: 0,
      pos: -1,
      src: null,
      ph: [],
      orig: [],
      mouth: Array(8).fill(0),
      round: false,
      laps: 0,
      amt: [],
      init() {
        this.tell();
      },
      tell() {
        let p = dev.pick([0, 2, 4]);
        this.orig = Array.from({ length: 16 }, (_, s) => {
          if (s % 4 && dev.random() < (s % 2 ? 0.7 : 0.35)) return -1;
          const o = p;
          p = clamp(p + dev.pick([-2, -1, -1, 1, 1, 2, 3]), 0, 7);
          return o;
        });
        this.orig[14] = this.orig[15] = -1;
        this.seed = Array.from({ length: 8 }, () => Math.floor(dev.rnd(1, 1e6)));
        this.ph = [[...this.orig]];
        this.chain(1);
        this.who = 0;
        this.pos = -1;
        this.laps = 0;
        this.src = null;
      },
      // each teller's version is worked out from the one before, so turning a knob rewrites everyone further down the line
      chain(from) {
        for (let i = Math.max(1, from); i < 8; i++) this.ph[i] = this.wrong(this.ph[i - 1], i);
      },
      wrong(src, i) {
        const n = Math.round(this.v(i) * 8),
          p = [...src];
        let z = this.seed[i];
        const R = () => {
          z = (z * 16807) % 2147483647;
          return z / 2147483647;
        };
        for (let j = 0; j < 4; j++) R();
        for (let j = 0; j < n; j++) {
          const on = p.map((q, s) => (q >= 0 ? s : -1)).filter(s => s >= 0),
            s = on[Math.floor(R() * on.length)] ?? 0,
            e = Math.floor(R() * 15);
          switch (this.trait[i]) {
            case 0:
              if (on.length > 3) p[s] = -1;
              break;
            case 1:
              p[s] = clamp(p[s] < 3.5 ? p[s] - 1 : p[s] + 1, 0, 7);
              break;
            case 2: {
              const k = on[on.indexOf(s) - 1];
              if (k != null) p[s] = p[k] + Math.sign(p[s] - p[k]) * Math.min(1, Math.abs(p[s] - p[k]));
              break;
            }
            case 3: {
              const f = p.map((q, t) => (q < 0 ? t : -1)).filter(t => t >= 0),
                t = f[Math.floor(R() * f.length)];
              if (t != null && on.length < 13) p[t] = clamp((p[s] ?? 3) + Math.floor(R() * 3) - 1, 0, 7);
              break;
            }
            case 4:
              if (j % 2 === 0) p.unshift(p.pop());
              break;
            case 5:
              [p[e], p[e + 1]] = [p[e + 1], p[e]];
              break;
            case 6:
              if (s > 5 || R() < 0.5) p[s] = Math.max(0, p[s] - 1);
              break;
            case 7:
              p[s] = clamp(p[s] + (R() < 0.5 ? -1 : 1) * (R() < 0.3 ? 2 : 1), 0, 7);
          }
        }
        return p;
      },
      v(i) {
        return K[i];
      },
      sing(i, q, v = 1, t = 0) {
        this.mouth[i] = v;
        this.mq = q;
        const f = hz(45 + deg(q, SC.Minor) + [12, 12, 0, 12, 0, 12, 0, 12][i]),
          [low, high] = VOWEL[i];
        dev.tone({
          f,
          f0: f * 0.94,
          slide: 0.05,
          type: 'sawtooth',
          t,
          v: 0.36 * v,
          a: 0.035,
          h: dev.tickSec() * 1.1,
          d: 0.16,
          pan: (i - 3.5) / 4.5,
          vib: 15.5,
          vibRate: 5 + i * 0.3,
          filters: [
            { type: 'bandpass', f: low, q: 6, gain: 1 },
            { type: 'bandpass', f: high, q: 9, gain: 0.5 },
            { type: 'lowpass', f: f * 1.6, q: 1, gain: 0.28 },
          ],
          meter: 0.144,
        });
      },
      say(i) {
        if (dev.real - (this.said || 0) < 0.22 || !this.ph[i]) return;
        this.said = dev.real;
        const p = this.ph[i],
          b = this.ph[Math.max(0, i - 1)],
          s = p.findIndex((q, s) => q >= 0 && q !== b[s]),
          q = s >= 0 ? p[s] : (p.find(q => q >= 0) ?? 3);
        this.sing(i, q, 0.7);
      },
      knob(i) {
        const a = this.v(i),
          r = Math.round(a * 8);
        if (r === this.amt[i]) return;
        this.amt[i] = r;
        if (i === 0) {
          this.ph[0] = this.wrong(this.src || this.orig, 0);
        }
        this.chain(i);
        this.say(i);
      },
      step() {
        this.pos++;
        if (this.pos >= 16) {
          this.pos = 0;
          this.who++;
          if (this.who > 7) {
            this.who = 0;
            this.laps++;
            this.src = this.ph[7];
            this.seed = this.seed.map(() => Math.floor(dev.rnd(1, 1e6)));
            this.ph[0] = this.wrong(this.src, 0);
            this.chain(1);
          }
        }
        const q = this.ph[this.who][this.pos];
        if (q >= 0) this.sing(this.who, q);
        if (this.round && (this.who || this.laps)) {
          const j = mod(this.who - 1, 8),
            r = this.ph[j][mod(this.pos - 4, 16)];
          if (r >= 0) this.sing(j, r, 0.4);
        }
        if (this.pos % 8 === 0) {
          const r = this.ph[this.who].slice(this.pos).find(q => q >= 0);
          dev.tone({ f: hz(33 + deg(r > 4 ? 3 : 0)), type: 'triangle', v: 0.11, a: 0.03, h: 0.2, d: 0.7, cut: 400 });
        }
      },
      frame(dt) {
        cool(this.mouth, dt, 3.2);
        dev.fx({ wet: 0.16, time: dev.tickSec() * 3, feedback: 0.3 });
      },
      press(x, y) {
        const q = 7 - y,
          p = this.ph[this.who];
        p[x] = p[x] === q ? -1 : q;
        if (p[x] >= 0) this.sing(this.who, q, 0.8);
        this.chain(this.who + 1);
      },
      slide(x, y) {
        const p = this.ph[this.who];
        p[x] = 7 - y;
        this.sing(this.who, 7 - y, 0.5);
        this.chain(this.who + 1);
      },
      touch(u, v, first) {
        if (first) {
          this.who = clamp(Math.floor(u / 2), 0, 7);
          this.pos = -1;
          this.said = 0;
          this.say(this.who);
        }
      },
      pad(x, y) {
        const q = 7 - y,
          p = this.ph[this.who],
          h = this.hue[this.who],
          b = this.who ? this.ph[this.who - 1] : this.orig;
        if (p[x] === q) return x === this.pos ? '#ffffff' : b[x] !== q ? hsl(46, 100, 80) : hsl(h, 95, 56);
        if (this.orig[x] === q) return hsl(170, 12, 17);
        if (x === this.pos) return hsl(h, 25, 18);
        return null;
      },
      screen(c) {
        for (let i = 0; i < 8; i++) {
          const x = i * 240,
            h = this.hue[i],
            on = i === this.who,
            m = this.mouth[i],
            p = this.ph[i],
            b = i ? this.ph[i - 1] : this.orig;
          box(c, x, 0, 240, ART, hsl(h, on ? 62 : 40, on ? 40 : 15));
          const cx = x + 120,
            by = on ? Math.sin((this.pos + dev.phase) * 0.8) * 4 : 6,
            skin = hsl(h, on ? 80 : 35, on ? 74 : 36),
            ink = hsl(h, 60, on ? 12 : 9);
          // head: every teller has a different outline
          const w = [62, 74, 58, 66, 80, 56, 70, 60][i],
            t = [70, 58, 76, 62, 56, 80, 64, 72][i],
            y = 112 + by;
          c.fillStyle = skin;
          c.beginPath();
          c.moveTo(cx - w - 26, 232);
          c.quadraticCurveTo(cx - w, 178 + by, cx, 178 + by);
          c.quadraticCurveTo(cx + w, 178 + by, cx + w + 26, 232);
          c.fill();
          c.beginPath();
          c.ellipse(cx, y, w, t, 0, 0, TAU);
          c.fill();
          c.fillStyle = hsl(h + 30, on ? 60 : 30, on ? 26 : 14);
          c.beginPath();
          const k = i % 4;
          if (k === 0) {
            c.ellipse(cx, y - t * 0.62, w * 0.92, t * 0.5, 0, Math.PI, TAU);
          } else if (k === 1) {
            for (const d of [-1, 0, 1]) c.arc(cx + d * w * 0.6, y - t * 0.85, 26, 0, TAU);
          } else if (k === 2) {
            c.moveTo(cx - w * 0.9, y - t * 0.45);
            c.lineTo(cx, y - t - 30);
            c.lineTo(cx + w * 0.9, y - t * 0.45);
          } else {
            c.rect(cx - w * 0.7, y - t - 12, w * 1.4, 34);
            c.rect(cx - w * 1.1, y - t + 16, w * 2.2, 10);
          }
          c.fill();
          const look = on ? 0 : Math.sign(this.who - i) * 8;
          for (const d of [-1, 1]) {
            dot(c, cx + d * 24 + look, y - 8, on ? 8 : 7, ink);
          }
          c.fillStyle = ink;
          c.beginPath();
          c.ellipse(cx + look, y + 30, 9 + m * (i % 2 ? 7 : 13), 3 + m * (i % 2 ? 17 : 12), 0, 0, TAU);
          c.fill();
          // the melody as this teller remembers it
          box(c, x + 8, 244, 224, 120, on ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.3)');
          for (let s = 0; s < 16; s++) {
            const q = p[s];
            if (q < 0) continue;
            const X = x + 14 + s * 13.4,
              Y = 350 - q * 13.6;
            box(c, X, Y - 5, 11, 10, on && s === this.pos ? '#fff' : b[s] !== q ? '#fff2c4' : hsl(h, 85, on ? 70 : 50));
          }
          if (on && this.pos >= 0) box(c, x + 14 + (this.pos + dev.phase) * 13.4, 248, 3, 112, 'rgba(255,255,255,.7)');
        }
      },
    };
    return me;
  },
};
