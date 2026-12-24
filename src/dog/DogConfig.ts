export type DogBreedId = 'cavapoo' | 'labrador' | 'dachshund' | 'corgi' | 'poodle';

export interface DogColors {
  body: string;
  accent: string;
  marking: string;
  nose: string;
  paws: string;
}

export interface DogBuild {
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

export type DogEarStyle = 'drop' | 'short-drop' | 'upright';
export type DogTailStyle = 'plume' | 'straight' | 'curl';

export interface DogBreedDefinition {
  id: DogBreedId;
  name: string;
  description: string;
  scale: number;
  bodyLength: number;
  headScale: [number, number, number];
  muzzleScale: [number, number, number];
  earStyle: DogEarStyle;
  tailStyle: DogTailStyle;
  defaults: DogConfig;
}

export interface DogProfile {
  name: string;
  breedId: DogBreedId;
  bodyColor: string;
  earColor: string;
  markingColor: string;
  noseColor: string;
  pawColor: string;
  scale: number;
  bodyLengthMult: number;
  earLengthMult: number;
  bodyWidthMult: number;
  tailFluffMult: number;
  legLengthMult: number;
  headScale: [number, number, number];
  muzzleScale: [number, number, number];
  earStyle: DogEarStyle;
  tailStyle: DogTailStyle;
}

export const DOG_COLOR_SWATCHES = {
  body: ['#d18645', '#d4b88c', '#d7c2a1', '#a96f45', '#4f352b', '#e5dfd2'],
  accent: ['#c47838', '#b48b64', '#8c5a3c', '#4a342d', '#d8c4a5', '#ece5d8'],
  marking: ['#fffdf7', '#ead8bd', '#d6b891', '#8b654b', '#5b4034'],
  nose: ['#2d211d', '#4a3027', '#6b422f'],
  paws: ['#fffdf7', '#ead8bd', '#d6b891', '#8b654b', '#5b4034'],
} as const;

const BREED_DATA: Record<DogBreedId, Omit<DogBreedDefinition, 'defaults'>> = {
  cavapoo: {
    id: 'cavapoo', name: 'Cavapoo', description: 'Floppy, fluffy and full of bounce', scale: 1,
    bodyLength: 1,
    headScale: [0.98, 1, 0.95], muzzleScale: [0.95, 0.75, 1.1], earStyle: 'drop', tailStyle: 'plume',
  },
  labrador: {
    id: 'labrador', name: 'Labrador', description: 'Sturdy, gentle and ready to explore', scale: 1.08,
    bodyLength: 1.06,
    headScale: [1.08, 0.96, 1.02], muzzleScale: [1.2, 0.72, 1.05], earStyle: 'short-drop', tailStyle: 'straight',
  },
  dachshund: {
    id: 'dachshund', name: 'Dachshund', description: 'Long, low and fearlessly curious', scale: 0.88,
    bodyLength: 1.38,
    headScale: [0.94, 0.92, 0.88], muzzleScale: [1.28, 0.62, 0.86], earStyle: 'drop', tailStyle: 'straight',
  },
  corgi: {
    id: 'corgi', name: 'Corgi', description: 'Small legs, big ears, enormous spirit', scale: 0.86,
    bodyLength: 1.08,
    headScale: [1.05, 0.96, 1], muzzleScale: [1.05, 0.7, 1], earStyle: 'upright', tailStyle: 'curl',
  },
  poodle: {
    id: 'poodle', name: 'Poodle', description: 'Elegant curls and springy long legs', scale: 0.98,
    bodyLength: 0.96,
    headScale: [0.92, 1.08, 0.9], muzzleScale: [1.12, 0.68, 0.9], earStyle: 'drop', tailStyle: 'plume',
  },
};

const DEFAULTS: Record<DogBreedId, Omit<DogConfig, 'breedId'>> = {
  cavapoo: {
    name: 'Ziggy',
    colors: { body: '#d18645', accent: '#c47838', marking: '#fffdf7', nose: '#2d211d', paws: '#fffdf7' },
    build: { bodyWidth: 1, legLength: 1.2, earLength: 1, tailFluff: 1 },
  },
  labrador: {
    name: 'Maple',
    colors: { body: '#d7c2a1', accent: '#b48b64', marking: '#ead8bd', nose: '#2d211d', paws: '#ead8bd' },
    build: { bodyWidth: 1.08, legLength: 1.1, earLength: 0.72, tailFluff: 0.62 },
  },
  dachshund: {
    name: 'Frankie',
    colors: { body: '#a96f45', accent: '#4a342d', marking: '#d6b891', nose: '#2d211d', paws: '#8b654b' },
    build: { bodyWidth: 0.9, legLength: 0.72, earLength: 1.08, tailFluff: 0.55 },
  },
  corgi: {
    name: 'Biscuit',
    colors: { body: '#d18645', accent: '#c47838', marking: '#fffdf7', nose: '#2d211d', paws: '#fffdf7' },
    build: { bodyWidth: 1.12, legLength: 0.76, earLength: 0.82, tailFluff: 0.72 },
  },
  poodle: {
    name: 'Clover',
    colors: { body: '#e5dfd2', accent: '#d8c4a5', marking: '#fffdf7', nose: '#4a3027', paws: '#fffdf7' },
    build: { bodyWidth: 0.84, legLength: 1.34, earLength: 1.08, tailFluff: 1.18 },
  },
};

export const DOG_BREEDS = Object.fromEntries(
  (Object.keys(BREED_DATA) as DogBreedId[]).map((id) => {
    const defaults: DogConfig = { breedId: id, ...DEFAULTS[id], colors: { ...DEFAULTS[id].colors }, build: { ...DEFAULTS[id].build } };
    return [id, { ...BREED_DATA[id], defaults }];
  }),
) as Record<DogBreedId, DogBreedDefinition>;

export const DOG_BREED_LIST = Object.values(DOG_BREEDS);

export function defaultDogConfig(breedId: DogBreedId = 'cavapoo'): DogConfig {
  const config = DOG_BREEDS[breedId].defaults;
  return { ...config, colors: { ...config.colors }, build: { ...config.build } };
}

export function cloneDogConfig(config: DogConfig): DogConfig {
  return { ...config, colors: { ...config.colors }, build: { ...config.build } };
}

export function resolveDogProfile(config: DogConfig): DogProfile {
  const safe = sanitizeDogConfig(config);
  const breed = DOG_BREEDS[safe.breedId];
  return {
    name: safe.name,
    breedId: safe.breedId,
    bodyColor: safe.colors.body,
    earColor: safe.colors.accent,
    markingColor: safe.colors.marking,
    noseColor: safe.colors.nose,
    pawColor: safe.colors.paws,
    scale: breed.scale,
    bodyLengthMult: breed.bodyLength,
    earLengthMult: safe.build.earLength,
    bodyWidthMult: safe.build.bodyWidth,
    tailFluffMult: safe.build.tailFluff,
    legLengthMult: safe.build.legLength,
    headScale: breed.headScale,
    muzzleScale: breed.muzzleScale,
    earStyle: breed.earStyle,
    tailStyle: breed.tailStyle,
  };
}

export function sanitizeDogConfig(value: unknown): DogConfig {
  const input = isRecord(value) ? value : {};
  const breedId = input.breedId === 'beagle'
    ? 'dachshund'
    : isBreedId(input.breedId) ? input.breedId : 'cavapoo';
  const fallback = defaultDogConfig(breedId);
  const colors = isRecord(input.colors) ? input.colors : {};
  const build = isRecord(input.build) ? input.build : {};
  return {
    breedId,
    name: sanitizeName(input.name, fallback.name),
    colors: {
      body: color(colors.body, fallback.colors.body),
      accent: color(colors.accent, fallback.colors.accent),
      marking: color(colors.marking, fallback.colors.marking),
      nose: color(colors.nose, fallback.colors.nose),
      paws: color(colors.paws, fallback.colors.paws),
    },
    build: {
      bodyWidth: finiteClamp(build.bodyWidth, 0.78, 1.18, fallback.build.bodyWidth),
      legLength: finiteClamp(build.legLength, 0.72, 1.38, fallback.build.legLength),
      earLength: finiteClamp(build.earLength, 0.62, 1.28, fallback.build.earLength),
      tailFluff: finiteClamp(build.tailFluff, 0.55, 1.25, fallback.build.tailFluff),
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isBreedId(value: unknown): value is DogBreedId {
  return typeof value === 'string' && value in BREED_DATA;
}

function sanitizeName(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const name = value.trim().replace(/\s+/g, ' ').slice(0, 24);
  return name || fallback;
}

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

function finiteClamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}