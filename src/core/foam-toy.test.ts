import { describe, expect, it } from 'vitest';
import { Game } from './Game';
import { CHAIN_TARGETS } from './FreeRoamPlaygrounds';
import { FOAM_MAX_BLOBS } from './FoamCannon';
import { FOREMAN_LINES } from './ForemanReward';
import { TOYS, readToyUnlocks } from './Toybox';

describe('the port foreman and the Rhino-Burp Foam-zooka', () => {
  it('keeps only known gift toys from a save', () => {
    expect(readToyUnlocks()).toEqual([]);
    expect(readToyUnlocks(['foam', 'gas', 'jetpack', 7])).toEqual(['foam']);
  });

  it('hands the toy over once every little rhino is free and saves it', async () => {
    const game = await Game.create();
    try {
      const at = game.foreman.position!;
      const feet = () => game.goat.torso.translation();
      expect(game.toys.owns('foam')).toBe(false);
      // A locked toy is never reached by swapping.
      for (let i = 0; i < TOYS.length + 2; i++) {
        game.step({ cycleToy: 1 });
        expect(game.toys.selected.id).not.toBe('foam');
      }
      // Standing beside the foreman without the record earns nothing.
      game.teleport({ x: at.x + 2.5, y: at.y, z: at.z }, 0);
      for (let i = 0; i < 40; i++) game.step();
      expect(game.toys.owns('foam')).toBe(false);
      expect(game.foreman.message(feet())).toBeUndefined();

      game.playgrounds.best.chain = CHAIN_TARGETS;
      game.step();
      expect(game.toys.owns('foam')).toBe(true);
      expect(game.toys.selected.id).toBe('foam');
      expect(game.foreman.message(feet())?.task).toBe(FOREMAN_LINES[0].task);
      for (let i = 0; i < 60 * 9; i++) game.step();
      expect(game.foreman.message(feet())?.task).toBe(FOREMAN_LINES[2].task);
      for (let i = 0; i < 60 * 5; i++) game.step();
      expect(game.foreman.message(feet())).toBeUndefined();
      expect(game.foreman.pending).toBe(false);
      expect(game.exportProgress().toyUnlocks).toEqual(['foam']);
    } finally { game.dispose(); }
  }, 30_000);

  it('builds bouncy foam blobs, caps them, and leaves no bodies behind', async () => {
    const game = await Game.create();
    try {
      game.toys.unlock('foam');
      const site = game.playgrounds.sites.find(s => s.id === 'chain')!;
      const yaw = Math.atan2(site.direction.x, -site.direction.z);
      const foam = game.toys.foam;
      expect(game.toys.selected.id).toBe('foam');
      game.teleport(site.position, -yaw);
      for (let i = 0; i < 60; i++) game.step({ cameraYaw: yaw });
      // Breakage debris elsewhere on the island comes and goes on its own clock, so it is not counted.
      // The Rhino Rescue crates share this yard and are packed away when the goat walks off.
      const lasting = () => game.bodyCount - game.breakables.debrisCount - game.rescue.crates.size;
      const bodies = lasting();
      game.step({ cameraYaw: yaw, cameraPitch: .5, useToy: true });
      for (let i = 0; i < 150; i++) game.step({ cameraYaw: yaw, cameraPitch: .5 });
      expect(foam.blobs.length).toBeGreaterThan(2);
      expect(lasting()).toBe(bodies + foam.blobs.length);

      const ground = game.goat.torso.translation().y;
      let top = ground;
      for (let i = 0; i < 360; i++) {
        game.step({ cameraYaw: yaw, moveZ: 1 });
        top = Math.max(top, game.goat.torso.translation().y);
      }
      expect(top - ground).toBeGreaterThan(1.5);

      for (let burst = 0; burst < 4; burst++) {
        for (let i = 0; i < 220; i++) game.step({ cameraYaw: yaw });
        game.step({ cameraYaw: yaw, cameraPitch: .2 + .15 * burst, useToy: true });
      }
      for (let i = 0; i < 200; i++) game.step({ cameraYaw: yaw });
      expect(foam.blobs.length).toBeLessThanOrEqual(FOAM_MAX_BLOBS);
      for (let i = 0; i < 60 * 26; i++) game.step({ cameraYaw: yaw });
      expect(foam.blobs.length).toBe(0);
      expect(lasting()).toBe(bodies);
    } finally { game.dispose(); }
  }, 40_000);
});
