import { GameSimulation, type GameSnapshot } from '../gameplay';
import { DEFAULT_FIELD_OF_VIEW } from './GraphicsQuality';
import type { GigSnapshot } from '../gigs';
import type { GigBodySave } from './GigSession';
import type { Game } from './Game';
import type { Vec3 } from '../physics';
import type { ExplorationSave } from './IslandExploration';
import { DEFAULT_CHARACTER } from './CharacterSlots';

export interface RooftopPose {
  position: Vec3;
  heading: number;
}

export interface GigPlayerPose extends RooftopPose {
  attemptId: number;
}

export interface GameProgress {
  gameplay: GameSnapshot;
  exploration?: ExplorationSave;
  gigs: GigSnapshot;
  gigBodies: GigBodySave[];
  acknowledgedGigAttempt?: number;
  post?: import('./IslandPost').PostSave;
  townActivities?: import('../world/town-activities').TownActivitySave;
  keepsakes?: import('./Keepsakes').KeepsakeSave;
  snowGoats?: import('./SnowGoats').SnowSculpture[];
  /** Optional for saves created before the Winterlight Festival. */
  winterlight?: import('../gameplay/winterlight').WinterlightSave;
  /** Winterlight Wonders: one kept gift per solved puzzle. Absent in older saves. */
  wonders?: import('../gameplay/winterlight-wonders').WonderSave;
  trialBests?: import('./TravelTrials').TrialBests;
  playgroundBests?: import('./FreeRoamPlaygrounds').PlaygroundBests;
  /** Stable IDs of discovered town rumours; absent in older saves. */
  townSecrets?: import('./TownSites').TownId[];
  /** Stable IDs of one-time local discoveries; absent in older saves. */
  happenings?: import('./IslandHappenings').HappeningId[];
  gigPlayerPose?: GigPlayerPose;
  /** Saves made before remote gigs kept the player's position. */
  rooftopPose?: RooftopPose;
}
export interface GameSettings {
  mouseSensitivity: number;
  invertY: boolean;
  fov: number;
  season: import('../world/island-weather').IslandSeason;
  winterlight: import('../gameplay/winterlight').WinterlightMode;
  snowfall: 'full' | 'gentle' | 'off';
  graphics: 'low' | 'medium' | 'high';
  /** Master, music and effects gains are stored with the same versioned game save. */
  volume: number;
  musicVolume: number;
  effectsVolume: number;
}
export interface GameSave {
  version: 1;
  progress: GameProgress;
  settings: GameSettings;
}
export const SAVE_KEY = 'gigga-goat/save/v1';
/** Keep the original save key for Billy, including all pre-character progress. */
export const characterSaveKey = (id: string): string => id === DEFAULT_CHARACTER.id ? SAVE_KEY : SAVE_KEY + '/' + id;
export const DEFAULT_SETTINGS: Readonly<GameSettings> = Object.freeze({
  mouseSensitivity: 1, invertY: false, fov: DEFAULT_FIELD_OF_VIEW, graphics: 'high',
  season: 'summer', winterlight: 'auto', snowfall: 'full', volume: .8, musicVolume: .52, effectsVolume: .88,
});

export function validateSettings(raw: unknown): GameSettings {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_SETTINGS };
  const s = raw as Partial<GameSettings>;
  const between = (n: unknown, lo: number, hi: number, fallback: number): number =>
    typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  return {
    mouseSensitivity: between(s.mouseSensitivity, .25, 3, DEFAULT_SETTINGS.mouseSensitivity),
    invertY: typeof s.invertY === 'boolean' ? s.invertY : DEFAULT_SETTINGS.invertY,
    fov: between(s.fov, 55, 95, DEFAULT_SETTINGS.fov),
    season: s.season === 'winter' ? 'winter' : 'summer',
    winterlight: s.winterlight === 'on' || s.winterlight === 'off' ? s.winterlight : 'auto',
    snowfall: s.snowfall === 'gentle' || s.snowfall === 'off' ? s.snowfall : 'full',
    graphics: s.graphics === 'low' || s.graphics === 'medium' || s.graphics === 'high'
      ? s.graphics : DEFAULT_SETTINGS.graphics,
    volume: between(s.volume, 0, 1, DEFAULT_SETTINGS.volume),
    musicVolume: between(s.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
    effectsVolume: between(s.effectsVolume, 0, 1, DEFAULT_SETTINGS.effectsVolume),
  };
}
const storageOrNull = (): Storage | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; }
  catch { return null; }
};
function decodeSave(raw: string): GameSave {
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || (data as { version?: unknown }).version !== 1)
    throw new Error('Unsupported save version');
  const value = data as GameSave;
  if (!value.progress || !Array.isArray(value.progress.gigBodies) ||
    !value.progress.gameplay || !value.progress.gigs || value.progress.gigs.version !== 1)
    throw new Error('Incomplete save');
  GameSimulation.fromJSON(value.progress.gameplay);
  return { version: 1, progress: value.progress, settings: validateSettings(value.settings) };
}

