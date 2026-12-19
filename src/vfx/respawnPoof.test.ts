import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { seededRandom } from './dustMath';
import {
  RESPAWN_POOF_SECONDS, RESPAWN_SMOKE_COUNT, RESPAWN_SPARKLE_COUNT,
  makeRespawnPoofBurst, sampleRespawnFlash, sampleRespawnSmoke, sampleRespawnSparkle, sampleRespawnStreak,
} from './respawnPoofMath';
import { RespawnPoof, createRespawnPoof } from './RespawnPoof';

const AT = { x: 4, y: 2, z: -3 };

describe('respawn poof logic (no renderer, DOM or physics)', () => {
  it('is seeded and repeatable, and refuses bad input', () => {
    const a = makeRespawnPoofBurst(AT, .6, 'vanish', seededRandom(9));
    const b = makeRespawnPoofBurst(AT, .6, 'vanish', seededRandom(9));
    expect(a).toEqual(b);
    expect(a.smoke).toHaveLength(RESPAWN_SMOKE_COUNT);
    expect(a.sparkles).toHaveLength(RESPAWN_SPARKLE_COUNT);
    expect(() => makeRespawnPoofBurst({ x: NaN, y: 0, z: 0 }, 1, 'vanish', seededRandom(1))).toThrow(RangeError);
    expect(() => makeRespawnPoofBurst(AT, 0, 'arrive', seededRandom(1))).toThrow(RangeError);
  });

  it('swells smoke out from the goat, lifts it and fades it away', () => {
    const burst = makeRespawnPoofBurst(AT, 1, 'vanish', seededRandom(3));
    for (let i = 0; i < RESPAWN_SMOKE_COUNT; i++) {
      const lobe = burst.smoke[i]!;
      expect(sampleRespawnSmoke(burst, i, lobe.delay - .001)).toBeNull();
      const early = sampleRespawnSmoke(burst, i, lobe.delay + lobe.lifetime * .1)!;
      const late = sampleRespawnSmoke(burst, i, lobe.delay + lobe.lifetime * .9)!;
      expect(late.diameter).toBeGreaterThan(early.diameter);
      expect(late.position.y).toBeGreaterThan(early.position.y);
      expect(early.position.y).toBeGreaterThan(AT.y);
      expect(Math.hypot(late.position.x - AT.x, late.position.z - AT.z))
        .toBeGreaterThan(Math.hypot(early.position.x - AT.x, early.position.z - AT.z));
      expect(early.opacity).toBeGreaterThan(.6);
      expect(late.opacity).toBeLessThan(.15);
      expect(sampleRespawnSmoke(burst, i, lobe.delay + lobe.lifetime)).toBeNull();
    }
    expect(sampleRespawnSmoke(burst, RESPAWN_SMOKE_COUNT, .2)).toBeNull();
  });

  it('scales every length with the goat', () => {
    const small = makeRespawnPoofBurst(AT, 1, 'vanish', seededRandom(5));
    const big = makeRespawnPoofBurst(AT, 3, 'vanish', seededRandom(5));
    const a = sampleRespawnSmoke(small, 7, .4)!, b = sampleRespawnSmoke(big, 7, .4)!;
    expect(b.diameter).toBeCloseTo(a.diameter * 3);
    expect(b.position.x - AT.x).toBeCloseTo((a.position.x - AT.x) * 3);
    expect(b.position.y - AT.y).toBeCloseTo((a.position.y - AT.y) * 3);
    expect(sampleRespawnStreak(big, .2)!.height).toBeCloseTo(sampleRespawnStreak(small, .2)!.height * 3);
    expect(sampleRespawnFlash(big, .1)!.diameter).toBeCloseTo(sampleRespawnFlash(small, .1)!.diameter * 3);
  });

  it('zips the streak up on a vanish and down onto the spot on an arrival', () => {
    const vanish = makeRespawnPoofBurst(AT, 1, 'vanish', seededRandom(2));
    const up = [.08, .16, .24, .32].map(age => sampleRespawnStreak(vanish, age)!);
    for (let i = 1; i < up.length; i++) expect(up[i]!.position.y).toBeGreaterThan(up[i - 1]!.position.y);
    expect(up[0]!.position.y - up[0]!.height / 2).toBeLessThan(AT.y + .2);
    expect(sampleRespawnStreak(vanish, .36)).toBeNull();

    const arrive = makeRespawnPoofBurst(AT, 1, 'arrive', seededRandom(2));
    const down = [.02, .08, .14, .2].map(age => sampleRespawnStreak(arrive, age)!);
    for (let i = 1; i < down.length; i++) expect(down[i]!.position.y).toBeLessThan(down[i - 1]!.position.y);
    expect(down[3]!.position.y - down[3]!.height / 2).toBeLessThan(AT.y + 2);
    for (const frame of [...up, ...down]) {
      expect(frame.position.x).toBe(AT.x);
      expect(frame.position.z).toBe(AT.z);
      expect(frame.height).toBeGreaterThan(frame.width);
    }
    // An arrival's smoke and flash wait for the streak to land.
    expect(sampleRespawnSmoke(arrive, 0, .1)).toBeNull();
    expect(sampleRespawnFlash(arrive, .1)).toBeNull();
    expect(sampleRespawnFlash(arrive, .2)).not.toBeNull();
    expect(sampleRespawnFlash(vanish, 0)!.opacity).toBeGreaterThan(.5);
  });

  it('throws sparkles out and up, and finishes inside its stated length', () => {
    for (const kind of ['vanish', 'arrive'] as const) {
      const burst = makeRespawnPoofBurst(AT, 1, kind, seededRandom(8));
      const start = kind === 'arrive' ? .16 : 0;
      for (let i = 0; i < RESPAWN_SPARKLE_COUNT; i++) {
        const sparkle = burst.sparkles[i]!;
        const mid = sampleRespawnSparkle(burst, i, start + sparkle.delay + sparkle.lifetime * .5)!;
        expect(Math.hypot(mid.position.x - AT.x, mid.position.z - AT.z)).toBeGreaterThan(.8);
        expect(mid.position.y).toBeGreaterThan(AT.y + .7);
        expect(mid.opacity).toBeGreaterThan(0);
        expect(mid.opacity).toBeLessThanOrEqual(1);
        expect(sampleRespawnSparkle(burst, i, RESPAWN_POOF_SECONDS)).toBeNull();
      }
      for (let i = 0; i < RESPAWN_SMOKE_COUNT; i++) expect(sampleRespawnSmoke(burst, i, RESPAWN_POOF_SECONDS)).toBeNull();
      expect(sampleRespawnStreak(burst, RESPAWN_POOF_SECONDS)).toBeNull();
      expect(sampleRespawnFlash(burst, RESPAWN_POOF_SECONDS)).toBeNull();
    }
  });
});

