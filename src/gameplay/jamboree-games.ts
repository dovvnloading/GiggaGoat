import { mulberry32 } from './winterlight-wonders';
import type { JamboreeGameId } from './jamboree';

/** The five Jamboree games as pure rules. Everything is in site-local metres: +Z faces
 * the Snowgoat, the booth is the origin and `y` is height above the site's ground. The
 * bridge supplies the goat's pose each tick and plays back the cues; the visuals read
 * each game's public state. No round can be lost: a round ends with a score, and a baa
 * starts another. */

export interface GameInput {
  x: number; y: number; z: number;
  /** Unit facing in site-local axes. */
  fx: number; fz: number;
  grounded: boolean;
  time: number;
}
export type GameCueType = 'start' | 'roll' | 'pin' | 'strike' | 'gutter' | 'pop' | 'boop' | 'duck' | 'hop' | 'bonk' |
  'turn' | 'bop' | 'burst' | 'gobble' | 'dot' | 'doodle' | 'finish';
export interface GameCue { type: GameCueType; x: number; z: number; note?: number }
export interface GameHud { task: string; detail: string }

/** Seconds a finished round's result stays on show before the booth resets. */
export const GAME_REST = 5;
const NO_CUES: GameCue[] = [];
const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export abstract class JamboreeGame {
  abstract readonly id: JamboreeGameId;
  status: 'idle' | 'playing' | 'done' = 'idle';
  score = 0;
  plays = 0;
  startedAt = -Infinity;
  finishedAt = -Infinity;
  private pending: GameCue[] = [];
  private result?: number;

  /** A baa at the booth starts a round; a baa inside a round is the round's action. */
  begin(input: GameInput): boolean {
    if (this.status === 'playing') return this.act(input);
    this.open(input);
    return true;
  }
  /** A headbutt, or a baa in the middle of a round. Returns whether it did anything. */
  act(_input: GameInput): boolean { return false; }
  tick(input: GameInput, dt: number): void {
    if (this.status === 'playing') this.play(input, dt);
    else if (this.status === 'done' && input.time - this.finishedAt > GAME_REST) { this.status = 'idle'; this.clear(); }
  }
  /** The goat wandered off: pack the round away without a score. */
  abandon(): void {
    if (this.status === 'idle') return;
    this.status = 'idle'; this.clear();
  }
  /** The finished round's score, handed over exactly once. */
  takeResult(): number | undefined {
    const result = this.result;
    this.result = undefined;
    return result;
  }
  drain(): GameCue[] {
    if (!this.pending.length) return NO_CUES;
    const cues = this.pending;
    this.pending = [];
    return cues;
  }
  abstract hud(input: GameInput): GameHud;
  protected abstract reset(input: GameInput): void;
  protected abstract play(input: GameInput, dt: number): void;
  protected clear(): void { /* Most booths have nothing to tidy. */ }
  protected open(input: GameInput): void {
    this.status = 'playing'; this.score = 0; this.startedAt = input.time; this.plays++;
    this.reset(input);
    this.cue('start', 0, 0);
  }
  protected cue(type: GameCueType, x: number, z: number, note?: number): void {
    this.pending.push(note === undefined ? { type, x, z } : { type, x, z, note });
  }
  protected finish(time: number): void {
    this.status = 'done'; this.finishedAt = time; this.result = this.score;
    this.cue('finish', 0, 0, this.score);
  }
}

/* ───────────────────────── Cookie Bowl ───────────────────────── */

export const BOWL = {
  /** The candy line the goat bowls from, and how far back the throwing box reaches. */
  foul: -3.3, back: -6.3, half: 2.1,
  /** The head pin, and the spacing of the rack behind it. */
  pinZ: 2.3, row: .7, gap: .72,
  ball: .5, speed: 9, balls: 3,
  /** A snowball topples any pin this close to its centre. */
  reach: .6, end: 6.1,
  /** The most a throw may lean off the lane (sideways metres per metre forward). */
  aim: .42,
} as const;
export interface BowlPin { x: number; z: number; down: boolean; downAt: number; dx: number; dz: number }
export interface BowlBall { x: number; z: number; vx: number; vz: number; born: number }

export class CookieBowl extends JamboreeGame {
  override readonly id = 'cookie-bowl' as const;
  readonly pins: BowlPin[] = [];
  ball?: BowlBall;
  ballsLeft: number = BOWL.balls;
  private nextReady = 0;
  private endAt = Infinity;
  private touched = false;
  private readonly topple: Array<{ pin: number; at: number; dx: number; dz: number }> = [];

