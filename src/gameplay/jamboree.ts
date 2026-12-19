import type { PoiId } from '../world/types';

/** The Snowgoat's Jamboree: the second act of the Winterlight Festival.
 *
 * Sweet finds (candies, candy canes and stockings) are out from the first day of the
 * event. The Jamboree itself (gingerbread folk, the five games and the happenings)
 * opens once the Great Snowgoat is finished. The Cane Critters wake once every Snow Pal
 * has been unwrapped. Rules and content only: no placement, rendering or physics. */
export const JAMBOREE_TITLE = 'The Snowgoat’s Jamboree';

const DISTRICTS: readonly PoiId[] = ['hoofington', 'baa-ardwalk', 'crane-yard', 'downtown-bleatsville',
  'mt-gigga', 'whispering-pines', 'the-dam', 'old-lighthouse'];

/* ───────────────────────── Sweet finds ───────────────────────── */

export type SweetKind = 'candy' | 'cane' | 'stocking';
export const SWEET_KINDS: readonly SweetKind[] = ['candy', 'cane', 'stocking'];
export interface Sweet {
  /** Stable content identity: a find stays found when the scenery around it changes. */
  readonly id: string;
  readonly kind: SweetKind;
  readonly district: PoiId;
  /** Which of the kind's wrappers or knits this one wears. */
  readonly style: number;
  /** A candy belongs to the trail that leads to this stocking, `step` sweets away from it. */
  readonly trail?: string;
  readonly step?: number;
  /** Where in its district the placement search begins (radians, share of the district radius). */
  readonly angle: number;
  readonly distance: number;
}
export const SWEET_REWARD: Readonly<Record<SweetKind, number>> = { candy: 1, cane: 3, stocking: 6 };
/** Paid once for finding every placed sweet of one kind. */
export const SWEET_SET_REWARD = 25;
export const TRAIL_STEPS = 3;

export const SWEETS: readonly Sweet[] = DISTRICTS.flatMap((district, d) => {
  const sweets: Sweet[] = [];
  for (let s = 0; s < 2; s++) {
    const stocking = `stocking-${district}-${s + 1}`;
    sweets.push({ id: stocking, kind: 'stocking', district, style: (d + s * 3) % 4,
      angle: d * .9 + s * Math.PI + .6, distance: .42 + .3 * s });
    for (let step = 1; step <= TRAIL_STEPS; step++) {
      sweets.push({ id: `candy-${district}-${s + 1}-${step}`, kind: 'candy', district, style: (d * 2 + s + step) % 6,
        trail: stocking, step, angle: d * .9 + s * Math.PI + .6, distance: .42 + .3 * s });
    }
  }
  for (let c = 0; c < 2; c++) {
    sweets.push({ id: `cane-${district}-${c + 1}`, kind: 'cane', district, style: (d + c) % 3,
      angle: d * 1.7 + c * 2.4 + 2, distance: .68 + .3 * c });
  }
  return sweets;
});
const SWEET_BY_ID = new Map(SWEETS.map(sweet => [sweet.id, sweet]));

/* ───────────────────────── Cane Critters ───────────────────────── */

