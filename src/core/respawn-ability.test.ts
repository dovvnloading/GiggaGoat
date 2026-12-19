import { describe, expect, it } from 'vitest';
import { Game, type GameVfxCue, type MaterialAudioContact } from './Game';
import { RAPIER, type Vec3 } from '../physics';
import { heightAt } from '../world/island';
import { pavedRoadOverlap } from '../world/road-scenery';

const feet = (game: Game): Vec3 => {
  const p = game.goat.torso.translation();
  return { x: p.x, y: p.y - .92 * game.goat.size, z: p.z };
};
const flat = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const steps = (game: Game, frames: number): void => { for (let i = 0; i < frames; i++) game.step(); };

/** Solid things other than the ground and the goat itself within a metre of where it stands. */
function crowding(game: Game): number {
  const at = feet(game);
  let count = 0;
  game.physics.raw.intersectionsWithShape({ x: at.x, y: at.y + 1.3, z: at.z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(1), collider => {
    const body = collider.parent();
    if (!collider.isSensor() && !game.goat.ownsBody(body) &&
        !(body && game.physics.bodyData(body.handle)?.kind === 'terrain')) count++;
    return true;
  });
  return count;
}

/** The goat came down on open ground above the sea, off the road, and stays put there. */
function expectSafeLanding(game: Game): void {
  const landed = feet(game);
  expect(landed.y).toBeGreaterThan(game.water.seaLevel);
  expect(Math.abs(landed.y - heightAt(game.island, landed.x, landed.z))).toBeLessThan(1);
  expect(pavedRoadOverlap(game.island)(landed, .5)).toBe(false);
  steps(game, 150);
  const settled = feet(game);
  expect(flat(settled, landed)).toBeLessThan(.6);
  expect(Math.abs(settled.y - landed.y)).toBeLessThan(.5);
  expect(game.goat.locomotion.grounded).toBe(true);
  expect(game.goat.isRagdoll).toBe(false);
  expect(crowding(game)).toBe(0);
}

describe('the respawn ability', () => {
  it('zips the goat to clear ground nearby, facing the same way, with a poof and a zip', async () => {
    const game = await Game.create();
    try {
      steps(game, 60);
      const cues: GameVfxCue[] = [], sounds: MaterialAudioContact[] = [];
      game.onVfxCue(cue => { if (cue.type === 'respawn') cues.push(cue); });
      game.onMaterialAudio(contact => { if (contact.type === 'respawn') sounds.push(contact); });
      const before = feet(game), heading = game.goat.locomotion.heading, respawns = game.respawns;
      const scale = game.island.size / 600;

      game.step({ unstick: true });
      const landed = feet(game);
      expect(flat(landed, before)).toBeGreaterThan(2 * scale);
      expect(flat(landed, before)).toBeLessThan(61 * scale);
      expect(game.goat.locomotion.heading).toBe(heading);
      expect(game.unsticks).toBe(1);
      // A respawn counts as one, so a trail gig cannot be skipped with it.
      expect(game.respawns).toBe(respawns + 1);
      expect(cues).toHaveLength(1);
      const cue = cues[0] as Extract<GameVfxCue, { type: 'respawn' }>;
      expect(cue.size).toBe(game.goat.size);
      expect(flat(cue.from, before)).toBeLessThan(.01);
      expect(cue.from.y).toBeCloseTo(before.y, 1);
      expect(flat(cue.to, landed)).toBeLessThan(.3);
      expect(sounds).toHaveLength(1);
      expect(sounds[0]).toMatchObject({ type: 'respawn', position: cue.to, from: cue.from });

      // A held chord or a mashed key cannot chain respawns.
      game.step({ unstick: true });
      steps(game, 20);
      game.step({ unstick: true });
      expect(game.unsticks).toBe(1);
      expect(cues).toHaveLength(1);
      expectSafeLanding(game);

      game.step({ unstick: true });
      expect(game.unsticks).toBe(2);
      expect(cues).toHaveLength(2);
    } finally { game.dispose(); }
  }, 30_000);

  it('gets the goat out of a building, out from under the ground and out of the sea', async () => {
    const game = await Game.create();
    try {
      const island = game.island, spawn = island.spawns[0]!.position, scale = island.size / 600;
      // The widest solid piece of scenery: the goat is put in the very middle of it.
      let widest: Vec3 | undefined, width = 0;
      game.physics.raw.forEachCollider(collider => {
        const body = collider.parent(), half = collider.halfExtents();
        if (collider.isSensor() || !half || body?.isDynamic() || game.goat.ownsBody(body) ||
            (body && game.physics.bodyData(body.handle)?.kind === 'terrain')) return;
        if (Math.min(half.x, half.z) > width) { width = Math.min(half.x, half.z); widest = { ...collider.translation() }; }
      });
      expect(width).toBeGreaterThan(4);
      let shore = 0;
      while (shore < island.size / 2 && heightAt(island, shore, 0) > game.water.seaLevel - .5) shore += 2;
      const traps: Vec3[] = [
        widest!,
        { x: spawn.x + 30 * scale, y: heightAt(island, spawn.x + 30 * scale, spawn.z) - 6, z: spawn.z },
        { x: shore + 4, y: game.water.seaLevel, z: 0 },
      ];
      for (const trap of traps) {
        game.teleport(trap, 0);
        steps(game, 95);
        const stuck = feet(game);
        game.step({ unstick: true });
        expect(flat(feet(game), stuck)).toBeGreaterThan(2 * scale);
        expect(flat(feet(game), stuck)).toBeLessThan(61 * scale);
        expectSafeLanding(game);
      }
      expect(game.unsticks).toBe(traps.length);
    } finally { game.dispose(); }
  }, 40_000);

  it('goes back to the island spawn when nowhere nearby is clear', async () => {
    const game = await Game.create();
    try {
      const island = game.island, spawn = island.spawns[0]!;
      steps(game, 30);
      // Out in open water, further from any land than the search reaches.
      const corner = island.size * .47;
      game.teleport({ x: corner, y: game.water.seaLevel, z: corner }, 0);
      steps(game, 10);
      game.step({ unstick: true });
      expect(game.unsticks).toBe(1);
      expect(flat(feet(game), spawn.position)).toBeLessThan(1);
      expect(game.goat.locomotion.heading).toBeCloseTo(-spawn.heading);
      // The spawn is the island's own rescue spot, with its own furniture beside it.
      steps(game, 150);
      expect(flat(feet(game), spawn.position)).toBeLessThan(1.5);
      expect(game.goat.locomotion.grounded).toBe(true);
      expect(game.goat.isRagdoll).toBe(false);
    } finally { game.dispose(); }
  }, 30_000);
});