  constructor() { super(); this.rack(); }

  private rack(): void {
    this.pins.length = 0;
    for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) {
      this.pins.push({ x: (i - row / 2) * BOWL.gap, z: BOWL.pinZ + row * BOWL.row, down: false, downAt: 0, dx: 0, dz: 1 });
    }
  }
  protected override reset(input: GameInput): void {
    this.rack();
    this.ball = undefined; this.ballsLeft = BOWL.balls; this.nextReady = input.time + .4;
    this.endAt = Infinity; this.topple.length = 0;
  }
  protected override clear(): void {
    this.rack(); this.ball = undefined; this.ballsLeft = BOWL.balls; this.topple.length = 0; this.endAt = Infinity;
  }
  /** Behind the candy line, with room to shuffle sideways. */
  inBox(input: GameInput): boolean {
    return input.z <= BOWL.foul + .6 && input.z >= BOWL.back - 1 && Math.abs(input.x) <= BOWL.half + .8;
  }
  get ready(): boolean { return this.status === 'playing' && !this.ball && this.ballsLeft > 0 && this.endAt === Infinity; }

  override act(input: GameInput): boolean {
    if (!this.ready || input.time < this.nextReady || !this.inBox(input)) return false;
    // Aim with the goat's nose, but never so wide that the ball misses the lane entirely.
    const lean = clamp(input.fz > .15 ? input.fx / input.fz : 0, -BOWL.aim, BOWL.aim), length = Math.hypot(lean, 1);
    this.ball = { x: clamp(input.x, -BOWL.half, BOWL.half), z: input.z + .9,
      vx: lean / length * BOWL.speed, vz: BOWL.speed / length, born: input.time };
    this.ballsLeft--; this.touched = false;
    this.cue('roll', this.ball.x, this.ball.z, BOWL.balls - this.ballsLeft);
    return true;
  }

  private knock(index: number, dx: number, dz: number, time: number): void {
    const pin = this.pins[index];
    if (!pin || pin.down) return;
    const length = Math.hypot(dx, dz) || 1;
    pin.down = true; pin.downAt = time; pin.dx = dx / length; pin.dz = dz / length;
    this.score++; this.touched = true;
    this.cue('pin', pin.x, pin.z, this.score);
    // A falling cookie takes its neighbours with it, so a good hit clears the rack.
    for (const [other, next] of this.pins.entries()) {
      if (next.down || this.topple.some(entry => entry.pin === other)) continue;
      const ox = next.x - pin.x, oz = next.z - pin.z, distance = Math.hypot(ox, oz);
      if (distance > .82 || (ox * pin.dx + oz * pin.dz) / distance < .6) continue;
      this.topple.push({ pin: other, at: time + .08 + distance * .06,
        dx: pin.dx * .7 + ox / distance * .5, dz: pin.dz * .7 + oz / distance * .5 });
    }
  }

  protected override play(input: GameInput, dt: number): void {
    const time = input.time;
    for (let i = this.topple.length - 1; i >= 0; i--) {
      const entry = this.topple[i]!;
      if (time < entry.at) continue;
      this.topple.splice(i, 1);
      this.knock(entry.pin, entry.dx, entry.dz, time);
    }
    const ball = this.ball;
    if (ball) {
      const steps = Math.max(1, Math.ceil(dt * BOWL.speed / .2));
      for (let step = 0; step < steps; step++) {
        ball.x += ball.vx * dt / steps; ball.z += ball.vz * dt / steps;
        for (const [index, pin] of this.pins.entries()) {
          if (pin.down) continue;
          const dx = pin.x - ball.x, dz = pin.z - ball.z, distance = Math.hypot(dx, dz);
          if (distance > BOWL.reach) continue;
          const away = distance || 1;
          this.knock(index, dx / away * .6 + ball.vx / BOWL.speed, dz / away * .6 + ball.vz / BOWL.speed, time);
        }
      }
      if (ball.z > BOWL.end || Math.abs(ball.x) > BOWL.half + 1.6 || time - ball.born > 3) {
        if (!this.touched) this.cue('gutter', ball.x, ball.z);
        this.ball = undefined; this.nextReady = time + .7;
        if (this.ballsLeft <= 0) this.endAt = Math.min(this.endAt, time + .9);
      }
    }
    if (this.endAt === Infinity && this.pins.every(pin => pin.down)) this.endAt = time + .7;
    if (time >= this.endAt && !this.topple.length && !this.ball) {
      if (this.score === this.pins.length) this.cue('strike', 0, BOWL.pinZ + 1);
      this.finish(time);
    }
  }

  override hud(input: GameInput): GameHud {
    const tally = `${this.score} of ${this.pins.length} pins`;
    if (this.status === 'done') return { task: this.score === this.pins.length ? 'Every pin down!' : `You bowled ${this.score}!`, detail: tally };
    if (this.status !== 'playing') return { task: 'Baa to play Cookie Bowl!', detail: 'Three snowballs, ten gingerbread pins.' };
    const balls = plural(this.ballsLeft, 'snowball', 'snowballs') + ' left';
    if (this.ball || !this.ready) return { task: 'There it goes!', detail: `${tally} · ${balls}` };
    return { task: this.inBox(input) ? 'Face the pins and headbutt to bowl!' : 'Step behind the candy line.', detail: `${tally} · ${balls}` };
  }
}

