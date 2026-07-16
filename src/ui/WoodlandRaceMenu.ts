import { createElement, Dog, Flag, Timer } from 'lucide';
import type { WoodlandRaceRecordData } from '../minigames/WoodlandRaceRecords';

/** Course-side scrapbook menu for solo record attempts and companion races. */
export class WoodlandRaceMenu {
  isOpen = false;

  onSelectSolo: (() => void) | null = null;
  onSelectRace: (() => void) | null = null;

  private overlay: HTMLElement;
  private companionName: HTMLElement;
  private soloBest: HTMLElement;
  private raceBest: HTMLElement;

  constructor() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'overlay woodland-race-overlay';
    this.overlay.innerHTML = `
      <div class="woodland-race-menu taped">
        <p class="woodland-race-kicker">Woodland trail</p>
        <h2>Ready to race?</h2>
        <p class="woodland-race-hint">Eight jumps wind through the trees.</p>
        <div class="woodland-race-options">
          <button class="pill-btn woodland-race-option" data-mode="solo">
            <span class="woodland-race-option-icon" data-icon="solo"></span>
            <span><strong>Set a new record</strong><small>Solo best <b class="solo-best">--</b></small></span>
          </button>
          <button class="pill-btn secondary woodland-race-option" data-mode="race">
            <span class="woodland-race-option-icon" data-icon="race"></span>
            <span><strong>Race <b class="race-companion"></b></strong><small>Race best <b class="race-best">--</b></small></span>
          </button>
        </div>
        <button class="close-btn woodland-race-close" aria-label="Close race menu">Close</button>
      </div>
    `;
    document.body.appendChild(this.overlay);

    this.companionName = this.overlay.querySelector('.race-companion')!;
    this.soloBest = this.overlay.querySelector('.solo-best')!;
    this.raceBest = this.overlay.querySelector('.race-best')!;
    this.appendIcon('[data-icon="solo"]', Timer);
    this.appendIcon('[data-icon="race"]', Dog);

    this.overlay.querySelector('[data-mode="solo"]')!.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.close();
      this.onSelectSolo?.();
    });
    this.overlay.querySelector('[data-mode="race"]')!.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.close();
      this.onSelectRace?.();
    });
    this.overlay.querySelector('.woodland-race-close')!.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.close();
    });
  }

  show(companionName: string, records: Readonly<WoodlandRaceRecordData>): void {
    this.companionName.textContent = companionName;
    this.soloBest.textContent = formatRaceTime(records.soloBest);
    this.raceBest.textContent = formatRaceTime(records.raceBest);
    this.isOpen = true;
    this.overlay.classList.add('show');
  }

  close(): void {
    this.isOpen = false;
    this.overlay.classList.remove('show');
  }

  private appendIcon(selector: string, icon: typeof Flag): void {
    const target = this.overlay.querySelector(selector)!;
    target.appendChild(createElement(icon, { 'aria-hidden': 'true' }));
  }
}

export function formatRaceTime(seconds: number | null): string {
  if (seconds === null) return '--';
  const minutes = Math.floor(seconds / 60);
  const remainder = (seconds % 60).toFixed(1);
  return minutes > 0 ? `${minutes}:${remainder.padStart(4, '0')}` : `${remainder}s`;
}