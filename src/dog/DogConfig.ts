export type DogBreedId = 'cavapoo' | 'cockapoo' | 'dachshund' | 'dalmatian' | 'border-collie';

export interface DogColors {
  collar: string;
  body: string;
  accent: string;
  marking: string;
  nose: string;
  paws: string;
}

export interface DogBuild {
  size: number;
  bodyWidth: number;
  legLength: number;
  earLength: number;
  tailFluff: number;
}

export interface DogConfig {
  breedId: DogBreedId;
  name: string;
  colors: DogColors;
  build: DogBuild;
}

export interface DogProfile extends DogConfig {
  scale: number;
}

type BuildLimits = Record<keyof DogBuild, [number, number]>;

export interface DogBreedDefinition {
  id: DogBreedId;
  name: string;
  description: string;
  scale: number;
  defaults: DogConfig;
  limits: BuildLimits;
}

export const DOG_COLOR_SWATCHES = {
  collar: ['#248977', '#ffb9d1', '#c8343d', '#315994', '#e8a12d', '#794981'],
  body: ['#e78437', '#f6b974', '#67351f', '#423943', '#fffaf5', '#a96f45'],
  accent: ['#d06329', '#e09f5f', '#67351f', '#423943', '#241e26', '#fffaf5'],
  marking: ['#fff1e0', '#fffaf5', '#e88b37', '#8b654b', '#241e26'],
  nose: ['#201b1e', '#482825', '#6b422f'],
  paws: ['#fff1e0', '#fffaf5', '#e88b37', '#8b654b', '#241e26'],
} as const;

function breed(id: DogBreedId, name: string, description: string, scale: number, pup: string,
  colors: DogColors, limits: Partial<BuildLimits> = {}): DogBreedDefinition {
  return {
    id, name, description, scale,
    defaults: { breedId: id, name: pup, colors, build: { size: 1, bodyWidth: 1, legLength: 1, earLength: 1, tailFluff: 1 } },
    limits: { size: [0.6, 1.3], bodyWidth: [0.86, 1.14], legLength: [0.88, 1.12], earLength: [0.8, 1.16], tailFluff: [0.76, 1.24], ...limits },
  };
}

export const DOG_BREEDS: Record<DogBreedId, DogBreedDefinition> = {
  cavapoo: breed('cavapoo', 'Cavapoo', 'Golden curls and a fluffy tail', 1, 'Ziggy', {
    collar: '#248977', body: '#e78437', accent: '#d06329', marking: '#fff1e0', nose: '#482825', paws: '#fff1e0',
  }),
  cockapoo: breed('cockapoo', 'Cockerpoo', 'Honey curls and long ringlets', 1, 'Bambi', {
    collar: '#ffb9d1', body: '#f6b974', accent: '#e09f5f', marking: '#fff4e3', nose: '#482825', paws: '#fff4e3',
  }, { earLength: [0.82, 1.12] }),
  dachshund: breed('dachshund', 'Dachshund', 'Long, low and fearlessly curious', 0.92, 'Frankie', {
    collar: '#e8a12d', body: '#67351f', accent: '#67351f', marking: '#e88b37', nose: '#391e19', paws: '#e88b37',
  }, { legLength: [0.94, 1.16], earLength: [0.84, 1.08], tailFluff: [0.88, 1.16] }),
  dalmatian: breed('dalmatian', 'Dalmatian', 'Spotted coat and long legs', 1.07, 'Domino', {
    collar: '#c8343d', body: '#fffaf5', accent: '#fffaf5', marking: '#241e26', nose: '#201b1e', paws: '#fffaf5',
  }, { legLength: [0.86, 1.08], tailFluff: [0.88, 1.16] }),
  'border-collie': breed('border-collie', 'Border Collie', 'White ruff and a feathered tail', 1.04, 'Fern', {
    collar: '#e8a12d', body: '#423943', accent: '#423943', marking: '#fffaf5', nose: '#281e24', paws: '#fffaf5',
  }, { earLength: [0.92, 1.08] }),
};

export const DOG_BREED_LIST = Object.values(DOG_BREEDS);

export function defaultDogConfig(breedId: DogBreedId = 'cavapoo'): DogConfig {
  return cloneDogConfig(DOG_BREEDS[breedId].defaults);
}

export function cloneDogConfig(config: DogConfig): DogConfig {
  return { ...config, colors: { ...config.colors }, build: { ...config.build } };
}

export function bambiConfig(): DogConfig {
  const bambi = defaultDogConfig('cockapoo');
  bambi.build.size = 0.85;
  return bambi;
}

export function resolveDogProfile(config: DogConfig): DogProfile {
  const safe = sanitizeDogConfig(config);
  return { ...safe, scale: DOG_BREEDS[safe.breedId].scale * safe.build.size };
}

export function sanitizeDogConfig(value: unknown): DogConfig {
  const input = isRecord(value) ? value : {};
  const breedId = isBreedId(input.breedId) ? input.breedId : 'cavapoo';
  const config = defaultDogConfig(breedId);
  const colors = isRecord(input.colors) ? input.colors : {};
  const build = isRecord(input.build) ? input.build : {};
  if (typeof input.name === 'string') config.name = input.name.trim().replace(/\s+/g, ' ').slice(0, 24) || config.name;
  for (const key of Object.keys(config.colors) as (keyof DogColors)[]) {
    const color = colors[key];
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) config.colors[key] = color.toLowerCase();
  }
  for (const key of Object.keys(config.build) as (keyof DogBuild)[]) {
    const [min, max] = DOG_BREEDS[breedId].limits[key];
    const amount = build[key];
    if (typeof amount === 'number' && Number.isFinite(amount)) config.build[key] = Math.min(max, Math.max(min, amount));
  }
  return config;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isBreedId(value: unknown): value is DogBreedId {
  return typeof value === 'string' && Object.hasOwn(DOG_BREEDS, value);
}