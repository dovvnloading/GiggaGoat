import {
  WonderLedger, WONDER_REWARDS, CarolGame, CAROL_SEMITONES, CAROL_ROUNDS, CATCH, CHASE, HERD, SLALOM,
  LIGHTS_ALL, LIGHTS_START, LIGHTS_STONE_NAMES, lightsPress, lightsSolution, dockPuzzle, dockPush, dockSolved,
  DOCK_SIZE, BEAM_SIZE, BEAM_MIRRORS, BEAM_ROCKS, BEAM_START, traceBeam, ORACLE_RIDDLES, CRACKER_JOKES,
  mulberry32, slalomPar, wonderDefinition, wonderForReward,
  type AuraId, type BeamTrace, type DecorId, type DockCell, type HollyMaze, type OracleRiddle, type TreatId,
  type WonderId, type WonderRewardId,
} from '../gameplay/winterlight-wonders';
import { placeWonderSites, wonderBlockers, wonderOpenGround, wonderLocalToWorld, wonderWorldToLocal,
  WONDER_GEOMETRY, type SlalomGate, type WonderLayout, type WonderSite } from '../world/wonder-layout';
import { hashString } from '../world/random';
import { RAPIER, type PhysicsWorld, type Vec3 } from '../physics';
import type { Collider } from '@dimforge/rapier3d-compat';
import type { IslandData, Vec2 } from '../world/types';
import type { WinterlightLayout } from '../world/winterlight-layout';
import type { HappeningMessage } from './IslandHappenings';
import type { RiddleView } from './wonder-ui-markup';

export type WonderCueType = 'start' | 'note' | 'demo' | 'turn-ready' | 'wrong' | 'round' | 'solve' | 'replay' | 'gift' |
  'catch' | 'giggle' | 'release' | 'land' | 'push' | 'bump' | 'flip' | 'turn' | 'gate' | 'count' | 'go' | 'fail' |
  'treat' | 'settle' | 'bell' | 'answer' | 'reset' | 'hint-bell' | 'snort';
export interface WonderCue {
  type: WonderCueType; id: WonderId; position: Vec3; time: number;
  /** Semitones above C5 for tuned bells, or a count for tallies. */
  note?: number;
  reward?: WonderRewardId;
  treat?: TreatId;
}
/** Everything a wonder needs from one simulation tick. */
export interface WonderInput {
  feet: Vec3; grounded: boolean; size: number; time: number;
  /** World-space movement wish (camera-relative stick or keys), length 0–1. */
  wish: Vec2;
}
export interface WonderRunner {
  x: number; y: number; z: number; yaw: number; speed: number;
  state: 'home' | 'run' | 'tired' | 'caught' | 'graze' | 'flee' | 'settled';
  phase: number; stamina: number; since: number;
  /** Where a caught gingerbread runner lands on the tray, or a settled reindeer grazes. */
  rest: Vec2;
}
export interface TreatEffect { treat: TreatId; start: number; until: number; seed: number; origin: Vec3; joke?: string }
interface SolidSpec { owner: string; shape: 'box' | 'cylinder'; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number }

type Status = 'idle' | 'running' | 'won';
const SOURCE = 'wonder' as const;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Free cells around an arena, so little runners steer around buildings and water. */
export class ArenaGrid {
  private readonly free: Uint8Array;
  private readonly n: number;
  private readonly cell: number;
  private readonly x0: number;
  private readonly z0: number;
  constructor(island: IslandData, readonly centre: Vec2, readonly radius: number) {
    const scale = island.size / 600;
    this.cell = .9 * scale; this.n = Math.ceil(radius * 2 / this.cell) + 1;
    this.x0 = centre.x - radius; this.z0 = centre.z - radius;
    this.free = new Uint8Array(this.n * this.n);
    const blockers = wonderBlockers(island, centre, radius + 3 * scale);
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      const x = this.x0 + (i + .5) * this.cell, z = this.z0 + (j + .5) * this.cell;
      if (Math.hypot(x - centre.x, z - centre.z) > radius) continue;
      this.free[j * this.n + i] = wonderOpenGround(island, blockers, x, z, .4) ? 1 : 0;
    }
  }
  isFree(x: number, z: number): boolean {
    const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell);
    return i >= 0 && j >= 0 && i < this.n && j < this.n && this.free[j * this.n + i] === 1;
  }
  /** The nearest free point to a wish, searching outward on the grid. */
  nearestFree(x: number, z: number): Vec2 | undefined {
    if (this.isFree(x, z)) return { x, z };
    for (let ring = 1; ring < this.n; ring++) for (let k = 0; k < ring * 8; k++) {
      const a = k / (ring * 8) * Math.PI * 2, px = x + Math.cos(a) * ring * this.cell, pz = z + Math.sin(a) * ring * this.cell;
      if (this.isFree(px, pz)) return { x: px, z: pz };
    }
    return undefined;
  }
}

export abstract class WonderGame {
  status: Status = 'idle';
  protected last = -1;
  constructor(protected readonly host: WinterlightWonders, readonly site: WonderSite) {}
  get id(): WonderId { return this.site.id; }
  get solved(): boolean { return this.host.ledger.isSolved(this.site.id); }
  protected get scale(): number { return this.site.scale; }
  protected local(p: Vec2): Vec2 { return wonderWorldToLocal(this.site, p.x, p.z); }
  protected world(lx: number, lz: number): Vec3 {
    const p = wonderLocalToWorld(this.site, lx, lz);
    return { x: p.x, y: this.host.ground(p.x, p.z), z: p.z };
  }
  protected distance(feet: Vec2, lx: number, lz: number): number {
    const p = wonderLocalToWorld(this.site, lx, lz);
    return Math.hypot(feet.x - p.x, feet.z - p.z) / this.scale;
  }
  protected near(feet: Vec3, extra = 6): boolean {
    return Math.hypot(feet.x - this.site.position.x, feet.z - this.site.position.z) < this.site.radius + Math.max(this.site.arena, 0) + extra * this.scale &&
      Math.abs(feet.y - this.site.position.y) < 14 * this.scale;
  }
  protected emit(type: WonderCueType, position: Vec3, time: number, extra: Partial<WonderCue> = {}): void {
    this.host.emit({ type, id: this.site.id, position, time, ...extra });
  }
  protected win(time: number, position: Vec3): void {
    this.status = 'won';
    this.host.solved(this, time, position);
  }
  /** Local position of the gift pedestal and start marker. */
  abstract readonly giftSpot: Vec2;
  readonly startSpot?: Vec2;
  abstract tick(input: WonderInput, dt: number): void;
  bleat(_input: WonderInput): boolean { return false; }
  prompt(_input: WonderInput): string | undefined { return undefined; }
  abstract message(input: WonderInput): HappeningMessage | undefined;
  solids(): SolidSpec[] { return []; }
  reset(): void { this.status = 'idle'; }
  protected box(owner: string, lx: number, lz: number, w: number, h: number, d: number, yaw = 0, lift = 0): SolidSpec {
    const p = this.world(lx, lz), s = this.scale;
    return { owner, shape: 'box', x: p.x, y: p.y + (lift + h / 2) * s, z: p.z, hx: w / 2 * s, hy: h / 2 * s, hz: d / 2 * s, yaw: this.site.yaw + yaw };
  }
  protected cylinder(owner: string, lx: number, lz: number, radius: number, h: number): SolidSpec {
    const p = this.world(lx, lz), s = this.scale;
    return { owner, shape: 'cylinder', x: p.x, y: p.y + h / 2 * s - .2 * s, z: p.z, hx: radius * s, hy: h / 2 * s + .2 * s, hz: radius * s, yaw: 0 };
  }
  protected message0(task: string, detail: string, title = this.site.title): HappeningMessage {
    return { source: SOURCE, title, task, detail };
  }
}

