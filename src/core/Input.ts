// Unified keyboard + virtual joystick input.

export class Input {
  /** Normalized movement vector, x = strafe (unused), y = forward. Magnitude 0..1 */
  moveX = 0;
  moveY = 0;
  sniffPressed = false;
  digPressed = false;

  private keys = new Set<string>();
  private joyActive = false;
  private joyId = -1;
  private joyOrigin = { x: 0, y: 0 };
  private joyVec = { x: 0, y: 0 };
  private onAction: (action: string) => void;

  constructor(onAction: (action: string) => void) {
    this.onAction = onAction;
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      this.keys.add(e.key.toLowerCase());
      if (!e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !(e.target instanceof HTMLSelectElement || e.target instanceof HTMLButtonElement)) {
        if (e.code === 'Space') this.onAction('jump');
        if (e.key.toLowerCase() === 'v') this.onAction('bow');
        if (e.key.toLowerCase() === 'n') this.onAction('night');
        if (e.key.toLowerCase() === 'm') this.onAction('travel');
      }
      if (e.key.toLowerCase() === 'e') this.onAction('sniff');
      if (e.key.toLowerCase() === 'f') this.onAction('dig');
      if (e.key.toLowerCase() === 'b') this.onAction('bark');
      if (e.key.toLowerCase() === 'r') this.onAction('roll');
      if (e.key.toLowerCase() === 'j') this.onAction('journal');
      if (e.key === '`') this.onAction('editor');
      if (e.key === 'Escape') this.onAction('close');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** Attach the joystick to a DOM element (the base). */
  attachJoystick(base: HTMLElement, knob: HTMLElement): void {
    const radius = 44;
    const start = (e: PointerEvent) => {
      this.joyActive = true;
      this.joyId = e.pointerId;
      const rect = base.getBoundingClientRect();
      this.joyOrigin.x = rect.left + rect.width / 2;
      this.joyOrigin.y = rect.top + rect.height / 2;
      base.setPointerCapture(e.pointerId);
      move(e);
    };
    const move = (e: PointerEvent) => {
      if (!this.joyActive || e.pointerId !== this.joyId) return;
      let dx = e.clientX - this.joyOrigin.x;
      let dy = e.clientY - this.joyOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > radius) {
        dx = (dx / len) * radius;
        dy = (dy / len) * radius;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyVec.x = dx / radius;
      this.joyVec.y = dy / radius;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.joyId) return;
      this.joyActive = false;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };
    base.addEventListener('pointerdown', start);
    base.addEventListener('pointermove', move);
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
  }

  update(): void {
    let x = 0;
    let y = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    if (this.joyActive) {
      x = this.joyVec.x;
      y = this.joyVec.y;
    }
    this.moveX = x;
    this.moveY = y;
  }

  get hasMovement(): boolean {
    return Math.hypot(this.moveX, this.moveY) > 0.05;
  }
}
