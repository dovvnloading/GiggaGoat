/**
 * Renderer-independent motion for the RESPAWN POOF: the goat zips out of one place in a
 * puff of lilac smoke and gold sparkles, and zips into another. Units are Three.js world
 * units, +Y is up and `origin` is the ground under the goat. All randomness is spent when
 * the burst is made; sampling is a pure function of age, so frame splits never change it.
 */
import type { Vec3Like } from './dustMath';

/** `vanish` plays where the goat left; `arrive` where it is set down. */
export type RespawnPoofKind = 'vanish' | 'arrive';

export const RESPAWN_SMOKE_COUNT = 14;
export const RESPAWN_SPARKLE_COUNT = 10;
/** Longest any part of one poof stays on screen, seconds. */
export const RESPAWN_POOF_SECONDS = 1.3;

export interface RespawnSmokeLobe {
  readonly angle: number;
  /** How far the lobe rolls outwards, in goat sizes. */
  readonly reach: number;
  readonly rise: number;
  readonly radius: number;
  readonly delay: number;
  readonly lifetime: number;
  readonly rotation: number;
  readonly spin: number;
  /** 0 is the deepest violet shade, 1 the palest highlight. */
  readonly tint: number;
}

export interface RespawnSparkle {
  readonly angle: number;
  readonly reach: number;
  readonly rise: number;
  readonly radius: number;
  readonly delay: number;
  readonly lifetime: number;
  readonly rotation: number;
  readonly spin: number;
  readonly twinkle: number;
}

export interface RespawnPoofBurst {
  readonly kind: RespawnPoofKind;
  readonly origin: Vec3Like;
  /** The goat's size: every length below scales with it. */
  readonly size: number;
  readonly smoke: readonly RespawnSmokeLobe[];
  readonly sparkles: readonly RespawnSparkle[];
}

export interface RespawnSpriteFrame {
  readonly position: Vec3Like;
  readonly diameter: number;
  readonly opacity: number;
  readonly rotation: number;
}

