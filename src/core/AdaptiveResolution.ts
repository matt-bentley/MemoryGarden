export class AdaptiveResolution {
  private elapsed = 0;
  private frames = 0;
  private streak = 0;
  private level = 0;

  get scale(): number {
    return 1 - this.level * 0.025;
  }

  sample(seconds: number): void {
    if (seconds <= 0 || seconds > 0.2) {
      this.elapsed = this.frames = this.streak = 0;
      return;
    }
    this.elapsed += seconds;
    this.frames++;
    if (this.elapsed < 1) return;
    const fps = this.frames / this.elapsed;
    this.elapsed = this.frames = 0;
    if (fps < (this.level < 2 ? 46 : 36)) this.streak = Math.min(this.streak, 0) - 1;
    else if (fps > 57) this.streak = Math.max(this.streak, 0) + 1;
    else this.streak = 0;

    if (this.streak <= -2 || this.streak >= 6) {
      this.level = Math.max(0, Math.min(10, this.level + (this.streak < 0 ? 1 : -1)));
      this.streak = 0;
    }
  }
}