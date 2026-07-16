// Procedural Web Audio: gentle music pad, birdsong, woofs, digs, chimes.
// Everything is synthesized — no audio files.

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private started = false;
  private birdTimer = 0;
  private padTimer = 0;
  muted = false;

  /** Must be called from a user gesture. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  update(dt: number): void {
    if (!this.ctx || this.muted) return;
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 3 + Math.random() * 7;
      this.birdsong();
    }
    this.padTimer -= dt;
    if (this.padTimer <= 0) {
      this.padTimer = 4.2;
      this.musicChord();
    }
  }

  private tone(
    freq: number,
    dur: number,
    opts: { type?: OscillatorType; gain?: number; attack?: number; dest?: AudioNode; detune?: number; slideTo?: number } = {},
  ): void {
    if (!this.ctx || !this.master) return;
    const { type = 'sine', gain = 0.15, attack = 0.02, dest = this.master, detune = 0, slideTo } = opts;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.detune.value = detune;
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private musicChord(): void {
    if (!this.musicGain) return;
    // Gentle pentatonic pad drifting between two chords
    const roots = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63]];
    const chord = roots[Math.floor(Math.random() * roots.length)];
    for (const f of chord) {
      this.tone(f, 4.5, { type: 'sine', gain: 0.05, attack: 1.4, dest: this.musicGain, detune: (Math.random() - 0.5) * 8 });
      this.tone(f * 2, 4.5, { type: 'sine', gain: 0.015, attack: 1.8, dest: this.musicGain });
    }
  }

  private birdsong(): void {
    const base = 2200 + Math.random() * 1400;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        this.tone(base + Math.random() * 500, 0.14, { gain: 0.03, slideTo: base * (0.8 + Math.random() * 0.5), attack: 0.01 });
      }, i * (90 + Math.random() * 120));
    }
  }

  chime(intensity: number): void {
    // proximity chime — gets brighter as you get closer
    const f = 660 + intensity * 440;
    this.tone(f, 0.5, { gain: 0.05 + intensity * 0.06, attack: 0.01 });
    this.tone(f * 1.5, 0.7, { gain: 0.03, attack: 0.01 });
  }

  sniff(): void {
    if (!this.ctx || !this.master) return;
    // Noise bursts through a bandpass — sounds like little snuffles
    for (let i = 0; i < 3; i++) {
      setTimeout(() => this.noiseBurst(0.07, 900 + Math.random() * 300, 0.12), i * 130);
    }
  }

  dig(): void {
    this.noiseBurst(0.16, 300, 0.22);
  }

  woof(pitchScale = 1): void {
    if (!this.ctx) return;
    // Yappy small-dog bark: sharp attack, higher fundamental with harmonic layer
    const p = pitchScale;
    this.tone(480 * p, 0.13, { type: 'sawtooth', gain: 0.10, attack: 0.003, slideTo: 320 * p });
    this.tone(960 * p, 0.10, { type: 'square', gain: 0.05, attack: 0.003, slideTo: 600 * p });
    // Breathy noise burst for the "air" in the bark
    this.noiseBurst(0.08, 1800 * p, 0.07);
  }

  reveal(): void {
    // Sparkly ascending arpeggio for finding a memory
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.8, { gain: 0.08, attack: 0.01 }), i * 90);
    });
  }

  private noiseBurst(dur: number, freq: number, gain: number): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
  }
}
