// Copy this file to a new name without the underscore, then change it. README.md explains every part.
import { clamp, cool, five, hsl, eachStrip, STRIP_H, STRIP_W, box, pluck } from '../core/kit.js';

export default {
  id: 'template', // lowercase, and different from every other patch
  order: 999, // place in the list
  tab: 'Template',
  title: 'Template: one note per column',
  group: 'traditional', // traditional, in between or experimental
  color: '#7fe0cf', // knob values on the screen
  volume: 1.5, // evens out loudness between patches
  what: 'Each column holds one note. Press a pad to move that note, and press it again to clear it.',
  legend: [
    ['#2fb8a6', 'Lit pads are notes'],
    ['#fff', 'White is playing now'],
  ],

  make(dev) {
    const { K } = dev; // the eight knobs, each from 0 to 1
    const me = {
      knobs: [
        {
          name: 'Length',
          value: 0.3,
          show: v => `${(0.05 + v).toFixed(2)} s`,
          help: 'How long each note rings',
          push: { label: 'New notes', run: () => me.init() },
        },
        { name: 'Tone', value: 0.5, show: v => `${Math.round(400 + v * 4600)} Hz`, help: 'How bright the notes are' },
        ...[3, 4, 5, 6, 7, 8].map(n => ({ name: `Free ${n}`, value: 0, show: () => '', help: 'Does nothing yet' })),
      ],
      buttons: { a: { label: 'Clear', run: () => me.notes.fill(-1), help: 'Removes every note' } },
      layout: ['shift', 'a', 'play', 'fresh'],
      save: ['notes'], // what a saved session keeps

      notes: [],
      flash: Array(16).fill(0),

      init() {
        this.notes = Array.from({ length: 16 }, () => (dev.random() < 0.6 ? Math.floor(dev.rnd(0, 8)) : -1));
      },
      play(x) {
        this.flash[x] = 1;
        pluck(dev, five(this.notes[x] + 3), 0.6, 0.05 + K[0], 'triangle', 400 + K[1] * 4600);
      },
      step() {
        const x = dev.tick % 16;
        if (this.notes[x] >= 0) this.play(x);
      },
      frame(dt) {
        cool(this.flash, dt, 5);
      },
      press(x, y) {
        this.notes[x] = this.notes[x] === 7 - y ? -1 : 7 - y;
        if (this.notes[x] >= 0) this.play(x);
      },
      pad(x, y) {
        if (this.notes[x] !== 7 - y) return dev.tick % 16 === x ? '#26302f' : null;
        return this.flash[x] > 0.2 ? '#ffffff' : hsl(172, 62, 45);
      },
      screen(c) {
        eachStrip(c, (q, i) => {
          const h = clamp(K[i], 0.02) * STRIP_H;
          box(q, 20, STRIP_H - h, STRIP_W - 40, h, '#2fb8a6');
        });
      },
    };
    return me;
  },
};
