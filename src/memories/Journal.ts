import type { MemoryData } from '../core/SaveStore';

/** Collection journal: grid of found (and hidden-as-??? unfound) memories. */
export class Journal {
  private overlay: HTMLElement;
  private panel: HTMLElement;
  onOpenMemory: ((m: MemoryData) => void) | null = null;
  onExport: (() => void) | null = null;
  onImport: ((file: File) => void) | null = null;

  constructor() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'overlay';
    this.panel = document.createElement('div');
    this.panel.className = 'journal';
    this.overlay.appendChild(this.panel);
    document.body.appendChild(this.overlay);
    this.overlay.addEventListener('pointerdown', (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  show(memories: MemoryData[]): void {
    const found = memories.filter((m) => m.found);
    const total = memories.length;
    this.panel.innerHTML = `
      <h2>📖 Memory Journal</h2>
      <div class="subtitle">${found.length} of ${total} memories found</div>
      <div class="journal-grid"></div>
      <div class="footer-row" style="margin-top:18px">
        <button class="pill-btn secondary" data-act="export">Share garden 📤</button>
        <button class="pill-btn secondary" data-act="import">Load garden 📥</button>
        <button class="pill-btn" data-act="close">Close</button>
      </div>
    `;
    const grid = this.panel.querySelector('.journal-grid')!;
    for (const m of memories) {
      const item = document.createElement('button');
      item.className = 'journal-item' + (m.found ? '' : ' locked');
      if (m.found) {
        const imgHtml = m.photoDataUrl
          ? `<img src="${m.photoDataUrl}" alt="" />`
          : `<div class="no-photo">💝</div>`;
        item.innerHTML = `${imgHtml}<span class="label"></span>`;
        item.querySelector('.label')!.textContent = m.title || 'A memory';
        item.addEventListener('pointerdown', () => {
          this.close();
          this.onOpenMemory?.(m);
        });
      } else {
        item.innerHTML = `<div class="no-photo">${m.buried ? '🕳️' : '❓'}</div><span class="label">Not found yet…</span>`;
      }
      grid.appendChild(item);
    }
    if (total === 0) {
      grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:#a58057;padding:20px">
        No memories in the garden yet!<br/>Hold the 🐾 button (or press \`) to enter editor mode and plant some.
      </p>`;
    }

    this.panel.querySelector('[data-act="close"]')!.addEventListener('pointerdown', () => this.close());
    this.panel.querySelector('[data-act="export"]')!.addEventListener('pointerdown', () => this.onExport?.());
    this.panel.querySelector('[data-act="import"]')!.addEventListener('pointerdown', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json';
      input.onchange = () => {
        if (input.files?.[0]) this.onImport?.(input.files[0]);
      };
      input.click();
    });
    this.overlay.classList.add('show');
  }

  close(): void {
    this.overlay.classList.remove('show');
  }

  get isOpen(): boolean {
    return this.overlay.classList.contains('show');
  }
}
