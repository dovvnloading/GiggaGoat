/**
 * Winterlight Wonders: ten festive puzzles and mini-games scattered across Billy Isle.
 * Each one ends with a choice between two gifts, and the goat keeps exactly one.
 * Pure rules: no DOM, three.js or physics, so every puzzle is solvable under test.
 */

export const WONDER_IDS = [
  'holly-maze', 'carol-bells', 'gingerbread-runaways', 'reindeer-roundup', 'sleigh-drop',
  'dock-shuffle', 'bell-slalom', 'lantern-lights', 'frost-oracle', 'starlight-beam',
] as const;
export type WonderId = (typeof WONDER_IDS)[number];
export type WonderKind = 'maze' | 'bells' | 'chase' | 'herd' | 'catch' | 'sokoban' | 'slalom' | 'lights' | 'riddle' | 'mirrors';
export type WonderDistrict = 'hoofington' | 'baa-ardwalk' | 'crane-yard' | 'downtown-bleatsville' |
  'mt-gigga' | 'whispering-pines' | 'the-dam' | 'old-lighthouse';

export const TREAT_IDS = ['gingerbread-cookie', 'fireworks-crate', 'snow-globe-shaker', 'christmas-crackers',
  'sky-lanterns', 'reindeer-whistle', 'wishing-star'] as const;
export const AURA_IDS = ['aurora-ribbons', 'snowflake-halo', 'candy-cane-sparks', 'starlight-wake',
  'jingle-collar', 'frost-breath'] as const;
export const DECOR_IDS = ['giant-snow-globe', 'gingerbread-cottage', 'nutcracker-guards', 'ice-reindeer',
  'music-box-carousel', 'lantern-arch', 'north-star-beacon'] as const;
export type TreatId = (typeof TREAT_IDS)[number];
export type AuraId = (typeof AURA_IDS)[number];
export type DecorId = (typeof DECOR_IDS)[number];
export type WonderRewardId = TreatId | AuraId | DecorId;
export type WonderRewardKind = 'treat' | 'aura' | 'decor';

export interface WonderReward {
  id: WonderRewardId;
  kind: WonderRewardKind;
  name: string;
  /** One line for the gift card. */
  tagline: string;
  detail: string;
  /** Treats arrive as a small bundle; each use lasts `seconds`. */
  uses?: number;
  seconds?: number;
}

