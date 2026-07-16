import type { MemoryData } from '../core/SaveStore';

/** Full-screen overlay showing a found memory (photo + title + text). */
export class MemoryCard {
  private overlay: HTMLElement;
  private card: HTMLElement;
  onClose: (() => void) | null = null;

  constructor() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'overlay';
    this.card = document.createElement('div');
    this.card.className = 'memory-card';
    this.overlay.appendChild(this.card);
    document.body.appendChild(this.overlay);
    this.overlay.addEventListener('pointerdown', (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  show(memory: MemoryData): void {
    const inner = memory.photoDataUrl
      ? `<img src="${memory.photoDataUrl}" alt="" />`
      : '<div class="no-photo">💝</div>';
    this.card.innerHTML = `
      <div class="polaroid"><span class="cap">a memory 🐾</span>${inner}</div>
      <h2></h2>
      <p></p>
      <button class="close-btn">Aww ❤️</button>
    `;
    this.card.querySelector('h2')!.textContent = memory.title || 'A memory';
    this.card.querySelector('p')!.textContent = memory.text || '';
    this.card.querySelector('.close-btn')!.addEventListener('pointerdown', () => this.close());
    this.overlay.classList.add('show');
  }

  close(): void {
    this.overlay.classList.remove('show');
    this.onClose?.();
  }

  get isOpen(): boolean {
    return this.overlay.classList.contains('show');
  }
}
