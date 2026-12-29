// IndexedDB persistence for memories (including photo blobs) + JSON export/import.

export interface MemoryData {
  id: string;
  title: string;
  text: string;
  x: number;
  z: number;
  buried: boolean;
  midnightOnly?: boolean;
  photo?: Blob; // stored in IDB
  photoDataUrl?: string; // runtime only
  found?: boolean;
}

const DB_NAME = 'memory-garden';
const STORE = 'memories';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class SaveStore {
  async clear(): Promise<void> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      db.close();
    });
  }

  async loadAll(): Promise<MemoryData[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = async () => {
        const items = req.result as MemoryData[];
        for (const item of items) {
          if (item.photo) item.photoDataUrl = await blobToDataUrl(item.photo);
        }
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async save(memory: MemoryData): Promise<void> {
    const db = await openDb();
    const record: MemoryData = { ...memory };
    delete record.photoDataUrl;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async delete(id: string): Promise<void> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async exportAll(memories: MemoryData[]): Promise<Blob> {
    const out = [];
    for (const m of memories) {
      out.push({
        id: m.id,
        title: m.title,
        text: m.text,
        x: m.x,
        z: m.z,
        buried: m.buried,
        midnightOnly: m.midnightOnly,
        photo: m.photoDataUrl ?? null,
      });
    }
    return new Blob([JSON.stringify({ version: 1, memories: out }, null, 2)], { type: 'application/json' });
  }

  async importFrom(file: File): Promise<MemoryData[]> {
    const json = JSON.parse(await file.text());
    const imported: MemoryData[] = [];
    for (const m of json.memories ?? []) {
      const mem: MemoryData = {
        id: m.id,
        title: m.title ?? '',
        text: m.text ?? '',
        x: m.x ?? 0,
        z: m.z ?? 0,
        buried: !!m.buried,
        midnightOnly: m.midnightOnly === true,
      };
      if (m.photo) {
        mem.photoDataUrl = m.photo;
        mem.photo = dataUrlToBlob(m.photo);
      }
      await this.save(mem);
      imported.push(mem);
    }
    return imported;
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(',');
  const mime = head.match(/:(.*?);/)?.[1] ?? 'image/jpeg';
  const bin = atob(body);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

/** Downscale an image file to keep IDB small. Returns a JPEG blob. */
export function downscaleImage(file: File, maxDim = 1024): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.82);
    };
    img.onerror = reject;
    img.src = url;
  });
}
