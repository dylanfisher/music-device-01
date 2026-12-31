import { ART, TAU, clamp, mix, mod, idx, cool, hsl, hz, SC, deg, NAME, line, dot, box, text, wash } from '../core/kit.js';

export default {
  id: 'mirrors',
  order: 60,
  volume: 2.2,
  recordable: true,
  tab: 'Mirrors',
  title: 'Mirrors: beams of light that ring what they hit',
  group: 'experimental',
  color: '#ffc34d',
  what: 'Up to four beams enter from the left edge. Pads are mirrors: a beam bounces off each one, ringing a bell, until it leaves the grid and starts again. A longer path is a longer loop, so you change the rhythm by bending light. Press a pad for a mirror leaning right, again for one leaning left, and again to clear it.',
  sound: 'Metal and wood bells. Higher rows ring higher.',
  fun: 'Move one mirror and the beam finds a whole new route, so tiny changes have big, visible results.',
  best: 'Shifting bell patterns',
  learn: 'Medium',
  learnWhy: 'you learn it by poking',
  cost: 'Light',
  costWhy: 'simple rules and short bells',
  legend: [
    ['#ffc34d', 'Amber mirrors lean right, like /'],
    ['#4dc3ff', 'Blue mirrors lean left, like \\'],
    ['#fff', 'White is the front of a beam'],
    ['linear-gradient(90deg,#5c2320,#1f5140,#46306b,#5c4a1c)', 'Faint colored trails show where each beam will travel'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        {
          name: 'Beams',
          value: 0.6,
          show: v => `${1 + idx(v, 4)}`,
          help: 'How many beams are running. Each is one line on the screen',
          push: { label: 'Send all together', run: () => me.home() },
        },
        {
          name: 'Speed',
          value: 0.5,
          show: v => ['1/8 note', '1/16 note', '1/32 note'][idx(v, 3)],
          help: 'Time to cross one pad. Faster beams leave longer tails',
          push: { label: () => (me.dbl ? 'Beam 2: half speed' : 'Beam 2: same speed'), run: () => (me.dbl = !me.dbl) },
        },
        {
          name: 'Ring',
          value: 0.5,
          show: v => `${mix(0.12, 3, v * v).toFixed(1)} s`,
          help: 'How long bells sound. The glow around each mark grows',
          push: { label: () => (me.damp ? 'Damper: on' : 'Damper: off'), run: () => (me.damp = !me.damp) },
        },
        {
          name: 'Strike',
          value: 0.35,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Soft to clangy. Marks turn from round to spiky',
          push: { label: () => (me.wood ? 'Bells: wood' : 'Bells: metal'), run: () => (me.wood = !me.wood) },
        },
        {
          name: 'Scale',
          value: 0,
          show: v => ['Five note', 'Minor', 'Major', 'Dorian'][idx(v, 4)],
          help: 'Which notes the rows are tuned to',
          push: { label: () => `Key: ${NAME[me.root]}`, run: () => (me.root = (me.root + 5) % 12) },
        },
        {
          name: 'Reach',
          value: 0.4,
          show: v => `${Math.round(mix(1, 3, v) * 7)} notes`,
          help: 'Distance between low and high rows. Marks spread out',
          push: { label: () => (me.upside ? 'High notes: bottom' : 'High notes: top'), run: () => (me.upside = !me.upside) },
        },
        {
          name: 'Turn',
          value: 0,
          show: v => (v < 0.02 ? 'Never' : `${Math.round(v * 100)}%`),
          help: 'Chance that a mirror flips after it is hit, so the maze rewires itself. Those mirrors get a halo',
          push: {
            label: 'Flip every mirror',
            run: () => {
              me.g = me.g.map(v => (v ? 3 - v : 0));
              me.map();
            },
          },
        },
        {
          name: 'Echo',
          value: 0.4,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Repeats behind the bells. Marks get fading copies',
          push: { label: () => `Echo: ${['3 steps', '5 steps', '2 steps'][me.eT]}`, run: () => (me.eT = (me.eT + 1) % 3) },
        },
      ],

      buttons: {
        a: {
          label: 'Flip all',
          run: () => {
            me.g = me.g.map(v => (v ? 3 - v : 0));
            me.map();
          },
          help: 'Turns every mirror the other way',
        },
        b: { label: 'Together', run: () => me.home(), help: 'Brings all beams back to the left edge at once' },
        c: {
          label: 'Clear',
          run: () => {
            me.g.fill(0);
            me.map();
          },
          help: 'Removes every mirror',
        },
      },
      layout: ['shift', 'a', 'b', 'rec'],
      save: ['g', 'wood', 'upside', 'dbl', 'eT', 'root', 'damp'],

      hue: [6, 158, 266, 44],
      rows: [1, 3, 4, 6],
      g: Array(128).fill(0),
      hit: Array(128).fill(0),
      beams: [],
      paths: [],
      wood: false,
      upside: false,
      dbl: false,
      eT: 0,
      sc: 0,
      root: 2,
      damp: false,
      turn(d, m) {
        return m === 1 ? [-d[1], -d[0]] : m === 2 ? [d[1], d[0]] : d;
      },
      walk(r) {
        const p = [];
        let x = 0,
          y = this.rows[r],
          d = [1, 0];
        while (x >= 0 && y >= 0 && x < 16 && y < 8 && p.length < 220) {
          const m = this.g[y * 16 + x];
          p.push({ x, y, dx: d[0], dy: d[1], m });
          d = this.turn(d, m);
          x += d[0];
          y += d[1];
        }
        return p;
      },
      map() {
        this.paths = [0, 1, 2, 3].map(r => this.walk(r));
        this.tr = Array(128).fill(-1);
        for (let r = this.count() - 1; r >= 0; r--) this.paths[r].forEach(q => (this.tr[q.y * 16 + q.x] = r));
      },
      count() {
        return 1 + idx(K[0] ?? 0.6, 4);
      },
      home() {
        this.beams = [0, 1, 2, 3].map(r => ({ x: 0, y: this.rows[r], dx: 1, dy: 0, n: 0, new: true }));
      },
      restore() {
        this.map();
        this.home();
      },
      init() {
        let best = -1;
        for (let t = 0; t < 300; t++) {
          const g = Array(128).fill(0);
          for (let i = 0; i < 26; i++) g[Math.floor(dev.rnd(0, 8)) * 16 + Math.floor(dev.rnd(2, 16))] = dev.pick([1, 2]);
          this.g = g;
          const L = [0, 1, 2, 3].map(r => this.walk(r)),
            h = L.map(p => p.filter(q => q.m).length),
            sc =
              Math.min(...h, 5) * 9 +
              Math.min(...L.map(p => p.length), 14) +
              new Set(L.map(p => p.length)).size * 3 -
              L.reduce((a, p) => a + Math.max(0, p.length - 36) * 2, 0);
          if (sc > best) {
            best = sc;
            this.best0 = g;
          }
        }
        this.g = this.best0;
        this.map();
        this.home();
      },
      pitch(x, y) {
        const s = [SC.Five, SC.Minor, SC.Major, SC.Dorian][idx(K[4], 4)],
          r = this.upside ? y : 7 - y;
        return 50 + this.root + deg(Math.round(r * mix(1, 3, K[5]) * 0.85) + (x % 4 === 3 ? 2 : 0), s) - (idx(K[4], 4) ? 0 : 2);
      },
      ring(x, y, v, r) {
        this.hit[y * 16 + x] = 1;
        const m = this.pitch(x, y),
          f = hz(Math.min(m, 98)),
          L = mix(0.12, 3, K[2] ** 2) * (this.damp ? 0.25 : 1);
        dev.tone({
          f,
          v: 0.17 * v,
          a: 0.002,
          d: this.wood ? Math.min(L, 0.35) : L,
          fm: K[3] * (this.wood ? 2.2 : 3.2) * clamp(900 / f, 0.25, 1),
          fmr: this.wood ? 1.5 : 3.53,
          pan: (x - 7.5) / 9,
        });
        if (!this.wood) dev.tone({ f: f * 2.005, v: 0.035 * v, a: 0.002, d: L * 0.6, pan: (x - 7.5) / 9 });
      },
      move(b, r) {
        if (b.new) {
          b.new = false;
        } else {
          const m = this.g[b.y * 16 + b.x];
          [b.dx, b.dy] = this.turn([b.dx, b.dy], m);
          if (m && dev.random() < K[6] * 0.5) {
            this.g[b.y * 16 + b.x] = 3 - m;
            this.map();
          }
          b.x += b.dx;
          b.y += b.dy;
          b.n++;
          if (b.x < 0 || b.y < 0 || b.x > 15 || b.y > 7 || b.n > 220) Object.assign(b, { x: 0, y: this.rows[r], dx: 1, dy: 0, n: 0 });
        }
        if (b.n === 0) dev.tone({ f: hz(38 + this.root), v: 0.1, a: 0.004, d: 0.16, pan: -0.6 });
        if (this.g[b.y * 16 + b.x]) this.ring(b.x, b.y, 0.85, r);
      },
      step() {
        const s = idx(K[1], 3),
          N = this.count();
        for (let r = 0; r < N; r++) {
          const b = this.beams[r],
            half = this.dbl && r === 1;
          let k = s === 0 ? (mod(dev.tick, 2) ? 0 : 1) : s;
          if (half) k = s === 2 ? 1 : mod(dev.tick, s === 1 ? 2 : 4) ? 0 : 1;
          for (let i = 0; i < k; i++) this.move(b, r);
        }
      },
      frame(dt) {
        cool(this.hit, dt, 2.6);
        if (this.count() !== this.nc) {
          this.nc = this.count();
          this.map();
        }
        dev.fx({ wet: K[7] * 0.55, time: dev.tickSec() * [3, 5, 2][this.eT], feedback: 0.2 + K[7] * 0.4 });
      },
      press(x, y) {
        const i = y * 16 + x;
        this.g[i] = (this.g[i] + 1) % 3;
        this.map();
        if (this.g[i]) this.ring(x, y, 0.7);
        this.draw = this.g[i];
      },
      slide(x, y) {
        const i = y * 16 + x;
        this.g[i] = this.draw;
        this.map();
        if (this.draw) this.ring(x, y, 0.35);
      },
      touch(u, v, first) {
        if (!first) return;
        const N = this.count(),
          r = clamp(Math.floor(v * N), 0, N - 1),
          p = this.paths[r],
          q = p[Math.floor((u * 120 - 70) / this.cw())];
        if (q) Object.assign(this.beams[r], { x: q.x, y: q.y, dx: q.dx, dy: q.dy, n: 0, new: true });
      },
      cw() {
        return Math.min(110, 1780 / Math.max(...this.paths.slice(0, this.count()).map(p => p.length)));
      },
      pad(x, y) {
        const i = y * 16 + x,
          m = this.g[i],
          N = this.count();
        for (let r = 0; r < N; r++) {
          const b = this.beams[r];
          if (b.x === x && b.y === y && !b.new) return m ? '#ffffff' : hsl(this.hue[r], 90, 82);
        }
        if (m) return hsl(m === 1 ? mix(40, 46, this.hit[i]) : 201, 95, mix(50, 86, this.hit[i]));
        const t = this.tr[i];
        return t < 0 ? null : hsl(this.hue[t], 60, 17);
      },
      screen(c) {
        wash(c, '#0a1024', '#141a3c');
        const N = this.count(),
          h = ART / N,
          w = this.cw(),
          x0 = 70;
        for (let r = 0; r < N; r++) {
          const p = this.paths[r],
            b = this.beams[r],
            hu = this.hue[r],
            mid = r * h + h / 2,
            yy = q => {
              const n = this.pitch(q.x, q.y);
              return mid - clamp((n - 66) / 22, -1, 1) * (h / 2 - 22);
            };
          box(c, 0, r * h + h - 1, 1920, 2, 'rgba(255,255,255,.08)');
          text(c, String(p.length), 34, mid + 13, hsl(hu, 90, 74), 40, 'center', 700);
          const P = [[x0, mid]];
          p.forEach((q, i) => {
            if (q.m) P.push([x0 + (i + 0.5) * w, yy(q)]);
          });
          P.push([x0 + p.length * w, mid]);
          line(c, P, hsl(hu, 65, 38), 14);
          line(c, P, hsl(hu, 90, 66), 4);
          const at = b.new ? -1 : p.findIndex(q => q.x === b.x && q.y === b.y && q.dx === b.dx && q.dy === b.dy);
          p.forEach((q, i) => {
            if (!q.m) return;
            const x = x0 + (i + 0.5) * w,
              y = yy(q),
              e = this.hit[q.y * 16 + q.x],
              on = i === at,
              s = Math.min(15, h / 6);
            c.globalAlpha = 0.13;
            dot(c, x, y, s + mix(6, 44, K[2]), q.m === 1 ? '#ffc34d' : '#4dc3ff');
            c.globalAlpha = 1;
            if (e > 0.02) {
              c.strokeStyle = hsl(q.m === 1 ? 42 : 201, 95, 70);
              c.globalAlpha = e;
              c.lineWidth = 4;
              c.beginPath();
              c.arc(x, y, s + (1 - e) * mix(14, 58, K[2]), 0, TAU);
              c.stroke();
              c.globalAlpha = 1;
            }
            for (let k = 1; k < 4; k++) {
              c.globalAlpha = K[7] * 0.8 ** k * 0.6;
              if (K[7] > 0.03) dot(c, x + k * 22, y, s * (0.8 - k * 0.15), q.m === 1 ? '#ffc34d' : '#4dc3ff');
            }
            c.globalAlpha = 1;
            if (K[6] > 0.02) {
              c.strokeStyle = '#fff';
              c.lineWidth = 2 + K[6] * 4;
              c.globalAlpha = 0.3 + K[6] * 0.6;
              c.beginPath();
              c.arc(x, y, s + 9, 0, TAU);
              c.stroke();
              c.globalAlpha = 1;
            }
            c.fillStyle = on ? '#fff' : q.m === 1 ? '#ffc34d' : '#4dc3ff';
            c.beginPath();
            for (let k = 0; k < 16; k++) {
              const a = (k / 16) * TAU,
                q2 = s * (k % 2 ? 1 - K[3] * 0.55 : 1 + K[3] * 0.25);
              c.lineTo(x + Math.cos(a) * q2, y + Math.sin(a) * q2);
            }
            c.fill();
          });
          if (at >= 0) {
            let x = x0 + (at + 0.5) * w,
              j = 1,
              y = mid;
            while (j < P.length && P[j][0] < x - 0.1) j++;
            if (P[j]) {
              const [a, b2] = [P[j - 1], P[j]];
              y = mix(a[1], b2[1], clamp((x - a[0]) / (b2[0] - a[0] || 1)));
            }
            dot(c, x, y, 15, '#fff');
            line(
              c,
              [
                [Math.max(x0, x - [50, 110, 220][idx(K[1], 3)]), y],
                [x, y],
              ],
              'rgba(255,255,255,.55)',
              10,
            );
            c.globalAlpha = 0.3;
            dot(c, x, y, 26, hsl(hu, 90, 70));
            c.globalAlpha = 1;
          }
        }
      },
    };
    return me;
  },
};