/** Each critter lives in its own giant candy cane: `stripes` are that cane's three colours. */
export const CRITTERS = {
  plum: { name: 'Plum', kind: 'Sugarplum kitten', color: 0xb98cff, district: 'downtown-bleatsville',
    cane: 'Sugarplum Cane', stripes: [0x7a3fc4, 0xffd45a, 0xfff4e2], sparkle: 'a spiral of golden stars' },
  gumdrop: { name: 'Gumdrop', kind: 'Jelly-drop frog', color: 0x74e36b, district: 'hoofington',
    cane: 'Gumdrop Cane', stripes: [0x4fc94a, 0xffe14d, 0xfffbe8], sparkle: 'hopping jelly drops' },
  flurry: { name: 'Flurry', kind: 'Snowflake yeti', color: 0x9fdcff, district: 'mt-gigga',
    cane: 'Blizzard Cane', stripes: [0x4aa8e8, 0xd9f3ff, 0xffffff], sparkle: 'a whirl of snowflakes' },
  toffee: { name: 'Toffee', kind: 'Caramel hedgehog', color: 0xf0a043, district: 'whispering-pines',
    cane: 'Toffee Cane', stripes: [0xc9772a, 0x5a2f1a, 0xffe9c4], sparkle: 'warm cinnamon sparks' },
  bubbles: { name: 'Bubbles', kind: 'Bubblegum axolotl', color: 0xff86c5, district: 'baa-ardwalk',
    cane: 'Bubblegum Cane', stripes: [0xff6fb4, 0x45d6cf, 0xfff3fa], sparkle: 'floating bubbles' },
  comet: { name: 'Comet', kind: 'Shooting-star lamb', color: 0xffd45a, district: 'old-lighthouse',
    cane: 'Comet Cane', stripes: [0x23326e, 0xffc93f, 0xf2f6ff], sparkle: 'circling comets' },
} as const satisfies Record<string, { name: string; kind: string; color: number; district: PoiId; cane: string;
  stripes: readonly [number, number, number]; sparkle: string }>;
export type Critter = keyof typeof CRITTERS;
/** The order the canes sprout in, one at a time. */
export const CRITTER_ORDER: readonly Critter[] = ['gumdrop', 'plum', 'toffee', 'bubbles', 'flurry', 'comet'];
/** Shakes it takes to coax a critter out of its cane. */
export const CANE_SHAKES = 3;
export const CRITTER_REWARD = 15;

/* ───────────────────────── Jamboree games ───────────────────────── */

export type JamboreeGameId = 'cookie-bowl' | 'peekaboo-presents' | 'jingle-jump' | 'great-cracker' | 'sky-doodle';
export interface JamboreeGameInfo {
  readonly id: JamboreeGameId;
  readonly title: string;
  /** The footer prompt that starts a round. */
  readonly verb: string;
  readonly blurb: string;
  readonly how: string;
  /** Score for the stamp, and for the gold star. Higher is always better. */
  readonly goal: number;
  readonly gold: number;
  readonly unit: readonly [one: string, many: string];
  /** Clear, level ground the game needs, in local metres. */
  readonly radius: number;
}
export const JAMBOREE_GAMES: readonly JamboreeGameInfo[] = [
  { id: 'cookie-bowl', title: 'Cookie Bowl', verb: 'PLAY COOKIE BOWL',
    blurb: 'Roll a giant snowball down the lane and send the gingerbread pins flying!',
    how: 'Stand behind the candy line, face the pins and headbutt. You get three snowballs.',
    goal: 6, gold: 10, unit: ['pin', 'pins'], radius: 7 },
  { id: 'peekaboo-presents', title: 'Peekaboo Presents', verb: 'PLAY PEEKABOO',
    blurb: 'Cheeky gingerbread folk are hiding in the presents. Boop them when they pop up!',
    how: 'Run into a pop-up cookie before it ducks. Golden cookies count for three.',
    goal: 10, gold: 18, unit: ['boop', 'boops'], radius: 5.4 },
  { id: 'jingle-jump', title: 'Jingle Jump', verb: 'PLAY JINGLE JUMP',
    blurb: 'The candy cane spins round and round. Hop over it every time it comes by!',
    how: 'Stand on the snow ring and jump as the cane sweeps past. Three bumps and the round is over.',
    goal: 8, gold: 16, unit: ['hop', 'hops'], radius: 5.6 },
  { id: 'great-cracker', title: 'The Great Cracker', verb: 'BOP THE CRACKER',
    blurb: 'Bop the giant Christmas cracker until it goes BANG, then gobble the sweets!',
    how: 'Headbutt or baa at the cracker six times. When it pops, run over as many sweets as you can.',
    goal: 12, gold: 24, unit: ['sweet', 'sweets'], radius: 5.2 },
  { id: 'sky-doodle', title: 'Sky Doodle', verb: 'START A SKY DOODLE',
    blurb: 'Join the dots in the snow to draw a picture that floats up into the stars!',
    how: 'Walk to the glowing dot, then the next one, until the picture is done. Faster doodles earn more stars.',
    goal: 1, gold: 3, unit: ['star', 'stars'], radius: 6.4 },
];
const GAME_BY_ID = new Map(JAMBOREE_GAMES.map(game => [game.id, game]));
export const jamboreeGame = (id: JamboreeGameId): JamboreeGameInfo => GAME_BY_ID.get(id)!;
export const GAME_REWARD = 30;
export const GOLD_REWARD = 20;
export const CHAMPION_REWARD = 100;

