// SCRAP KINGS — audio: WebAudio synth hits and bells. No audio assets:
// every sound is an oscillator / filtered-noise burst built at run time.

export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  _tone(freq, dur, type, gain, slideTo) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur, filterFreq, gain) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt).connect(g).connect(ctx.destination);
    src.start(t0);
  }

  clang() { this._tone(620, 0.09, 'square', 0.16, 320); this._noise(0.06, 3200, 0.12); }
  bong() { this._tone(140, 0.28, 'sine', 0.3, 55); this._noise(0.14, 900, 0.2); }
  clank() { this._tone(880, 0.07, 'square', 0.12, 660); this._noise(0.05, 4500, 0.1); }
  whoosh() { this._noise(0.14, 1400, 0.07); }
  thud() { this._tone(90, 0.1, 'sine', 0.18, 45); }
  bell() { this._tone(1180, 0.7, 'sine', 0.22); this._tone(1760, 0.5, 'sine', 0.1); }
  super() { this._tone(200, 0.3, 'sawtooth', 0.2, 940); this._noise(0.22, 2600, 0.16); this._tone(140, 0.3, 'sine', 0.26, 60); }
  uiClick() { this._tone(520, 0.05, 'square', 0.08); }
}
