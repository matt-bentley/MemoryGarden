import {
  cloneDogConfig,
  defaultDogConfig,
  DOG_BREED_LIST,
  DOG_COLOR_SWATCHES,
  sanitizeDogConfig,
  type DogBuild,
  type DogColors,
  type DogConfig,
  type DogBreedId,
} from '../dog/DogConfig';
import { type DogRoster, type DogSlotId } from '../dog/DogConfigStore';
import { createElement, RotateCcw, RotateCw, type IconNode } from 'lucide';

const BUILD_CONTROLS: { key: keyof DogBuild; label: string; min: number; max: number; step: number }[] = [
  { key: 'bodyWidth', label: 'Build', min: 0.78, max: 1.18, step: 0.02 },
  { key: 'legLength', label: 'Legs', min: 0.72, max: 1.38, step: 0.02 },
  { key: 'earLength', label: 'Ears', min: 0.62, max: 1.28, step: 0.02 },
  { key: 'tailFluff', label: 'Tail', min: 0.55, max: 1.25, step: 0.02 },
];

const COLOR_CONTROLS: { key: keyof DogColors; label: string; values: readonly string[] }[] = [
  { key: 'body', label: 'Coat', values: DOG_COLOR_SWATCHES.body },
  { key: 'accent', label: 'Ears', values: DOG_COLOR_SWATCHES.accent },
  { key: 'marking', label: 'Markings', values: DOG_COLOR_SWATCHES.marking },
  { key: 'nose', label: 'Nose', values: DOG_COLOR_SWATCHES.nose },
  { key: 'paws', label: 'Paws', values: DOG_COLOR_SWATCHES.paws },
];

/** Scrapbook dog gallery and transactional customization form. */
export class DogGallery {
  private overlay: HTMLElement;
  private draft = defaultDogConfig();
  private roster: DogRoster = { active: 'first', first: defaultDogConfig(), second: defaultDogConfig() };
  private selectedSlot: DogSlotId = 'first';
  private previousFocus: HTMLElement | null = null;
  private previewFrame = 0;
  private dragPointer = -1;
  private dragX = 0;
  private dragDistance = 0;
  isOpen = false;

  onPreviewChange: ((config: DogConfig) => void) | null = null;
  onPreviewRotate: ((radians: number) => void) | null = null;
  onApply: ((roster: DogRoster) => void) | null = null;
  onSwitch: ((roster: DogRoster, slot: DogSlotId) => void) | null = null;
  onCancel: (() => void) | null = null;