export const WONDER_REWARDS: Readonly<Record<WonderRewardId, WonderReward>> = {
  'gingerbread-cookie': { id: 'gingerbread-cookie', kind: 'treat', uses: 3, seconds: 180, name: 'Gingerbread Horde Cookie',
    tagline: 'Rare. One nibble summons two dozen gingerbread folk.',
    detail: 'Two dozen gingerbread folk tumble out and march after you wherever you go for three whole minutes.' },
  'fireworks-crate': { id: 'fireworks-crate', kind: 'treat', uses: 5, seconds: 14, name: 'Fireworks Crate',
    tagline: 'Five fuses. Six shells each. Best after dark.',
    detail: 'Each fuse sends a volley of peonies, rings, willows and crackling glitter bursting above you.' },
  'snow-globe-shaker': { id: 'snow-globe-shaker', kind: 'treat', uses: 3, seconds: 60, name: 'Snow Globe Shaker',
    tagline: 'Give it a shake and the world becomes a snow globe.',
    detail: 'A glass dome forms around you, full of a swirling, glittering blizzard that follows you for a minute.' },
  'christmas-crackers': { id: 'christmas-crackers', kind: 'treat', uses: 6, seconds: 120, name: 'Christmas Crackers',
    tagline: 'A bang, a paper crown and a truly terrible joke.',
    detail: 'Pull one for a bang and a burst of confetti. Wear the paper crown for two minutes and groan at the joke.' },
  'sky-lanterns': { id: 'sky-lanterns', kind: 'treat', uses: 4, seconds: 40, name: 'Sky Lantern Bundle',
    tagline: 'A dozen glowing lanterns drift up into the sky.',
    detail: 'Release twelve paper lanterns that rise, glowing and swaying, until they are lost among the stars.' },
  'reindeer-whistle': { id: 'reindeer-whistle', kind: 'treat', uses: 3, seconds: 180, name: 'Reindeer Whistle',
    tagline: 'One toot and a reindeer friend trots over.',
    detail: 'A friendly reindeer with a bell on its collar keeps you company for three minutes.' },
  'wishing-star': { id: 'wishing-star', kind: 'treat', uses: 3, seconds: 45, name: 'Wishing Star',
    tagline: 'Make a wish. The sky answers with falling stars.',
    detail: 'A shower of shooting stars streaks across the sky above you for forty-five seconds.' },
  'aurora-ribbons': { id: 'aurora-ribbons', kind: 'aura', name: 'Aurora Ribbons',
    tagline: 'Northern lights stream behind you as you roam.',
    detail: 'Two ribbons of green and violet aurora flow from your back and ripple as you run and leap.' },
  'snowflake-halo': { id: 'snowflake-halo', kind: 'aura', name: 'Snowflake Halo',
    tagline: 'Six crystal snowflakes waltz around you.',
    detail: 'A slow halo of six crystal snowflakes turns around you, glinting in the light.' },
  'candy-cane-sparks': { id: 'candy-cane-sparks', kind: 'aura', name: 'Peppermint Sparks',
    tagline: 'Every stride kicks up peppermint sparks.',
    detail: 'Red-and-white peppermint sparks and swirls spray from your hooves whenever you run.' },
  'starlight-wake': { id: 'starlight-wake', kind: 'aura', name: 'Starlight Wake',
    tagline: 'Golden stars spill from your hooves.',
    detail: 'A wake of tiny golden stars follows you, and bursts into a ring of light wherever you land.' },
  'jingle-collar': { id: 'jingle-collar', kind: 'aura', name: 'Jingle Bell Collar',
    tagline: 'Sleigh bells that jingle with every step.',
    detail: 'A collar of little gold sleigh bells that jingles as you trot, with a shimmer to match.' },
  'frost-breath': { id: 'frost-breath', kind: 'aura', name: 'Frost Breath',
    tagline: 'Every baa comes out as glittering frost.',
    detail: 'Your bleats puff out as clouds of glittering frost, and ice crystals drift around you.' },
  'giant-snow-globe': { id: 'giant-snow-globe', kind: 'decor', name: 'Giant Snow Globe',
    tagline: 'A walk-around snow globe with a village inside.',
    detail: 'A great glass globe stands by the Frost Oracle, with a little winter village inside and snow that never settles.' },
  'gingerbread-cottage': { id: 'gingerbread-cottage', kind: 'decor', name: 'Gingerbread Cottage',
    tagline: 'A full-size cottage with an icing roof.',
    detail: 'A gingerbread cottage with an icing roof, a gumdrop path and glowing candy-glass windows joins Downtown.' },
  'nutcracker-guards': { id: 'nutcracker-guards', kind: 'decor', name: 'Nutcracker Guards',
    tagline: 'Two towering soldiers who salute as you pass.',
    detail: 'Two giant nutcracker soldiers stand guard over the Crane Yard dock and salute whenever you walk by.' },
  'ice-reindeer': { id: 'ice-reindeer', kind: 'decor', name: 'Ice Reindeer Sculpture',
    tagline: 'A leaping reindeer carved from glittering ice.',
    detail: 'A leaping reindeer of clear ice stands beside the Hoofington pen, lit from within after dark.' },
  'music-box-carousel': { id: 'music-box-carousel', kind: 'decor', name: 'Music-Box Carousel',
    tagline: 'Prancing goats that turn and chime a carol.',
    detail: 'A little carousel of prancing goats joins the bells Downtown. It turns, and chimes a carol when you come close.' },
  'lantern-arch': { id: 'lantern-arch', kind: 'decor', name: 'Lantern Arch',
    tagline: 'A tunnel of warm paper lanterns.',
    detail: 'An arch of paper lanterns spans the Whispering Pines glade and brightens as you walk beneath it.' },
  'north-star-beacon': { id: 'north-star-beacon', kind: 'decor', name: 'North Star Beacon',
    tagline: 'A gold star that beams into the night sky.',
    detail: 'A great gold star on a tall mast by the lighthouse sends a beam into the night for every sleigh to see.' },
};

export interface WonderDefinition {
  id: WonderId;
  kind: WonderKind;
  district: WonderDistrict;
  title: string;
  /** Imperative one-liner for the HUD and journal. */
  goal: string;
  story: string;
  rewards: readonly [WonderRewardId, WonderRewardId];
}

