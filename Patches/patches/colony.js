import { COLS, ROWS, clamp, mix, hsl, line, dot, eachStrip, pluck, five } from '../core/kit.js';

export default {
  id: 'colony',
  order: 110,
  volume: 3.4,
  recordable: true,
  tab: 'Colony',
  title: 'Colony: cells that live, die and sing',
  group: 'experimental',
  color: '#ff8a5c',
  what: 'The pads run the Game of Life. A cell survives with two or three neighbors, and a new one is born wherever exactly three meet. Each birth plays a note: left to right is low to high. Draw your own cells by pressing pads, then let the colony write the music.',
  sound: 'Rounded plucks, a few at a time, one for each birth.',
  fun: 'You plant a few cells and they write something you would not have.',
  best: 'Melodies that surprise you',
  learn: 'Medium',
  learnWhy: 'the rules take a moment to see',
  cost: 'Light',
  costWhy: 'simple rules and short notes',
  legend: [
    ['#fff2a8', 'Pale yellow is a cell born just now, playing its note'],
    ['#ff6b4a', 'Cells turn orange, then red, as they survive'],
    ['#8a2468', 'Purple cells are the oldest'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        {
          name: 'Pace',
          value: 0.45,
          show: v => ['1/2', '1/4', '1/8', '1/16'][Math.min(3, Math.floor(v * 4))],
          help: 'How often a new generation arrives. Shows the count',
        },
        { name: 'Voices', value: 0.4, show: v => `${1 + Math.round(v * 7)} notes`, help: 'Most notes at once. Shows population over time' },
        { name: 'Luck', value: 0.25, show: v => `${Math.round(v * 100)}%`, help: 'Chance of a stray cell appearing, so it never dies out' },
        {
          name: 'Scale',
          value: 0.3,
          show: v => ['Minor', 'Low', 'High'][Math.min(2, Math.floor(v * 3))],
          help: 'Range of notes. The ladder shows what is sounding',
        },
        { name: 'Ring', value: 0.4, show: v => `${mix(0.1, 1.6, v).toFixed(1)} s`, help: 'Note length' },
        { name: 'Tone', value: 0.5, show: v => `${Math.round(mix(400, 5000, v))} Hz`, help: 'Filter. Shows the curve' },
        { name: 'Age', value: 0.6, show: v => `${2 + Math.round(v * 18)} gens`, help: 'How fast colors change. Shows cells by age' },
        { name: 'Level', value: 0.7, show: v => `${Math.round(v * 100)}%`, help: 'Volume, with a live scope' },
      ],

      buttons: {
        a: {
          label: 'Seed',
          run: () => {
            for (let i = 0; i < 14; i++) me.g[Math.floor(dev.rnd(0, 128))] = 1;
          },
          help: 'Scatters a few new cells',
        },
      },
      layout: ['shift', 'patch', 'a', 'rec'],
      save: ['g', 'n', 'hist'],

      init() {
        this.g = Array.from({ length: 128 }, () => (dev.random() < 0.33 ? 1 : 0));
        this.n = 0;
        this.hist = [];
        this.nt = [];
      },
      step() {
        const ev = [8, 4, 2, 1][Math.min(3, Math.floor(K[0] * 4))];
        if (dev.tick % ev) return;
        const G = this.g,
          N = [];
        this.nt = [];
        for (let y = 0; y < ROWS; y++)
          for (let x = 0; x < COLS; x++) {
            let s = 0;
            for (let a = -1; a < 2; a++)
              for (let b = -1; b < 2; b++) if (a || b) s += G[((y + a + ROWS) % ROWS) * COLS + ((x + b + COLS) % COLS)] > 0;
            const v = G[y * COLS + x];
            N.push(v ? (s === 2 || s === 3 ? v + 1 : 0) : s === 3 ? 1 : 0);
            if (!v && s === 3) this.nt.push(x);
          }
        if (dev.random() < K[2] || !N.some(v => v)) {
          const x = Math.floor(dev.rnd(1, 14)),
            y = Math.floor(dev.rnd(1, 6));
          [
            [0, 0],
            [1, 0],
            [2, 0],
            [2, -1],
            [1, -1],
          ]
            .slice(0, 4)
            .forEach(([a, b]) => (N[(y + b) * COLS + x + a] = 1));
        }
        this.g = N;
        this.n++;
        this.hist.push(N.filter(v => v).length);
        if (this.hist.length > 40) this.hist.shift();
        const o = [0, -5, 5][Math.min(2, Math.floor(K[3] * 3))];
        this.nt = [...new Set(this.nt)].sort(() => dev.random() - 0.5).slice(0, 1 + Math.round(K[1] * 7));
        this.nt.forEach(x => pluck(dev, five(x + 3 + o, 40), 0.5 * K[7], mix(0.1, 1.6, K[4]), 'triangle', mix(400, 5000, K[5])));
      },
      frame() {},
      press(x, y) {
        const i = y * COLS + x;
        this.g[i] = this.g[i] ? 0 : 1;
        pluck(dev, five(x + 3, 40), 0.5);
      },
      pad(x, y) {
        const v = this.g[y * COLS + x];
        if (!v) return null;
        if (v === 1) return '#fff2a8';
        const t = clamp((v - 1) / (2 + K[6] * 18));
        return hsl(mix(24, -42, t), mix(100, 65, t), mix(58, 34, t));
      },
      strip(c, i) {
        const col = '#ff8a5c';
        if (i === 0) {
          c.fillStyle = col;
          c.textAlign = 'center';
          c.font = '700 78px "Barlow Semi Condensed",sans-serif';
          c.fillText(this.n % 1000, 86, 130);
          c.fillStyle = '#8c857a';
          c.font = '600 24px "Barlow Semi Condensed",sans-serif';
          c.fillText('generation', 86, 170);
        }
        if (i === 1)
          this.hist.slice(-28).forEach((v, j) => {
            c.fillStyle = j === 27 ? '#fff2a8' : col;
            c.fillRect(12, 14 + j * 8, Math.max(3, v * 2.4), 5);
          });
        if (i === 2) {
          for (let a = 0; a < 5; a++)
            for (let b = 0; b < 3; b++) dot(c, 43 + b * 43, 38 + a * 43, 13, Math.sin(a * 7.3 + b * 3.1) * 0.5 + 0.5 < K[2] ? '#fff2a8' : '#2e2b28');
        }
        if (i === 3)
          for (let n = 0; n < 16; n++) {
            c.fillStyle = this.nt.includes(15 - n) ? '#fff2a8' : n % 5 ? '#3a3430' : '#5d5149';
            c.fillRect(20, 12 + n * 14.4, 132, 10);
          }
        if (i === 4) {
          const e = mix(20, 130, K[4]);
          c.fillStyle = '#5a2a1c';
          c.beginPath();
          c.moveTo(16, 226);
          c.lineTo(24, 34);
          c.quadraticCurveTo(30 + e * 0.3, 200, 26 + e, 226);
          c.fill();
          line(
            c,
            [
              [16, 226],
              [24, 34],
            ],
            col,
          );
          c.beginPath();
          c.moveTo(24, 34);
          c.quadraticCurveTo(30 + e * 0.3, 200, 26 + e, 226);
          c.stroke();
        }
        if (i === 5) {
          const x = mix(30, 130, K[5]);
          c.fillStyle = '#5a2a1c';
          c.beginPath();
          c.moveTo(0, 90);
          c.lineTo(x - 24, 90);
          c.quadraticCurveTo(x, 30, x + 30, 226);
          c.lineTo(0, 226);
          c.fill();
          c.strokeStyle = col;
          c.lineWidth = 4;
          c.beginPath();
          c.moveTo(0, 90);
          c.lineTo(x - 24, 90);
          c.quadraticCurveTo(x, 30, x + 30, 226);
          c.stroke();
        }
        if (i === 6) {
          const b = [0, 0, 0, 0, 0, 0];
          this.g.forEach(v => {
            if (v) b[Math.min(5, v - 1)]++;
          });
          b.forEach((v, j) => {
            c.fillStyle = hsl(mix(48, -42, j / 5), 90, mix(70, 36, j / 5));
            c.fillRect(16, 18 + j * 36, Math.max(4, Math.min(140, v * 7)), 26);
          });
        }
        if (i === 7) {
          const P = [];
          for (let y = 10; y < 236; y += 5)
            P.push([86 + Math.sin(y * 0.13 + dev.now * 9) * Math.sin(y * 0.031 + dev.now) * 66 * (0.12 + dev.level), y]);
          line(c, P, '#fff2a8', 4);
        }
      },
      screen(c) {
        eachStrip(c, (q, i) => this.strip(q, i));
      },
    };
    return me;
  },
};
