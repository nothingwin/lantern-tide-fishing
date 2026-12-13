// Synthesized audio: pentatonic plucks, splash noise, reel clicks, catch
// arpeggios, a slow festival pad. No audio files, everything is oscillators.
export class AudioEngine {
  constructor() { this.ctx = null; this.muted = false; this.padTimer = null; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.5; return this.muted; }
  tone(freq, dur = 0.18, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur = 0.25, vol = 0.18, freq = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master); src.start(t);
  }
  cast() { this.noise(0.35, 0.10, 1600); this.tone(520, 0.22, 'sine', 0.08, 980); }
  splash(big = false) { this.noise(big ? 0.5 : 0.28, big ? 0.30 : 0.16, 700); }
  bite() { this.tone(880, 0.09, 'square', 0.10); this.tone(1174, 0.12, 'square', 0.10, null, 0.09); }
  reelClick() { this.tone(1900, 0.03, 'square', 0.035); }
  strain() { this.tone(140, 0.16, 'sawtooth', 0.06, 110); }
  snap() { this.noise(0.12, 0.28, 2600); this.tone(720, 0.3, 'sine', 0.14, 180, 0.02); }
  escape() { this.tone(440, 0.35, 'sine', 0.12, 220); }
  catchFanfare(rarity = 0) {
    const scale = [523, 587, 659, 784, 880, 1046, 1174, 1318];
    const n = 3 + rarity;
    for (let i = 0; i < n; i++) this.tone(scale[i], 0.32, 'triangle', 0.20, null, i * 0.09);
    if (rarity >= 4) { this.tone(1568, 0.7, 'triangle', 0.22, null, n * 0.09); this.noise(0.6, 0.10, 3200, n * 0.09); }
    this.splash(rarity >= 2);
  }
  quest() { [784, 988, 1174].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.16, null, i * 0.08)); }
  coin() { this.tone(1318, 0.08, 'square', 0.07); this.tone(1760, 0.16, 'square', 0.07, null, 0.07); }
  ui() { this.tone(660, 0.06, 'triangle', 0.10); }
  // Slow pentatonic pad loop for ambience; started once after first input.
  startPad() {
    if (!this.ctx || this.padTimer) return;
    const notes = [262, 294, 330, 392, 440, 523];
    let i = 0;
    const play = () => {
      if (!this.muted) {
        this.tone(notes[i % notes.length], 2.6, 'sine', 0.045);
        this.tone(notes[(i + 2) % notes.length] / 2, 2.6, 'triangle', 0.035);
      }
      i++;
    };
    play();
    this.padTimer = setInterval(play, 2400);
  }
}
