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
      expect(game.playgrounds.message(chain.position)?.task).toContain('Extra headbutt');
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
});
