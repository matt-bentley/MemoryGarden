export interface WoodlandRaceRecordData {
  version: 1;
  soloBest: number | null;
  raceBest: number | null;
}

export type WoodlandRaceRecordMode = 'solo' | 'race';

const STORAGE_KEY = 'memory-garden.woodland-race-records.v1';

export class WoodlandRaceRecords {
  private data: WoodlandRaceRecordData;

  constructor() {
    this.data = this.load();
  }

  get values(): Readonly<WoodlandRaceRecordData> {
    return this.data;
  }

  clear(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.data = this.load();
  }

  record(mode: WoodlandRaceRecordMode, elapsed: number): boolean {
    if (!this.isValidTime(elapsed)) return false;
    const key = mode === 'solo' ? 'soloBest' : 'raceBest';
    const current = this.data[key];
    if (current !== null && elapsed >= current) return false;
    this.data[key] = elapsed;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    return true;
  }

  private load(): WoodlandRaceRecordData {
    const empty: WoodlandRaceRecordData = { version: 1, soloBest: null, raceBest: null };
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<WoodlandRaceRecordData> | null;
      if (!parsed || parsed.version !== 1) return empty;
      return {
        version: 1,
        soloBest: this.isValidTime(parsed.soloBest) ? parsed.soloBest : null,
        raceBest: this.isValidTime(parsed.raceBest) ? parsed.raceBest : null,
      };
    } catch {
      return empty;
    }
  }

  private isValidTime(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 3600;
  }
}