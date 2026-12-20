/** Where a stuck goat can be set down: the nearest clear standing spot around it.
 * Pure search order only. The caller decides what "clear" means at each point, so the same
 * search runs headless in tests and against the live physics world in play. */

export interface SafeSpotPoint { x: number; y: number; z: number }

export interface SafeSpotSearch {
  /** Closest ring tried, metres. Anything nearer is likely the same trap. */
  near: number;
  /** Farthest ring tried, metres. */
  far: number;
  /** Gap between rings, and between neighbouring tries on one ring, metres. */
  spacing: number;
  /** Direction tried first on every ring, radians: 0 faces +Z and grows towards +X. */
  facing?: number;
}

/** Ground to stand on at a point, or undefined when the goat would not be clear there. */
export type StandingRoom = (x: number, z: number) => SafeSpotPoint | undefined;

const MAX_TRIES = 4000;

/** Every point the search visits, nearest ring first. Each ring starts dead ahead and
 * fans out left and right, so the goat lands in front of where it was looking when it can. */
export function* safeSpotCandidates(from: { x: number; z: number }, search: SafeSpotSearch): Generator<{ x: number; z: number }> {
  const { near, far, spacing } = search, facing = search.facing ?? 0;
  if (![from.x, from.z, near, far, spacing, facing].every(Number.isFinite) || spacing <= 0 || near <= 0) return;
  let tries = 0;
  for (let radius = near; radius <= far + 1e-9; radius += spacing) {
    const count = Math.max(8, Math.ceil(2 * Math.PI * radius / spacing));
    for (let i = 0; i < count; i++) {
      if (++tries > MAX_TRIES) return;
      // 0, +1, -1, +2, -2 ... steps around the ring from the facing direction.
      const turn = (i % 2 ? (i + 1) / 2 : -i / 2) * 2 * Math.PI / count;
      yield { x: from.x + Math.sin(facing + turn) * radius, z: from.z + Math.cos(facing + turn) * radius };
    }
  }
}

/** The first clear spot in search order, or undefined when the whole neighbourhood is blocked.
 * Best effort: a check that throws counts as a blocked spot, never as a failed search. */
export function findSafeSpot(from: { x: number; z: number }, search: SafeSpotSearch, standingRoom: StandingRoom): SafeSpotPoint | undefined {
  for (const point of safeSpotCandidates(from, search)) {
    let spot: SafeSpotPoint | undefined;
    try { spot = standingRoom(point.x, point.z); } catch { spot = undefined; }
    if (spot && [spot.x, spot.y, spot.z].every(Number.isFinite)) return spot;
  }
  return undefined;
}