/* ───────────────────────── 1. The Holly Maze ───────────────────────── */
export class MazeGame extends WonderGame {
  readonly maze: HollyMaze;
  readonly cell: number;
  readonly rung = [false, false, false];
  heartAwake = false;
  inside = false;
  private nextHint = 0;
  readonly giftSpot: Vec2 = { x: 0, z: 0 };
  constructor(host: WinterlightWonders, site: WonderSite) {
    super(host, site);
    this.maze = site.maze!.maze; this.cell = site.maze!.cell;
  }
  centre(c: { x: number; y: number }): Vec2 {
    const half = this.maze.size / 2;
    return { x: (c.x + .5 - half) * this.cell, z: (c.y + .5 - half) * this.cell };
  }
  get half(): number { return this.maze.size * this.cell / 2; }
  tick(input: WonderInput): void {
    const l = this.local(input.feet), done = this.solved;
    this.inside = Math.abs(l.x) < this.half && Math.abs(l.z) < this.half && Math.abs(input.feet.y - this.site.position.y) < 5 * this.scale;
    if (done) { this.rung.fill(true); this.heartAwake = true; this.status = 'won'; return; }
    if (!this.inside) return;
    if (this.status === 'idle') { this.status = 'running'; this.emit('start', input.feet, input.time); }
    this.maze.bells.forEach((bell, i) => {
      const c = this.centre(bell);
      if (this.rung[i] || Math.hypot(l.x - c.x, l.z - c.z) > .9) return;
      this.rung[i] = true;
      this.emit('bell', this.world(c.x, c.z), input.time, { note: [12, 16, 19][i]! });
      if (this.rung.every(Boolean)) { this.heartAwake = true; this.emit('round', this.world(0, 0), input.time + .4); }
    });
    // Unrung bells tinkle softly now and then, so a careful listener can find them.
    if (!this.heartAwake && input.time >= this.nextHint) {
      this.nextHint = input.time + 5.5;
      const i = this.rung.findIndex(r => !r);
      if (i >= 0) {
        const c = this.centre(this.maze.bells[i]!);
        this.emit('hint-bell', this.world(c.x, c.z), input.time, { note: [12, 16, 19][i]! });
      }
    }
    const heart = this.centre(this.maze.heart);
    if (this.heartAwake && Math.hypot(l.x - heart.x, l.z - heart.z) < 1) this.win(input.time, this.world(heart.x, heart.z));
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (this.solved) return this.inside ? this.message0('The star at the heart is shining', 'You solved the Holly Maze. The hedges remember you.') : undefined;
    if (this.inside) {
      const n = this.rung.filter(Boolean).length;
      return this.heartAwake ? this.message0('The star is awake! Find the heart of the maze', 'Follow the glow toward the centre.')
        : this.message0(`Silver bells rung: ${n} / 3`, n === 0 ? 'Bells hide in the deepest dead ends. Listen for their tinkle.' :
          n === 1 ? 'Two more hide in the deepest dead ends. Listen for their tinkle.' : 'One more hides in a dead end. Listen for its tinkle.');
    }
    if (this.near(input.feet, 4)) return this.message0('Walk in through the wreath', this.site.goal);
  }
  override solids(): SolidSpec[] {
    const half = this.maze.size / 2, t = .5;
    return this.maze.walls.map((w, i) => {
      const x0 = (w.x0 - half) * this.cell, z0 = (w.y0 - half) * this.cell, x1 = (w.x1 - half) * this.cell, z1 = (w.y1 - half) * this.cell;
      const horizontal = w.y0 === w.y1, length = Math.hypot(x1 - x0, z1 - z0) + t;
      return this.box('maze-' + i, (x0 + x1) / 2, (z0 + z1) / 2, horizontal ? length : t, 2.4, horizontal ? t : length, 0, -.6);
    });
  }
  override reset(): void { super.reset(); this.rung.fill(false); this.heartAwake = false; }
}

/* ───────────────────────── 2. Carol of the Bells ───────────────────────── */
export const BELL_PADS: readonly Vec2[] = [-56, -28, 0, 28, 56].map(deg => {
  const a = deg * Math.PI / 180;
  return { x: Math.sin(a) * WONDER_GEOMETRY.bellArc, z: 1 - Math.cos(a) * WONDER_GEOMETRY.bellArc };
});
export class BellsGame extends WonderGame {
  readonly carol = new CarolGame();
  /** Time each bell last rang, for swinging and glowing. */
  readonly rang = [-9, -9, -9, -9, -9];
  readonly giftSpot: Vec2 = { x: 2.7, z: 3.0 };
  override readonly startSpot: Vec2 = { x: 0, z: 2.9 };
  private pad = -1;
  private wasGrounded = true;
  private demo: unknown = null;
  private demoIndex = 0;
  private padAt(l: Vec2): number { return BELL_PADS.findIndex(p => Math.hypot(l.x - p.x, l.z - p.z) < .82); }
  private ring(bell: number, time: number, type: 'note' | 'demo'): void {
    this.rang[bell] = time;
    const p = BELL_PADS[bell]!;
    this.emit(type, { ...this.world(p.x, p.z), y: this.world(p.x, p.z).y + 1.6 * this.scale }, time, { note: CAROL_SEMITONES[bell]! });
  }
  private press(bell: number, input: WonderInput): void {
    this.ring(bell, input.time, 'note');
    if (this.status !== 'running') return;
    const result = this.carol.press(bell, input.time);
    if (result === 'wrong') this.emit('wrong', input.feet, input.time + .12);
    if (result === 'round') this.emit('round', this.world(0, -1), input.time + .25, { note: this.carol.round });
    if (result === 'won') this.win(input.time + .3, this.world(0, -1));
  }
  tick(input: WonderInput): void {
    const l = this.local(input.feet), onPad = Math.abs(input.feet.y - this.site.position.y) < 2.5 * this.scale ? this.padAt(l) : -1;
    if (this.status === 'running') {
      if (this.carol.update(input.time)) this.emit('turn-ready', this.world(0, 0), input.time);
      if (this.carol.demo !== this.demo) { this.demo = this.carol.demo; this.demoIndex = 0; }
      while (this.demoIndex < this.carol.demo.length && this.carol.demo[this.demoIndex]!.at <= input.time) {
        this.ring(this.carol.demo[this.demoIndex]!.bell, input.time, 'demo'); this.demoIndex++;
      }
      if (!this.near(input.feet, 9)) { this.reset(); this.host.notice(this.message0('The bells fall quiet', 'Come back to the podium and bleat to play again.'), input.time, 5); }
    }
    if (input.grounded && onPad >= 0 && (onPad !== this.pad || !this.wasGrounded) && this.carol.phase !== 'demo') this.press(onPad, input);
    this.pad = input.grounded ? onPad : -1; this.wasGrounded = input.grounded;
  }
  override bleat(input: WonderInput): boolean {
    const l = this.local(input.feet);
    if (this.pad >= 0 && this.carol.phase !== 'demo') { this.press(this.pad, input); return true; }
    if (Math.hypot(l.x - this.startSpot.x, l.z - this.startSpot.z) < 1.8 && this.status !== 'running') {
      this.status = 'running'; this.carol.start(input.time); this.emit('start', this.world(0, -1), input.time);
      return true;
    }
    return false;
  }
  override prompt(input: WonderInput): string | undefined {
    const l = this.local(input.feet);
    if (this.pad >= 0) return this.carol.phase === 'listen' ? 'RING THE BELL' : undefined;
    if (Math.hypot(l.x - this.startSpot.x, l.z - this.startSpot.z) < 1.8 && this.status !== 'running') return this.solved ? 'PLAY AGAIN' : 'PLAY THE CAROL';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (!this.near(input.feet, 3)) return;
    if (this.status === 'running') {
      const round = CAROL_ROUNDS[this.carol.round]!;
      const head = `Carol ${this.carol.round + 1} of ${CAROL_ROUNDS.length}: ${round.title}`;
      if (this.carol.phase === 'demo') return this.message0('Listen…', head);
      if (this.carol.phase === 'pause') return this.message0(this.carol.matched ? 'Lovely! Listen to the next carol' : 'Let’s hear that tune again!', head);
      return this.message0(`Your turn · ${this.carol.matched} / ${round.notes.length} notes`, head + '. Step on a pad to ring it. Hop or bleat to ring it again.');
    }
    return this.message0(this.solved ? 'The bells sing for you any time' : 'Bleat at the podium to hear the first carol', this.site.goal);
  }
  override reset(): void { super.reset(); this.carol.reset(); this.demo = null; }
}

