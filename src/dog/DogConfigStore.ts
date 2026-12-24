import { defaultDogConfig, sanitizeDogConfig, type DogConfig } from './DogConfig';

export type DogSlotId = 'first' | 'second';

export interface DogRoster {
  active: DogSlotId;
  first: DogConfig;
  second: DogConfig;
}

interface StoredDogRoster {
  version: 2;
  roster: DogRoster;
}

interface LegacyStoredDogConfig {
  version: 1;
  dog: DogConfig;
}

const STORAGE_KEY = 'memory-garden.dog-config.v1';

export class DogConfigStore {
  load(): DogRoster {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as StoredDogRoster | LegacyStoredDogConfig | null;
      if (parsed?.version === 2) return this.sanitizeRoster(parsed.roster);
      if (parsed?.version === 1) {
        return { active: 'first', first: sanitizeDogConfig(parsed.dog), second: this.defaultCompanion() };
      }
    } catch {
      // Fall through to the legacy preference.
    }

    const legacy = localStorage.getItem('dog-profile');
    if (legacy === 'Bambi') {
      return { active: 'first', first: this.defaultCompanion(), second: defaultDogConfig() };
    }
    return { active: 'first', first: defaultDogConfig(), second: this.defaultCompanion() };
  }

  save(roster: DogRoster): DogRoster {
    const safe = this.sanitizeRoster(roster);
    const stored: StoredDogRoster = { version: 2, roster: safe };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    localStorage.removeItem('dog-profile');
    return safe;
  }

  private sanitizeRoster(value: DogRoster): DogRoster {
    return {
      active: value.active === 'second' ? 'second' : 'first',
      first: sanitizeDogConfig(value.first),
      second: sanitizeDogConfig(value.second),
    };
  }

  private defaultCompanion(): DogConfig {
    const bambi = defaultDogConfig('cavapoo');
    return sanitizeDogConfig({
      ...bambi,
      name: 'Bambi',
      colors: { body: '#d4b88c', accent: '#b48b64', marking: '#fffdf7', nose: '#6b422f', paws: '#fffdf7' },
      build: { bodyWidth: 0.9, legLength: 1, earLength: 1.15, tailFluff: 0.7 },
    });
  }
}