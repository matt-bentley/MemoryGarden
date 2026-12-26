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

  splash(strength: number): void {
    if (this.muted || strength <= 0) return;
    this.noiseBurst(0.12 + strength * 0.19, 1150 + Math.random() * 420, 0.32 * strength);
    this.noiseBurst(0.16, 390, 0.22 * strength);
    this.tone(310 + Math.random() * 140, 0.083, { gain: 0.045 * strength, slideTo: 920 });
  }

  bounce(strength: number, spring = false): void {
    if (this.muted) return;
    this.tone(spring ? 125 : 210, spring ? 0.46 : 0.17, {
      type: 'triangle', gain: 0.22 * strength, attack: 0.006, slideTo: spring ? 690 : 74,
    });
  }

  rustle(): void {
    if (!this.muted) this.noiseBurst(0.38, 2600, 0.2);
  }

  dig(): void {
    this.noiseBurst(0.16, 300, 0.22);
  }

  woof(pitchScale = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return;
    const pitch = pitchScale * (0.94 + Math.random() * 0.12);
    const duration = 0.22 + Math.random() * 0.055;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    let phase = 0;
    let jitter = 1;
    let pressure = 1;
    for (let index = 0; index < samples.length; index++) {
      const progress = index / samples.length;
      const rise = Math.min(1, progress / 0.13);
      const frequency = pitch * (235 + 175 * rise) * Math.exp(-1.03 * progress);
      phase += frequency * jitter / ctx.sampleRate;
      if (phase >= 1) {
        phase -= 1;
        jitter = 0.92 + Math.random() * 0.16;
        pressure = 0.55 + Math.random() * 0.45;
      }
      const pulse = phase < 0.58 ? Math.sin(Math.PI * phase / 0.58) ** 2 : 0;
      const breath = (Math.random() * 2 - 1) * (0.11 + 0.23 * (1 - rise) + 0.22 * progress);
      const envelope = Math.min(1, progress * 55) * (1 - progress ** 1.7) ** 2;
      samples[index] = envelope * (pressure * (pulse - 0.29) + breath);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const now = ctx.currentTime;
    const resonance = (open: number, closed: number, gain: number) => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.5;
      filter.frequency.setValueAtTime(open * pitch, now);
      filter.frequency.exponentialRampToValueAtTime(closed * pitch, now + duration * 0.78);
      const level = ctx.createGain();
      level.gain.value = gain;
      source.connect(filter).connect(level).connect(this.master!);
    };
    resonance(900, 425, 1.15);
    resonance(1650, 990, 0.69);
    resonance(3100, 2400, 0.26);
    source.start(now);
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