export const WONDERS: readonly WonderDefinition[] = [
  { id: 'holly-maze', kind: 'maze', district: 'hoofington', title: 'The Holly Maze',
    goal: 'Ring three silver bells hidden in the hedges, then find the star at the heart.',
    story: 'The farmers grew a maze of holly for the festival, and the star at its heart has gone to sleep.',
    rewards: ['gingerbread-cookie', 'snowflake-halo'] },
  { id: 'carol-bells', kind: 'bells', district: 'downtown-bleatsville', title: 'Carol of the Bells',
    goal: 'Listen to the bells, then play each carol back by stepping on their pads.',
    story: 'Five great bells have forgotten their carols. Play them back and they will remember.',
    rewards: ['jingle-collar', 'music-box-carousel'] },
  { id: 'gingerbread-runaways', kind: 'chase', district: 'downtown-bleatsville', title: 'The Gingerbread Runaways',
    goal: 'Catch all seven gingerbread runaways before they crumble with laughter.',
    story: 'The bakery left a tray to cool and the whole batch jumped off it. They are fast, but they tire.',
    rewards: ['gingerbread-cottage', 'christmas-crackers'] },
  { id: 'reindeer-roundup', kind: 'herd', district: 'hoofington', title: 'Reindeer Round-up',
    goal: 'Walk behind the four reindeer and steer them gently into their pen.',
    story: 'Four reindeer slipped their harness at the Hoofington stables. They shy away from anyone who comes close.',
    rewards: ['reindeer-whistle', 'ice-reindeer'] },
  { id: 'sleigh-drop', kind: 'catch', district: 'baa-ardwalk', title: 'Special Delivery',
    goal: 'A sleigh is dropping parcels over the sand. Catch ten before they land.',
    story: 'The mail sleigh is running late and is throwing parcels overboard. Watch their shadows.',
    rewards: ['fireworks-crate', 'starlight-wake'] },
  { id: 'dock-shuffle', kind: 'sokoban', district: 'crane-yard', title: 'The Loading Dock Shuffle',
    goal: 'Push the three parcels onto the gold sleigh marks. Parcels slide, but never pull.',
    story: 'Three parcels missed the sleigh loading marks. The crates around the dock make it tricky.',
    rewards: ['nutcracker-guards', 'snow-globe-shaker'] },
  { id: 'bell-slalom', kind: 'slalom', district: 'mt-gigga', title: 'Sleigh-Bell Slalom',
    goal: 'Race down the mountain through every candy-cane gate before the bells fall silent.',
    story: 'The mountain course is ringed with sleigh bells. Only the swiftest hooves keep them ringing.',
    rewards: ['aurora-ribbons', 'sky-lanterns'] },
  { id: 'lantern-lights', kind: 'lights', district: 'whispering-pines', title: 'The Lantern Glade',
    goal: 'Each stone flips its own lantern and its neighbours. Light all nine.',
    story: 'An old woodland game. Nine lanterns, nine stones, and every step changes more than one light.',
    rewards: ['lantern-arch', 'candy-cane-sparks'] },
  { id: 'frost-oracle', kind: 'riddle', district: 'the-dam', title: 'The Frost Oracle',
    goal: 'Answer three winter riddles. Stand by your answer and bleat.',
    story: 'An oracle of ice wakes beside the dam each winter, and only speaks in riddles.',
    rewards: ['frost-breath', 'giant-snow-globe'] },
  { id: 'starlight-beam', kind: 'mirrors', district: 'old-lighthouse', title: 'Starlight for the Sleigh',
    goal: 'Turn the ice mirrors to guide the lighthouse beam to the sleigh star.',
    story: 'The sleigh steers by the lighthouse, but its beam is lost among the ice. Bend it back to the star.',
    rewards: ['north-star-beacon', 'wishing-star'] },
];

export function wonderDefinition(id: WonderId): WonderDefinition {
  return WONDERS.find(w => w.id === id)!;
}
export function wonderForReward(reward: WonderRewardId): WonderDefinition {
  return WONDERS.find(w => w.rewards.includes(reward))!;
}

/* ───────────────────────── Puzzle and course data ───────────────────────── */

/** A tiny deterministic generator for puzzle layouts. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MazeCell { x: number; y: number }
/** Wall runs in cell units: from (x0,y0) to (x1,y1), always axis-aligned. */
export interface MazeWall { x0: number; y0: number; x1: number; y1: number }
export interface HollyMaze {
  size: number;
  /** east[y][x]: a wall between (x,y) and (x+1,y). south[y][x]: between (x,y) and (x,y+1). */
  east: boolean[][];
  south: boolean[][];
  /** The opening is in the south edge (row size-1), facing the town. */
  entrance: MazeCell;
  heart: MazeCell;
  bells: MazeCell[];
  walls: MazeWall[];
}

/** A perfect maze grown from the heart, with silver bells in its three deepest dead ends. */
export function generateHollyMaze(size: number, seed: number): HollyMaze {
  const random = mulberry32(seed);
  const east = Array.from({ length: size }, () => Array<boolean>(size).fill(true));
  const south = Array.from({ length: size }, () => Array<boolean>(size).fill(true));
  const mid = Math.floor(size / 2), seen = new Set<number>([mid * size + mid]);
  const stack: MazeCell[] = [{ x: mid, y: mid }];
  while (stack.length) {
    const cell = stack[stack.length - 1]!;
    const options = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
      .map(([dx, dy]) => ({ x: cell.x + dx, y: cell.y + dy }))
      .filter(n => n.x >= 0 && n.y >= 0 && n.x < size && n.y < size && !seen.has(n.y * size + n.x));
    if (!options.length) { stack.pop(); continue; }
    const next = options[Math.floor(random() * options.length)]!;
    if (next.x !== cell.x) east[cell.y]![Math.min(cell.x, next.x)] = false;
    else south[Math.min(cell.y, next.y)]![cell.x] = false;
    seen.add(next.y * size + next.x);
    stack.push(next);
  }
  const entrance = { x: mid, y: size - 1 }, heart = { x: mid, y: mid };
  const distances = mazeDistances({ size, east, south }, entrance);
  const openings = (x: number, y: number): number => mazeNeighbours({ size, east, south }, { x, y }).length;
  const ends: Array<MazeCell & { d: number }> = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if ((x === heart.x && y === heart.y) || (x === entrance.x && y === entrance.y) || openings(x, y) !== 1) continue;
    ends.push({ x, y, d: distances[y * size + x]! });
  }
  ends.sort((a, b) => b.d - a.d || a.y - b.y || a.x - b.x);
  // Spread the bells out: prefer dead ends that are not neighbours of a chosen one.
  const bells: MazeCell[] = [];
  for (const end of ends) {
    if (bells.length === 3) break;
    if (bells.some(b => Math.abs(b.x - end.x) + Math.abs(b.y - end.y) < 3)) continue;
    bells.push({ x: end.x, y: end.y });
  }
  for (const end of ends) {
    if (bells.length === 3) break;
    if (!bells.some(b => b.x === end.x && b.y === end.y)) bells.push({ x: end.x, y: end.y });
  }
  const walls: MazeWall[] = [];
  // Horizontal lines: y = 0 (north edge) .. size (south edge, with the entrance gap).
  for (let line = 0; line <= size; line++) {
    let start = -1;
    for (let x = 0; x <= size; x++) {
      const solid = x < size && (line === 0 ? true : line === size ? x !== entrance.x : south[line - 1]![x]!);
      if (solid && start < 0) start = x;
      if (!solid && start >= 0) { walls.push({ x0: start, y0: line, x1: x, y1: line }); start = -1; }
    }
  }
  for (let line = 0; line <= size; line++) {
    let start = -1;
    for (let y = 0; y <= size; y++) {
      const solid = y < size && (line === 0 || line === size ? true : east[y]![line - 1]!);
      if (solid && start < 0) start = y;
      if (!solid && start >= 0) { walls.push({ x0: line, y0: start, x1: line, y1: y }); start = -1; }
    }
  }
  return { size, east, south, entrance, heart, bells, walls };
}

