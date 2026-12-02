import ClipperLib from 'clipper-lib';
import { expect, it } from 'vitest';
import { generateIsland } from './island';
import { roadRibbonData } from './road-ribbons';

it('gives the production island one walking surface at every regional road and trail junction', () => {
  const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
  const clipper = new ClipperLib.Clipper();
  const precision = 100000;
  let surfaceArea = 0;
  for (const type of ['road', 'trail'] as const) {
    const { positions, supportIndices } = roadRibbonData(island, type);
    for (let i = 0; i < supportIndices.length; i += 3) {
      const triangle = supportIndices.slice(i, i + 3).map((vertex) => ({
        X: Math.round(precision * positions[3 * vertex]!),
        Y: Math.round(precision * positions[3 * vertex + 2]!),
      }));
      const signed = ClipperLib.Clipper.Area(triangle);
      if (!signed) continue;
      surfaceArea += Math.abs(signed);
      clipper.AddPath(signed > 0 ? triangle : triangle.reverse(), ClipperLib.PolyType.ptSubject, true);
    }
  }
  const union: ClipperLib.Paths = [];
  expect(
    clipper.Execute(
      ClipperLib.ClipType.ctUnion,
      union,
      ClipperLib.PolyFillType.pftNonZero,
      ClipperLib.PolyFillType.pftNonZero
    )
  ).toBe(true);
  const footprint = union.reduce((total, outline) => total + ClipperLib.Clipper.Area(outline), 0);
  expect((surfaceArea - footprint) / (precision * precision)).toBeCloseTo(0, 2);
});
