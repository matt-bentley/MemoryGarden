import * as THREE from 'three';
import { type MemoryData, downscaleImage, blobToDataUrl } from '../core/SaveStore';
import { MemoryManager } from '../memories/MemoryManager';
import { uid, GARDEN_RADIUS } from '../core/utils';

/**
 * Editor mode: tap/click the ground to place a memory; fill in a form
 * (title, text, photo, buried toggle). Also allows deleting via tapping
 * an existing memory marker.
 */
export class EditorMode {
  active = false;
  private overlay: HTMLElement;
  private form: HTMLElement;
  private raycaster = new THREE.Raycaster();
  private manager: MemoryManager;
  private pendingPhoto: Blob | null = null;
  private pendingPhotoUrl: string | null = null;

  onToast: ((msg: string) => void) | null = null;

  constructor(manager: MemoryManager) {
    this.manager = manager;
    this.overlay = document.createElement('div');
    this.overlay.className = 'overlay';
    this.form = document.createElement('div');
    this.form.className = 'editor-form';
    this.overlay.appendChild(this.form);
    document.body.appendChild(this.overlay);
  }

  toggle(): boolean {
    this.active = !this.active;
    return this.active;
  }

  /** Handle a tap on the canvas while editor mode is on. */
  handleTap(
    ndcX: number,
    ndcY: number,
    camera: THREE.PerspectiveCamera,
    terrainGroup: THREE.Object3D,
  ): void {
    if (!this.active || this.overlay.classList.contains('show')) return;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

    // Tap near an existing memory to edit it
    const hits = this.raycaster.intersectObject(terrainGroup, true);
    if (!hits.length) return;
    const p = hits[0].point;
    if (Math.hypot(p.x, p.z) > GARDEN_RADIUS - 1) {
      this.onToast?.('Too close to the hedge! 🌳');
      return;
    }
    const existing = this.manager.all.find((m) => Math.hypot(m.x - p.x, m.z - p.z) < 1.5);
    this.openForm(p.x, p.z, existing ?? null);
  }

  private openForm(x: number, z: number, existing: MemoryData | null): void {
    this.pendingPhoto = null;
    this.pendingPhotoUrl = existing?.photoDataUrl ?? null;

    this.form.innerHTML = `
      <h2>${existing ? '✏️ Edit memory' : '🌱 Plant a memory'}</h2>
      <label>Title</label>
      <input type="text" id="mem-title" maxlength="60" placeholder="Holiday in Cornwall" />
      <label>Story</label>
      <textarea id="mem-text" maxlength="600" placeholder="Remember when…"></textarea>
      <label>Photo (optional)</label>
      <input type="file" id="mem-photo" accept="image/*" />
      <img class="photo-preview" id="mem-preview" style="display:none" />
      <div class="toggle-row">
        <input type="checkbox" id="mem-buried" />
        <label for="mem-buried" style="margin:0">🕳️ Bury it (needs digging!)</label>
      </div>
      <label class="toggle-row">
        <input type="checkbox" id="mem-midnight" />
        Only discover at midnight
      </label>
      <div class="btn-row">
        <button class="pill-btn" id="mem-save">Save 🌷</button>
        ${existing ? '<button class="pill-btn danger" id="mem-delete">Delete</button>' : ''}
        <button class="pill-btn secondary" id="mem-cancel">Cancel</button>
      </div>
    `;
    const titleInput = this.form.querySelector<HTMLInputElement>('#mem-title')!;
    const textInput = this.form.querySelector<HTMLTextAreaElement>('#mem-text')!;
    const buriedInput = this.form.querySelector<HTMLInputElement>('#mem-buried')!;
    const midnightInput = this.form.querySelector<HTMLInputElement>('#mem-midnight')!;
    midnightInput.checked = !!existing?.midnightOnly;
    const preview = this.form.querySelector<HTMLImageElement>('#mem-preview')!;

    if (existing) {
      titleInput.value = existing.title;
      textInput.value = existing.text;
      buriedInput.checked = existing.buried;
      if (existing.photoDataUrl) {
        preview.src = existing.photoDataUrl;
        preview.style.display = 'block';
      }
    }

    this.form.querySelector<HTMLInputElement>('#mem-photo')!.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      this.pendingPhoto = await downscaleImage(file);
      this.pendingPhotoUrl = await blobToDataUrl(this.pendingPhoto);
      preview.src = this.pendingPhotoUrl;
      preview.style.display = 'block';
    });

    this.form.querySelector('#mem-save')!.addEventListener('pointerdown', async () => {
      const data: MemoryData = {
        id: existing?.id ?? uid(),
        title: titleInput.value.trim(),
        text: textInput.value.trim(),
        x: existing?.x ?? x,
        z: existing?.z ?? z,
        buried: buriedInput.checked,
        midnightOnly: midnightInput.checked,
        found: existing?.found ?? false,
        photo: this.pendingPhoto ?? existing?.photo,
        photoDataUrl: this.pendingPhotoUrl ?? existing?.photoDataUrl,
      };
      if (existing) await this.manager.remove(existing.id);
      await this.manager.add(data);
      this.close();
      this.onToast?.(existing ? 'Memory updated 🌷' : 'Memory planted 🌷');
    });

    this.form.querySelector('#mem-cancel')!.addEventListener('pointerdown', () => this.close());
    this.form.querySelector('#mem-delete')?.addEventListener('pointerdown', async () => {
      if (existing) await this.manager.remove(existing.id);
      this.close();
      this.onToast?.('Memory removed');
    });

    this.overlay.classList.add('show');
  }

  private close(): void {
    this.overlay.classList.remove('show');
  }

  get isFormOpen(): boolean {
    return this.overlay.classList.contains('show');
  }
}