/** Existing callers can still read legacy, absent or blocked saves safely. */
export function loadSave(storage: Pick<Storage, 'getItem'> | null = storageOrNull(),
  key = SAVE_KEY): GameSave | null {
  try {
    const raw = storage?.getItem(key);
    return raw == null ? null : decodeSave(raw);
  } catch { return null; }
}

/** Device preferences follow the player, not the selected goat's island state. */
const DEVICE_SETTINGS_KEY = 'gigga-goat/device-settings/v1';
const deviceSettings = (settings: GameSettings) => {
  const { season: _season, winterlight: _winterlight, ...device } = validateSettings(settings);
  return device;
};
export function loadDeviceSettings(storage: Pick<Storage, 'getItem'> | null = storageOrNull()):
  Partial<GameSettings> {
  try {
    const raw = storage?.getItem(DEVICE_SETTINGS_KEY);
    return raw ? deviceSettings(validateSettings(JSON.parse(raw))) : {};
  } catch { return {}; }
}

type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;
const DAMAGED_SAVE = 'This character’s save could not be read and is protected from overwriting. Choose another character to play, or reload after restoring a backup.';
/**
 * A boot-bound writer remembers exactly which bytes were read. A damaged save is
 * never replaced with a fresh world, and a stale tab cannot overwrite a newer
 * save it did not load. Writes and their comparison are synchronous; this is a
 * conflict check, not a cross-tab transaction or cloud sync.
 */
export class CharacterSaveSession {
  readonly loaded: GameSave | null;
  private expected: string | null = null;
  private damagedValue = false;
  private conflict = false;
  private notice: string | null = null;
  private previousDevice: string;
  constructor(readonly key: string, private readonly storage: SaveStorage | null = storageOrNull()) {
    this.loaded = null;
    this.previousDevice = JSON.stringify(loadDeviceSettings(storage));
    if (!storage) { this.notice = 'Browser storage is unavailable. Progress cannot be saved.'; return; }
    try { this.expected = storage.getItem(key); }
    catch { this.notice = 'Browser storage is unavailable. Progress cannot be saved.'; this.conflict = true; return; }
    if (this.expected !== null) {
      try { this.loaded = decodeSave(this.expected); }
      catch { this.protectDamagedSave(); }
    }
  }
  get damaged(): boolean { return this.damagedValue; }
  get warning(): string | null { return this.notice; }
  protectDamagedSave(): void { this.damagedValue = true; this.notice = DAMAGED_SAVE; }
  save(game: Game, settings: GameSettings): boolean {
    if (!this.storage || this.damagedValue || this.conflict) return false;
    try {
      if (this.storage.getItem(this.key) !== this.expected) {
        this.conflict = true;
        this.notice = 'This character’s save changed in another tab. Reload to avoid overwriting newer progress.';
        return false;
      }
      const payload = JSON.stringify({ version: 1, progress: game.exportProgress(), settings: validateSettings(settings) } satisfies GameSave);
      this.storage.setItem(this.key, payload);
      this.expected = payload;
      this.notice = null;
    } catch {
      this.notice = 'Progress could not be saved. Check available browser storage and try again.';
      return false;
    }
    // A preference write failure must not misreport the successful progress save.
    const device = JSON.stringify(deviceSettings(settings));
    if (device !== this.previousDevice) {
      try { this.storage.setItem(DEVICE_SETTINGS_KEY, device); this.previousDevice = device; }
      catch { /* Keep the character save; retry preferences on the next save. */ }
    }
    return true;
  }
}
export function saveGame(game: Game, settings: GameSettings,
  storage: Pick<Storage, 'setItem'> | null = storageOrNull(), key = SAVE_KEY): boolean {
  try {
    if (!storage) return false;
    const payload: GameSave = { version: 1, progress: game.exportProgress(),
      settings: validateSettings(settings) };
    storage.setItem(key, JSON.stringify(payload));
    return true;
  } catch { return false; }
}
