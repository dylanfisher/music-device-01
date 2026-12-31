import { ART, TAU, clamp, mix, mod, cool, hsl, hz, line, dot, box, wash } from '../core/kit.js';

export default {
  id: 'flock',
  order: 80,
  volume: 1.2,
  recordable: true,
  tab: 'Flock',
  title: 'Flock: conduct a sky full of singing birds',
  group: 'experimental',
  color: '#ffcf9a',
  what: 'Birds fly across the pads and the wide screen at the same time. Up to eight of them sing one long note each: higher in the sky is higher in pitch, and left and right are left and right in your headphones. Press a pad to light a lantern. Birds gather around it, and their notes slide together. Hold and slide to lead them.',
  sound: 'A soft, endless choir of gliding tones over wind, with small chirps at each lantern.',
  fun: 'There are no steps and no beat. You are steering a crowd, and it only half obeys.',
  best: 'Drifting backdrops and endings',
  learn: 'Easy',
  learnWhy: 'to start, slow to master',
  cost: 'Medium',
  costWhy: 'eight constant voices plus the flock',
  legend: [
    ['#ffe9b0', 'Pale gold pads have birds over them. Brighter means more birds'],
    ['#ff7a3c', 'Orange pads are lanterns. They burn out after a while, or press to put one out'],
    ['#ff2d55', 'Red is the hawk, which scatters everyone'],
    ['#c3c5c1', 'Unlit pads are empty sky'],
  ],

  make(dev) {
    const { K } = dev;
    const me = {
      knobs: [
        {
          name: 'Birds',
          value: 0.55,
          show: v => `${me.count(v)}`,
          help: 'Size of the flock. Up to eight of them sing',
          push: {
            label: 'Gather at one nest',
            run: () =>
              me.B.forEach(b => {
                b.x = 8 + dev.rnd(-0.6, 0.6);
                b.y = 4 + dev.rnd(-0.6, 0.6);
              }),
          },
        },
        {
          name: 'Together',
          value: 0.5,
          show: v => `${Math.round(v * 100)}%`,
          help: 'How much they want to be near each other. Threads show the pull. Tight flocks sing close notes',
          push: { label: 'Scatter', run: () => me.scare(8, 4, 3) },
        },
        {
          name: 'Follow',
          value: 0.55,
          show: v => `${Math.round(v * 100)}%`,
          help: 'How much they copy their neighbors’ direction. Longer tails mean stronger following',
          push: {
            label: 'Turn around',
            run: () =>
              me.B.forEach(b => {
                b.vx *= -1;
              }),
          },
        },
        {
          name: 'Space',
          value: 0.35,
          show: v => `${mix(0.4, 2.6, v).toFixed(1)} pads`,
          help: 'Elbow room. The rings show it. More space spreads the chord',
          push: { label: 'Form a line', run: () => (me.line = 3.5) },
        },
        {
          name: 'Wander',
          value: 0.35,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Restlessness. Tails wriggle, and notes slide more',
          push: {
            label: 'Dive',
            run: () =>
              me.B.forEach(b => {
                b.vy += dev.rnd(2, 5);
              }),
          },
        },
        {
          name: 'Tuning',
          value: 0.8,
          show: v => (v < 0.05 ? 'Free' : v > 0.95 ? 'Locked' : `${Math.round(v * 100)}%`),
          help: 'Free gliding, or pulled to the lines of a chord. The lines brighten',
          push: { label: () => `Chord: ${me.cn[me.chord]}`, run: () => (me.chord = (me.chord + 1) % 4) },
        },
        {
          name: 'Tone',
          value: 0.4,
          show: v => `${Math.round(300 * 2 ** (v * 4))} Hz`,
          help: 'Brightness of the voices. The sun rises',
          push: { label: () => (me.reed ? 'Voice: reed' : 'Voice: flute'), run: () => (me.reed = !me.reed) },
        },
        {
          name: 'Wind',
          value: 0.3,
          show: v => `${Math.round(v * 100)}%`,
          help: 'Airy noise that also pushes the birds along. Shown as streaks',
          push: { label: 'Gust', run: () => (me.gust = 1) },
        },
      ],

      buttons: {
        a: {
          label: 'Hawk',
          run: () => (me.hawk = { x: me.flip > 0 ? -1.5 : 17.5, d: (me.flip *= -1), y: dev.rnd(2, 6) }),
          lit: () => !!me.hawk,
          help: 'Sends a hawk across. The flock bursts apart, then finds itself again',
        },
        b: {
          label: 'Roost',
          run: () => {
            me.rest = !me.rest;
          },
          lit: () => me.rest,
          help: 'Birds settle low and sing quietly. Press again to lift off',
        },
        c: { label: 'Next chord', run: () => (me.chord = (me.chord + 1) % 4), help: 'Changes the chord the birds are pulled toward' },
      },
      layout: ['shift', 'a', 'b', 'rec'],
      save: ['chord', 'reed', 'rest'],

      B: [],
      lamps: [],
      hawk: null,
      chord: 0,
      reed: false,
      gust: 0,
      flip: 1,
      line: 0,
      chords: [
        [0, 7, 10, 14, 15],
        [0, 5, 7, 12, 14],
        [0, 3, 7, 10, 12],
        [0, 4, 7, 11, 14],
      ],
      cn: ['open', 'calm', 'minor', 'bright'],
      rest: false,
      count: v => 4 + Math.round(v * 36),
      init() {
        this.lamps = [];
        this.hawk = null;
        this.rest = false;
        this.B = Array.from({ length: 40 }, (_, i) => {
          const a = dev.rnd(0, TAU);
          return { x: dev.rnd(1, 15), y: dev.rnd(1, 7), vx: Math.cos(a) * 2, vy: Math.sin(a), f: dev.rnd(0, 6), m: 60, c: 0 };
        });
        this.dens();
      },
      scare(x, y, s) {
        this.B.forEach(b => {
          const dx = b.x - x,
            dy = b.y - y,
            d = Math.hypot(dx, dy) + 0.4;
          b.vx += (dx / d) * s * 2.4;
          b.vy += (dy / d) * s * 1.5;
        });
      },
      notes() {
        const t = [];
        for (let o = 0; o < 3; o++) this.chords[this.chord].forEach(d => t.push(45 + 12 * o + d));
        return [...new Set(t)].sort((a, b) => a - b);
      },
      midi(y) {
        const f = mix(81, 45, clamp((y - 0.3) / 7.4)),
          t = this.notes();
        let n = t[0];
        for (const q of t) if (Math.abs(q - f) < Math.abs(n - f)) n = q;
        return mix(f, n, K[5]);
      },
      step() {},
      frame(dt) {
        this.gust = Math.max(0, this.gust - dt * 0.5);
        this.line = Math.max(0, this.line - dt);
        if (dev.run && dt) this.fly(dt);
        this.dens();
        this.voices();
        dev.fx({ wet: 0.28, time: 0.45, feedback: 0.42 });
      },
      fly(dt) {
        const N = this.count(K[0]),
          B = this.B,
          sep = mix(0.4, 2.6, K[3]);
        this.lamps.forEach(l => {
          if (!l.held) l.t -= dt;
        });
        this.lamps = this.lamps.filter(l => l.t > 0);
        if (this.hawk) {
          const h = this.hawk;
          h.x += h.d * dt * 6;
          h.y += Math.sin(h.x * 0.7) * dt * 2;
          if (h.x < -2 || h.x > 18) this.hawk = null;
        }
        for (let i = 0; i < N; i++) {
          const b = B[i];
          let cx = 0,
            cy = 0,
            vx = 0,
            vy = 0,
            n = 0,
            ax = 0,
            ay = 0;
          for (let j = 0; j < N; j++) {
            if (i === j) continue;
            const o = B[j],
              dx = o.x - b.x,
              dy = o.y - b.y,
              d = Math.hypot(dx, dy);
            if (d < 4) {
              cx += dx;
              cy += dy;
              vx += o.vx;
              vy += o.vy;
              n++;
            }
            if (d < sep) {
              ax -= (dx / (d + 0.1)) * (1 - d / sep) * 7;
              ay -= (dy / (d + 0.1)) * (1 - d / sep) * 7;
            }
          }
          if (n) {
            ax += (cx / n) * K[1] * 3.2 + (vx / n - b.vx) * K[2] * 2.4;
            ay += (cy / n) * K[1] * 3.2 + (vy / n - b.vy) * K[2] * 2.4;
          }
          b.w = (b.w || 0) * 0.96 + dev.rnd(-1, 1) * 0.5;
          ax += Math.cos(b.f + b.w * 3) * K[4] * 5;
          ay += Math.sin(b.f * 1.7 + b.w * 4) * K[4] * 4;
          b.f += dt;
          ax += K[7] * 0.9 + this.gust * 9;
          ay += this.gust * dev.rnd(-6, 6);
          let near = null,
            nd = 99;
          for (const l of this.lamps) {
            const d = Math.hypot(l.x - b.x, l.y - b.y);
            if (d < nd) {
              nd = d;
              near = l;
            }
          }
          if (near) {
            const s = near.held ? 11 : 7;
            ax += ((near.x - b.x) / (nd + 0.6)) * s;
            ay += ((near.y - b.y) / (nd + 0.6)) * s;
            if (nd < 0.9 && dev.real > b.c && dev.real > (this.nextC || 0)) {
              b.c = dev.real + dev.rnd(1.2, 3);
              this.nextC = dev.real + 0.09;
              const f = hz(this.midi(b.y) + 24);
              dev.tone({ f: Math.min(2600, f * 1.25), f0: Math.min(2100, f), slide: 0.06, v: 0.05, a: 0.008, d: 0.09, pan: (b.x - 8) / 8 });
            }
          }
          if (this.hawk) {
            const dx = b.x - this.hawk.x,
              dy = b.y - this.hawk.y,
              d = Math.hypot(dx, dy);
            if (d < 3.4) {
              ax += (dx / (d + 0.2)) * 26 * (1 - d / 3.4);
              ay += (dy / (d + 0.2)) * 22 * (1 - d / 3.4);
            }
          }
          if (this.line > 0) {
            ax += (((i + 0.5) / N) * 15 - b.x) * 5 - b.vx * 2;
            ay += (4 - b.y) * 5 - b.vy * 2;
          }
          if (this.rest) {
            ay += (6.7 - b.y) * 4;
            b.vx *= 1 - dt * 2;
          }
          if (b.y < 1) ay += (1 - b.y) * 9;
          if (b.y > 6.8) ay -= (b.y - 6.8) * 9;
          b.vx += ax * dt;
          b.vy += ay * dt;
          const s = Math.hypot(b.vx, b.vy),
            mx = this.hawk || this.gust > 0.2 ? 6.5 : this.rest ? 1.2 : 3.4,
            mn = this.rest ? 0 : 1.1;
          if (s > mx) {
            const q = mix(s, mx, Math.min(1, dt * 6)) / s;
            b.vx *= q;
            b.vy *= q;
          } else if (s < mn && s > 0) {
            b.vx *= mn / s;
            b.vy *= mn / s;
          }
          b.x = mod(b.x + b.vx * dt, 16);
          b.y = clamp(b.y + b.vy * dt, 0.1, 7.9);
        }
      },
      // eight held notes and the wind, following the birds about 30 times a second
      voices() {
        if (!this.V || !this.V.wind.on)
          this.V = {
            wind: dev.voice({ noise: true, filter: 'bandpass', q: 1.6, cut: 500, v: 0, a: 0.01, meter: 0 }),
            birds: Array.from({ length: 8 }, () => dev.voice({ f: 220, type: 'triangle', cut: 1000, q: 1, pan: 0, v: 0, a: 0.01, meter: 0 })),
          };
        if (dev.real - (this.vt ?? -1) < 0.03) return;
        this.vt = dev.real;
        const S = Math.min(8, 2 + Math.round(K[0] * 8)),
          all = dev.run ? (this.rest ? 0.4 : 1) : 0,
          { wind, birds } = this.V;
        wind.set({ cut: 350 + K[7] * 500 + this.gust * 900 + Math.sin(dev.real * 0.4) * 120, v: all * (K[7] * 0.16 + this.gust * 0.12) }, 0.2);
        birds.forEach((v, i) => {
          const b = this.B[i],
            edge = Math.min(b.x, 16 - b.x);
          b.m = mix(b.m, this.midi(b.y), 0.14);
          v.set({ f: hz(b.m), cut: 300 * 2 ** (K[6] * 4), type: this.reed ? 'sawtooth' : 'triangle' }, 0.05);
          v.set(
            {
              pan: clamp((b.x - 8) / 8, -1, 1) * Math.min(1, edge * 2),
              v: i < S ? all * (this.reed ? 0.045 : 0.085) * Math.min(1, edge * 1.2) * (1 + 0.2 * Math.sin(dev.real * 1.3 + i * 2)) : 0,
            },
            0.1,
          );
        });
      },
      leave() {
        this.lamps.forEach(l => (l.held = false));
      },
      press(x, y) {
        const i = this.lamps.findIndex(l => l.px === x && l.py === y);
        if (i >= 0) {
          this.lamps.splice(i, 1);
          return;
        }
        this.lamps.push({ px: x, py: y, x: x + 0.5, y: y + 0.5, t: 9, held: true });
        if (this.lamps.length > 3) this.lamps.shift();
        dev.tone({ f: hz(this.midi(y + 0.5) + 12), v: 0.09, a: 0.02, d: 0.6, type: 'triangle', pan: (x - 7.5) / 8 });
      },
      release(x, y) {
        this.lamps.forEach(l => (l.held = false));
      },
      slide(x, y) {
        const l = this.lamps.at(-1);
        if (l) Object.assign(l, { px: x, py: y, x: x + 0.5, y: y + 0.5, t: 9, held: true });
      },
      touch(u, v, first) {
        if (first) this.press(clamp(Math.floor(u), 0, 15), clamp(Math.floor(v * 8), 0, 7));
        else this.slide(clamp(Math.floor(u), 0, 15), clamp(Math.floor(v * 8), 0, 7));
      },
      untouch() {
        this.release();
      },
      dens() {
        const d = this.D || (this.D = new Float32Array(128));
        d.fill(0);
        const N = this.count(K[0]);
        for (let i = 0; i < N; i++) {
          const b = this.B[i],
            fx = b.x - 0.5,
            fy = b.y - 0.5,
            x = Math.floor(fx),
            y = Math.floor(fy);
          for (let a = 0; a < 2; a++)
            for (let e = 0; e < 2; e++) {
              const Y = y + e;
              if (Y < 0 || Y > 7) continue;
              d[Y * 16 + mod(x + a, 16)] += (1 - Math.abs(fx - x - a)) * (1 - Math.abs(fy - Y));
            }
        }
      },
      pad(x, y) {
        const l = this.lamps.find(l => l.px === x && l.py === y);
        if (l) return hsl(20, 100, mix(34, 62, clamp(l.t / 6)));
        if (this.hawk && Math.abs(this.hawk.x - 0.5 - x) < 0.9 && Math.abs(this.hawk.y - 0.5 - y) < 0.7) return hsl(346, 100, 56);
        const d = this.D[y * 16 + x];
        return d < 0.12 ? null : hsl(mix(28, 46, clamp(d)), mix(60, 96, clamp(d)), clamp(12 + d * 50, 10, 84));
      },
      screen(c) {
        const T = K[6];
        wash(c, hsl(mix(256, 222, T), 42, mix(16, 38, T)), hsl(mix(318, 350, T), 46, mix(30, 58, T)), hsl(mix(16, 34, T), 82, mix(52, 72, T)));
        dot(c, 1440, mix(372, 150, T), 78, hsl(38, 100, mix(70, 86, T)));
        const Y = y => 10 + (y / 8) * 350;
        this.notes().forEach(m => {
          const y = Y(0.3 + ((81 - m) / 36) * 7.4);
          c.globalAlpha = 0.04 + K[5] * 0.2;
          box(c, 0, y - 1, 1920, 3, '#fff');
          c.globalAlpha = 1;
        });
        c.fillStyle = hsl(280, 38, 18);
        c.beginPath();
        c.moveTo(0, ART);
        for (let x = 0; x <= 1920; x += 40) c.lineTo(x, 336 - 22 * Math.sin(x * 0.0043 + 1) - 12 * Math.sin(x * 0.011));
        c.lineTo(1920, ART);
        c.fill();
        this.lamps.forEach(l => {
          const x = l.x * 120,
            y = Y(l.y),
            g = c.createRadialGradient(x, y, 4, x, y, 100);
          g.addColorStop(0, 'rgba(255,190,90,.9)');
          g.addColorStop(1, 'rgba(255,120,60,0)');
          c.fillStyle = g;
          c.fillRect(x - 100, y - 100, 200, 200);
          dot(c, x, y, 13, '#fff2c4');
        });
        const N = this.count(K[0]),
          S = Math.min(8, 2 + Math.round(K[0] * 8));
        {
          const rad = mix(0.4, 2.6, K[3]) * 22;
          for (let i = 0; i < Math.round(K[7] * 26 + this.gust * 14); i++) {
            const x = mod(i * 397 + dev.real * (60 + K[7] * 240) * (dev.run ? 1 : 0), 2200) - 200;
            box(c, x, 14 + ((i * 83) % 310), 60 + K[7] * 130, 2, 'rgba(255,255,255,.35)');
          }
          c.lineWidth = 2;
          for (let i = 0; i < S; i++) {
            const b = this.B[i];
            if (K[1] > 0.03) {
              c.strokeStyle = `rgba(255,240,210,${(K[1] * 0.55).toFixed(2)})`;
              for (let j = 0; j < i; j++) {
                const o = this.B[j];
                if (Math.hypot(o.x - b.x, o.y - b.y) < 4) {
                  c.beginPath();
                  c.moveTo(b.x * 120, Y(b.y));
                  c.lineTo(o.x * 120, Y(o.y));
                  c.stroke();
                }
              }
            }
            c.strokeStyle = 'rgba(255,255,255,.28)';
            c.beginPath();
            c.arc(b.x * 120, Y(b.y), rad, 0, TAU);
            c.stroke();
          }
          for (let i = 0; i < N; i++) {
            const b = this.B[i],
              s = Math.hypot(b.vx, b.vy) || 1,
              p = [];
            for (let q = 0; q < 8; q++) {
              const d = q * (4 + K[2] * 13),
                w = Math.sin(q * 1.3 + b.f * 6) * K[4] * q * 2.4;
              p.push([b.x * 120 - (b.vx / s) * d - (b.vy / s) * w, Y(b.y) - (b.vy / s) * d + (b.vx / s) * w]);
            }
            line(c, p, i < S ? 'rgba(255,246,222,.4)' : 'rgba(42,22,54,.45)', 3);
          }
        }
        for (let i = N - 1; i >= 0; i--) {
          const b = this.B[i],
            x = b.x * 120,
            y = Y(b.y),
            s = i < S ? 38 : 25,
            fl = Math.sin(b.f * (this.rest ? 2 : 9) + i) * 0.8,
            r = clamp(b.vy * 0.14, -0.5, 0.5) * Math.sign(b.vx || 1),
            d = Math.sign(b.vx) || 1;
          c.save();
          c.translate(x, y);
          c.rotate(r);
          c.scale(d, 1);
          c.fillStyle = i < S ? '#fff6de' : '#2a1636';
          c.beginPath();
          c.moveTo(s * 0.9, 0);
          c.quadraticCurveTo(s * 0.1, -s * 0.3, -s * 0.2, -s * (0.35 + fl));
          c.quadraticCurveTo(-s * 0.3, -s * 0.1, -s, s * 0.08);
          c.quadraticCurveTo(-s * 0.1, s * 0.34, s * 0.9, 0);
          c.fill();
          c.beginPath();
          c.moveTo(s * 0.3, 0);
          c.quadraticCurveTo(-s * 0.1, -s * (0.5 + fl * 0.6), -s * 0.75, -s * (0.7 + fl));
          c.quadraticCurveTo(-s * 0.45, -s * 0.1, -s * 0.2, s * 0.1);
          c.fill();
          c.restore();
        }
        if (this.hawk) {
          const x = this.hawk.x * 120,
            y = Y(this.hawk.y),
            d = this.hawk.d;
          c.fillStyle = '#c2123c';
          c.beginPath();
          c.moveTo(x + d * 52, y);
          c.lineTo(x - d * 6, y - 10);
          c.lineTo(x - d * 46, y - 58);
          c.lineTo(x - d * 22, y);
          c.lineTo(x - d * 46, y + 46);
          c.lineTo(x - d * 6, y + 10);
          c.fill();
        }
      },
    };
    return me;
  },
};