/* ───────────────────────── Peekaboo Presents ───────────────────────── */

export const PEEK = {
  ring: 3.3, seconds: 40,
  /** Running into a pop-up cookie boops it; a headbutt reaches a little further. */
  reach: 1.35, front: 2.6,
  /** Seconds a cookie stays up at the start of the round, and at the end. */
  up: 2.9, upLate: 2, gap: .5, golden: 3,
} as const;
export const PEEK_BOXES: ReadonlyArray<{ x: number; z: number }> = [{ x: 0, z: 0 },
  ...Array.from({ length: 6 }, (_, i) => ({ x: Math.sin(i * Math.PI / 3 + .52) * PEEK.ring, z: Math.cos(i * Math.PI / 3 + .52) * PEEK.ring }))];
export interface PopUp { box: number; at: number; until: number; golden: boolean; booped?: number }

export class PeekabooPresents extends JamboreeGame {
  override readonly id = 'peekaboo-presents' as const;
  readonly ups: PopUp[] = [];
  private roll = mulberry32(977);
  private nextPop = 0;
  private last = -1;

  protected override reset(input: GameInput): void {
    this.ups.length = 0;
    this.roll = mulberry32(977 + this.plays * 131);
    this.nextPop = input.time + 1; this.last = -1;
  }
  protected override clear(): void { this.ups.length = 0; }

  private boop(up: PopUp, time: number): void {
    const box = PEEK_BOXES[up.box]!;
    up.booped = time;
    this.score += up.golden ? PEEK.golden : 1;
    this.cue('boop', box.x, box.z, this.score);
  }

  override act(input: GameInput): boolean {
    if (this.status !== 'playing') return false;
    let best: PopUp | undefined, nearest: number = PEEK.front;
    for (const up of this.ups) {
      if (up.booped !== undefined) continue;
      const box = PEEK_BOXES[up.box]!, dx = box.x - input.x, dz = box.z - input.z, distance = Math.hypot(dx, dz);
      if (distance < nearest && (distance < .6 || (dx * input.fx + dz * input.fz) / distance > .2)) { nearest = distance; best = up; }
    }
    if (!best) return false;
    this.boop(best, input.time);
    return true;
  }

  protected override play(input: GameInput): void {
    const time = input.time, elapsed = time - this.startedAt;
    for (let i = this.ups.length - 1; i >= 0; i--) {
      const up = this.ups[i]!, box = PEEK_BOXES[up.box]!;
      if (up.booped !== undefined) { if (time - up.booped > .45) this.ups.splice(i, 1); continue; }
      if (time >= up.until) { this.cue('duck', box.x, box.z); this.ups.splice(i, 1); continue; }
      if (time - up.at > .18 && Math.hypot(box.x - input.x, box.z - input.z) < PEEK.reach) this.boop(up, time);
    }
    if (elapsed >= PEEK.seconds) { this.ups.length = 0; this.finish(time); return; }
    const waiting = this.ups.filter(up => up.booped === undefined).length;
    if (time < this.nextPop || waiting >= (elapsed > 14 ? 2 : 1)) return;
    const free = PEEK_BOXES.map((_, index) => index).filter(index => !this.ups.some(up => up.box === index));
    // Never pop up under the goat's nose, or in the box that was just emptied.
    const fair = free.filter(index => index !== this.last &&
      Math.hypot(PEEK_BOXES[index]!.x - input.x, PEEK_BOXES[index]!.z - input.z) > 1.9);
    const pool = fair.length ? fair : free;
    if (!pool.length) return;
    const box = pool[Math.floor(this.roll() * pool.length)]!, spot = PEEK_BOXES[box]!;
    const stay = PEEK.up + (PEEK.upLate - PEEK.up) * clamp(elapsed / PEEK.seconds, 0, 1);
    const golden = elapsed > 5 && this.roll() < .14;
    this.ups.push({ box, at: time, until: time + stay, golden });
    this.last = box; this.nextPop = time + PEEK.gap + this.roll() * .45;
    this.cue('pop', spot.x, spot.z, golden ? 1 : 0);
  }

