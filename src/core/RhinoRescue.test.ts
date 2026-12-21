import { describe, expect, it } from 'vitest';
import { Game } from './Game';
import { CHAIN_TARGETS } from './FreeRoamPlaygrounds';

describe('Crane Yard Rhino Rescue', () => {
  it('sets the crates out on arrival, frees one rhino per busted crate and packs up when the goat leaves', async () => {
    const game = await Game.create();
    try {
      const rescue = game.rescue, site = game.playgrounds.sites.find(s => s.id === 'chain')!;
      expect(rescue.total).toBe(CHAIN_TARGETS);
      expect(rescue.crates.size).toBe(0);
      game.teleport(site.position, 0);
      for (let i = 0; i < 30; i++) game.step();
      expect(rescue.crates.size).toBe(CHAIN_TARGETS);
      expect(rescue.message(site.position)?.task).toContain('stuck in the crates');
      // A headbutt aimed away from the crates frees nothing.
      rescue.noteHeadbutt(undefined, { x: -site.direction.x, y: 0, z: -site.direction.z });
      rescue.tick(site.position);
      expect(rescue.freed).toBe(0);
      const bodies = game.bodyCount;
      for (const [n, handle] of [...rescue.crates.keys()].entries()) {
        expect(rescue.complete).toBe(false);
        rescue.noteHeadbutt(handle);
        // The crate stays in the world until the headbutt has been handled, then the tick busts it.
        expect(rescue.owns(handle)).toBe(true);
        expect(rescue.freed).toBe(n);
        rescue.tick(site.position);
        expect(rescue.freed).toBe(n + 1);
      }
      expect(game.bodyCount).toBe(bodies - CHAIN_TARGETS);
      expect(rescue.complete).toBe(true);
      expect(rescue.message(site.position)?.task).toContain('are free');
      expect(game.playgrounds.best.chain).toBe(CHAIN_TARGETS);
      expect(game.foreman.pending).toBe(true);
      expect(game.exportProgress().playgroundBests?.chain).toBe(CHAIN_TARGETS);
      // Leaving the yard packs the round away; the saved record stays.
      const far = game.playgrounds.sites.find(s => s.id === 'stunt')!.position;
      game.teleport(far, 0);
      for (let i = 0; i < 5; i++) game.step();
      expect(rescue.crates.size).toBe(0);
      expect(rescue.freed).toBe(0);
      expect(rescue.complete).toBe(false);
      expect(game.playgrounds.best.chain).toBe(CHAIN_TARGETS);
    } finally { game.dispose(); }
  }, 30_000);

  it('busts a crate the goat charges into, with no headbutt', async () => {
    const game = await Game.create();
    try {
      const rescue = game.rescue, site = game.playgrounds.sites.find(s => s.id === 'chain')!;
      game.teleport(site.position, 0);
      for (let i = 0; i < 30; i++) game.step();
      const slot = rescue.slots[0]!, yaw = Math.atan2(slot.x - site.position.x, -(slot.z - site.position.z));
      for (let i = 0; i < 240 && !rescue.freed; i++) game.step({ cameraYaw: yaw, moveZ: 1, sprint: true });
      expect(rescue.freed).toBeGreaterThan(0);
    } finally { game.dispose(); }
  }, 30_000);
});