export function mazeNeighbours(maze: Pick<HollyMaze, 'size' | 'east' | 'south'>, cell: MazeCell): MazeCell[] {
  const { x, y } = cell, out: MazeCell[] = [];
  if (x + 1 < maze.size && !maze.east[y]![x]) out.push({ x: x + 1, y });
  if (x > 0 && !maze.east[y]![x - 1]) out.push({ x: x - 1, y });
  if (y + 1 < maze.size && !maze.south[y]![x]) out.push({ x, y: y + 1 });
  if (y > 0 && !maze.south[y - 1]![x]) out.push({ x, y: y - 1 });
  return out;
}

export function mazeDistances(maze: Pick<HollyMaze, 'size' | 'east' | 'south'>, from: MazeCell): number[] {
  const distances = Array<number>(maze.size * maze.size).fill(Infinity);
  distances[from.y * maze.size + from.x] = 0;
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!, d = distances[cell.y * maze.size + cell.x]!;
    for (const next of mazeNeighbours(maze, cell)) {
      const key = next.y * maze.size + next.x;
      if (distances[key] !== Infinity) continue;
      distances[key] = d + 1; queue.push(next);
    }
  }
  return distances;
}

/** Five bells tuned C D E F G. Semitones above the patch's C5 root. */
export const CAROL_SEMITONES = [0, 2, 4, 5, 7] as const;
export const CAROL_BELL_NAMES = ['C', 'D', 'E', 'F', 'G'] as const;
export interface CarolRound { title: string; notes: readonly number[]; beats: readonly number[] }
/** Traditional, public-domain melodies, transcribed to the five bells. */
export const CAROL_ROUNDS: readonly CarolRound[] = [
  { title: 'Dashing through the snow', notes: [4, 2, 1, 0, 4], beats: [1, 1, 1, 1, 2] },
  { title: 'Deck the halls with boughs of holly', notes: [4, 3, 2, 1, 0, 1, 2, 0], beats: [1.5, .5, 1, 1, 1, 1, 1, 1] },
  { title: 'Jingle bells, jingle bells, jingle all the way', notes: [2, 2, 2, 2, 2, 2, 2, 4, 0, 1, 2],
    beats: [1, 1, 2, 1, 1, 2, 1, 1, 1.5, .5, 3] },
];
export const CAROL_BEAT = .34;

export type CarolPhase = 'idle' | 'demo' | 'listen' | 'pause' | 'won';
export interface CarolNote { bell: number; at: number }
/** Simon-style memory game: the bells demonstrate a phrase, then the goat plays it back. */
export class CarolGame {
  phase: CarolPhase = 'idle';
  round = 0;
  /** How many notes of the current round have been matched. */
  matched = 0;
  mistakes = 0;
  private phaseAt = 0;
  /** Absolute times when each demo note sounds in the current demo. */
  demo: CarolNote[] = [];

  start(time: number): void { this.round = 0; this.mistakes = 0; this.beginDemo(time + .9); }

  private beginDemo(time: number): void {
    const round = CAROL_ROUNDS[this.round]!;
    let at = time;
    this.demo = round.notes.map((bell, i) => {
      const note = { bell, at };
      at += round.beats[i]! * CAROL_BEAT;
      return note;
    });
    this.phase = 'demo'; this.phaseAt = at + .35; this.matched = 0;
  }

  /** Advance timed phases. Returns true when the listening phase begins. */
  update(time: number): boolean {
    if (this.phase === 'demo' && time >= this.phaseAt) { this.phase = 'listen'; return true; }
    if (this.phase === 'pause' && time >= this.phaseAt) this.beginDemo(time);
    return false;
  }