/* ───────────────────────── 3. The Gingerbread Runaways ───────────────────────── */
export class ChaseGame extends WonderGame {
  private startedAt = -Infinity;
  readonly runners: WonderRunner[] = [];
  readonly giftSpot: Vec2 = { x: 1.9, z: 1.7 };
  override readonly startSpot: Vec2 = { x: 0, z: .9 };
  private grid?: ArenaGrid;
  private nextGiggle = 0;
  caught = 0;
  constructor(host: WinterlightWonders, site: WonderSite) {
    super(host, site);
    for (let i = 0; i < CHASE.runners; i++) {
      const slot = this.traySlot(i), p = this.world(slot.x, slot.z);
      this.runners.push({ x: p.x, y: p.y, z: p.z, yaw: 0, speed: 0, state: 'home', phase: i * 2.399, stamina: 3, since: -9, rest: slot });
    }
  }
  /** Seven little places on the cooling rack. */
  traySlot(i: number): Vec2 { return { x: -.64 + (i % 4) * .5 + (i >= 4 ? .25 : 0), z: i >= 4 ? .191 : -.187 }; }
  private home(time: number): void {
    this.runners.forEach((r, i) => {
      const slot = this.traySlot(i), p = this.world(slot.x, slot.z);
      Object.assign(r, { x: p.x, y: p.y, z: p.z, speed: 0, state: 'home', since: time });
    });
    this.caught = 0;
  }
  tick(input: WonderInput, dt: number): void {
    if (this.status !== 'running') return;
    this.grid ??= new ArenaGrid(this.host.island, this.site.position, this.site.arena);
    const s = this.scale, reach = CHASE.catchRadius * s * Math.max(1, input.size * .8);
    for (const r of this.runners) {
      if (r.state === 'caught') continue;
      const dx = r.x - input.feet.x, dz = r.z - input.feet.z, d = Math.hypot(dx, dz);
      // All seven start directly under the player's nose. Give them their
      // launch arc before enabling catches, even if the first tick starts a run.
      if (input.time - this.startedAt >= .45 && d < reach && Math.abs(r.y - input.feet.y) < 1.8 * s) {
        r.state = 'caught'; r.since = input.time; this.caught++;
        this.emit('catch', { x: r.x, y: r.y + .4 * s, z: r.z }, input.time, { note: this.caught });
        if (this.caught === this.runners.length) this.win(input.time + .8, this.world(0, 0));
        continue;
      }
      let desired = r.yaw, speed = 1.2;
      if (r.state === 'tired') {
        speed = 1.9; desired = Math.atan2(dx, dz) + Math.sin(input.time * 3 + r.phase) * .6;
        if (input.time - r.since > 1.5) { r.state = 'run'; r.stamina = 2.6 + (r.phase % 1); }
      } else if (d < CHASE.flee * s) {
        desired = Math.atan2(dx, dz) + Math.sin(input.time * 1.7 + r.phase) * .55;
        speed = r.state === 'home' ? 7 : 5.9;
        r.stamina -= dt;
        if (r.stamina <= 0) { r.state = 'tired'; r.since = input.time; }
        else r.state = 'run';
        if (d < 2.6 * s && input.time >= this.nextGiggle) { this.nextGiggle = input.time + 1.6; this.emit('giggle', { x: r.x, y: r.y + .3 * s, z: r.z }, input.time); }
      } else {
        desired = r.yaw + Math.sin(input.time * .9 + r.phase) * 1.4 * dt;
        r.stamina = Math.min(3.2, r.stamina + dt * .8);
        if (r.state === 'home') { desired = (r.phase * 1.7) % (Math.PI * 2); speed = 6; }
        if (r.state === 'home' && input.time - r.since > .6) r.state = 'run';
      }
      // A gentle pull back toward the middle keeps the chase in its streets.
      const cx = this.site.position.x - r.x, cz = this.site.position.z - r.z, out = Math.hypot(cx, cz) / (this.site.arena * .82);
      if (out > 1) desired = blendAngle(desired, Math.atan2(cx, cz), Math.min(.9, (out - 1) * 3));
      this.host.steer(r, this.grid, desired, speed * s, dt);
    }
    if (Math.hypot(input.feet.x - this.site.position.x, input.feet.z - this.site.position.z) > this.site.arena + 14 * s) {
      this.reset(); this.host.notice(this.message0('The runaways scampered home', 'They are back on the cooling rack. Bleat there to try again.'), input.time, 6);
    }
  }
  override bleat(input: WonderInput): boolean {
    if (this.status === 'running' || this.distance(input.feet, this.startSpot.x, this.startSpot.z) > 1.9) return false;
    this.status = 'running'; this.startedAt = input.time; this.home(input.time);
    this.runners.forEach(r => { r.stamina = 2.2 + (r.phase % 1.3); r.yaw = r.phase; r.state = 'home'; });
    this.emit('start', this.world(0, 0), input.time);
    return true;
  }
  override prompt(input: WonderInput): string | undefined {
    if (this.status !== 'running' && this.distance(input.feet, this.startSpot.x, this.startSpot.z) < 1.9) return this.solved ? 'CHASE AGAIN' : 'START THE CHASE';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (this.status === 'running') {
      return this.message0(`Runaways caught: ${this.caught} / ${this.runners.length}`,
        this.caught ? 'They tire after a sprint. Corner them against walls!' : 'Run them down! They are quick, but they tire.');
    }
    if (this.near(input.feet, -this.site.arena / this.scale + 6)) {
      return this.message0(this.solved ? 'Bleat at the rack to chase them again' : 'Bleat at the cooling rack to start', this.site.goal);
    }
  }
  override solids(): SolidSpec[] {
    return [this.box('rack', .11, 0, 2.3, .82, .92), this.cylinder('oven', 2.7, -.9, .9, 1.6)];
  }
  override reset(): void { super.reset(); this.home(0); }
}

const blendAngle = (from: number, to: number, t: number): number => from + wrap(to - from) * t;

/* ───────────────────────── 4. Reindeer Round-up ───────────────────────── */
export const PEN_CENTRE: Vec2 = { x: 0, z: -1 };
const REINDEER_SPAWNS: readonly Vec2[] = [{ x: -8, z: 7 }, { x: 8.5, z: 6.5 }, { x: -10, z: -6 }, { x: 10, z: -5.5 }];
export class HerdGame extends WonderGame {
  readonly deer: WonderRunner[] = [];
  readonly giftSpot: Vec2 = { x: 3.7, z: 3.3 };
  override readonly startSpot: Vec2 = { x: -4.3, z: 2.7 };
  private grid?: ArenaGrid;
  private nextSnort = 0;
  constructor(host: WinterlightWonders, site: WonderSite) {
    super(host, site);
    for (let i = 0; i < HERD.reindeer; i++) this.deer.push({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, state: 'graze', phase: i * 1.91, stamina: 0, since: 0, rest: this.restSpot(i) });
    this.scatter(0);
  }
  restSpot(i: number): Vec2 {
    const a = i / HERD.reindeer * Math.PI * 2 + .5;
    return { x: PEN_CENTRE.x + Math.sin(a) * 1.5, z: PEN_CENTRE.z + Math.cos(a) * 1.5 - .2 };
  }
  get settled(): number { return this.deer.filter(d => d.state === 'settled').length; }
  private scatter(time: number): void {
    this.grid ??= new ArenaGrid(this.host.island, this.site.position, this.site.arena);
    this.deer.forEach((d, i) => {
      if (this.solved) {
        const rest = this.restSpot(i), p = this.world(rest.x, rest.z);
        Object.assign(d, { x: p.x, y: p.y, z: p.z, state: 'settled', yaw: d.phase, since: time });
        return;
      }
      const spawn = REINDEER_SPAWNS[i]!, wish = wonderLocalToWorld(this.site, spawn.x, spawn.z);
      const free = this.grid!.nearestFree(wish.x, wish.z) ?? wish;
      Object.assign(d, { x: free.x, y: this.host.ground(free.x, free.z), z: free.z, state: 'graze', yaw: d.phase * 2, speed: 0, since: time });
    });
  }
  private penLocal(x: number, z: number): { r: number; inGate: boolean } {
    const l = this.local({ x, z }), dx = l.x - PEN_CENTRE.x, dz = l.z - PEN_CENTRE.z;
    return { r: Math.hypot(dx, dz), inGate: Math.abs(Math.atan2(dx, dz)) < HERD.gateHalfAngle };
  }
  tick(input: WonderInput, dt: number): void {
    this.grid ??= new ArenaGrid(this.host.island, this.site.position, this.site.arena);
    const s = this.scale, grid = this.grid, pen = HERD.pen;
    if (this.solved && this.status !== 'won') { this.status = 'won'; this.scatter(input.time); }
    const engaged = this.near(input.feet, 8);
    for (const d of this.deer) {
      const dx = d.x - input.feet.x, dz = d.z - input.feet.z, dist = Math.hypot(dx, dz);
      const near = dist < HERD.flee * s && Math.abs(d.y - input.feet.y) < 3 * s;
      let desired = d.yaw, speed = 0;
      if (d.state === 'settled') {
        const rest = wonderLocalToWorld(this.site, d.rest.x, d.rest.z), rx = rest.x - d.x, rz = rest.z - d.z, rd = Math.hypot(rx, rz);
        if (rd > .25 * s) { desired = Math.atan2(rx, rz); speed = .9; }
        else { desired = d.yaw + Math.sin(input.time * .3 + d.phase) * .2 * dt; speed = 0; }
        if (near && dist < 2.2 * s) { desired = Math.atan2(dx, dz); speed = 1.2; }
      } else if (near && engaged) {
        const urgency = 1 - dist / (HERD.flee * s);
        desired = Math.atan2(dx, dz) + Math.sin(input.time * 1.3 + d.phase) * .3;
        speed = 1.5 + urgency * 2.6;
        if (d.state !== 'flee') { d.state = 'flee'; if (input.time >= this.nextSnort) { this.nextSnort = input.time + 2.2; this.emit('snort', { x: d.x, y: d.y + 1.2 * s, z: d.z }, input.time); } }
      } else {
        d.state = 'graze';
        desired = d.yaw + Math.sin(input.time * .23 + d.phase * 3) * .55 * dt;
        speed = (Math.sin(input.time * .41 + d.phase) > .35 ? .45 : 0);
      }
      // The open gate draws a nervous reindeer in toward the hay.
      if (d.state !== 'settled') {
        const p = this.penLocal(d.x, d.z);
        if (p.r < pen + 4.2 && p.inGate) {
          const c = wonderLocalToWorld(this.site, PEN_CENTRE.x, PEN_CENTRE.z);
          desired = blendAngle(desired, Math.atan2(c.x - d.x, c.z - d.z), p.r < pen + 1.4 ? .85 : .45);
          speed = Math.max(speed, .8);
        }
        const cx = this.site.position.x - d.x, cz = this.site.position.z - d.z, out = Math.hypot(cx, cz) / (this.site.arena * .85);
        if (out > 1) desired = blendAngle(desired, Math.atan2(cx, cz), Math.min(.9, (out - 1) * 3));
      }
      if (speed > 0) {
        const settled = d.state === 'settled';
        this.host.steer(d, grid, desired, speed * s, dt, (x, z) => {
          const from = this.penLocal(d.x, d.z), to = this.penLocal(x, z);
          if (settled) return to.r < pen - .55;
          // The fence: cross its circle only through the gate.
          if ((from.r >= pen - .05) !== (to.r >= pen - .05)) return to.inGate && from.inGate;
          return true;
        });
      } else d.speed = 0;
      if (d.state !== 'settled' && this.penLocal(d.x, d.z).r < HERD.settle) {
        d.state = 'settled'; d.since = input.time;
        this.emit('settle', { x: d.x, y: d.y + 1 * s, z: d.z }, input.time, { note: this.settled });
        if (this.settled === this.deer.length && !this.solved) this.win(input.time + .6, this.world(PEN_CENTRE.x, PEN_CENTRE.z));
      }
    }
  }
  override bleat(input: WonderInput): boolean {
    if (this.solved || this.distance(input.feet, this.startSpot.x, this.startSpot.z) > 1.8) return false;
    this.scatter(input.time); this.emit('reset', this.world(this.startSpot.x, this.startSpot.z), input.time);
    return true;
  }
  override prompt(input: WonderInput): string | undefined {
    if (!this.solved && this.distance(input.feet, this.startSpot.x, this.startSpot.z) < 1.8) return 'CALL THE REINDEER';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (!this.near(input.feet, 2)) return;
    if (this.solved) return this.message0('All four reindeer are safe and munching', 'The stable hands are delighted.');
    return this.message0(`Reindeer in the pen: ${this.settled} / ${this.deer.length}`,
      'Walk slowly behind a reindeer to guide it home.');
  }
  override solids(): SolidSpec[] {
    const out: SolidSpec[] = [], pen = HERD.pen;
    // Each collider spans two visible rail sections, from gatepost to gatepost.
    const sections = 18, step = (Math.PI * 2 - 2 * HERD.gateHalfAngle) / sections;
    const radius = pen * Math.cos(step / 2), length = 2 * pen * Math.sin(step / 2);
    for (let i = 0; i < sections; i++) {
      const mid = HERD.gateHalfAngle + (i + .5) * step;
      const x = PEN_CENTRE.x + Math.sin(mid) * radius, z = PEN_CENTRE.z + Math.cos(mid) * radius;
      out.push(this.box('pen-' + i, x, z, length + .04, 1.05, .14, mid));
    }
    return out;
  }
}

