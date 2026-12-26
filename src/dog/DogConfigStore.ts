import { bambiConfig, defaultDogConfig, sanitizeDogConfig, type DogConfig } from './DogConfig';

export const FIRST_CUSTOM = 2;

export interface DogRoster {
  active: number;
  companion: number;
  dogs: DogConfig[];
}

export function starterRoster(): DogRoster {
  return { active: 0, companion: 1, dogs: [defaultDogConfig(), bambiConfig()] };
}

function normalize(active: number, companion: number, custom: unknown[]): DogRoster {
  const roster = starterRoster();
  for (const entry of custom) {
    const dog = sanitizeDogConfig(entry);
    if (/^(ziggy|bambi)$/i.test(dog.name)) dog.name += ' II';
    roster.dogs.push(dog);
  }
  const valid = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < roster.dogs.length;
  roster.active = valid(active) ? active : 0;
  roster.companion = valid(companion) && companion !== roster.active ? companion : roster.active === 1 ? 0 : 1;
  return roster;
}

const STORAGE_KEY = 'memory-garden.dog-config.v1';

export class DogConfigStore {
  load(): DogRoster {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (parsed?.version === 3 && Array.isArray(parsed.custom)) return normalize(parsed.active, parsed.companion, parsed.custom);
      if (parsed?.version === 1 || parsed?.version === 2) {
        const legacy = parsed.version === 1 ? { first: parsed.dog, second: bambiConfig() } : parsed.roster;
        const defaults = starterRoster().dogs;
        if (parsed.version === 2) {
          defaults[1].build.bodyWidth = 0.9;
          defaults[1].build.legLength = 1;
        }
        const custom: DogConfig[] = [];
        const slots = [legacy.first, legacy.second].map(value => {
          const dog = sanitizeDogConfig(value);
          const match = defaults.findIndex(original => JSON.stringify(original) === JSON.stringify({
            ...dog, colors: { ...dog.colors, collar: original.colors.collar },
          }));
          if (match >= 0) return match;
          custom.push(dog);
          return FIRST_CUSTOM + custom.length - 1;
        });
        const active = legacy.active === 'second' ? 1 : 0;
        return normalize(slots[active], slots[1 - active], custom);
      }
      if (localStorage.getItem('dog-profile') === 'Bambi') return normalize(1, 0, []);
    } catch {
      return starterRoster();
    }
    return starterRoster();
  }

  save(roster: DogRoster): DogRoster {
    const safe = normalize(roster.active, roster.companion, roster.dogs.slice(FIRST_CUSTOM));
    const stored = { version: 3, active: safe.active, companion: safe.companion, custom: safe.dogs.slice(FIRST_CUSTOM) };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    localStorage.removeItem('dog-profile');
    return safe;
  }

  clear(): void {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('dog-profile');
  }
}