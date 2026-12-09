import { GOAT_VARIANTS, type GoatVariant } from '../character/rigged';

export const CHARACTER_ROSTER_KEY = 'gigga-goat/characters/v1';
export const MAX_CHARACTERS = 8;
export const CHARACTER_NAME_LIMIT = 24;
export interface CharacterSlot {
  readonly id: string;
  readonly name: string;
  readonly variant: GoatVariant;
}
export interface CharacterRoster {
  readonly version: 1;
  readonly activeId: string;
  readonly characters: readonly CharacterSlot[];
}
export const DEFAULT_CHARACTER: CharacterSlot = Object.freeze({ id: 'billy', name: 'Billy', variant: 'hero' });
export const CHARACTER_LOOKS: Readonly<Record<GoatVariant, string>> = {
  hero: 'Cream wool · orange scarf',
  bandana: 'Brown patches · blue bandana',
  bell: 'Charcoal wool · silver horns and bell',
};

type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'getItem' | 'setItem'>;
const storageOrNull = (): Storage | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; }
  catch { return null; }
};
const initialRoster = (): CharacterRoster => ({ version: 1, activeId: DEFAULT_CHARACTER.id,
  characters: [DEFAULT_CHARACTER] });
const isVariant = (value: unknown): value is GoatVariant =>
  typeof value === 'string' && (GOAT_VARIANTS as readonly string[]).includes(value);
const nameKey = (name: string): string => name.normalize('NFC').toLowerCase();
const validName = (value: unknown): value is string => typeof value === 'string' &&
  value.length > 0 && value.length <= CHARACTER_NAME_LIMIT && value === value.trim() &&
  !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value);
const isSlot = (value: unknown): value is CharacterSlot => {
  if (!value || typeof value !== 'object') return false;
  const slot = value as Partial<CharacterSlot>;
  return typeof slot.id === 'string' && /^(billy|goat-[0-9a-f]{32})$/.test(slot.id) &&
    validName(slot.name) && isVariant(slot.variant);
};

/** Writes use strict validation: never replace a damaged roster with a new one. */
function readRoster(storage: ReadStorage): CharacterRoster {
  const raw = storage.getItem(CHARACTER_ROSTER_KEY);
  if (raw === null) return initialRoster();
  const data = JSON.parse(raw) as Partial<CharacterRoster> | null;
  if (!data || data.version !== 1 || !Array.isArray(data.characters) ||
    !data.characters.length || data.characters.length > MAX_CHARACTERS ||
    !data.characters.every(isSlot) ||
    new Set(data.characters.map(slot => slot.id)).size !== data.characters.length ||
    new Set(data.characters.map(slot => nameKey(slot.name))).size !== data.characters.length ||
    !data.characters.some(slot => slot.id === DEFAULT_CHARACTER.id && slot.variant === 'hero') ||
    !data.characters.some(slot => slot.id === data.activeId)) {
    throw new Error('Character list is damaged. Existing saves have not been changed.');
  }
  return data as CharacterRoster;
}

/** Boot can still play the original save if browser storage is blocked or damaged. */
export function inspectCharacters(storage: ReadStorage | null = storageOrNull()): {
  roster: CharacterRoster; warning: string | null;
} {
  if (!storage) return { roster: initialRoster(), warning: 'Browser storage is unavailable. Character changes are disabled.' };
  try { return { roster: readRoster(storage), warning: null }; }
  catch { return { roster: initialRoster(), warning: 'The character list could not be read. Character changes are disabled to protect existing saves.' }; }
}
export function loadCharacters(storage: ReadStorage | null = storageOrNull()): CharacterRoster {
  return inspectCharacters(storage).roster;
}
export function activeCharacter(roster: CharacterRoster = loadCharacters()): CharacterSlot {
  return roster.characters.find(slot => slot.id === roster.activeId) ?? DEFAULT_CHARACTER;
}
export function suggestCharacterName(roster: CharacterRoster = loadCharacters()): string {
  const used = new Set(roster.characters.map(slot => nameKey(slot.name)));
  let index = 2;
  while (used.has('goat ' + index)) index++;
  return 'Goat ' + index;
}
function requireStorage(storage: WriteStorage | null): WriteStorage {
  if (!storage) throw new Error('Browser storage is unavailable. Characters cannot be changed.');
  return storage;
}
function persist(storage: WriteStorage, roster: CharacterRoster): void {
  storage.setItem(CHARACTER_ROSTER_KEY, JSON.stringify(roster));
}

/** Validate before saving or changing the roster; normalize equivalent Unicode names. */
export function validateCharacterDraft(name: string, variant: unknown, roster: CharacterRoster): {
  name: string; variant: GoatVariant;
} {
  name = name.trim().normalize('NFC');
  if (!validName(name)) throw new Error('Choose a name from 1 to ' + CHARACTER_NAME_LIMIT + ' characters.');
  if (!isVariant(variant)) throw new Error('Choose a goat appearance.');
  if (roster.characters.length >= MAX_CHARACTERS) throw new Error('All character slots are full.');
  if (roster.characters.some(slot => nameKey(slot.name) === nameKey(name))) {
    throw new Error('A character already has that name.');
  }
  return { name, variant };
}

/** Create a fresh slot, without writing or copying any existing progress. */
export function createCharacter(name: string, variant: unknown,
  storage: WriteStorage | null = storageOrNull()): CharacterSlot {
  const target = requireStorage(storage);
  const roster = readRoster(target);
  const draft = validateCharacterDraft(name, variant, roster);
  // Random IDs avoid collisions with saves even if a roster has been restored from backup.
  const id = 'goat-' + Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  if (roster.characters.some(slot => slot.id === id)) throw new Error('Could not allocate a character slot. Try again.');
  const slot: CharacterSlot = { id, ...draft };
  persist(target, { version: 1, activeId: id, characters: [...roster.characters, slot] });
  return slot;
}

export function selectCharacter(id: string, storage: WriteStorage | null = storageOrNull()): void {
  const target = requireStorage(storage);
  const roster = readRoster(target);
  if (!roster.characters.some(slot => slot.id === id)) throw new Error('Character not found.');
  persist(target, { ...roster, activeId: id });
}