/* ───────────────────────── 5. Special Delivery (sleigh drop) ───────────────────────── */
export interface Parcel { land: Vec3; releaseAt: number; landAt: number; release: Vec3; state: 'waiting' | 'falling' | 'caught' | 'landed'; resolvedAt: number }
export class CatchGame extends WonderGame {
  parcels: Parcel[] = [];
  readonly giftSpot: Vec2 = { x: 2.1, z: .4 };
  override readonly startSpot: Vec2 = { x: 0, z: .9 };
  startedAt = -99;
  caught = 0;
  private attempt = 0;
  private grid?: ArenaGrid;
  /** The sleigh circles overhead (world position) while a delivery is under way. */
  sleighAt(time: number): Vec3 & { yaw: number } {
    const t = time - this.startedAt, a = t * .42 + this.attempt, s = this.scale, R = 10.5 * s;
    return { x: this.site.position.x + Math.sin(a) * R, y: this.site.position.y + (CATCH.height + 1.5 + Math.sin(t * .9) * .6) * s,
      z: this.site.position.z + Math.cos(a) * R, yaw: a + Math.PI / 2 };
  }
  parcelPosition(p: Parcel, time: number): Vec3 {
    const u = clamp((time - p.releaseAt) / (p.landAt - p.releaseAt), 0, 1), e = 1 - (1 - u) * (1 - u);
    return { x: p.release.x + (p.land.x - p.release.x) * e, y: p.land.y + (p.release.y - p.land.y) * Math.pow(1 - u, 1.1), z: p.release.z + (p.land.z - p.release.z) * e };
  }
  tick(input: WonderInput): void {
    if (this.status !== 'running') return;
    const s = this.scale, reach = CATCH.reach * s * Math.max(1, input.size * .7);
    for (const p of this.parcels) {
      if (p.state === 'waiting' && input.time >= p.releaseAt) {
        p.state = 'falling'; const sl = this.sleighAt(p.releaseAt); p.release = { x: sl.x, y: sl.y - .6 * s, z: sl.z };
        this.emit('release', p.release, input.time);
      }
      if (p.state !== 'falling') continue;
      const at = this.parcelPosition(p, input.time);
      if (at.y - p.land.y < CATCH.window * s && Math.hypot(at.x - input.feet.x, at.z - input.feet.z) < reach &&
        at.y > input.feet.y - .5 * s) {
        p.state = 'caught'; p.resolvedAt = input.time; this.caught++;
        this.emit('catch', at, input.time, { note: this.caught });
      } else if (input.time >= p.landAt) {
        p.state = 'landed'; p.resolvedAt = input.time;
        this.emit('land', p.land, input.time);
      }
    }
    const left = this.parcels.filter(p => p.state === 'waiting' || p.state === 'falling').length;
    if (!left) {
      this.host.ledger.record(this.id, this.caught, false);
      if (this.caught >= CATCH.needed) this.win(input.time + .4, this.world(0, 0));
      else {
        this.status = 'idle';
        this.emit('fail', this.world(0, 0), input.time);
        this.host.notice(this.message0(`${this.caught} of ${CATCH.drops} caught. So close!`, `You need ${CATCH.needed}. Bleat at the post to try again.`), input.time, 7);
      }
    } else if (Math.hypot(input.feet.x - this.site.position.x, input.feet.z - this.site.position.z) > this.site.arena + 12 * s) {
      this.reset(); this.host.notice(this.message0('The sleigh flew off', 'Bleat at the post when you are ready.'), input.time, 5);
    }
  }
  override bleat(input: WonderInput): boolean {
    if (this.status === 'running' || this.distance(input.feet, this.startSpot.x, this.startSpot.z) > 1.9) return false;
    this.grid ??= new ArenaGrid(this.host.island, this.site.position, this.site.arena);
    const random = mulberry32(hashString(this.id) + ++this.attempt * 7919), s = this.scale, R = CATCH.radius * s;
    this.parcels = []; this.caught = 0; this.startedAt = input.time; this.status = 'running';
    let previous: Vec2 = { x: input.feet.x, z: input.feet.z };
    for (let i = 0; i < CATCH.drops; i++) {
      let spot: Vec2 | undefined;
      for (let tries = 0; tries < 60 && !spot; tries++) {
        const a = random() * Math.PI * 2, r = Math.sqrt(.06 + random() * .94) * R;
        const x = this.site.position.x + Math.cos(a) * r, z = this.site.position.z + Math.sin(a) * r;
        const gap = Math.hypot(x - previous.x, z - previous.z) / s;
        if (gap < 3.2 || gap > 11 || !this.grid.isFree(x, z) || Math.hypot(x - this.site.position.x, z - this.site.position.z) < 1.9 * s) continue;
        spot = { x, z };
      }
      spot ??= this.grid.nearestFree(this.site.position.x + (random() - .5) * R, this.site.position.z + (random() - .5) * R) ?? { x: this.site.position.x + 3 * s, z: this.site.position.z };
      const releaseAt = input.time + 2.4 + i * CATCH.interval;
      this.parcels.push({ land: { x: spot.x, y: this.host.ground(spot.x, spot.z), z: spot.z }, releaseAt,
        landAt: releaseAt + CATCH.fall, release: { x: spot.x, y: 0, z: spot.z }, state: 'waiting', resolvedAt: 0 });
      previous = spot;
    }
    this.emit('start', this.world(0, 0), input.time);
    return true;
  }
  override prompt(input: WonderInput): string | undefined {
    if (this.status !== 'running' && this.distance(input.feet, this.startSpot.x, this.startSpot.z) < 1.9) return this.solved ? 'DELIVER AGAIN' : 'START THE DELIVERY';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (this.status === 'running') {
      const left = this.parcels.filter(p => p.state === 'waiting' || p.state === 'falling').length;
      return this.message0(`Parcels caught: ${this.caught} / ${CATCH.needed}`, `Watch the shadows on the sand! ${left} still to fall.`);
    }
    if (this.near(input.feet, -this.site.arena / this.scale + 5)) {
      return this.message0(this.solved ? 'Bleat at the post for another delivery' : 'Bleat at the mail post to call the sleigh',
        this.site.goal);
    }
  }
  override solids(): SolidSpec[] { return [this.cylinder('post', this.startSpot.x, this.startSpot.z, .38, 1.5)]; }
  override reset(): void { super.reset(); this.parcels = []; }
}