  /** The goat rings a bell. */
  press(bell: number, time: number): 'note' | 'round' | 'won' | 'wrong' | 'free' {
    if (this.phase !== 'listen') return 'free';
    const round = CAROL_ROUNDS[this.round]!;
    if (round.notes[this.matched] !== bell) {
      this.mistakes++; this.phase = 'pause'; this.phaseAt = time + 1.5; return 'wrong';
    }
    this.matched++;
    if (this.matched < round.notes.length) return 'note';
    if (this.round + 1 >= CAROL_ROUNDS.length) { this.phase = 'won'; return 'won'; }
    this.round++; this.phase = 'pause'; this.phaseAt = time + 1.6;
    return 'round';
  }

  reset(): void { this.phase = 'idle'; this.round = 0; this.matched = 0; this.demo = []; }
}

/* Lantern Glade: 3×3 lights-out. Bit i is lantern i (row-major, row 0 farthest). */
export const LIGHTS_ALL = 0b111111111;
/** Seven lit, two dark, and the only cure is five steps. */
export const LIGHTS_START = LIGHTS_ALL & ~(1 << 4) & ~(1 << 5);
export function lightsMask(index: number): number {
  const x = index % 3, y = Math.floor(index / 3);
  let mask = 1 << index;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < 3 && ny < 3) mask |= 1 << (ny * 3 + nx);
  }
  return mask;
}
export function lightsPress(state: number, index: number): number { return (state ^ lightsMask(index)) & LIGHTS_ALL; }
/** The unique set of stones that lights every lantern from this state. */
export function lightsSolution(state: number): number[] {
  for (let presses = 0; presses < 512; presses++) {
    let s = state;
    for (let i = 0; i < 9; i++) if (presses & (1 << i)) s = lightsPress(s, i);
    if (s === LIGHTS_ALL) return Array.from({ length: 9 }, (_, i) => i).filter(i => presses & (1 << i));
  }
  return [];
}
export const LIGHTS_STONE_NAMES = ['north-west', 'north', 'north-east', 'west', 'centre', 'east', 'south-west', 'south', 'south-east'] as const;

/* Loading Dock Shuffle: a 6×6 dock. The goat roams freely, even off the dock;
 * parcels move one cell per push and never leave the dock. */
export const DOCK_SIZE = 6;
/** Row 0 is the far side of the dock; '#' crates, 'P' parcels, 'T' sleigh marks. */
export const DOCK_LEVEL: readonly string[] = [
  'P.P..#',
  '.#.#..',
  '....#.',
  '....T.',
  '.P.#T.',
  '...T#.',
];
export interface DockCell { x: number; y: number }
export interface DockPuzzle { crates: DockCell[]; parcels: DockCell[]; marks: DockCell[] }
export function dockPuzzle(level: readonly string[] = DOCK_LEVEL): DockPuzzle {
  const puzzle: DockPuzzle = { crates: [], parcels: [], marks: [] };
  level.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '#') puzzle.crates.push({ x, y });
    if (c === 'P' || c === '*') puzzle.parcels.push({ x, y });
    if (c === 'T' || c === '*') puzzle.marks.push({ x, y });
  }));
  return puzzle;
}
const insideDock = (c: DockCell): boolean => c.x >= 0 && c.y >= 0 && c.x < DOCK_SIZE && c.y < DOCK_SIZE;
/** Cells the goat can stand in: off the dock, or a free cell connected to the dock's edge. */
export function dockReachable(crates: readonly DockCell[], parcels: readonly DockCell[]): Set<number> {
  const blocked = new Set([...crates, ...parcels].map(c => c.y * DOCK_SIZE + c.x)), seen = new Set<number>(), queue: DockCell[] = [];
  for (let i = 0; i < DOCK_SIZE; i++) for (const c of [{ x: i, y: 0 }, { x: i, y: DOCK_SIZE - 1 }, { x: 0, y: i }, { x: DOCK_SIZE - 1, y: i }]) {
    const key = c.y * DOCK_SIZE + c.x;
    if (!blocked.has(key) && !seen.has(key)) { seen.add(key); queue.push(c); }
  }
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = { x: c.x + dx, y: c.y + dy }, key = n.y * DOCK_SIZE + n.x;
      if (insideDock(n) && !blocked.has(key) && !seen.has(key)) { seen.add(key); queue.push(n); }
    }
  }
  return seen;
}
/** Push parcel `index` one cell along (dx,dy). Returns the new parcels, or undefined if it will not budge. */
export function dockPush(crates: readonly DockCell[], parcels: readonly DockCell[], index: number,
  dx: number, dy: number): DockCell[] | undefined {
  const parcel = parcels[index];
  if (!parcel || Math.abs(dx) + Math.abs(dy) !== 1) return;
  const to = { x: parcel.x + dx, y: parcel.y + dy }, from = { x: parcel.x - dx, y: parcel.y - dy };
  if (!insideDock(to) || crates.some(c => c.x === to.x && c.y === to.y) ||
    parcels.some(c => c.x === to.x && c.y === to.y)) return;
  if (insideDock(from) && !dockReachable(crates, parcels).has(from.y * DOCK_SIZE + from.x)) return;
  return parcels.map((c, i) => i === index ? to : { ...c });
}
export function dockSolved(parcels: readonly DockCell[], marks: readonly DockCell[]): boolean {
  return marks.every(m => parcels.some(p => p.x === m.x && p.y === m.y));
}
/** Minimum pushes to solve, by breadth-first search (also proves the level is fair). */
export function dockSolve(puzzle: DockPuzzle = dockPuzzle()): number | undefined {
  const key = (ps: readonly DockCell[]): string => ps.map(p => p.y * DOCK_SIZE + p.x).sort((a, b) => a - b).join(',');
  const seen = new Set([key(puzzle.parcels)]);
  let frontier: DockCell[][] = [puzzle.parcels], depth = 0;
  while (frontier.length && depth < 60) {
    const next: DockCell[][] = [];
    for (const parcels of frontier) {
      if (dockSolved(parcels, puzzle.marks)) return depth;
      for (let i = 0; i < parcels.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const moved = dockPush(puzzle.crates, parcels, i, dx, dy);
        if (!moved) continue;
        const k = key(moved);
        if (!seen.has(k)) { seen.add(k); next.push(moved); }
      }
    }
    frontier = next; depth++;
  }
  return undefined;
}