  override hud(input: GameInput): GameHud {
    const tally = plural(this.score, 'boop', 'boops');
    if (this.status === 'done') return { task: `${tally}!`, detail: 'Those cheeky cookies!' };
    if (this.status !== 'playing') return { task: 'Baa to play Peekaboo Presents!', detail: 'Boop the cookies when they pop up.' };
    const left = Math.max(0, Math.ceil(PEEK.seconds - (input.time - this.startedAt)));
    return { task: 'Boop the pop-up cookies!', detail: `${tally} · ${left} s to go` };
  }
}

/* ───────────────────────── Jingle Jump ───────────────────────── */

export const JUMP = {
  /** The sweeping cane's reach, and the hub the goat cannot hide beside. */
  arm: 4.2, inner: 1.2,
  hearts: 3, max: 20,
  /** Radians a second on the first hop, and how much each cleared hop adds. */
  speed: 1.35, gain: .05,
  wait: 1.8, leave: 5,
} as const;

export class JingleJump extends JamboreeGame {
  override readonly id = 'jingle-jump' as const;
  /** The cane's bearing from the hub: 0 points along local +Z, turning towards +X. */
  angle = 0;
  direction = 1;
  bonks = 0;
  pauseUntil = 0;
  private previous?: number;
  private awaySince?: number;
  private turnPending = false;

  protected override reset(input: GameInput): void {
    // Start on the far side of the ring, so the first sweep is easy to read.
    this.angle = Math.atan2(input.x, input.z) + Math.PI;
    this.direction = 1; this.bonks = 0; this.pauseUntil = input.time + JUMP.wait;
    this.previous = undefined; this.awaySince = undefined; this.turnPending = false;
  }
  protected override clear(): void { this.bonks = 0; this.previous = undefined; }
  get heartsLeft(): number { return Math.max(0, JUMP.hearts - this.bonks); }

  protected override play(input: GameInput, dt: number): void {
    const time = input.time, radius = Math.hypot(input.x, input.z);
    if (radius > JUMP.arm + 2.5) {
      this.awaySince ??= time;
      if (time - this.awaySince > JUMP.leave) { this.finish(time); return; }
    } else this.awaySince = undefined;
    if (time < this.pauseUntil) { this.previous = undefined; return; }
    this.angle = wrap(this.angle + this.direction * (JUMP.speed + JUMP.gain * this.score) * dt);
    const offset = wrap(this.angle - Math.atan2(input.x, input.z)), before = this.previous;
    this.previous = offset;
    // Change direction only while the cane is across the ring, never under the goat's hooves.
    if (this.turnPending && Math.abs(offset) > 2.4) {
      this.turnPending = false; this.direction = -this.direction; this.previous = undefined;
      this.cue('turn', 0, 0, this.direction);
      return;
    }
    if (before === undefined || radius < JUMP.inner || radius > JUMP.arm + .35) return;
    if (Math.sign(before) === Math.sign(offset) || Math.abs(before) > 1 || Math.abs(offset) > 1) return;
    if (!input.grounded) {
      this.score++;
      this.cue('hop', input.x, input.z, this.score);
      if (this.score >= JUMP.max) this.finish(time);
      else if (this.score % 6 === 0) this.turnPending = true;
    } else {
      this.bonks++;
      this.cue('bonk', input.x, input.z, this.bonks);
      // The cane waits a beat after a bump, so there is always time to get set again.
      this.pauseUntil = time + .9;
      if (this.bonks >= JUMP.hearts) this.finish(time);
    }
  }