/* ───────────────────────── 6. The Loading Dock Shuffle ───────────────────────── */
export class DockGame extends WonderGame {
  readonly puzzle = dockPuzzle();
  parcels: DockCell[] = this.puzzle.parcels.map(p => ({ ...p }));
  /** When each parcel last slid, and from where, for the visual slide. */
  readonly slides: Array<{ from: DockCell; at: number }> = this.parcels.map(p => ({ from: { ...p }, at: -9 }));
  pushes = 0;
  readonly cell: number;
  private readonly pressing: number[] = this.parcels.map(() => 0);
  private nextBump = 0;
  private cooldown = 0;
  readonly giftSpot: Vec2;
  override readonly startSpot: Vec2;
  constructor(host: WinterlightWonders, site: WonderSite) {
    super(host, site);
    this.cell = site.dockCell ?? WONDER_GEOMETRY.dockCells[0];
    const edge = DOCK_SIZE * this.cell / 2;
    this.startSpot = { x: 0, z: edge + 1.4 };
    this.giftSpot = { x: 2, z: edge + 1.4 };
  }
  centre(c: DockCell): Vec2 {
    const half = DOCK_SIZE / 2;
    return { x: (c.x + .5 - half) * this.cell, z: (c.y + .5 - half) * this.cell };
  }
  get onMarks(): number { return this.puzzle.marks.filter(m => this.parcels.some(p => p.x === m.x && p.y === m.y)).length; }
  tick(input: WonderInput, dt: number): void {
    if (this.solved && this.status !== 'won') {
      this.status = 'won'; this.parcels = this.puzzle.marks.map(m => ({ ...m })); this.host.moveParcels(this);
    }
    if (this.status === 'won' || !this.near(input.feet, 2)) return;
    const l = this.local(input.feet), c = Math.cos(this.site.yaw), s = Math.sin(this.site.yaw);
    const wish = { x: input.wish.x * c - input.wish.z * s, z: input.wish.x * s + input.wish.z * c };
    const strength = Math.hypot(wish.x, wish.z);
    if (input.time < this.cooldown) return;
    for (let i = 0; i < this.parcels.length; i++) {
      const parcel = this.parcels[i]!;
      const p = this.centre(parcel), rx = l.x - p.x, rz = l.z - p.z, h = this.cell / 2;
      let dx = 0, dy = 0;
      if (Math.abs(rx) > Math.abs(rz) && Math.abs(rz) < this.cell * .42 && Math.abs(rx) > h - .15 && Math.abs(rx) < h + 1.05) dx = -Math.sign(rx);
      else if (Math.abs(rz) >= Math.abs(rx) && Math.abs(rx) < this.cell * .42 && Math.abs(rz) > h - .15 && Math.abs(rz) < h + 1.05) dy = -Math.sign(rz);
      const along = strength > .45 ? (wish.x * dx + wish.z * dy) / strength : 0;
      if ((!dx && !dy) || along < .72 || Math.abs(input.feet.y - this.host.ground(input.feet.x, input.feet.z)) > 1.2 * this.scale) {
        this.pressing[i] = 0; continue;
      }
      this.pressing[i] = (this.pressing[i] ?? 0) + dt;
      if (this.pressing[i]! < .2) continue;
      this.pressing[i] = 0;
      const moved = dockPush(this.puzzle.crates, this.parcels, i, dx, dy);
      const at = this.world(p.x, p.z);
      if (!moved) {
        if (input.time >= this.nextBump) { this.nextBump = input.time + .9; this.emit('bump', at, input.time); }
        continue;
      }
      this.slides[i] = { from: { ...parcel }, at: input.time };
      this.parcels = moved; this.pushes++; this.cooldown = input.time + .3;
      this.host.moveParcels(this);
      const onMark = this.puzzle.marks.some(m => m.x === moved[i]!.x && m.y === moved[i]!.y);
      this.emit('push', at, input.time, { note: onMark ? 1 : 0 });
      if (dockSolved(this.parcels, this.puzzle.marks)) {
        this.host.ledger.record(this.id, this.pushes, true);
        this.win(input.time + .5, this.world(0, 0));
      }
      break;
    }
  }
  override bleat(input: WonderInput): boolean {
    if (this.status === 'won' || this.distance(input.feet, this.startSpot.x, this.startSpot.z) > 1.7) return false;
    this.reset(); this.emit('reset', this.world(this.startSpot.x, this.startSpot.z), input.time);
    return true;
  }
  override prompt(input: WonderInput): string | undefined {
    if (this.status !== 'won' && this.distance(input.feet, this.startSpot.x, this.startSpot.z) < 1.7) return 'RESET THE DOCK';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (!this.near(input.feet, 3)) return;
    if (this.status === 'won') return this.message0('Every parcel is on its mark', 'The sleigh can load up in a jiffy. Thank you!');
    return this.message0(`Parcels home · ${this.onMarks} / 3`,
      'Push a parcel onto a gold mark. Stuck? Bleat at the red button.');
  }
  override solids(): SolidSpec[] {
    return [
      ...this.puzzle.crates.map((c, i) => { const p = this.centre(c); return this.box('crate-' + i, p.x, p.z, this.cell * .92, 1.5, this.cell * .92); }),
      ...this.parcels.map((c, i) => { const p = this.centre(c); return this.box('parcel-' + i, p.x, p.z, this.cell * .8, 1.15, this.cell * .8); }),
      this.box('control', this.startSpot.x, this.startSpot.z, .6, 1.2, .45),
    ];
  }
  parcelSolid(i: number): SolidSpec | undefined {
    const c = this.parcels[i];
    if (!c) return;
    const p = this.centre(c);
    return this.box('parcel-' + i, p.x, p.z, this.cell * .8, 1.15, this.cell * .8);
  }
  override reset(): void {
    super.reset();
    this.parcels = this.puzzle.parcels.map(p => ({ ...p })); this.pushes = 0;
    this.parcels.forEach((p, i) => { this.slides[i] = { from: { ...p }, at: -9 }; });
    this.host.moveParcels(this);
  }
}

/* ───────────────────────── 7. Sleigh-Bell Slalom ───────────────────────── */
export class SlalomGame extends WonderGame {
  readonly gates: SlalomGate[];
  readonly par: number;
  readonly giftSpot: Vec2 = { x: -2.7, z: .5 };
  override readonly startSpot: Vec2 = { x: 0, z: 1.2 };
  next = 0;
  goAt = 0;
  countAt = 0;
  passedAt: number[] = [];
  finishedIn?: number;
  private previous?: { feet: Vec3; time: number };
  private counted = 0;
  constructor(host: WinterlightWonders, site: WonderSite) {
    super(host, site);
    this.gates = site.gates ?? [];
    this.par = slalomPar(site.courseLength ?? this.gates.length * SLALOM.spacing);
  }
  private along(i: number, p: Vec2): { s: number; lateral: number } {
    const g = this.gates[i]!, dx = (p.x - g.position.x) / this.scale, dz = (p.z - g.position.z) / this.scale;
    return { s: dx * Math.sin(g.yaw) + dz * Math.cos(g.yaw), lateral: dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw) };
  }
  tick(input: WonderInput): void {
    if (this.status !== 'running') return;
    const t = input.time;
    while (this.counted < 3 && t >= this.countAt + this.counted) { this.emit('count', this.world(0, 0), t, { note: 3 - this.counted }); this.counted++; }
    if (this.counted === 3 && t >= this.goAt) { this.counted = 4; this.emit('go', this.world(0, 0), t); }
    const previous = this.previous;
    this.previous = { feet: { ...input.feet }, time: t };
    if (t < this.goAt) return;
    const gate = this.gates[this.next];
    if (gate && previous) {
      // Measure where and when the goat crossed the gate, even on a frame
      // spanning the countdown or the finish deadline.
      const from = this.along(this.next, previous.feet), to = this.along(this.next, input.feet);
      const fraction = from.s < 0 && to.s >= 0 ? -from.s / (to.s - from.s) : -1;
      const crossed = previous.time + fraction * (t - previous.time);
      const lateral = from.lateral + fraction * (to.lateral - from.lateral);
      if (fraction >= 0 && crossed >= this.goAt && Math.abs(lateral) < SLALOM.width / 2 + .4) {
        this.passedAt[this.next] = crossed;
        this.emit('gate', { ...gate.position, y: gate.position.y + 1.6 * this.scale }, t, { note: this.next });
        this.next++;
        if (this.next === this.gates.length) {
          const time = crossed - this.goAt;
          this.finishedIn = time;
          this.host.ledger.record(this.id, Math.round(time * 10) / 10, true);
          if (time <= this.par) this.win(t + .3, { ...gate.position });
          else {
            this.status = 'idle'; this.emit('fail', gate.position, t);
            this.host.notice(this.message0(`${time.toFixed(1)} s · the bells fell silent at ${this.par} s`, 'So close! Climb back to the start hut and bleat to race again.'), t, 8);
          }
          return;
        }
      }
    }
    if (t - this.goAt > this.par + 30 || this.lost(input.feet)) {
      this.status = 'idle'; this.emit('fail', input.feet, t);
      this.host.notice(this.message0('The race is off', 'Climb back to the start hut and bleat to race again.'), t, 6);
    }
  }
  private lost(feet: Vec3): boolean {
    const points = [this.site.position, ...this.gates.map(g => g.position)];
    return points.every(p => Math.hypot(p.x - feet.x, p.z - feet.z) > 28 * this.scale);
  }
  override bleat(input: WonderInput): boolean {
    if (this.status === 'running' || !this.gates.length || this.distance(input.feet, 0, 0) > 2.6) return false;
    this.status = 'running'; this.next = 0; this.passedAt = []; this.counted = 0; this.finishedIn = undefined;
    this.previous = { feet: { ...input.feet }, time: input.time };
    this.countAt = input.time + .5; this.goAt = this.countAt + 3;
    this.emit('start', this.world(0, 0), input.time);
    return true;
  }
  override prompt(input: WonderInput): string | undefined {
    if (this.status !== 'running' && this.gates.length && this.distance(input.feet, 0, 0) < 2.6) return this.solved ? 'RACE AGAIN' : 'START THE RACE';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (this.status === 'running') {
      if (input.time < this.goAt) return this.message0(`Ready… ${Math.ceil(this.goAt - input.time)}`, `Beat ${this.par} s through all ${this.gates.length} gates.`);
      const gate = this.gates[this.next], elapsed = input.time - this.goAt;
      const missed = gate && this.along(this.next, input.feet).s > 4;
      return this.message0(`Gate ${Math.min(this.next + 1, this.gates.length)} / ${this.gates.length} · ${elapsed.toFixed(1)} s`,
        missed ? `Missed gate ${this.next + 1}! Go back through it.` : `Follow the star! Race the bells in ${this.par} seconds.`);
    }
    if (this.distance(input.feet, 0, 0) < 7) {
      const best = this.host.ledger.bestOf(this.id);
      return this.message0(this.solved ? 'Bleat at the start hut to race again' : 'Bleat at the start hut to race',
        `${this.site.goal} Par ${this.par} s${best !== undefined ? ` · Best ${best.toFixed(1)} s` : ''}.`);
    }
  }
  override solids(): SolidSpec[] {
    return [this.box('hut', 0, -1.3, 2.4, 2.2, 1.6)];
  }
}