  constructor() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'overlay dog-gallery-overlay';
    this.overlay.innerHTML = `
      <div class="dog-preview-turn" aria-label="Rotate dog preview">
        <button type="button" data-preview-turn="left" title="Turn dog left" aria-label="Turn dog left"></button>
        <button type="button" data-preview-turn="right" title="Turn dog right" aria-label="Turn dog right"></button>
      </div>
      <section class="dog-gallery paper taped" role="dialog" aria-modal="true" aria-labelledby="dog-gallery-title">
        <button class="dog-gallery-x" type="button" aria-label="Close dog creator">×</button>
        <header class="dog-gallery-header">
          <p>Dog-eared favourites</p>
          <h2 id="dog-gallery-title">My Dog Album</h2>
        </header>
        <div class="dog-roster-tabs" role="tablist" aria-label="Choose a dog to customize">
          <button type="button" role="tab" data-dog-slot="first"><span></span><strong></strong></button>
          <button type="button" role="tab" data-dog-slot="second"><span></span><strong></strong></button>
        </div>
        <div class="dog-gallery-scroll">
          <fieldset class="dog-breed-fieldset">
            <legend>Choose a breed</legend>
            <div class="dog-breed-grid"></div>
          </fieldset>
          <label class="dog-name-label" for="dog-name">Name</label>
          <input id="dog-name" class="dog-name-input" type="text" maxlength="24" autocomplete="off">
          <div class="dog-color-groups"></div>
          <fieldset class="dog-build-fieldset">
            <legend>Shape and size</legend>
            <div class="dog-build-controls"></div>
          </fieldset>
        </div>
        <footer class="dog-gallery-actions">
          <button class="pill-btn secondary dog-reset" type="button">↺ Reset</button>
          <button class="pill-btn secondary dog-cancel" type="button">Cancel</button>
          <button class="pill-btn dog-switch" type="button"></button>
          <button class="pill-btn dog-apply" type="button">Apply</button>
        </footer>
      </section>
    `;
    document.body.appendChild(this.overlay);
    this.setButtonIcon('[data-preview-turn="left"]', RotateCcw);
    this.setButtonIcon('[data-preview-turn="right"]', RotateCw);
    this.renderControls();
    this.bindEvents();
  }

  show(roster: DogRoster): void {
    this.roster = this.cloneRoster(roster);
    this.selectedSlot = roster.active;
    this.draft = cloneDogConfig(this.roster[this.selectedSlot]);
    this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.syncControls();
    this.isOpen = true;
    this.overlay.classList.add('show');
    requestAnimationFrame(() => this.overlay.querySelector<HTMLButtonElement>('.dog-breed-card.active')?.focus());
  }

  close(): void {
    cancelAnimationFrame(this.previewFrame);
    this.isOpen = false;
    this.overlay.classList.remove('show');
    this.previousFocus?.focus();
  }

  private renderControls(): void {
    const breedGrid = this.overlay.querySelector('.dog-breed-grid')!;
    for (const breed of DOG_BREED_LIST) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dog-breed-card';
      button.dataset.breed = breed.id;
      button.innerHTML = `<span class="dog-breed-thumb" aria-hidden="true">🐾</span><strong>${breed.name}</strong><small>${breed.description}</small>`;
      breedGrid.appendChild(button);
    }

    const colorGroups = this.overlay.querySelector('.dog-color-groups')!;
    for (const control of COLOR_CONTROLS) {
      const group = document.createElement('fieldset');
      group.className = 'dog-color-group';
      group.innerHTML = `<legend>${control.label}</legend><div class="dog-swatches"></div>`;
      const swatches = group.querySelector('.dog-swatches')!;
      for (const color of control.values) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dog-swatch';
        button.dataset.colorKey = control.key;
        button.dataset.color = color;
        button.style.setProperty('--swatch', color);
        button.setAttribute('aria-label', `${control.label} ${color}`);
        swatches.appendChild(button);
      }
      const custom = document.createElement('label');
      custom.className = 'dog-custom-color';
      custom.title = `Choose custom ${control.label.toLowerCase()} color`;
      custom.innerHTML = `<input type="color" data-custom-color="${control.key}" aria-label="Custom ${control.label.toLowerCase()} color">`;
      swatches.appendChild(custom);
      colorGroups.appendChild(group);
    }

    const buildControls = this.overlay.querySelector('.dog-build-controls')!;
    for (const control of BUILD_CONTROLS) {
      const label = document.createElement('label');
      label.className = 'dog-range-label';
      label.innerHTML = `<span>${control.label}</span><input type="range" data-build="${control.key}" min="${control.min}" max="${control.max}" step="${control.step}">`;
      buildControls.appendChild(label);
    }
  }

  private bindEvents(): void {
    this.overlay.addEventListener('pointerdown', (event) => {
      const target = event.target as HTMLElement;
      if (target === this.overlay) {
        event.preventDefault();
        this.dragPointer = event.pointerId;
        this.dragX = event.clientX;
        this.dragDistance = 0;
        this.overlay.setPointerCapture(event.pointerId);
        return;
      }
      const slotButton = target.closest<HTMLButtonElement>('[data-dog-slot]');
      if (slotButton) {
        event.preventDefault();
        this.selectSlot(slotButton.dataset.dogSlot as DogSlotId);
        return;
      }
      const breedButton = target.closest<HTMLButtonElement>('[data-breed]');
      if (breedButton) {
        event.preventDefault();
        const name = this.draft.name;
        this.draft = defaultDogConfig(breedButton.dataset.breed as DogBreedId);
        this.draft.name = name;
        this.syncControls();
        this.queuePreview();
        return;
      }
      const swatch = target.closest<HTMLButtonElement>('[data-color-key]');
      if (swatch) {
        event.preventDefault();
        const key = swatch.dataset.colorKey as keyof DogColors;
        this.draft.colors[key] = swatch.dataset.color!;
        this.syncControls();
        this.queuePreview();
      }
    });
    this.overlay.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.dragPointer) return;
      const deltaX = event.clientX - this.dragX;
      this.dragX = event.clientX;
      this.dragDistance += Math.abs(deltaX);
      this.onPreviewRotate?.(deltaX * 0.012);
    });
    const finishDrag = (event: PointerEvent) => {
      if (event.pointerId !== this.dragPointer) return;
      this.dragPointer = -1;
      if (this.dragDistance < 5) this.cancel();
    };
    this.overlay.addEventListener('pointerup', finishDrag);
    this.overlay.addEventListener('pointercancel', (event) => {
      if (event.pointerId === this.dragPointer) this.dragPointer = -1;
    });

    this.overlay.querySelector<HTMLInputElement>('#dog-name')!.addEventListener('input', (event) => {
      this.draft.name = (event.target as HTMLInputElement).value;
      this.syncRosterControls();
    });
    for (const input of this.overlay.querySelectorAll<HTMLInputElement>('[data-custom-color]')) {
      input.addEventListener('input', () => {
        this.draft.colors[input.dataset.customColor as keyof DogColors] = input.value;
        this.syncControls();
        this.queuePreview();
      });
    }
    for (const input of this.overlay.querySelectorAll<HTMLInputElement>('[data-build]')) {
      input.addEventListener('input', () => {
        this.draft.build[input.dataset.build as keyof DogBuild] = Number(input.value);
        this.queuePreview();
      });
    }
    this.bindCommand('.dog-gallery-x', () => this.cancel());
    this.bindCommand('[data-preview-turn="left"]', () => this.onPreviewRotate?.(-Math.PI / 4));
    this.bindCommand('[data-preview-turn="right"]', () => this.onPreviewRotate?.(Math.PI / 4));
    this.bindCommand('.dog-cancel', () => this.cancel());
    this.bindCommand('.dog-reset', () => {
      this.draft = defaultDogConfig(this.draft.breedId);
      this.syncControls();
      this.queuePreview();
    });
    this.bindCommand('.dog-switch', () => {
      this.commitDraft();
      this.onSwitch?.(this.cloneRoster(this.roster), this.selectedSlot);
    });
    this.bindCommand('.dog-apply', () => {
      this.commitDraft();
      this.onApply?.(this.cloneRoster(this.roster));
    });

    document.addEventListener('keydown', (event) => {
      if (!this.isOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.cancel();
        return;
      }
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        this.onPreviewRotate?.(event.key === 'ArrowLeft' ? -Math.PI / 8 : Math.PI / 8);
      }
    }, true);
  }

  private setButtonIcon(selector: string, iconNode: IconNode): void {
    const icon = createElement(iconNode, { 'aria-hidden': 'true' });
    this.overlay.querySelector<HTMLButtonElement>(selector)!.appendChild(icon);
  }

  private bindCommand(selector: string, action: () => void): void {
    this.overlay.querySelector(selector)!.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      action();
    });
  }

  private syncControls(): void {
    this.syncRosterControls();
    for (const button of this.overlay.querySelectorAll<HTMLButtonElement>('[data-breed]')) {
      const active = button.dataset.breed === this.draft.breedId;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    this.overlay.querySelector<HTMLInputElement>('#dog-name')!.value = this.draft.name;
    for (const button of this.overlay.querySelectorAll<HTMLButtonElement>('[data-color-key]')) {
      const key = button.dataset.colorKey as keyof DogColors;
      const active = this.draft.colors[key] === button.dataset.color;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    for (const input of this.overlay.querySelectorAll<HTMLInputElement>('[data-custom-color]')) {
      const key = input.dataset.customColor as keyof DogColors;
      const presets = COLOR_CONTROLS.find((control) => control.key === key)!.values;
      input.value = this.draft.colors[key];
      input.parentElement!.classList.toggle('active', !presets.includes(this.draft.colors[key]));
    }
    for (const input of this.overlay.querySelectorAll<HTMLInputElement>('[data-build]')) {
      input.value = String(this.draft.build[input.dataset.build as keyof DogBuild]);
    }
  }

  private syncRosterControls(): void {
    for (const button of this.overlay.querySelectorAll<HTMLButtonElement>('[data-dog-slot]')) {
      const slot = button.dataset.dogSlot as DogSlotId;
      const selected = slot === this.selectedSlot;
      const active = slot === this.roster.active;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-selected', String(selected));
      button.querySelector('span')!.textContent = active ? 'Playing' : 'Companion';
      button.querySelector('strong')!.textContent = slot === this.selectedSlot ? this.draft.name : this.roster[slot].name;
    }
    const switchButton = this.overlay.querySelector<HTMLButtonElement>('.dog-switch')!;
    const canSwitch = this.selectedSlot !== this.roster.active;
    switchButton.hidden = !canSwitch;
    switchButton.textContent = `Play as ${this.draft.name}`;
  }

  private queuePreview(): void {
    cancelAnimationFrame(this.previewFrame);
    this.previewFrame = requestAnimationFrame(() => this.onPreviewChange?.(sanitizeDogConfig(this.draft)));
  }

  private selectSlot(slot: DogSlotId): void {
    if (slot === this.selectedSlot) return;
    this.commitDraft();
    this.selectedSlot = slot;
    this.draft = cloneDogConfig(this.roster[slot]);
    this.syncControls();
    this.queuePreview();
  }

  private commitDraft(): void {
    this.roster[this.selectedSlot] = sanitizeDogConfig(this.draft);
  }

  private cloneRoster(roster: DogRoster): DogRoster {
    return {
      active: roster.active,
      first: cloneDogConfig(roster.first),
      second: cloneDogConfig(roster.second),
    };
  }

  private cancel(): void {
    this.close();
    this.onCancel?.();
  }
}