export interface GameRecord { best: number; plays: number; won: boolean; golden: boolean }

/* ───────────────────────── Save and ledger ───────────────────────── */

export interface JamboreeSave {
  v: 1;
  sweets: string[];
  /** Sweet kinds whose full-set bonus has been paid. */
  sets: SweetKind[];
  critters: Critter[];
  equipped?: Critter;
  games: Partial<Record<JamboreeGameId, GameRecord>>;
  champion: boolean;
  /** The opening celebration has played. */
  opened: boolean;
}
export interface JamboreeChange {
  kind: 'sweet' | 'set' | 'critter' | 'game' | 'gold' | 'champion' | 'opening';
  heading: string;
  title: string;
  detail: string;
  reward: number;
}
export interface JamboreeSnapshot {
  sweets: Array<{ kind: SweetKind; found: number; total: number; complete: boolean }>;
  games: Array<JamboreeGameInfo & GameRecord>;
  critters: Array<{ id: Critter; name: string; kind: string; cane: string; owned: boolean; equipped: boolean }>;
  equipped?: Critter;
  stamps: number;
  champion: boolean;
  opened: boolean;
}

const coins = (amount: number): string => `+${amount} Cud Coin${amount === 1 ? '' : 's'}`;
const SWEET_NAMES: Record<SweetKind, readonly [string, string, string]> = {
  candy: ['A wrapped sweet!', 'Yum! Follow the trail.', 'Sweet Tooth'],
  cane: ['A candy cane!', 'Minty fresh.', 'Cane Collector'],
  stocking: ['A stuffed stocking!', 'Look at all those goodies!', 'Stocking Filler'],
};

/** An absent field is an older save, not an error. Unknown ids and duplicates are dropped. */
export function readJamboreeSave(raw?: unknown): JamboreeSave {
  const value = raw && typeof raw === 'object' ? raw as Partial<JamboreeSave> : {};
  // A future schema must not be read as this one by accident.
  const compatible = value.v === undefined || value.v === 1;
  const strings = (list: unknown): Set<string> =>
    new Set(compatible && Array.isArray(list) ? list.filter((entry): entry is string => typeof entry === 'string') : []);
  const found = strings(value.sweets), paid = strings(value.sets), owned = strings(value.critters);
  const critters = CRITTER_ORDER.filter(id => owned.has(id));
  const games: JamboreeSave['games'] = {};
  const saved = compatible && value.games && typeof value.games === 'object' ? value.games as Record<string, unknown> : {};
  for (const game of JAMBOREE_GAMES) {
    const record = saved[game.id];
    if (!record || typeof record !== 'object') continue;
    const { best, plays } = record as Partial<GameRecord>;
    if (typeof best !== 'number' || !Number.isFinite(best) || best < 0) continue;
    const score = Math.floor(best);
    games[game.id] = { best: score, plays: typeof plays === 'number' && Number.isFinite(plays) ? Math.max(1, Math.floor(plays)) : 1,
      won: score >= game.goal, golden: score >= game.gold };
  }
  const equipped = compatible && typeof value.equipped === 'string' && critters.includes(value.equipped as Critter)
    ? value.equipped as Critter : undefined;
  const stamps = JAMBOREE_GAMES.filter(game => games[game.id]?.won).length;
  return { v: 1, sweets: SWEETS.filter(sweet => found.has(sweet.id)).map(sweet => sweet.id),
    sets: SWEET_KINDS.filter(kind => paid.has(kind)), critters, ...(equipped && { equipped }), games,
    champion: compatible && value.champion === true && stamps === JAMBOREE_GAMES.length,
    opened: compatible && value.opened === true };
}