/* ───────────────────────── 8. The Lantern Glade ───────────────────────── */
export const LIGHT_PADS: readonly Vec2[] = Array.from({ length: 9 }, (_, i) => ({ x: (i % 3 - 1) * 2.3, z: (Math.floor(i / 3) - 1) * 2.3 - .6 }));
export class LightsGame extends WonderGame {
  state = LIGHTS_START;
  presses = 0;
  readonly flipped = Array<number>(9).fill(-9);
  readonly giftSpot: Vec2 = { x: 4.1, z: 3.1 };
  override readonly startSpot: Vec2 = { x: -3.6, z: 2.7 };
  private pad = -1;
  private wasGrounded = true;
  get lit(): number { let n = 0; for (let i = 0; i < 9; i++) if (this.state & (1 << i)) n++; return n; }
  tick(input: WonderInput): void {
    if (this.solved) { this.state = LIGHTS_ALL; this.status = 'won'; return; }
    const l = this.local(input.feet);
    const pad = Math.abs(input.feet.y - this.site.position.y) < 2.5 * this.scale
      ? LIGHT_PADS.findIndex(p => Math.abs(l.x - p.x) < .78 && Math.abs(l.z - p.z) < .78) : -1;
    if (input.grounded && pad >= 0 && (pad !== this.pad || !this.wasGrounded)) {
      this.state = lightsPress(this.state, pad); this.presses++; this.status = 'running';
      for (let i = 0; i < 9; i++) if ((this.state ^ lightsPress(this.state, pad)) & (1 << i)) this.flipped[i] = input.time;
      this.emit('flip', this.world(LIGHT_PADS[pad]!.x, LIGHT_PADS[pad]!.z), input.time, { note: this.lit });
      if (this.state === LIGHTS_ALL) this.win(input.time + .5, this.world(0, -.6));
    }
    this.pad = pad; this.wasGrounded = input.grounded;
  }
  override bleat(input: WonderInput): boolean {
    if (this.status === 'won' || this.distance(input.feet, this.startSpot.x, this.startSpot.z) > 1.8) return false;
    this.state = LIGHTS_START; this.presses = 0; this.flipped.fill(input.time);
    this.emit('reset', this.world(this.startSpot.x, this.startSpot.z), input.time);
    return true;
  }
  override prompt(input: WonderInput): string | undefined {
    if (this.status !== 'won' && this.distance(input.feet, this.startSpot.x, this.startSpot.z) < 1.8) return 'RESET THE LANTERNS';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (!this.near(input.feet, 3)) return;
    if (this.status === 'won') return this.message0('All nine lanterns glow', 'The glade is warm and bright again.');
    const hint = this.presses >= 10 ? lightsSolution(this.state)[0] : undefined;
    return this.message0(`Lanterns lit: ${this.lit} / 9`, hint !== undefined
      ? `An owl hoots from the ${LIGHTS_STONE_NAMES[hint]} stone…`
      : 'Step on a stone to change nearby lights.');
  }
  override solids(): SolidSpec[] { return [this.box('shrine', this.startSpot.x, this.startSpot.z, .95, 1.4, .75)]; }
}

/* ───────────────────────── 9. The Frost Oracle ───────────────────────── */
export const ORACLE_SPOT: Vec2 = { x: 0, z: -2.3 };
export const ORACLE_PILLARS: readonly Vec2[] = [{ x: -2.7, z: 1 }, { x: 0, z: 1.7 }, { x: 2.7, z: 1 }];
export class RiddleGame extends WonderGame {
  riddle = 0;
  mistakes = 0;
  answeredAt = -9;
  wrongAt = -9;
  readonly giftSpot: Vec2 = { x: 3.4, z: -1.6 };
  override readonly startSpot = ORACLE_SPOT;
  get current(): OracleRiddle | undefined { return this.status === 'running' ? ORACLE_RIDDLES[this.riddle] : undefined; }
  /** The pillar the goat stands beside, or -1. */
  pillarIndex(feet: Vec3): number {
    const l = this.local(feet);
    return ORACLE_PILLARS.findIndex(p => Math.hypot(l.x - p.x, l.z - p.z) < 1.45);
  }
  /** The frosted HUD card: the riddle in full and the three answers, as the goat faces the oracle. */
  card(feet: Vec3, time: number): RiddleView | undefined {
    const riddle = this.current;
    if (!riddle || !this.near(feet, 3)) return;
    const wrong = time - this.wrongAt < 2.6;
    return { question: riddle.question, options: riddle.options, index: this.riddle, total: ORACLE_RIDDLES.length,
      standing: this.pillarIndex(feet), wrong, hint: wrong && this.mistakes >= 2 ? riddle.hint : undefined };
  }
  tick(input: WonderInput): void {
    if (this.solved && this.status !== 'running') this.status = 'won';
    if (this.status === 'running' && !this.near(input.feet, 14)) {
      this.status = 'idle'; this.host.notice(this.message0('The oracle drifts back to sleep', 'Bleat at the oracle to wake it again.'), input.time, 5);
    }
  }
  override bleat(input: WonderInput): boolean {
    const riddle = this.current;
    if (riddle) {
      const pillar = this.pillarIndex(input.feet);
      if (pillar < 0) return false;
      const at = this.world(ORACLE_PILLARS[pillar]!.x, ORACLE_PILLARS[pillar]!.z);
      if (pillar === riddle.answer) {
        this.mistakes = 0; this.wrongAt = -9;
        this.answeredAt = input.time; this.riddle++;
        this.emit('answer', { ...at, y: at.y + 1.6 * this.scale }, input.time, { note: this.riddle });
        if (this.riddle >= ORACLE_RIDDLES.length) this.win(input.time + .6, this.world(ORACLE_SPOT.x, ORACLE_SPOT.z));
      } else {
        this.mistakes++; this.wrongAt = input.time;
        this.emit('wrong', { ...at, y: at.y + 1.6 * this.scale }, input.time);
      }
      return true;
    }
    if (this.distance(input.feet, ORACLE_SPOT.x, ORACLE_SPOT.z) > 2.3) return false;
    this.status = 'running'; this.riddle = 0; this.mistakes = 0; this.wrongAt = -9;
    this.emit('start', this.world(ORACLE_SPOT.x, ORACLE_SPOT.z), input.time);
    return true;
  }
  override prompt(input: WonderInput): string | undefined {
    const riddle = this.current;
    if (riddle) {
      const pillar = this.pillarIndex(input.feet);
      return pillar >= 0 ? 'ANSWER: ' + riddle.options[pillar]!.toUpperCase() : undefined;
    }
    if (this.distance(input.feet, ORACLE_SPOT.x, ORACLE_SPOT.z) < 2.3) return this.solved ? 'ASK AGAIN' : 'WAKE THE ORACLE';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (!this.near(input.feet, 3)) return;
    const riddle = this.current;
    if (riddle) {
      const wrong = input.time - this.wrongAt < 4;
      return this.message0(wrong ? 'Try a different pillar!' : 'Stand by your answer and bleat',
        wrong && this.mistakes >= 2 ? 'Hint: ' + riddle.hint : 'The riddle is on the frosted card. Each pillar holds one answer.', `Riddle ${this.riddle + 1} of ${ORACLE_RIDDLES.length}`);
    }
    return this.message0(this.solved ? 'The oracle smiles at you' : 'Bleat at the oracle to wake it', this.site.goal);
  }
  override solids(): SolidSpec[] {
    return [this.cylinder('oracle', ORACLE_SPOT.x, ORACLE_SPOT.z, .95, 2.4), ...ORACLE_PILLARS.map((p, i) => this.cylinder('pillar-' + i, p.x, p.z, .42, 1.7))];
  }
}