  override hud(input: GameInput): GameHud {
    const tally = plural(this.score, 'hop', 'hops');
    if (this.status === 'done') return { task: `${tally}!`, detail: this.score >= JUMP.max ? 'A perfect jingle!' : 'What a bouncy goat!' };
    if (this.status !== 'playing') return { task: 'Baa to play Jingle Jump!', detail: 'Hop over the spinning candy cane.' };
    const radius = Math.hypot(input.x, input.z), hearts = plural(this.heartsLeft, 'bump', 'bumps') + ' left';
    const task = radius < JUMP.inner || radius > JUMP.arm + .35 ? 'Step onto the snow ring!'
      : input.time < this.pauseUntil && !this.score && !this.bonks ? 'Get ready to hop…' : 'Jump over the candy cane!';
    return { task, detail: `${tally} · ${hearts}` };
  }
}

/* ───────────────────────── The Great Cracker ───────────────────────── */

export const CRACKER = {
  bops: 6, sweets: 30, scramble: 14,
  /** How close the goat must stand to bop it, and to gobble a fallen sweet. */
  near: 3, reach: 1.2,
  inner: 1.5, outer: 4.3,
  /** A half-bopped cracker forgets its bops after this long alone. */
  patience: 25,
} as const;
export interface CrackerSweet { x: number; z: number; landAt: number; style: number; taken?: number }

export class GreatCracker extends JamboreeGame {
  override readonly id = 'great-cracker' as const;
  bops = 0;
  lastBop = -Infinity;
  /** When it went bang; -Infinity while it is still in one piece. */
  burstAt = -Infinity;
  readonly sweets: CrackerSweet[] = [];

  protected override reset(): void { this.bops = 0; this.burstAt = -Infinity; this.sweets.length = 0; }
  protected override clear(): void { this.bops = 0; this.burstAt = -Infinity; this.sweets.length = 0; }
  get burst(): boolean { return this.burstAt > -Infinity; }

  /** The first bop starts the round: there is no booth to visit first. */
  override begin(input: GameInput): boolean { return this.act(input); }
  override act(input: GameInput): boolean {
    if (this.status === 'done' || this.burst || Math.hypot(input.x, input.z) > CRACKER.near) return false;
    if (this.status === 'idle') this.open(input);
    this.bops++; this.lastBop = input.time;
    this.cue('bop', 0, 0, this.bops);
    if (this.bops < CRACKER.bops) return true;
    this.burstAt = input.time;
    const roll = mulberry32(4421 + this.plays * 97);
    for (let i = 0; i < CRACKER.sweets; i++) {
      const angle = roll() * Math.PI * 2, radius = CRACKER.inner + (CRACKER.outer - CRACKER.inner) * Math.sqrt(roll());
      this.sweets.push({ x: Math.sin(angle) * radius, z: Math.cos(angle) * radius, landAt: input.time + .45 + roll() * .5,
        style: Math.floor(roll() * 6) });
    }
    this.cue('burst', 0, 0);
    return true;
  }

  protected override play(input: GameInput): void {
    const time = input.time;
    if (!this.burst) {
      if (time - this.lastBop > CRACKER.patience) this.abandon();
      return;
    }
    let left = 0;
    for (const sweet of this.sweets) {
      if (sweet.taken !== undefined) continue;
      if (time >= sweet.landAt && Math.hypot(sweet.x - input.x, sweet.z - input.z) < CRACKER.reach) {
        sweet.taken = time; this.score++;
        this.cue('gobble', sweet.x, sweet.z, this.score);
      } else left++;
    }
    if (!left || time >= this.burstAt + CRACKER.scramble) this.finish(time);
  }

  override hud(input: GameInput): GameHud {
    const tally = plural(this.score, 'sweet', 'sweets');
    if (this.status === 'done') return { task: `You gobbled ${tally}!`, detail: 'A new cracker is on its way.' };
    if (this.burst) {
      const left = Math.max(0, Math.ceil(this.burstAt + CRACKER.scramble - input.time));
      return { task: 'BANG! Gobble the sweets!', detail: `${tally} · ${left} s to go` };
    }
    return { task: 'Bop the giant cracker!', detail: this.bops ? `${this.bops} of ${CRACKER.bops} bops` : 'Headbutt it, or give it a baa.' };
  }
}

/* ───────────────────────── Sky Doodle ───────────────────────── */