/* Starlight Beam: a 5×5 ice floor. The beam enters from the west; mirrors are
 * '/' (state 0) or '\' (state 1). Row 0 is the far, northern edge. */
export const BEAM_SIZE = 5;
export const BEAM_SOURCE_ROW = 4;
/** The sleigh star waits just beyond this column of the northern edge. */
export const BEAM_TARGET_COLUMN = 4;
export const BEAM_MIRRORS: readonly DockCell[] = [{ x: 2, y: 0 }, { x: 4, y: 3 }, { x: 2, y: 4 }, { x: 1, y: 0 }, { x: 1, y: 3 }];
export const BEAM_ROCKS: readonly DockCell[] = [{ x: 0, y: 0 }, { x: 0, y: 3 }, { x: 3, y: 2 }];
/** Every mirror starts turned the wrong way. */
export const BEAM_START: readonly number[] = [0, 1, 1, 1, 0];
export interface BeamTrace {
  /** Corner points in grid units, from the emitter to wherever the light ends. */
  points: Array<{ x: number; y: number }>;
  /** Mirror indices the light touches, in order. */
  mirrors: number[];
  solved: boolean;
  /** Where the light leaves the floor, or stops against a rock. */
  end: 'edge' | 'rock' | 'star';
}
export function traceBeam(states: readonly number[]): BeamTrace {
  let x = -1, y = BEAM_SOURCE_ROW, dx = 1, dy = 0;
  const points = [{ x: -1, y }], mirrors: number[] = [];
  for (let step = 0; step < 80; step++) {
    x += dx; y += dy;
    if (x < 0 || y < 0 || x >= BEAM_SIZE || y >= BEAM_SIZE) {
      const solved = y < 0 && x === BEAM_TARGET_COLUMN;
      points.push({ x, y });
      return { points, mirrors, solved, end: solved ? 'star' : 'edge' };
    }
    if (BEAM_ROCKS.some(r => r.x === x && r.y === y)) {
      points.push({ x: x - dx * .45, y: y - dy * .45 });
      return { points, mirrors, solved: false, end: 'rock' };
    }
    const mirror = BEAM_MIRRORS.findIndex(m => m.x === x && m.y === y);
    if (mirror >= 0) {
      points.push({ x, y }); mirrors.push(mirror);
      if ((states[mirror] ?? 0) === 0) [dx, dy] = [-dy, -dx]; else [dx, dy] = [dy, dx];
    }
  }
  return { points, mirrors, solved: false, end: 'edge' };
}

/* The Frost Oracle's riddles (original). The answer pillar changes every riddle. */
export interface OracleRiddle { question: string; options: readonly [string, string, string]; answer: 0 | 1 | 2; hint: string }
export const ORACLE_RIDDLES: readonly OracleRiddle[] = [
  { question: 'I keep my needles all winter, yet I have never sewn a stitch. In December they dress me in lights and pile gifts at my feet. What am I?',
    options: ['A pincushion', 'An evergreen tree', 'A hedgehog'], answer: 1, hint: 'Look at the middle of any town square this month.' },
  { question: 'I hang by the fireplace with nothing inside, and wake on Christmas morning full to the brim. What am I?',
    options: ['A stocking', 'A kettle', 'A lantern'], answer: 0, hint: 'Striped, sometimes holey, always hung with care.' },
  { question: 'Two friends pull me apart. I go off with a bang and leave behind a paper crown and a very bad joke. What am I?',
    options: ['A wishbone', 'A walnut', 'A Christmas cracker'], answer: 2, hint: 'The joke is always terrible. That is the point.' },
];

/* Course tuning. Distances are in island metres at the standard 600 m scale. */
export const CATCH = { drops: 14, needed: 10, interval: 2.6, fall: 4.4, height: 15, radius: 8.5, reach: 1.75, window: 2.6 } as const;
export const CHASE = { runners: 7, arena: 13, flee: 7.5, catchRadius: 1.25 } as const;
export const HERD = { reindeer: 4, arena: 17, flee: 6.8, pen: 3.3, settle: 2.5, gateHalfAngle: .62 } as const;
export const SLALOM = { gates: 9, spacing: 9.5, sway: 3.1, width: 4.8, paceMetresPerSecond: 4.3, graceSeconds: 5 } as const;