/* ───────────────────────── 10. Starlight for the Sleigh ───────────────────────── */
export class MirrorsGame extends WonderGame {
  states: number[] = [...BEAM_START];
  trace: BeamTrace = traceBeam(BEAM_START);
  readonly turnedAt = BEAM_MIRRORS.map(() => -9);
  readonly giftSpot: Vec2 = { x: 5.3, z: 3.9 };
  readonly cell = WONDER_GEOMETRY.beamCell;
  centre(c: { x: number; y: number }): Vec2 {
    const half = BEAM_SIZE / 2;
    return { x: (c.x + .5 - half) * this.cell, z: (c.y + .5 - half) * this.cell };
  }
  private mirrorAt(feet: Vec3): number {
    const l = this.local(feet);
    let best = -1, distance = 1.45;
    BEAM_MIRRORS.forEach((m, i) => {
      const c = this.centre(m), d = Math.hypot(l.x - c.x, l.z - c.z);
      if (d < distance) { distance = d; best = i; }
    });
    return best;
  }
  tick(): void {
    if (this.solved && this.status !== 'won') {
      this.status = 'won'; this.states = [1, 0, 0, 0, 1]; this.trace = traceBeam(this.states);
    }
  }
  override bleat(input: WonderInput): boolean {
    if (this.status === 'won') return false;
    const i = this.mirrorAt(input.feet);
    if (i < 0) return false;
    this.states[i] = 1 - this.states[i]!; this.turnedAt[i] = input.time;
    this.trace = traceBeam(this.states); this.status = 'running';
    const c = this.centre(BEAM_MIRRORS[i]!);
    this.emit('turn', { ...this.world(c.x, c.z), y: this.world(c.x, c.z).y + 1 * this.scale }, input.time, { note: this.trace.mirrors.length });
    if (this.trace.solved) this.win(input.time + 1.1, this.world(this.centre({ x: 4, y: -1 }).x, this.centre({ x: 4, y: -1 }).z));
    return true;
  }
  override prompt(input: WonderInput): string | undefined {
    if (this.status !== 'won' && this.mirrorAt(input.feet) >= 0) return 'TURN THE MIRROR';
  }
  message(input: WonderInput): HappeningMessage | undefined {
    if (!this.near(input.feet, 3)) return;
    if (this.status === 'won') return this.message0('The beam reaches the sleigh star', 'Every sleigh in the sky can find Billy Isle tonight.');
    return this.message0(`The light touches ${this.trace.mirrors.length} of 5 mirrors`,
      this.trace.end === 'rock' ? 'Ice in the way! Bleat by a mirror to turn it.' : 'Bleat by a mirror to shine the light at the star.');
  }
  override solids(): SolidSpec[] {
    return [
      ...BEAM_ROCKS.map((r, i) => { const c = this.centre(r); return this.cylinder('rock-' + i, c.x, c.z, this.cell * .38, 1.1); }),
      ...BEAM_MIRRORS.map((m, i) => { const c = this.centre(m); return this.cylinder('mirror-' + i, c.x, c.z, .3, 1.4); }),
      ...[this.centre({ x: -1, y: 4 }), this.centre({ x: 4, y: -1 })].map((c, i) => this.cylinder(i ? 'star' : 'shard', c.x, c.z, .55, 1.2)),
    ];
  }
}

/* ───────────────────────── The free-roam bridge ───────────────────────── */

/** Where each wonder's decor stands, in its site's local metres. */
export const DECOR_SPOTS: Readonly<Record<DecorId, { wonder: WonderId; x: number; z: number; yaw: number; radius: number }>> = {
  'music-box-carousel': { wonder: 'carol-bells', x: 0, z: -4.6, yaw: 0, radius: 1.5 },
  'gingerbread-cottage': { wonder: 'gingerbread-runaways', x: -1.7, z: -1.3, yaw: .2, radius: 1.15 },
  'ice-reindeer': { wonder: 'reindeer-roundup', x: 5, z: -2, yaw: -.6, radius: .9 },
  'nutcracker-guards': { wonder: 'dock-shuffle', x: 0, z: 0, yaw: 0, radius: .5 },
  'lantern-arch': { wonder: 'lantern-lights', x: 0, z: 4.1, yaw: 0, radius: 0 },
  'giant-snow-globe': { wonder: 'frost-oracle', x: -3.9, z: -2, yaw: .4, radius: 1.55 },
  'north-star-beacon': { wonder: 'starlight-beam', x: -4.3, z: -4.3, yaw: 0, radius: .35 },
};

export class WinterlightWonders {
  readonly ledger: WonderLedger;
  readonly listeners = new Set<(cue: WonderCue) => void>();
  readonly effects: TreatEffect[] = [];
  active = false;
  private placed?: WonderLayout;
  /** Temporary festival pin. Choosing a chapter or arriving restores the normal pin. */
  guide?: { id: WonderId; label: string; position: Vec3; scale: number };

  guideTo(id: WonderId): void {
    const game = this.game(id);
    if (!game || game.solved) return;
    const spot = game instanceof MazeGame ? game.centre(game.maze.entrance) :
      game instanceof DockGame || game instanceof LightsGame ? undefined : game.startSpot;
    const { x, z } = wonderLocalToWorld(game.site, spot?.x ?? 0, spot?.z ?? 0);
    this.guide = { id, label: game.site.title, position: { x, y: game.site.position.y, z }, scale: game.site.scale };
  }
  private gameList?: WonderGame[];
  private readonly offers = new Map<WonderId, number>();
  private receipt?: { message: HappeningMessage; until: number };
  private last = -1;
  private readonly solidsByOwner = new Map<string, Collider>();
  private solidsState = '';
  private jokes = 0;

  constructor(readonly island: IslandData, saved: unknown, private readonly festival: () => WinterlightLayout | undefined,
    private readonly excluded: readonly Vec2[] = [], readonly ground: (x: number, z: number) => number = () => 0) {
    this.ledger = new WonderLedger(saved);
  }

  get layout(): WonderLayout { return this.placed ??= placeWonderSites(this.island, this.festival(), this.excluded); }
  get games(): readonly WonderGame[] {
    return this.gameList ??= this.layout.sites.map(site => {
      switch (site.kind) {
        case 'maze': return new MazeGame(this, site);
        case 'bells': return new BellsGame(this, site);
        case 'chase': return new ChaseGame(this, site);
        case 'herd': return new HerdGame(this, site);
        case 'catch': return new CatchGame(this, site);
        case 'sokoban': return new DockGame(this, site);
        case 'slalom': return new SlalomGame(this, site);
        case 'lights': return new LightsGame(this, site);
        case 'riddle': return new RiddleGame(this, site);
        case 'mirrors': return new MirrorsGame(this, site);
      }
    });
  }
  game<T extends WonderGame>(id: WonderId): T | undefined { return this.games.find(g => g.id === id) as T | undefined; }
  get revision(): number { return this.ledger.revision; }

  emit(cue: WonderCue): void { for (const listener of this.listeners) listener(cue); }
  notice(message: HappeningMessage, time: number, seconds: number): void { this.receipt = { message, until: time + seconds }; }

  /** A game reports success. The first time, its gift is offered; afterwards it was just for fun. */
  solved(game: WonderGame, time: number, position: Vec3): void {
    if (this.ledger.solve(game.id)) {
      this.emit({ type: 'solve', id: game.id, position, time });
      this.offers.set(game.id, time + 2.4);
      this.notice({ source: SOURCE, title: game.site.title, task: 'You did it!', detail: 'A present for you!' }, time, 5);
    } else {
      this.emit({ type: 'replay', id: game.id, position, time });
      this.notice({ source: SOURCE, title: game.site.title, task: 'You did it again!', detail: 'What a run, little goat!' }, time, 6);
    }
  }

  /** The next gift to offer now, if any. Each solve is offered once automatically. */
  takeOffer(time: number): WonderId | undefined {
    for (const [id, at] of this.offers) {
      if (time < at) continue;
      this.offers.delete(id);
      if (this.ledger.waiting.includes(id)) return id;
    }
  }

  /** Looking in the pouch or choosing Later cancels only the pop-up, never the prize. */
  dismissOffer(id: WonderId): void { this.offers.delete(id); }

  choose(id: WonderId, reward: WonderRewardId, time: number, position: Vec3): boolean {
    const gift = this.ledger.choose(id, reward);
    if (!gift) return false;
    this.dismissOffer(id);
    this.emit({ type: 'gift', id, position, time, reward });
    this.solidsState = '';
    const where = gift.kind === 'decor' ? 'Look for it beside the ' + wonderDefinition(id).title + '.' :
      gift.kind === 'aura' ? 'You’re wearing it!' : 'Open your Wonder Pouch to use it.';
    this.notice({ source: SOURCE, title: gift.name, task: 'Yours to keep!', detail: where }, time, 7);
    return true;
  }

  useTreat(id: TreatId, time: number, position: Vec3): boolean {
    if (!this.ledger.useTreat(id)) return false;
    const gift = WONDER_REWARDS[id], seed = hashString(id) + Math.floor(time * 1000);
    const effect: TreatEffect = { treat: id, start: time, until: time + (gift.seconds ?? 30), seed, origin: { ...position } };
    if (id === 'christmas-crackers') effect.joke = CRACKER_JOKES[this.jokes++ % CRACKER_JOKES.length];
    // One of each kind at a time: a new cookie restarts the parade rather than stacking two.
    const previous = this.effects.findIndex(e => e.treat === id && id !== 'fireworks-crate' && id !== 'sky-lanterns');
    if (previous >= 0) this.effects.splice(previous, 1);
    this.effects.push(effect);
    this.emit({ type: 'treat', id: wonderForReward(id).id, position, time, treat: id });
    if (effect.joke) this.notice({ source: SOURCE, title: 'Christmas Cracker', task: 'BANG! You won a paper crown', detail: effect.joke }, time, 9);
    return true;
  }

