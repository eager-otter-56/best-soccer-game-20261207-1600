// Synthesised sound only — no audio files, no network. Three tiny effects:
// a kick thump, the whistle, and a short crowd swell. Created lazily on the
// first user gesture so the page never complains about autoplay.
export class AudioFX {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  kick(power) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150 + 60 * power, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.09);
    g.gain.setValueAtTime(0.5 * power, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + 0.13);
  }
  whistle() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    for (const start of [0, 0.28, 0.56]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'square'; o.frequency.value = 2350;
      g.gain.setValueAtTime(0.12, t + start);
      g.gain.exponentialRampToValueAtTime(0.001, t + start + 0.2);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(t + start); o.stop(t + start + 0.21);
    }
  }
  cheer() {
    // A second of filtered noise: the crowd going up for a goal.
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1);
    src.connect(f); f.connect(g); g.connect(this.ctx.destination);
    src.start(t);
  }
}
