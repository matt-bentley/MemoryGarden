import {
  cloneDogConfig,
  defaultDogConfig,
  DOG_BREED_LIST,
  DOG_BREEDS,
  DOG_COLOR_SWATCHES,
  sanitizeDogConfig,
  type DogBuild,
  type DogColors,
  type DogConfig,
  type DogBreedId,
} from '../dog/DogConfig';
import { FIRST_CUSTOM, starterRoster, type DogRoster } from '../dog/DogConfigStore';
import { createElement, Plus, RotateCcw, RotateCw, type IconNode } from 'lucide';

const BUILD_CONTROLS: { key: keyof DogBuild; label: string }[] = [
  { key: 'size', label: 'Size' },
  { key: 'bodyWidth', label: 'Build' },
  { key: 'legLength', label: 'Legs' },
  { key: 'earLength', label: 'Ears' },
  { key: 'tailFluff', label: 'Tail' },
];

const COLOR_CONTROLS: { key: keyof DogColors; label: string; values: readonly string[] }[] = [
  { key: 'collar', label: 'Collar', values: DOG_COLOR_SWATCHES.collar },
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
  private roster = starterRoster();
  private selectedSlot = 0;
  private previousFocus: HTMLElement | null = null;
  private previewFrame = 0;
  private dragPointer = -1;
  private dragX = 0;
  private dragDistance = 0;
    isOpen = false;

  onPreviewChange: ((config: DogConfig) => void) | null = null;
  onPreviewRotate: ((radians: number) => void) | null = null;
    onApply: ((roster: DogRoster) => void) | null = null;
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
        <div class="dog-roster-tabs">
          <select aria-label="Choose a dog"></select>
          <button type="button" class="dog-add">Add dog</button>
        </div>
        <div class="dog-gallery-scroll">
          <div class="dog-original"></div>
          <fieldset class="dog-edit">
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
          <button class="pill-btn secondary dog-reset" type="button">Restore breed defaults</button>
          </fieldset>
        </div>
        <footer class="dog-gallery-actions">
          <button class="pill-btn secondary dog-friend" type="button">Set companion</button>
          <button class="pill-btn dog-switch" type="button">Play as dog</button>
          <button class="pill-btn dog-apply" type="button">Save album</button>
        </footer>
      </section>
    `;
    document.body.appendChild(this.overlay);
    this.setButtonIcon('.dog-add', Plus);
    this.setButtonIcon('[data-preview-turn="left"]', RotateCcw);
    this.setButtonIcon('[data-preview-turn="right"]', RotateCw);
    this.renderControls();
    this.bindEvents();
  }

  show(roster: DogRoster, portrait: (config: DogConfig) => Promise<string>): void {
    for (const breed of DOG_BREED_LIST) {
      const button = this.overlay.querySelector<HTMLButtonElement>(`[data-breed="${breed.id}"]`)!;
      const image = button.querySelector('img')!;
      if (image.hasAttribute('src') || button.hasAttribute('aria-busy')) continue;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.title = 'Loading...';
      portrait(breed.defaults).then(url => {
        image.src = url;
        button.disabled = false;
        button.title = breed.description;
      }).catch(error => {
        console.error('Could not load breed', breed.id, error);
        button.title = 'Reopen the album to retry';
      }).finally(() => button.removeAttribute('aria-busy'));
    }
    this.roster = structuredClone(roster);
    this.selectedSlot = roster.active;
    this.draft = cloneDogConfig(this.roster.dogs[this.selectedSlot]);
    this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.syncControls();
    this.isOpen = true;
    this.overlay.classList.add('show');
    this.overlay.querySelector('select')!.focus();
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
      button.innerHTML = `<img class="dog-breed-thumb" alt=""><strong>${breed.name}</strong>`;
      button.title = breed.description;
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
      label.innerHTML = `<span>${control.label}</span><input type="range" data-build="${control.key}" step="${control.key === 'size' ? 0.01 : 0.02}">`;
      if (control.key === 'size') label.insertAdjacentHTML('beforeend', '<output></output>');
      buildControls.appendChild(label);
    }
  }

  private bindEvents(): void {
    const picker = this.overlay.querySelector('select')!;
    picker.addEventListener('change', () => this.selectSlot(picker.selectedIndex));
    this.bindCommand('.dog-add', () => {
      const dog = defaultDogConfig();
      dog.name = `Pup ${this.roster.dogs.length - FIRST_CUSTOM + 1}`;
      this.roster.dogs.push(dog);
      this.selectSlot(this.roster.dogs.length - 1);
    });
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
    });
    this.overlay.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (this.selectedSlot < FIRST_CUSTOM) return;
      const breedButton = target.closest<HTMLButtonElement>('[data-breed]');
      if (breedButton && !breedButton.disabled) {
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
        if (input.dataset.build === 'size') this.syncSize(input);
        this.queuePreview();
      });
    }
    this.bindCommand('.dog-gallery-x', () => this.cancel());
    this.bindCommand('[data-preview-turn="left"]', () => this.onPreviewRotate?.(-Math.PI / 4));
    this.bindCommand('[data-preview-turn="right"]', () => this.onPreviewRotate?.(Math.PI / 4));
    this.bindCommand('.dog-reset', () => {
      this.draft = { ...defaultDogConfig(this.draft.breedId), name: this.draft.name };
      this.syncControls();
      this.queuePreview();
    });
    this.bindCommand('.dog-switch', () => {
      if (this.selectedSlot === this.roster.companion) this.roster.companion = this.roster.active;
      this.roster.active = this.selectedSlot;
      this.apply();
    });
    this.bindCommand('.dog-friend', () => {
      this.roster.companion = this.selectedSlot;
      this.apply();
    });
    this.bindCommand('.dog-apply', () => this.apply());

    document.addEventListener('keydown', (event) => {
      if (!this.isOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.cancel();
        return;
      }
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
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
    this.overlay.querySelector(selector)!.addEventListener('click', event => {
      if ((event as MouseEvent).detail === 0) action();
    });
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
      const key = input.dataset.build as keyof DogBuild;
      const [min, max] = DOG_BREEDS[this.draft.breedId].limits[key];
      input.min = String(min);
      input.max = String(max);
      input.value = String(this.draft.build[key]);
      if (key === 'size') this.syncSize(input);
    }
  }

  private syncSize(input: HTMLInputElement): void {
    const percent = `${Math.round(this.draft.build.size * 100)}%`;
    input.setAttribute('aria-valuetext', percent);
    input.parentElement!.querySelector('output')!.value = percent;
  }

  private syncRosterControls(): void {
    const selected = this.selectedSlot;
    const picker = this.overlay.querySelector('select')!;
    picker.replaceChildren(...this.roster.dogs.map((dog, slot) => {
      const role = slot === this.roster.active ? ' (playing)' : slot === this.roster.companion ? ' (companion)' : '';
      return new Option((slot === selected ? this.draft.name : dog.name) + role, String(slot));
    }));
    picker.selectedIndex = selected;
    const locked = selected < FIRST_CUSTOM;
    const edit = this.overlay.querySelector<HTMLFieldSetElement>('.dog-edit')!;
    edit.disabled = edit.hidden = locked;
    const profile = this.overlay.querySelector<HTMLElement>('.dog-original')!;
    profile.hidden = !locked;
    if (locked) {
      profile.innerHTML = '<strong></strong><span></span><p></p>';
      profile.querySelector('span')!.textContent = DOG_BREEDS[this.draft.breedId].name;
      profile.querySelector('strong')!.textContent = this.draft.name;
      profile.querySelector('p')!.textContent = selected === 0 ? 'Golden curls, teal collar'
        : `Honey curls, pink collar, ${Math.round(this.draft.build.size * 100)}% size`;
    }
    this.overlay.querySelector<HTMLButtonElement>('.dog-switch')!.hidden = selected === this.roster.active;
    this.overlay.querySelector<HTMLButtonElement>('.dog-switch')!.textContent = `Play as ${this.draft.name}`;
    this.overlay.querySelector<HTMLButtonElement>('.dog-friend')!.hidden = selected === this.roster.active || selected === this.roster.companion;
  }

  private queuePreview(): void {
    cancelAnimationFrame(this.previewFrame);
    this.previewFrame = requestAnimationFrame(() => this.onPreviewChange?.(sanitizeDogConfig(this.draft)));
  }

  private selectSlot(slot: number): void {
    if (slot === this.selectedSlot) return;
    this.commitDraft();
    this.selectedSlot = slot;
    this.draft = cloneDogConfig(this.roster.dogs[slot]);
    this.overlay.querySelector('.dog-gallery-scroll')!.scrollTop = 0;
    this.syncControls();
    this.queuePreview();
  }

  private commitDraft(): void {
    if (this.selectedSlot >= FIRST_CUSTOM) this.roster.dogs[this.selectedSlot] = sanitizeDogConfig(this.draft);
  }

  private apply(): void {
    this.commitDraft();
    this.onApply?.(this.roster);
  }

  private cancel(): void {
    this.onCancel?.();
  }
}