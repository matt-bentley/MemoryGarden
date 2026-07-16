/** Scrapbook-style interaction menu shown when barking near the companion dog. */
export class CompanionMenu {
  private overlay: HTMLElement;
  private nameEl: HTMLElement;
  isOpen = false;

  onSelectTag: (() => void) | null = null;
  onSelectFetch: (() => void) | null = null;
  onSelectHideAndSniff: (() => void) | null = null;
  onSelectDigDash: (() => void) | null = null;
  onSelectFireflyRoundup: (() => void) | null = null;

  constructor() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'overlay companion-overlay';
    this.overlay.innerHTML = `
      <div class="companion-menu">
        <h2 class="companion-menu-title">Play with <span class="companion-name"></span>!</h2>
        <p class="companion-hint">What shall we do?</p>
        <div class="companion-options">
          <button class="pill-btn companion-game-btn" data-action="tag">🏃 Play Tag</button>
          <button class="pill-btn companion-game-btn" data-action="fetch">🎀 Fetch the Memory Ribbon</button>
          <button class="pill-btn companion-game-btn secondary" data-action="hide">👃 Hide-and-Sniff</button>
          <button class="pill-btn companion-game-btn" data-action="digDash">🐾 Dig Dash</button>
          <button class="pill-btn companion-game-btn secondary" data-action="fireflies">✨ Firefly Roundup</button>
        </div>
        <button class="close-btn companion-close">✕</button>
      </div>
    `;
    document.body.appendChild(this.overlay);

    this.nameEl = this.overlay.querySelector('.companion-name')!;

    this.bindOption('tag', () => this.onSelectTag?.());
    this.bindOption('fetch', () => this.onSelectFetch?.());
    this.bindOption('hide', () => this.onSelectHideAndSniff?.());
    this.bindOption('digDash', () => this.onSelectDigDash?.());
    this.bindOption('fireflies', () => this.onSelectFireflyRoundup?.());

    this.overlay.querySelector('.companion-close')!.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.close();
    });
  }

  show(companionName: string): void {
    this.nameEl.textContent = companionName;
    this.isOpen = true;
    this.overlay.classList.add('show');
  }

  close(): void {
    this.isOpen = false;
    this.overlay.classList.remove('show');
  }

  private bindOption(action: string, callback: () => void): void {
    this.overlay.querySelector(`[data-action="${action}"]`)!.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.close();
      callback();
    });
  }
}