/** What has been found, won and befriended. Every reward is paid exactly once, by the
 * bridge that receives the returned changes. */
export class JamboreeLedger {
  private readonly found: Set<string>;
  private readonly sets: Set<SweetKind>;
  private readonly owned: Critter[];
  private companion?: Critter;
  private readonly records: Partial<Record<JamboreeGameId, GameRecord>>;
  private isChampion: boolean;
  private isOpened: boolean;
  revision = 0;

  constructor(saved?: unknown) {
    const clean = readJamboreeSave(saved);
    this.found = new Set(clean.sweets);
    this.sets = new Set(clean.sets);
    this.owned = [...clean.critters];
    this.companion = clean.equipped;
    this.records = { ...clean.games };
    this.isChampion = clean.champion;
    this.isOpened = clean.opened;
  }

  get opened(): boolean { return this.isOpened; }
  get champion(): boolean { return this.isChampion; }
  get critters(): readonly Critter[] { return this.owned; }
  get equipped(): Critter | undefined { return this.companion; }
  hasSweet(id: string): boolean { return this.found.has(id); }
  hasCritter(id: Critter): boolean { return this.owned.includes(id); }
  record(id: JamboreeGameId): GameRecord | undefined { return this.records[id]; }
  count(kind: SweetKind): number {
    let n = 0;
    for (const id of this.found) if (SWEET_BY_ID.get(id)?.kind === kind) n++;
    return n;
  }
  get stamps(): number { return JAMBOREE_GAMES.filter(game => this.records[game.id]?.won).length; }
  /** The next critter whose cane has yet to be shaken, in sprouting order. */
  nextCritter(): Critter | undefined { return CRITTER_ORDER.find(id => !this.owned.includes(id)); }

  /** The Jamboree's opening is announced once. */
  open(): JamboreeChange | null {
    if (this.isOpened) return null;
    this.isOpened = true; this.revision++;
    return { kind: 'opening', reward: 0, heading: 'The Jamboree has begun!', title: JAMBOREE_TITLE,
      detail: 'Sir Snow-a-Lot is awake! Gingerbread folk are popping up all over Billy Isle.' };
  }

  /** `placed` lists the sweets of this kind that exist on this island, so a set can
   * always be finished even where a crowded district had no room for one. */
  collectSweet(id: string, placed: readonly string[]): JamboreeChange[] {
    const sweet = SWEET_BY_ID.get(id);
    if (!sweet || this.found.has(id)) return [];
    this.found.add(id); this.revision++;
    const [heading, title, set] = SWEET_NAMES[sweet.kind];
    const changes: JamboreeChange[] = [{ kind: 'sweet', reward: SWEET_REWARD[sweet.kind], heading, title,
      detail: coins(SWEET_REWARD[sweet.kind]) }];
    if (!this.sets.has(sweet.kind) && placed.length > 0 && placed.every(entry => this.found.has(entry))) {
      this.sets.add(sweet.kind);
      changes.push({ kind: 'set', reward: SWEET_SET_REWARD, heading: 'You found every one!', title: set,
        detail: `All ${placed.length} ${sweet.kind === 'candy' ? 'sweets' : sweet.kind === 'cane' ? 'candy canes' : 'stockings'} · ${coins(SWEET_SET_REWARD)}` });
    }
    return changes;
  }

