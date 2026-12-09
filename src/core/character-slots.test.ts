import { describe, expect, it } from 'vitest';
import { activeCharacter, CHARACTER_ROSTER_KEY, createCharacter, DEFAULT_CHARACTER,
  loadCharacters, MAX_CHARACTERS, selectCharacter, suggestCharacterName } from './CharacterSlots';
import { characterSaveKey, DEFAULT_SETTINGS, loadSave, saveGame, SAVE_KEY } from './Persistence';
import { Game } from './Game';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const entries = new Map<string, string>();
  return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => { entries.set(key, value); } };
}

describe('local character slots', () => {
  it('keeps the original save key and selects a fresh named goat', () => {
    const storage = memoryStorage();
    expect(activeCharacter(loadCharacters(storage))).toEqual(DEFAULT_CHARACTER);
    expect(characterSaveKey(DEFAULT_CHARACTER.id)).toBe(SAVE_KEY);
    storage.setItem(SAVE_KEY, 'existing save bytes');
    const goat = createCharacter('  Clover  ', 'bandana', storage);
    expect(goat.name).toBe('Clover');
    expect(activeCharacter(loadCharacters(storage))).toEqual(goat);
    expect(storage.getItem(SAVE_KEY)).toBe('existing save bytes');
    expect(storage.getItem(characterSaveKey(goat.id))).toBeNull();
    selectCharacter(DEFAULT_CHARACTER.id, storage);
    expect(activeCharacter(loadCharacters(storage))).toEqual(DEFAULT_CHARACTER);
    expect(loadCharacters(storage).characters).toEqual([DEFAULT_CHARACTER, goat]);
  });

  it('validates names, looks, slot capacity and the selected ID', () => {
    const storage = memoryStorage();
    expect(() => createCharacter('   ', 'hero', storage)).toThrow();
    expect(() => createCharacter('x'.repeat(25), 'hero', storage)).toThrow();
    expect(() => createCharacter('Billy', 'bell', storage)).toThrow();
    expect(() => createCharacter('New', 'unknown', storage)).toThrow();
    expect(() => selectCharacter('missing', storage)).toThrow();
    for (let index = 1; index < MAX_CHARACTERS; index++) {
      createCharacter(suggestCharacterName(loadCharacters(storage)), 'hero', storage);
    }
    expect(loadCharacters(storage).characters).toHaveLength(MAX_CHARACTERS);
    expect(() => createCharacter('Extra', 'hero', storage)).toThrow();
  });

  it('does not replace a corrupt roster or pretend blocked storage worked', () => {
    const storage = memoryStorage();
    storage.setItem(CHARACTER_ROSTER_KEY, '{"version":1,"characters":[]}');
    expect(activeCharacter(loadCharacters(storage))).toEqual(DEFAULT_CHARACTER);
    expect(() => createCharacter('Clover', 'bell', storage)).toThrow();
    expect(storage.getItem(CHARACTER_ROSTER_KEY)).toBe('{"version":1,"characters":[]}');
    expect(() => createCharacter('Clover', 'hero', null)).toThrow();
    expect(() => createCharacter('Clover', 'hero', {
      getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); },
    })).toThrow('Quota exceeded');
  });

  it('restores independent gameplay snapshots and keeps late saves in their original slot', async () => {
    const storage = memoryStorage();
    const billy = await Game.create({ seed: 'character-slots-test', resolution: 97 });
    let clover: Game | undefined;
    let restored: Game | undefined;
    try {
      const startingCoins = billy.rules.wallet.coins;
      billy.rules.wallet.credit(100);
      expect(saveGame(billy, { ...DEFAULT_SETTINGS }, storage)).toBe(true);
      const slot = createCharacter('Clover', 'bell', storage);
      const key = characterSaveKey(slot.id);
      expect(loadSave(storage, key)).toBeNull();
      clover = await Game.create({ seed: 'character-slots-test', resolution: 97,
        progress: loadSave(storage, key)?.progress });
      expect(clover.rules.wallet.coins).toBe(startingCoins);
      clover.rules.wallet.credit(7);
      expect(saveGame(clover, { ...DEFAULT_SETTINGS }, storage, key)).toBe(true);
      const savedClover = storage.getItem(key);
      // An unloading tab still writes to its boot slot, not the new active one.
      billy.rules.wallet.credit(10);
      expect(saveGame(billy, { ...DEFAULT_SETTINGS }, storage, SAVE_KEY)).toBe(true);
      expect(storage.getItem(key)).toBe(savedClover);
      selectCharacter(DEFAULT_CHARACTER.id, storage);
      restored = await Game.create({ seed: 'character-slots-test', resolution: 97,
        progress: loadSave(storage, characterSaveKey(activeCharacter(loadCharacters(storage)).id))?.progress });
      expect(restored.rules.wallet.coins).toBe(startingCoins + 110);
      expect(activeCharacter(loadCharacters(storage))).toEqual(DEFAULT_CHARACTER);
      selectCharacter(slot.id, storage);
      expect(loadSave(storage, key)?.progress.gameplay).toEqual(clover.exportProgress().gameplay);
    } finally { restored?.dispose(); clover?.dispose(); billy.dispose(); }
  });
});
