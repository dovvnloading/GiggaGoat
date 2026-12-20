import { describe, expect, it } from 'vitest';
import { findSafeSpot, safeSpotCandidates, type SafeSpotSearch } from './safe-spot';

const SEARCH: SafeSpotSearch = { near: 3, far: 30, spacing: 2 };
const flat = (x: number, z: number) => ({ x, y: 0, z });

describe('finding a safe spot for a stuck goat', () => {
  it('tries the nearest ring first and never closer than the trap', () => {
    const from = { x: 10, z: -4 };
    let last = 0;
    for (const point of safeSpotCandidates(from, SEARCH)) {
      const distance = Math.hypot(point.x - from.x, point.z - from.z);
      expect(distance).toBeGreaterThanOrEqual(SEARCH.near - 1e-9);
      expect(distance).toBeLessThanOrEqual(SEARCH.far + 1e-9);
      expect(distance).toBeGreaterThanOrEqual(last - 1e-9);
      last = distance;
    }
    expect(last).toBeGreaterThan(SEARCH.far - SEARCH.spacing);
  });

  it('lands straight ahead when the way ahead is clear', () => {
    const east = findSafeSpot({ x: 0, z: 0 }, { ...SEARCH, facing: Math.PI / 2 }, flat)!;
    expect(east.x).toBeCloseTo(3);
    expect(east.z).toBeCloseTo(0);
    const north = findSafeSpot({ x: 0, z: 0 }, SEARCH, flat)!;
    expect(north.x).toBeCloseTo(0);
    expect(north.z).toBeCloseTo(3);
  });

  it('covers each ring without leaving a gap wider than the spacing', () => {
    const rings = new Map<number, number[]>();
    for (const point of safeSpotCandidates({ x: 0, z: 0 }, SEARCH)) {
      const radius = Math.round(Math.hypot(point.x, point.z) * 1000) / 1000;
      rings.set(radius, [...rings.get(radius) ?? [], Math.atan2(point.x, point.z)]);
    }
    expect(rings.size).toBe(14);
    for (const [radius, angles] of rings) {
      angles.sort((a, b) => a - b);
      expect(new Set(angles.map(a => a.toFixed(6))).size).toBe(angles.length);
      for (let i = 0; i < angles.length; i++) {
        const gap = (i ? angles[i]! - angles[i - 1]! : angles[0]! + 2 * Math.PI - angles[angles.length - 1]!);
        expect(gap * radius).toBeLessThanOrEqual(Math.max(SEARCH.spacing, 2 * Math.PI * radius / 8) + 1e-6);
      }
    }
  });

  it('walks outwards past blocked ground to the nearest clear spot', () => {
    // A walled yard 12 m across: nothing inside it is clear.
    const spot = findSafeSpot({ x: 0, z: 0 }, SEARCH, (x, z) => Math.hypot(x, z) < 12 ? undefined : { x, y: 2, z })!;
    expect(Math.hypot(spot.x, spot.z)).toBeGreaterThanOrEqual(12);
    expect(Math.hypot(spot.x, spot.z)).toBeLessThan(12 + SEARCH.spacing);
    expect(spot.y).toBe(2);
  });

  it('gives up quietly when nowhere is clear, a check fails or the numbers are bad', () => {
    expect(findSafeSpot({ x: 0, z: 0 }, SEARCH, () => undefined)).toBeUndefined();
    expect(findSafeSpot({ x: 0, z: 0 }, SEARCH, () => { throw new Error('no world here'); })).toBeUndefined();
    expect(findSafeSpot({ x: 0, z: 0 }, SEARCH, (x, z) => ({ x, y: Number.NaN, z }))).toBeUndefined();
    expect(findSafeSpot({ x: Number.NaN, z: 0 }, SEARCH, flat)).toBeUndefined();
    expect(findSafeSpot({ x: 0, z: 0 }, { near: 3, far: 30, spacing: 0 }, flat)).toBeUndefined();
    expect([...safeSpotCandidates({ x: 0, z: 0 }, { near: 1, far: 1e9, spacing: .01 })].length).toBeLessThanOrEqual(4000);
  });
});