export function slalomPar(courseLength: number): number {
  return Math.ceil(courseLength / SLALOM.paceMetresPerSecond + SLALOM.graceSeconds);
}

/* Short, groan-worthy cracker jokes (original). */
export const CRACKER_JOKES: readonly string[] = [
  'What do snowgoats eat for breakfast? Frosted flakes.',
  'Why did the gingerbread goat see a doctor? He was feeling crummy.',
  'What do you call a goat in a snowstorm? A blizzard of baa-d weather.',
  'What did the bell say to the sleigh? Ring me when you get there.',
  'Why was the snowman rummaging in the carrots? He was picking his nose.',
  'What is a reindeer\'s favourite game? Stable tennis.',
  'How do lanterns say goodbye? See you later, illuminator.',
  'What did the tree say to the bauble? Quit hanging around.',
];

/* Fireworks: one fuse is a volley of six shells, the same for the eyes and the ears. */
export type FireworkKind = 'peony' | 'ring' | 'willow' | 'crackle';
export interface FireworkShell {
  /** Seconds after the fuse is lit. */
  launch: number; burst: number;
  /** Burst offset from the crate in local metres, and its height above the crate. */
  x: number; z: number; height: number;
  kind: FireworkKind;
  colours: readonly [number, number];
}
export const FIREWORK_COLOURS: readonly (readonly [number, number])[] = [
  [0xff4d5e, 0xffd36e], [0x5fe39a, 0xfff4d6], [0x6fb8ff, 0xd9f1ff], [0xc58bff, 0xff9fd6], [0xffb347, 0xfff0a8], [0xff6fb1, 0x9fe8ff],
];
export function fireworksShow(seed: number): FireworkShell[] {
  const random = mulberry32(seed >>> 0), kinds: FireworkKind[] = ['peony', 'ring', 'willow', 'peony', 'crackle', 'peony'];
  // Shuffle the middle four so every fuse feels different, but always open on a peony.
  for (let i = 4; i > 1; i--) { const j = 1 + Math.floor(random() * i); [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!]; }
  const shells: FireworkShell[] = [];
  let launch = .7;
  for (let i = 0; i < 6; i++) {
    const finale = i === 5, rise = 1.15 + random() * .35, a = random() * Math.PI * 2, r = 2 + random() * 5;
    shells.push({ launch, burst: launch + rise, x: Math.cos(a) * r, z: Math.sin(a) * r, height: (finale ? 27 : 17) + random() * 7,
      kind: kinds[i]!, colours: FIREWORK_COLOURS[Math.floor(random() * FIREWORK_COLOURS.length)]! });
    launch += i === 3 ? 2.1 : .95 + random() * .9;
  }
  return shells;
}

/* ───────────────────────── The gift ledger and save data ───────────────────────── */

export interface WonderSave {
  v: 1;
  /** The gift kept for each wonder. */
  chosen: Partial<Record<WonderId, WonderRewardId>>;
  /** Solved wonders whose gift is still unopened. */
  waiting: WonderId[];
  treats: Partial<Record<TreatId, number>>;
  aura: AuraId | null;
  /** Best result per wonder (seconds for races, catches for the sleigh drop). */
  best: Partial<Record<WonderId, number>>;
}

export interface WonderStatus {
  id: WonderId;
  title: string;
  district: WonderDistrict;
  goal: string;
  status: 'open' | 'waiting' | 'chosen';
  rewards: readonly [WonderRewardId, WonderRewardId];
  chosen?: WonderRewardId;
  best?: number;
}

export interface WonderLedgerSnapshot {
  wonders: WonderStatus[];
  treats: Array<{ id: TreatId; count: number }>;
  auras: AuraId[];
  aura: AuraId | null;
  decor: DecorId[];
  solved: number;
}

const isWonder = (value: unknown): value is WonderId => typeof value === 'string' && (WONDER_IDS as readonly string[]).includes(value);
const isTreat = (value: unknown): value is TreatId => typeof value === 'string' && (TREAT_IDS as readonly string[]).includes(value);
const isAura = (value: unknown): value is AuraId => typeof value === 'string' && (AURA_IDS as readonly string[]).includes(value);

/** Exactly one gift per wonder. Everything is validated on load, so a damaged save
 * can never grant both gifts or a gift from the wrong wonder. */
export class WonderLedger {
  revision = 0;
  private readonly chosen = new Map<WonderId, WonderRewardId>();
  private readonly waitingIds: WonderId[] = [];
  private readonly treats = new Map<TreatId, number>();
  private readonly best = new Map<WonderId, number>();
  private equipped: AuraId | null = null;

