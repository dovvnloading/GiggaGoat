import { describe, expect, it } from 'vitest';
import { Game } from './Game';
import { CHAIN_TARGETS, readPlaygroundBests } from './FreeRoamPlaygrounds';

describe('free-roam playgrounds',()=>{
  it('validates personal records without invalidating old saves',()=>{
    expect(readPlaygroundBests()).toEqual({});
    expect(readPlaygroundBests({chain:6,pogo:8.2,brew:3.5})).toEqual({chain:6,pogo:8.2,brew:3.5});
    expect(readPlaygroundBests({chain:7,pogo:NaN,brew:-2})).toEqual({});
  });

  it('places both activities on the standard island and resets only trial bodies',async()=>{
    const game=await Game.create();
    try {
      const chain=game.playgrounds.sites.find(s=>s.id==='chain');
      const stunt=game.playgrounds.sites.find(s=>s.id==='stunt');
      expect(chain).toBeDefined();expect(stunt?.gates).toHaveLength(3);
      if (!chain || !stunt) throw new Error('missing station');
      game.teleport(chain.position,0);
      expect(game.playgrounds.interact(chain.position)).toBe(true);
      expect(game.playgrounds.targets.size).toBe(CHAIN_TARGETS);
      const baseline=game.bodyCount;
      expect(game.playgrounds.interact(chain.position)).toBe(true);
      expect(game.playgrounds.targets.size).toBe(CHAIN_TARGETS);
      expect(game.bodyCount).toBe(baseline);
      expect(game.playgrounds.message(chain.position)?.task).toContain('Headbutt');
      const first=[...game.playgrounds.targets.keys()][0]!;
      game.playgrounds.noteHeadbutt(first);
      game.playgrounds.noteHeadbutt(first);
      // A second headbutt no longer voids the attempt: the row keeps falling.
      expect(game.playgrounds.message(chain.position)?.task).toContain('crates tipping');
      expect(game.playgrounds.best.chain).toBeUndefined();
      game.teleport(stunt.position,0);
      game.playgrounds.tick(stunt.position);
      expect(game.playgrounds.targets.size).toBe(0);
      expect(game.playgrounds.interact(stunt.position)).toBe(true);
      expect(game.playgrounds.message(stunt.position)?.task).toContain('Pogo Pickle');
      game.buildMode=true;
      game.playgrounds.tick(stunt.position);
      expect(game.playgrounds.activeId).toBeUndefined();
    } finally {game.dispose();}
  });

  it('completes the chain from a light tap after the goat walks into the row, then retries beside it', async()=>{
    const game = await Game.create();
    try {
      const site = game.playgrounds.sites.find(s => s.id === 'chain')!;
      const yaw = Math.atan2(site.direction.x, -site.direction.z);
      const tick = (input: Parameters<Game['step']>[0] = {}) => game.step({ cameraYaw: yaw, ...input });
      const message = () => game.playgrounds.message(game.goat.torso.translation())?.task;
      const gap = () => {
        const goat = game.goat.torso.translation(), crate = [...game.playgrounds.targets.values()][0]!.body.translation();
        return Math.hypot(goat.x-crate.x, goat.z-crate.z);
      };
      const tap = () => {
        for (let i = 0; i < 14; i++) tick({ chargeHeadbutt: true });
        tick();
        for (let i = 0; i < 120; i++) tick();
      };
      game.teleport(site.position, -yaw);
      for (let i = 0; i < 60; i++) tick();
      tick({ bleat: true });
      tick();
      // Shouldering the first crate used to void the attempt before any headbutt.
      for (let i = 0; i < 120; i++) tick({ moveZ: 1 });
      expect(message()).toContain('Headbutt');
      for (let i = 0; i < 200 && gap() < 2.4 * site.scale; i++) tick({ moveZ: -1 });
      for (let i = 0; i < 200 && gap() > 1.5 * site.scale; i++) tick({ moveZ: 1 });
      for (let i = 0; i < 30; i++) tick();
      tap();
      expect(message()).toContain('Chain complete');
      expect(game.playgrounds.best.chain).toBe(CHAIN_TARGETS);
      // A bleat beside the finished row restarts it; the row waits for the goat to step clear.
      tick({ bleat: true });
      tick();
      expect(game.playgrounds.activeId).toBe('chain');
      for (let i = 0; i < 90; i++) tick({ moveZ: -1 });
      for (let i = 0; i < 30; i++) tick();
      expect(game.playgrounds.targets.size).toBe(CHAIN_TARGETS);
      expect(message()).toContain('Headbutt');
      for (let i = 0; i < 300 && gap() > 1.5 * site.scale; i++) tick({ moveZ: 1 });
      for (let i = 0; i < 20; i++) tick();
      tap();
      expect(message()).toContain('Chain complete');
    } finally { game.dispose(); }
  }, 30_000);

  it('scores the first touchdown after crossing three gates and rejects a walk-in after an overshoot', async()=>{
    const game = await Game.create();
    try {
      const site = game.playgrounds.sites.find(s => s.id === 'stunt')!;
      const yaw = Math.atan2(site.direction.x, -site.direction.z);
      const tick = (input: Parameters<Game['step']>[0] = {}) => game.step({ cameraYaw: yaw, ...input });
      const walk = (ticks: number, direction: number) => {
        for (let i = 0; i < ticks; i++) tick({ moveZ: direction });
      };
      const message = () => game.playgrounds.message(game.goat.torso.translation())?.task;
      const fly = (thrustTicks: number) => {
        game.teleport(site.position, -yaw);
        for (let i = 0; i < 60; i++) tick();
        tick({ bleat: true });
        tick();
        for (let i = 0; i < 10 && game.toys.selected.id !== 'brew'; i++) tick({ cycleToy: 1 });
        expect(game.toys.selected.id).toBe('brew');
        for (let i = 0; i < thrustTicks; i++) tick({ useToy: i === 0, moveZ: 1, jump: true });
        for (let i = 0; i < 250; i++) tick();
        expect(game.playgrounds.gateIndex).toBe(3);
      };
      fly(45);
      expect(message()).toContain('Missed landing');
      walk(100, -1);
      expect(message()).toContain('Missed landing');
      expect(game.playgrounds.best.brew).toBeUndefined();
      for (let i = 0; i < 960; i++) tick();
      fly(27);
      expect(message()).toContain('New best');
      expect(game.playgrounds.best.brew).toBeGreaterThan(0);
    } finally { game.dispose(); }
  }, 30_000);
});
