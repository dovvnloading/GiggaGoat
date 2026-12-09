import { describe, expect, it } from 'vitest';
import { activeCharacter, CHARACTER_ROSTER_KEY, createCharacter, DEFAULT_CHARACTER,
  loadCharacters, inspectCharacters, MAX_CHARACTERS, selectCharacter, suggestCharacterName } from './CharacterSlots';
import { CharacterSaveSession, characterSaveKey, DEFAULT_SETTINGS, loadDeviceSettings, loadSave, saveGame, SAVE_KEY } from './Persistence';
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
    expect(inspectCharacters(storage).warning).toBeTruthy();
    expect(() => createCharacter('Clover', 'bell', storage)).toThrow();
    expect(storage.getItem(CHARACTER_ROSTER_KEY)).toBe('{"version":1,"characters":[]}');
    expect(() => createCharacter('Clover', 'hero', null)).toThrow();
    expect(() => createCharacter('Clover', 'hero', {
      getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); },
    })).toThrow('Quota exceeded');
  });

  it('rejects equivalent Unicode names and unsafe direction controls', () => {
    const storage = memoryStorage();
    createCharacter('Café', 'hero', storage);
    expect(() => createCharacter('CAFE\u0301', 'bell', storage)).toThrow('already has');
    expect(() => createCharacter('Clover\u202e', 'hero', storage)).toThrow();
  });

  it('protects malformed or unsupported saves, including writes during unload', () => {
    const storage = memoryStorage();
    const game = { exportProgress: () => { throw new Error('must not serialize'); } } as unknown as Game;
    for (const raw of ['', '{broken', '{"version":99}']) {
      storage.setItem(SAVE_KEY, raw);
      const session = new CharacterSaveSession(SAVE_KEY, storage);
      expect(session.damaged).toBe(true);
      expect(session.warning).toContain('protected');
      expect(session.save(game, { ...DEFAULT_SETTINGS })).toBe(false);
      expect(storage.getItem(SAVE_KEY)).toBe(raw);
    }
  });

  it('detects changed bytes before saving, including saves made by another tab', () => {
    const storage = memoryStorage();
    const session = new CharacterSaveSession(SAVE_KEY, storage);
    storage.setItem(SAVE_KEY, 'newer progress');
    const game = { exportProgress: () => { throw new Error('must not serialize'); } } as unknown as Game;
    expect(session.save(game, { ...DEFAULT_SETTINGS })).toBe(false);
    expect(session.warning).toContain('another tab');
    expect(storage.getItem(SAVE_KEY)).toBe('newer progress');
  });

  it('restores independent gameplay snapshots and keeps late saves in their original slot', async () => {
    const storage = memoryStorage();
    const billy = await Game.create({ seed: 'character-slots-test', resolution: 97 });
    let clover: Game | undefined;
    let restored: Game | undefined;
    try {
      const startingCoins = billy.rules.wallet.coins;
      billy.rules.wallet.credit(100);
      const billySession = new CharacterSaveSession(SAVE_KEY, storage);
      expect(billySession.save(billy, { ...DEFAULT_SETTINGS, graphics: 'low', invertY: true, season: 'winter' })).toBe(true);
      expect(loadDeviceSettings(storage)).toMatchObject({ graphics: 'low', invertY: true });
      expect(loadDeviceSettings(storage)).not.toHaveProperty('season');
      expect(loadDeviceSettings(storage)).not.toHaveProperty('winterlight');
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
      expect(billySession.save(billy, { ...DEFAULT_SETTINGS, graphics: 'low', invertY: true, season: 'winter' })).toBe(true);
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