export const DOODLE = { reach: 1.25, size: 4.8, away: 14, leave: 8 } as const;
export interface DoodlePicture { name: string; dots: ReadonlyArray<readonly [number, number]> }
/** Outlines in unit squares (x right, y up), walked in order and closed back at the first dot. */
export const DOODLES: readonly DoodlePicture[] = [
  { name: 'a Christmas star', dots: Array.from({ length: 10 }, (_, i): readonly [number, number] => {
    const angle = Math.PI / 2 - i * Math.PI / 5, radius = i % 2 ? .45 : 1;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }) },
  { name: 'a Christmas tree', dots: [[0, 1], [.38, .42], [.2, .42], [.62, -.1], [.36, -.1], [.82, -.62], [.16, -.62], [.16, -1],
    [-.16, -1], [-.16, -.62], [-.82, -.62], [-.36, -.1], [-.62, -.1], [-.2, .42], [-.38, .42]] },
  { name: 'a big heart', dots: [[0, .55], [.3, .9], [.7, .85], [.95, .5], [.92, .05], [.5, -.5], [0, -1],
    [-.5, -.5], [-.92, .05], [-.95, .5], [-.7, .85], [-.3, .9]] },
  { name: 'a jingle bell', dots: [[0, 1], [.18, .8], [.5, .55], [.62, .1], [.7, -.4], [.95, -.7], [.3, -.72], [0, -1],
    [-.3, -.72], [-.95, -.7], [-.7, -.4], [-.62, .1], [-.5, .55], [-.18, .8]] },
];
/** A picture's dots in local metres, closed back onto its first dot. */
export function doodlePath(picture: number): Array<{ x: number; z: number }> {
  const dots = DOODLES[((picture % DOODLES.length) + DOODLES.length) % DOODLES.length]!.dots;
  const path = dots.map(([x, y]) => ({ x: x * DOODLE.size, z: y * DOODLE.size }));
  path.push({ ...path[0]! });
  return path;
}

export class SkyDoodle extends JamboreeGame {
  override readonly id = 'sky-doodle' as const;
  picture = 0;
  /** The dot to walk to next. */
  next = 0;
  path: Array<{ x: number; z: number }> = doodlePath(0);
  /** Seconds a three-star doodle may take, from the first dot to the last. */
  par = 0;
  seconds = 0;
  private traceStart = 0;
  private awaySince?: number;

  protected override reset(): void {
    this.picture = (this.plays - 1) % DOODLES.length;
    this.path = doodlePath(this.picture);
    let length = 0;
    for (let i = 1; i < this.path.length; i++) length += Math.hypot(this.path[i]!.x - this.path[i - 1]!.x, this.path[i]!.z - this.path[i - 1]!.z);
    this.par = Math.ceil(length / 3 + 5);
    this.next = 0; this.seconds = 0; this.awaySince = undefined;
  }
  protected override clear(): void { this.next = 0; }
  get name(): string { return DOODLES[this.picture]!.name; }

  protected override play(input: GameInput): void {
    const time = input.time;
    if (Math.hypot(input.x, input.z) > DOODLE.away) {
      this.awaySince ??= time;
      if (time - this.awaySince > DOODLE.leave) { this.abandon(); return; }
    } else this.awaySince = undefined;
    const dot = this.path[this.next];
    if (!dot || Math.hypot(dot.x - input.x, dot.z - input.z) > DOODLE.reach) return;
    if (this.next === 0) this.traceStart = time;
    this.cue('dot', dot.x, dot.z, this.next);
    this.next++;
    if (this.next < this.path.length) return;
    this.seconds = time - this.traceStart;
    this.score = this.seconds <= this.par ? 3 : this.seconds <= this.par * 1.7 ? 2 : 1;
    this.cue('doodle', 0, 0, this.picture);
    this.finish(time);
  }

  override hud(): GameHud {
    if (this.status === 'done') return { task: `You drew ${this.name}!`, detail: `${plural(this.score, 'star', 'stars')} · ${Math.round(this.seconds)} seconds` };
    if (this.status !== 'playing') return { task: 'Baa to start a Sky Doodle!', detail: 'Join the dots in the snow.' };
    const total = this.path.length;
    return { task: this.next ? 'Walk to the next glowing dot!' : 'Walk to the glowing dot!',
      detail: `${this.next} of ${total} dots · ${this.name}` };
  }
}

export function createJamboreeGames(): Record<JamboreeGameId, JamboreeGame> {
  return { 'cookie-bowl': new CookieBowl(), 'peekaboo-presents': new PeekabooPresents(), 'jingle-jump': new JingleJump(),
    'great-cracker': new GreatCracker(), 'sky-doodle': new SkyDoodle() };
}