export interface RespawnStreakFrame {
  readonly position: Vec3Like;
  readonly width: number;
  readonly height: number;
  readonly opacity: number;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const easeOut = (t: number): number => 1 - (1 - t) ** 3;
const smoothstep = (a: number, b: number, value: number): number => {
  const t = clamp01((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** When each part of the poof starts, seconds after the cue. An arrival leads with the
 * streak coming down, so its smoke and flash wait for the streak to land. */
const TIMING = {
  vanish: { smoke: 0, flash: 0, streak: .05, streakSeconds: .3 },
  arrive: { smoke: .16, flash: .14, streak: 0, streakSeconds: .22 },
} as const;
const FLASH_SECONDS = .24;

export function makeRespawnPoofBurst(origin: Vec3Like, size: number, kind: RespawnPoofKind,
  random: () => number): RespawnPoofBurst {
  if (![origin.x, origin.y, origin.z].every(Number.isFinite)) throw new RangeError('Respawn poof origin must be finite');
  if (!Number.isFinite(size) || size <= 0) throw new RangeError('Respawn poof size must be positive');
  const range = (low: number, high: number): number => low + (high - low) * random();
  const smoke: RespawnSmokeLobe[] = [];
  for (let i = 0; i < RESPAWN_SMOKE_COUNT; i++) {
    // An inner knot of five fat lobes hides the goat; nine more roll outwards along the ground.
    const inner = i < 5;
    smoke.push({
      angle: (i + range(-.3, .3)) * 2 * Math.PI / (inner ? 5 : RESPAWN_SMOKE_COUNT - 5),
      reach: inner ? range(.15, .5) : range(.95, 1.75),
      rise: inner ? range(.75, 1.5) : range(.2, .75),
      radius: inner ? range(.8, 1.05) : range(.48, .78),
      delay: inner ? range(0, .04) : range(.02, .12),
      lifetime: inner ? range(.8, 1.02) : range(.62, .9),
      rotation: range(0, 2 * Math.PI),
      spin: range(-1.1, 1.1),
      tint: inner ? range(.55, 1) : range(0, .8),
    });
  }
  const sparkles: RespawnSparkle[] = [];
  for (let i = 0; i < RESPAWN_SPARKLE_COUNT; i++) {
    sparkles.push({
      angle: (i + range(-.35, .35)) * 2 * Math.PI / RESPAWN_SPARKLE_COUNT,
      reach: range(1.1, 2.1),
      rise: range(.5, 2.3),
      radius: range(.2, .38),
      delay: range(0, .1),
      lifetime: range(.5, .85),
      rotation: range(0, 2 * Math.PI),
      spin: range(-5, 5),
      twinkle: range(0, 2 * Math.PI),
    });
  }
  return { kind, origin: { x: origin.x, y: origin.y, z: origin.z }, size, smoke, sparkles };
}

/** One rolling smoke lobe: quick to swell, slow to thin, and gone by the end of its life. */
export function sampleRespawnSmoke(burst: RespawnPoofBurst, index: number, age: number): RespawnSpriteFrame | null {
  const lobe = burst.smoke[index];
  if (!lobe) return null;
  const local = age - TIMING[burst.kind].smoke - lobe.delay;
  if (local < 0 || local >= lobe.lifetime) return null;
  const t = local / lobe.lifetime, out = easeOut(t), s = burst.size;
  return {
    position: {
      x: burst.origin.x + Math.sin(lobe.angle) * lobe.reach * out * s,
      y: burst.origin.y + (.42 + lobe.rise * (.35 * out + .65 * t)) * s,
      z: burst.origin.z + Math.cos(lobe.angle) * lobe.reach * out * s,
    },
    diameter: 2 * lobe.radius * (.45 + .75 * easeOut(Math.min(1, t * 2.4)) + .25 * t) * s,
    opacity: .92 * smoothstep(0, .07, t) * (1 - smoothstep(.38, 1, t)),
    rotation: lobe.rotation + lobe.spin * local,
  };
}

/** One gold sparkle thrown out of the smoke, twinkling as it slows and droops. */
export function sampleRespawnSparkle(burst: RespawnPoofBurst, index: number, age: number): RespawnSpriteFrame | null {
  const sparkle = burst.sparkles[index];
  if (!sparkle) return null;
  const local = age - TIMING[burst.kind].smoke - sparkle.delay;
  if (local < 0 || local >= sparkle.lifetime) return null;
  const t = local / sparkle.lifetime, out = easeOut(t), s = burst.size;
  return {
    position: {
      x: burst.origin.x + Math.sin(sparkle.angle) * sparkle.reach * out * s,
      y: burst.origin.y + (.7 + sparkle.rise * out - .55 * t * t) * s,
      z: burst.origin.z + Math.cos(sparkle.angle) * sparkle.reach * out * s,
    },
    diameter: 2 * sparkle.radius * (.55 + .45 * Math.sin(Math.PI * Math.min(1, t * 1.6))) * s,
    opacity: smoothstep(0, .08, t) * (1 - smoothstep(.55, 1, t)) * (.72 + .28 * Math.sin(sparkle.twinkle + local * 34)),
    rotation: sparkle.rotation + sparkle.spin * local,
  };
}

/** The zip: a thin bright streak that leaps skywards on a vanish and drops in on an arrival. */
export function sampleRespawnStreak(burst: RespawnPoofBurst, age: number): RespawnStreakFrame | null {
  const timing = TIMING[burst.kind], local = age - timing.streak;
  if (local < 0 || local >= timing.streakSeconds) return null;
  const t = local / timing.streakSeconds, s = burst.size;
  // Height of the streak's foot and head above the ground, in goat sizes. Leaving, the foot
  // lifts off slowly and the streak stretches mid-flight; landing, it falls ever faster and
  // its tail shortens into the ground.
  const vanish = burst.kind === 'vanish';
  const foot = vanish ? 9 * t * t : 10 * (1 - t * t);
  const head = foot + (vanish ? 1.4 + 6.5 * Math.sin(Math.PI * t) : 1.2 + 7 * (1 - t));
  return {
    position: { x: burst.origin.x, y: burst.origin.y + (foot + head) / 2 * s, z: burst.origin.z },
    width: (burst.kind === 'vanish' ? .95 - .7 * t : .3 + .6 * t) * s,
    height: (head - foot) * s,
    opacity: smoothstep(0, .1, t) * (1 - smoothstep(.72, 1, t)),
  };
}

/** A soft gold pop at chest height, on the instant the goat goes or lands. */
export function sampleRespawnFlash(burst: RespawnPoofBurst, age: number): RespawnSpriteFrame | null {
  const local = age - TIMING[burst.kind].flash;
  if (local < 0 || local >= FLASH_SECONDS) return null;
  const t = local / FLASH_SECONDS, s = burst.size;
  return {
    position: { x: burst.origin.x, y: burst.origin.y + .85 * s, z: burst.origin.z },
    diameter: (1.4 + 3.2 * easeOut(t)) * s,
    opacity: .85 * (1 - smoothstep(.15, 1, t)),
    rotation: 0,
  };
}