describe('respawn poof Three.js lifecycle', () => {
  it('plays a poof from its pool and hides every sprite when it ends', () => {
    const scene = new THREE.Scene();
    const poof = createRespawnPoof({ capacity: 2, seed: 4 });
    scene.add(poof.group);
    try {
      const sprites = poof.group.children as THREE.Sprite[];
      expect(sprites).toHaveLength(2 * (RESPAWN_SMOKE_COUNT + RESPAWN_SPARKLE_COUNT + 2));
      expect(sprites.every(sprite => !sprite.visible)).toBe(true);
      poof.emit(AT, .6, 'vanish');
      expect(poof.activeCount).toBe(1);
      poof.update(.1);
      const showing = sprites.filter(sprite => sprite.visible);
      expect(showing.length).toBeGreaterThan(RESPAWN_SMOKE_COUNT);
      expect(showing.some(sprite => sprite.name.startsWith('respawn streak'))).toBe(true);
      expect(showing.every(sprite => sprite.material.opacity > 0 && sprite.scale.x > 0)).toBe(true);
      for (let i = 0; i < 80; i++) poof.update(1 / 60);
      expect(poof.activeCount).toBe(0);
      expect(sprites.every(sprite => !sprite.visible)).toBe(true);
    } finally { poof.dispose(); }
    expect(poof.group.parent).toBeNull();
  });

  it('recycles the oldest poof when the pool is full, and guards its inputs', () => {
    const poof = new RespawnPoof({ capacity: 2, seed: 1 });
    poof.emit(AT, 1, 'vanish');
    poof.emit({ x: 9, y: 0, z: 9 }, 1, 'arrive');
    poof.emit({ x: -9, y: 0, z: 0 }, 1);
    expect(poof.activeCount).toBe(2);
    poof.update(.3);
    const smoke = (poof.group.children as THREE.Sprite[]).filter(sprite => sprite.visible && sprite.name.startsWith('respawn smoke 0.'));
    expect(smoke.length).toBeGreaterThan(0);
    expect(smoke.every(sprite => sprite.position.x < -5)).toBe(true);
    expect(() => poof.update(-1)).toThrow(RangeError);
    expect(() => poof.update(Number.NaN)).toThrow(RangeError);
    poof.clear();
    expect(poof.activeCount).toBe(0);
    poof.dispose();
    poof.dispose();
    expect(() => poof.emit(AT)).toThrow('disposed');
    expect(() => new RespawnPoof({ capacity: 0 })).toThrow(RangeError);
  });
});
