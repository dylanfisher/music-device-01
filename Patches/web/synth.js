// Turns the device's sound events into audio. Works with any Web Audio context:
// the browser plays it live, and the server uses the same file to render a WAV with no browser.
const LOUD = 0.42, MAX_NOTES = 56;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;

export class Synth {
  constructor(ctx, dest = ctx.destination) {
    this.ctx = ctx; this.ends = []; this.voices = new Map(); this.buffers = new Map(); this.strips = new Map(); this.on = true;
    const G = (this.G = v => { const g = ctx.createGain(); g.gain.value = v; return g; });
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6;
    this.master = G(LOUD); this.master.connect(comp); comp.connect(dest);
    this.curve = new Float32Array(4097); for (let i = 0; i < 4097; i++) this.curve[i] = Math.tanh((i / 2048 - 1) * 15);
    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  /** Every patch has its own volume, echo and overdrive, so patches that play together don't change each other's sound. */
  strip(id) {
    if (this.strips.has(id)) return this.strips.get(id);
    const c = this.ctx, G = this.G, s = { out: G(0), echo: c.createDelay(1.5), fb: G(0.35), wet: G(0.15), drive: G(1 / 15), after: G(1), lp: c.createBiquadFilter() }, send = G(0.6), shaper = c.createWaveShaper();
    s.echo.delayTime.value = 0.33; s.out.connect(this.master); s.out.connect(send); send.connect(s.echo); s.echo.connect(s.fb); s.fb.connect(s.echo); s.echo.connect(s.wet); s.wet.connect(this.master);
    shaper.curve = this.curve; s.lp.type = 'lowpass'; s.lp.frequency.value = 9000; s.drive.connect(shaper); shaper.connect(s.after); s.after.connect(s.lp); s.lp.connect(s.out);
    this.strips.set(id, s); this.setDrive(s, 0, 0); return s;
  }
  // the curve never changes: more gain before it means more drive, and the gain after it evens out the level
  setDrive(p, a, s) { const k = 1 + a * 14; p.drive.gain.setTargetAtTime(k / 15, s, 0.01); p.after.gain.setTargetAtTime(mix(1, 0.62, a) / Math.tanh(k), s, 0.01); }
  /** Fades the whole instrument in or out. */
  sound(on, at = this.ctx.currentTime, tau = on ? 0.12 : 0.04) { this.on = on; const g = this.master.gain; g.cancelScheduledValues(at); g.setTargetAtTime(on ? LOUD : 0, at, tau); }

  /** Plays one device event at a moment on this context's clock. */
  handle(e, at = this.ctx.currentTime) {
    at = Math.max(at, this.ctx.currentTime);
    switch (e.k) {
      case 'patch': this.strip(e.patch).out.gain.setTargetAtTime(e.volume, at, 0.08); this.fx(e.patch, e.fx, at); break;
      case 'stop': this.fx(e.patch, { feedback: 0.3 }, at); break; // a long echo doesn't outlive its patch
      case 'fx': this.fx(e.patch, e.ch, at); break;
      case 'buffer': this.buffers.set(e.name, { rate: e.rate, channels: e.channels, made: [] }); break;
      case 'tone': this.tone(e, at); break;
      case 'noise': this.noise(e, at); break;
      case 'sample': this.sample(e, at); break;
      case 'on': this.voiceOn(e, at); break;
      case 'set': this.voiceSet(e, at); break;
      case 'off': this.voiceOff(e, at); break;
    }
  }
  fx(id, o, s) {
    const p = this.strip(id);
    if (o.wet !== undefined) p.wet.gain.setTargetAtTime(o.wet, s, 0.05);
    if (o.feedback !== undefined) p.fb.gain.setTargetAtTime(clamp(o.feedback, 0, 0.95), s, 0.05);
    if (o.time !== undefined) p.echo.delayTime.setTargetAtTime(clamp(o.time, 0.03, 1.4), s, 0.08);
    if (o.drive !== undefined) this.setDrive(p, clamp(o.drive), s);
    if (o.driveCut !== undefined) p.lp.frequency.setTargetAtTime(clamp(o.driveCut, 60, 14000), s, 0.03);
  }
  env(s, { v, a = 0.005, h = 0, d = 0.3, pan = 0, bus, patch }) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner(); d = Math.max(0.005, d);
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + a); if (h) g.gain.setValueAtTime(v, s + a + h);
    g.gain.exponentialRampToValueAtTime(0.0004, s + a + h + d); p.pan.value = clamp(pan, -1, 1);
    g.connect(p); p.connect(this.strip(patch)[bus === 'drive' ? 'drive' : 'out']); return g;
  }
  run(n, s, e, ...rest) { this.ends.push(e); n.start(s, ...rest); n.stop(e + 0.03); }
  /** True when too many notes are still sounding at this moment. Counts by time, so notes can be planned far ahead. */
  full(s) { if (this.ends.length >= MAX_NOTES) this.ends = this.ends.filter(e => e > s); return this.ends.length >= MAX_NOTES; }
  filter(type, f, q) { const l = this.ctx.createBiquadFilter(); l.type = type; l.frequency.value = clamp(f, 20, 16000); l.Q.value = q; return l; }

  tone(o, s) {
    const v = o.v ?? 0.25; if (this.full(s) || v <= 0.0004) return;
    const c = this.ctx, { f, f0, slide = 0.05, type = 'sine', a = 0.005, h = 0, d = 0.3, cut, cut0, q = 1, fm, fmr = 2 } = o;
    s += 0.005; const e = s + a + h + d, src = c.createOscillator(), g = this.env(s, { ...o, v });
    src.type = type; src.frequency.setValueAtTime(f0 || f, s); if (f0 && f0 !== f) src.frequency.exponentialRampToValueAtTime(f, s + Math.max(0.001, slide));
    let n = src;
    if (cut) { const l = this.filter('lowpass', cut0 || cut, q); l.frequency.setValueAtTime(clamp(cut0 || cut, 60, 14000), s); l.frequency.exponentialRampToValueAtTime(clamp(cut, 60, 14000), s + (o.sweep ?? a + h * 0.5 + d * 0.6)); n.connect(l); n = l; }
    if (fm) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = f * fmr; mg.gain.setValueAtTime(f * fm, s); mg.gain.exponentialRampToValueAtTime(f * 0.01, s + a + d * 0.5); m.connect(mg); mg.connect(src.frequency); this.run(m, s, e); }
    if (o.vib) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = o.vibRate ?? 5; mg.gain.value = o.vib; m.connect(mg); mg.connect(src.detune); this.run(m, s, e); }
    if (o.filters) for (const b of o.filters) { const l = this.filter(b.type, b.f, b.q ?? 1), lg = c.createGain(); lg.gain.value = b.gain ?? 1; n.connect(l); l.connect(lg); lg.connect(g); }
    else n.connect(g);
    this.run(src, s, e);
  }
  noise(o, s) {
    const v = o.v ?? 0.2; if (this.full(s) || v <= 0.0004) return;
    const b = this.ctx.createBufferSource(), l = this.filter(o.type ?? 'highpass', o.f ?? 7000, o.q ?? 0.7), env = { a: 0.002, d: 0.1, ...o, v };
    s += 0.005; b.buffer = this.hiss; b.loop = true; b.connect(l); l.connect(this.env(s, env)); this.run(b, s, s + env.a + (env.h || 0) + env.d, Math.random());
  }
  sample(o, s) {
    const rec = this.buffers.get(o.name); if (!rec || this.full(s)) return;
    const c = this.ctx, back = o.rev ? 1 : 0, rate = o.rate ?? 1, total = rec.channels[0].length / rec.rate;
    if (!rec.made[back]) { const b = c.createBuffer(rec.channels.length, rec.channels[0].length, rec.rate); rec.channels.forEach((q, i) => b.copyToChannel(back ? Float32Array.from(q).reverse() : Float32Array.from(q), i)); rec.made[back] = b; }
    s += 0.005; const b = c.createBufferSource(), l = this.filter(o.type ?? 'lowpass', o.cut ?? 14000, o.q ?? 0.8), slice = o.slice ?? total - (o.offset ?? 0);
    b.buffer = rec.made[back]; b.playbackRate.value = rate; b.connect(l); l.connect(this.env(s, { ...o, v: o.v ?? 0.5 }));
    this.run(b, s, s + (o.a ?? 0.005) + (o.h ?? 0) + (o.d ?? 0.3), Math.max(0, back ? total - slice - (o.offset ?? 0) : o.offset ?? 0));
  }

  waves(v) {
    return v.side.map(e => { const q = this.ctx.createOscillator(), p = this.ctx.createStereoPanner(); q.type = v.is.type; q.frequency.value = v.is.f; q.detune.value = e * v.is.detune; p.pan.value = e * v.spread; q.connect(p); p.connect(v.l); v.depth.connect(q.detune); return q; });
  }
  voiceOn(o, s) {
    if (this.voices.has(o.id)) return;
    const c = this.ctx, g = c.createGain(), cut = o.cut ?? 14000, l = this.filter(o.filter ?? 'lowpass', cut, o.q ?? 1), p = c.createStereoPanner(), v = { g, l, p, src: [], side: [] };
    s += 0.005; const a = o.a ?? 0.02;
    if (o.cut0) { l.frequency.setValueAtTime(clamp(o.cut0, 20, 16000), s); l.frequency.setTargetAtTime(cut, s + a, o.cutTime ?? 0.1); }
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(o.v ?? 0.1, s + a); g.gain.setTargetAtTime((o.v ?? 0.1) * (o.sustain ?? 1), s + a, Math.max(0.001, (o.d ?? 0.1) / 3));
    if (o.noise) { const b = c.createBufferSource(); b.buffer = this.hiss; b.loop = true; b.connect(l); v.src.push(b); }
    else {
      const pair = o.detune !== undefined ? [-1, 1] : [0]; // two halves, tuned a little apart
      v.vib = c.createOscillator(); v.depth = c.createGain(); v.vib.frequency.value = o.vibRate ?? 5; v.depth.gain.value = o.vib ?? 0; v.vib.connect(v.depth);
      v.side = pair; v.spread = clamp(o.spread ?? 0); v.is = { f: o.f, detune: o.detune ?? 0, type: o.type ?? 'sine' }; v.src = this.waves(v);
    }
    l.connect(g); g.connect(p); p.pan.value = clamp(o.pan ?? 0, -1, 1); p.connect(this.strip(o.patch)[o.bus === 'drive' ? 'drive' : 'out']);
    for (const q of v.src) q.start(s); v.vib?.start(s);
    this.voices.set(o.id, v);
  }
  voiceSet({ id, ch, tau }, s) {
    const v = this.voices.get(id); if (!v) return; const to = (p, x) => p.setTargetAtTime(x, s, tau);
    if (ch.v !== undefined) to(v.g.gain, ch.v); if (ch.cut !== undefined) to(v.l.frequency, clamp(ch.cut, 20, 16000)); if (ch.q !== undefined) to(v.l.Q, ch.q); if (ch.pan !== undefined) to(v.p.pan, clamp(ch.pan, -1, 1));
    if (v.vib) {
      Object.assign(v.is, Object.fromEntries(['f', 'detune', 'type'].filter(k => ch[k] !== undefined).map(k => [k, ch[k]])));
      if (ch.type) { for (const q of v.src) q.stop(s); v.src = this.waves(v); for (const q of v.src) q.start(s); return; } // a new wave shape needs new oscillators
      if (ch.f !== undefined) for (const q of v.src) to(q.frequency, ch.f); if (ch.detune !== undefined) v.src.forEach((q, i) => to(q.detune, v.side[i] * ch.detune)); if (ch.vib !== undefined) to(v.depth.gain, ch.vib);
    }
  }
  voiceOff({ id, release }, s) {
    const v = this.voices.get(id); if (!v) return; this.voices.delete(id);
    v.g.gain.cancelScheduledValues(s); v.g.gain.setTargetAtTime(0, s, Math.max(0.005, release / 4));
    for (const q of [...v.src, v.vib]) q?.stop(s + release * 1.6 + 0.05);
  }
  /** Rebuilds held sounds after the browser's sound is switched on late, or the connection drops. */
  sync(list) { for (const id of [...this.voices.keys()]) this.voiceOff({ id, release: 0.05 }, this.ctx.currentTime); for (const o of list) this.voiceOn({ ...o, a: 0.05, cut0: undefined }, this.ctx.currentTime); }
}