  adopt(id: Critter): JamboreeChange | null {
    if (!(id in CRITTERS) || this.owned.includes(id)) return null;
    this.owned.push(id); this.companion = id; this.revision++;
    const critter = CRITTERS[id];
    return { kind: 'critter', reward: CRITTER_REWARD, heading: 'A Cane Critter!', title: `${critter.name} popped out to play!`,
      detail: `${critter.kind} · ${coins(CRITTER_REWARD)}` };
  }
  equip(id?: Critter): boolean {
    if ((id && !this.owned.includes(id)) || this.companion === id) return false;
    this.companion = id; this.revision++;
    return true;
  }

  /** A finished round. Coins are paid for the first stamp, the first gold star and the full card. */
  finish(id: JamboreeGameId, score: number): JamboreeChange[] {
    const game = GAME_BY_ID.get(id);
    if (!game || !Number.isFinite(score)) return [];
    const points = Math.max(0, Math.floor(score));
    const before = this.records[id], record: GameRecord = {
      best: Math.max(before?.best ?? 0, points), plays: (before?.plays ?? 0) + 1,
      won: !!before?.won || points >= game.goal, golden: !!before?.golden || points >= game.gold };
    this.records[id] = record; this.revision++;
    const tally = `${points} ${game.unit[points === 1 ? 0 : 1]}`;
    const changes: JamboreeChange[] = [];
    if (record.won && !before?.won) {
      changes.push({ kind: 'game', reward: GAME_REWARD, heading: 'You earned a Jamboree stamp!', title: game.title,
        detail: `${tally} · ${coins(GAME_REWARD)}` });
    }
    if (record.golden && !before?.golden) {
      changes.push({ kind: 'gold', reward: GOLD_REWARD, heading: 'A gold star!', title: game.title,
        detail: `${tally} · ${coins(GOLD_REWARD)}` });
    }
    if (!this.isChampion && this.stamps === JAMBOREE_GAMES.length) {
      this.isChampion = true;
      changes.push({ kind: 'champion', reward: CHAMPION_REWARD, heading: 'Jamboree Champion!', title: 'All five stamps!',
        detail: `Sir Snow-a-Lot tips his hat to you · ${coins(CHAMPION_REWARD)}` });
    }
    if (!changes.length) {
      const again = points >= game.goal ? 'Lovely!' : `${game.goal} earns a stamp.`;
      changes.push({ kind: 'game', reward: 0, heading: points > (before?.best ?? -1) && before ? 'A new best!' : 'Nice round!',
        title: game.title, detail: `${tally} · ${again} Baa to play again!` });
    }
    return changes;
  }

  snapshot(placed: Readonly<Record<SweetKind, number>> = { candy: 0, cane: 0, stocking: 0 }): JamboreeSnapshot {
    return {
      sweets: SWEET_KINDS.map(kind => {
        const found = this.count(kind), total = Math.max(placed[kind], found);
        return { kind, found, total, complete: total > 0 && found >= total };
      }),
      games: JAMBOREE_GAMES.map(game => ({ ...game, ...(this.records[game.id] ?? { best: 0, plays: 0, won: false, golden: false }) })),
      critters: CRITTER_ORDER.map(id => ({ id, name: CRITTERS[id].name, kind: CRITTERS[id].kind, cane: CRITTERS[id].cane,
        owned: this.owned.includes(id), equipped: this.companion === id })),
      ...(this.companion && { equipped: this.companion }),
      stamps: this.stamps, champion: this.isChampion, opened: this.isOpened,
    };
  }

  toJSON(): JamboreeSave {
    return { v: 1, sweets: SWEETS.filter(sweet => this.found.has(sweet.id)).map(sweet => sweet.id),
      sets: SWEET_KINDS.filter(kind => this.sets.has(kind)), critters: CRITTER_ORDER.filter(id => this.owned.includes(id)),
      ...(this.companion && { equipped: this.companion }), games: { ...this.records },
      champion: this.isChampion, opened: this.isOpened };
  }
}
