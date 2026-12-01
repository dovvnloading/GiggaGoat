import { describe, expect, it } from 'vitest';
import { fitTrailJunctions } from './trail-junctions';

const quad = (x: number, z: number, w: number, d: number, y: number) => ({
  positions: [x, y, z, x + w, y, z, x, y, z + d, x + w, y, z + d],
  indices: [0, 2, 1, 1, 2, 3],
  supportIndices: [0, 2, 1, 1, 2, 3],
});

function area(positions: number[], indices: number[]) {
  let total = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]! * 3,
      b = indices[i + 1]! * 3,
      c = indices[i + 2]! * 3;
    const twice =
      (positions[b]! - positions[a]!) * (positions[c + 2]! - positions[a + 2]!) -
      (positions[c]! - positions[a]!) * (positions[b + 2]! - positions[a + 2]!);
    expect(twice).toBeLessThan(0);
    total -= twice / 2;
  }
  return total;
}

describe('at-grade road junctions', () => {
  it.each([2 / 3, 1, 1.5])('cuts both halves of a crossing and matches its grade at scale %s', (scale) => {
    const gravel = quad(-6 * scale, -scale, 12 * scale, 2 * scale, 4);
    const asphalt = quad(-2 * scale, -4 * scale, 4 * scale, 8 * scale, 4 + 0.4 * scale);
    const cuts = fitTrailJunctions(gravel, asphalt, [], scale);
    expect(gravel.indices).toEqual(gravel.supportIndices);
    expect(area(gravel.positions, gravel.indices)).toBeCloseTo(16 * scale * scale, 6);
    expect(cuts.across).toHaveLength(gravel.positions.length / 3);
    for (const i of new Set(gravel.indices)) {
      if (Math.abs(Math.abs(gravel.positions[i * 3]!) - 2 * scale) < 1e-6)
        expect(gravel.positions[i * 3 + 1]).toBeCloseTo(4 + 0.4 * scale, 6);
    }
  });

  it('keeps the walkable deck and the route beneath a grade-separated crossing', () => {
    const deck = quad(-6, -1, 12, 2, 12);
    const before = structuredClone(deck);
    fitTrailJunctions(deck, quad(-2, -4, 4, 8, 4), [], 1);
    expect(deck).toEqual(before);
  });
});