  constructor(saved?: unknown) {
    const data = saved !== null && typeof saved === 'object' ? saved as Record<string, unknown> : {};
    const chosen = data.chosen !== null && typeof data.chosen === 'object' ? data.chosen as Record<string, unknown> : {};
    for (const id of WONDER_IDS) {
      const reward = chosen[id];
      if (typeof reward === 'string' && wonderDefinition(id).rewards.includes(reward as WonderRewardId)) {
        this.chosen.set(id, reward as WonderRewardId);
      }
    }
    if (Array.isArray(data.waiting)) for (const id of data.waiting) {
      if (isWonder(id) && !this.chosen.has(id) && !this.waitingIds.includes(id)) this.waitingIds.push(id);
    }
    const treats = data.treats !== null && typeof data.treats === 'object' ? data.treats as Record<string, unknown> : {};
    for (const id of TREAT_IDS) {
      const count = treats[id];
      // Never more than one bundle: a treat comes from exactly one wonder.
      if (typeof count === 'number' && Number.isFinite(count) && count > 0 && this.owns(id)) {
        this.treats.set(id, Math.min(WONDER_REWARDS[id].uses ?? 1, Math.floor(count)));
      }
    }
    if (isAura(data.aura) && this.owns(data.aura)) this.equipped = data.aura;
    const best = data.best !== null && typeof data.best === 'object' ? data.best as Record<string, unknown> : {};
    for (const id of WONDER_IDS) {
      const value = best[id];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) this.best.set(id, value);
    }
  }

  get aura(): AuraId | null { return this.equipped; }
  get waiting(): readonly WonderId[] { return this.waitingIds; }
  isSolved(id: WonderId): boolean { return this.chosen.has(id) || this.waitingIds.includes(id); }
  chosenReward(id: WonderId): WonderRewardId | undefined { return this.chosen.get(id); }
  owns(reward: WonderRewardId): boolean { return [...this.chosen.values()].includes(reward); }
  treatCount(id: TreatId): number { return this.treats.get(id) ?? 0; }
  bestOf(id: WonderId): number | undefined { return this.best.get(id); }
  get decor(): DecorId[] { return DECOR_IDS.filter(id => this.owns(id)); }
  get auras(): AuraId[] { return AURA_IDS.filter(id => this.owns(id)); }

  /** Mark a wonder solved. Its gift waits until the goat chooses. */
  solve(id: WonderId): boolean {
    if (this.isSolved(id)) return false;
    this.waitingIds.push(id); this.revision++;
    return true;
  }

  /** Keep one gift. The other is gone for good. */
  choose(id: WonderId, reward: WonderRewardId): WonderReward | undefined {
    const index = this.waitingIds.indexOf(id);
    if (index < 0 || this.chosen.has(id) || !wonderDefinition(id).rewards.includes(reward)) return;
    this.waitingIds.splice(index, 1);
    this.chosen.set(id, reward);
    const gift = WONDER_REWARDS[reward];
    if (gift.kind === 'treat') this.treats.set(reward as TreatId, gift.uses ?? 1);
    if (gift.kind === 'aura') this.equipped = reward as AuraId;
    this.revision++;
    return gift;
  }

  useTreat(id: TreatId): boolean {
    const count = this.treatCount(id);
    if (count <= 0) return false;
    if (count === 1) this.treats.delete(id); else this.treats.set(id, count - 1);
    this.revision++;
    return true;
  }

  equip(aura: AuraId | null): boolean {
    if (aura !== null && !this.owns(aura)) return false;
    if (this.equipped === aura) return false;
    this.equipped = aura; this.revision++;
    return true;
  }

  /** Record a result. Races keep the lowest time; everything else the highest score. */
  record(id: WonderId, value: number, lowerIsBetter: boolean): boolean {
    if (!Number.isFinite(value) || value < 0) return false;
    const previous = this.best.get(id);
    if (previous !== undefined && (lowerIsBetter ? value >= previous : value <= previous)) return false;
    this.best.set(id, value); this.revision++;
    return true;
  }

  snapshot(): WonderLedgerSnapshot {
    return {
      wonders: WONDERS.map(w => {
        const chosen = this.chosen.get(w.id), best = this.best.get(w.id);
        return { id: w.id, title: w.title, district: w.district, goal: w.goal, rewards: w.rewards,
          status: chosen ? 'chosen' : this.waitingIds.includes(w.id) ? 'waiting' : 'open',
          ...(chosen ? { chosen } : {}), ...(best !== undefined ? { best } : {}) };
      }),
      treats: TREAT_IDS.filter(id => this.treatCount(id) > 0).map(id => ({ id, count: this.treatCount(id) })),
      auras: this.auras, aura: this.equipped, decor: this.decor,
      solved: WONDER_IDS.filter(id => this.isSolved(id)).length,
    };
  }

  toJSON(): WonderSave {
    const chosen: Partial<Record<WonderId, WonderRewardId>> = {};
    for (const [id, reward] of this.chosen) chosen[id] = reward;
    const treats: Partial<Record<TreatId, number>> = {};
    for (const [id, count] of this.treats) treats[id] = count;
    const best: Partial<Record<WonderId, number>> = {};
    for (const [id, value] of this.best) best[id] = value;
    return { v: 1, chosen, waiting: [...this.waitingIds], treats, aura: this.equipped, best };
  }
}