  equip(aura: AuraId | null): boolean { return this.ledger.equip(aura); }

  private input(feet: Vec3, grounded: boolean, size: number, time: number, wish: Vec2): WonderInput {
    return { feet, grounded, size, time, wish };
  }

  tick(feet: Vec3, grounded: boolean, size: number, time: number, wish: Vec2, enabled: boolean): void {
    const dt = this.last < 0 ? 0 : clamp(time - this.last, 0, .1);
    this.last = time;
    for (let i = this.effects.length - 1; i >= 0; i--) if (time > this.effects[i]!.until + 6) this.effects.splice(i, 1);
    if (!this.active || !enabled) {
      for (const game of this.gameList ?? []) if (game.status === 'running' && !(game instanceof MazeGame) && !(game instanceof LightsGame) && !(game instanceof MirrorsGame) && !(game instanceof DockGame)) game.reset();
      return;
    }
    const pin = this.guide;
    if (pin && (this.ledger.isSolved(pin.id) ||
      Math.hypot(feet.x - pin.position.x, feet.z - pin.position.z) < 2.25 * pin.scale)) this.guide = undefined;
    const input = this.input(feet, grounded, size, time, wish);
    for (const game of this.games) {
      // Puzzles out of earshot keep their state but skip the work.
      if (game.status !== 'running' && Math.hypot(feet.x - game.site.position.x, feet.z - game.site.position.z) >
        game.site.radius + game.site.arena + 30 * game.site.scale) continue;
      game.tick(input, dt);
    }
  }

  private giftHere(input: WonderInput): WonderGame | undefined {
    if (!this.ledger.waiting.length) return;
    return this.games.find(g => {
      if (!this.ledger.waiting.includes(g.id)) return false;
      const p = wonderLocalToWorld(g.site, g.giftSpot.x, g.giftSpot.z);
      return Math.hypot(input.feet.x - p.x, input.feet.z - p.z) < 1.9 * g.site.scale &&
        Math.abs(input.feet.y - this.ground(p.x, p.z)) < 2.5 * g.site.scale;
    });
  }

  /** E / gamepad X. Returns true when a wonder used the bleat. */
  interact(feet: Vec3, grounded: boolean, size: number, time: number, enabled: boolean): boolean {
    if (!this.active || !enabled) return false;
    const input = this.input(feet, grounded, size, time, { x: 0, z: 0 });
    const gift = this.giftHere(input);
    if (gift) { this.offers.set(gift.id, time); return true; }
    for (const game of this.games) {
      if (Math.hypot(feet.x - game.site.position.x, feet.z - game.site.position.z) > game.site.radius + 8 * game.site.scale) continue;
      if (game.bleat(input)) return true;
    }
    return false;
  }

  /** The interaction pill text when a bleat would do something here. */
  prompt(feet: Vec3, time: number, enabled: boolean): string | undefined {
    if (!this.active || !enabled) return;
    const input = this.input(feet, true, 1, time, { x: 0, z: 0 });
    if (this.giftHere(input)) return 'OPEN YOUR GIFT';
    for (const game of this.games) {
      if (Math.hypot(feet.x - game.site.position.x, feet.z - game.site.position.z) > game.site.radius + 8 * game.site.scale) continue;
      const prompt = game.prompt(input);
      if (prompt) return prompt;
    }
  }

  message(feet: Vec3, time: number, enabled: boolean): HappeningMessage | undefined {
    if (this.receipt && time < this.receipt.until) return this.receipt.message;
    if (!this.active || !enabled) return;
    const input = this.input(feet, true, 1, time, { x: 0, z: 0 });
    const gift = this.giftHere(input);
    if (gift) return { source: SOURCE, title: gift.site.title, task: 'Your gift is waiting', detail: 'Bleat to open it!' };
    for (const game of this.games) {
      const running = game.status === 'running';
      if (!running && Math.hypot(feet.x - game.site.position.x, feet.z - game.site.position.z) > game.site.radius + game.site.arena + 8 * game.site.scale) continue;
      const message = game.message(input);
      if (message) return message;
    }
  }

  /** A puzzle is under way or a gift notice is showing: this outranks ambient festival hints. */
  engaged(time: number): boolean {
    return (!!this.receipt && time < this.receipt.until) || (this.active && !!this.gameList?.some(g => g.status === 'running'));
  }

  /** The Frost Oracle's riddle card while a riddle is being asked nearby. */
  riddleCard(feet: Vec3, time: number, enabled: boolean): RiddleView | undefined {
    if (!this.active || !enabled) return;
    return this.game<RiddleGame>('frost-oracle')?.card(feet, time);
  }

  /** The closest unfinished wonder, for the journal. */
  distanceTo(id: WonderId, feet: Vec2): number | undefined {
    const site = this.layout.sites.find(s => s.id === id);
    return site ? Math.hypot(site.position.x - feet.x, site.position.z - feet.z) : undefined;
  }

  steer(r: WonderRunner, grid: ArenaGrid, desired: number, speed: number, dt: number,
    allowed: (x: number, z: number) => boolean = () => true): void {
    const step = speed * dt, look = step + .55 * (this.island.size / 600);
    r.speed = 0;
    if (step <= 0) return;
    for (let k = 0; k <= 8; k++) {
      const a = desired + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .38;
      const sx = Math.sin(a), sz = Math.cos(a);
      const x = r.x + sx * step, z = r.z + sz * step;
      if (!grid.isFree(r.x + sx * look, r.z + sz * look) || !grid.isFree(x, z) || !allowed(x, z)) continue;
      r.x = x; r.z = z; r.y = this.ground(x, z); r.speed = speed;
      r.yaw = blendAngle(r.yaw, a, Math.min(1, dt * 9));
      return;
    }
    // Cornered: turn on the spot toward the most open direction.
    r.yaw = blendAngle(r.yaw, desired + Math.PI * .5, Math.min(1, dt * 3));
  }

  moveParcels(game: DockGame): void {
    game.parcels.forEach((_, i) => {
      const collider = this.solidsByOwner.get(game.id + ':parcel-' + i), spec = game.parcelSolid(i);
      if (collider && spec) collider.setTranslation({ x: spec.x, y: spec.y, z: spec.z });
    });
  }

  private decorSolids(): SolidSpec[] {
    const out: SolidSpec[] = [];
    for (const [id, spot] of Object.entries(DECOR_SPOTS) as Array<[DecorId, typeof DECOR_SPOTS[DecorId]]>) {
      const game = this.games.find(g => g.id === spot.wonder);
      if (!game || !spot.radius) continue;
      const s = game.site.scale;
      if (id === 'nutcracker-guards' && game instanceof DockGame) {
        const edge = DOCK_SIZE * game.cell / 2;
        for (const side of [-1, 1]) {
          const p = wonderLocalToWorld(game.site, side * (edge - .4), edge + 1.2);
          out.push({ owner: 'decor:' + id + ':' + side, shape: 'cylinder', x: p.x, y: this.ground(p.x, p.z) + 1.4 * s, z: p.z, hx: .55 * s, hy: 1.6 * s, hz: .55 * s, yaw: 0 });
        }
        continue;
      }
      const p = wonderLocalToWorld(game.site, spot.x, spot.z);
      out.push({ owner: 'decor:' + id, shape: 'cylinder', x: p.x, y: this.ground(p.x, p.z) + 1.2 * s, z: p.z, hx: spot.radius * s, hy: 1.4 * s, hz: spot.radius * s, yaw: 0 });
    }
    return out;
  }

  /** Puzzle walls and owned decor are solid only while the festival runs outside party play. */
  syncColliders(physics: PhysicsWorld, enabled: boolean): void {
    const state = `${enabled && this.active}:${this.ledger.decor.join(',')}`;
    if (state === this.solidsState) return;
    this.solidsState = state;
    const on = enabled && this.active;
    if (on && !this.solidsByOwner.size) {
      const specs = [...this.games.flatMap(g => g.solids().map(spec => ({ ...spec, owner: g.id + ':' + spec.owner }))), ...this.decorSolids()];
      for (const spec of specs) {
        if (![spec.x, spec.y, spec.z, spec.hx, spec.hy, spec.hz].every(Number.isFinite)) continue;
        const desc = spec.shape === 'box' ? RAPIER.ColliderDesc.cuboid(spec.hx, spec.hy, spec.hz) : RAPIER.ColliderDesc.cylinder(spec.hy, spec.hx);
        desc.setTranslation(spec.x, spec.y, spec.z).setRotation({ x: 0, y: Math.sin(spec.yaw / 2), z: 0, w: Math.cos(spec.yaw / 2) }).setFriction(.7);
        this.solidsByOwner.set(spec.owner, physics.raw.createCollider(desc));
      }
      for (const game of this.games) if (game instanceof DockGame) this.moveParcels(game);
    }
    const decor = new Set(this.ledger.decor);
    for (const [owner, collider] of this.solidsByOwner) {
      const isDecor = owner.startsWith('decor:');
      collider.setEnabled(on && (!isDecor || decor.has(owner.split(':')[1] as DecorId)));
    }
  }

  dispose(physics: PhysicsWorld): void {
    this.listeners.clear();
    for (const collider of this.solidsByOwner.values()) if (physics.raw.getCollider(collider.handle)) physics.raw.removeCollider(collider, false);
    this.solidsByOwner.clear();
  }
}
