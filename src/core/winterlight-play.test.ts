import { beforeAll, describe, expect, it } from 'vitest';
import { BEAM_MIRRORS, CAROL_ROUNDS, HERD, lightsSolution, ORACLE_RIDDLES, WONDER_IDS, WonderLedger } from '../gameplay/winterlight-wonders';
import { PhysicsWorld } from '../physics';
import { generateIsland } from '../world/island';
import { terrainFaceHeight } from '../world/terrain';
import { placeWinterlightSites } from '../world/winterlight-layout';
import { wonderLocalToWorld } from '../world/wonder-layout';
import type { Vec2, Vec3 } from '../world/types';
import {
  BELL_PADS, LIGHT_PADS, ORACLE_PILLARS, ORACLE_SPOT, PEN_CENTRE, WinterlightWonders,
  type BellsGame, type CatchGame, type ChaseGame, type DockGame, type HerdGame, type LightsGame,
  type MazeGame, type MirrorsGame, type RiddleGame, type SlalomGame, type WonderGame, type WonderInput,
} from './WinterlightWonders';

// Real terrain and activity controllers, scripted positions. No game boot, storage or renderer.
describe('Winterlight activities and their gift handoff', () => {
  let host: WinterlightWonders;
  beforeAll(() => {
    const island = generateIsland(), layout = placeWinterlightSites(island);
    host = new WinterlightWonders(island, undefined, () => layout, [], (x,z) => terrainFaceHeight(island,x,z));
    host.active = true;
    expect(host.games.map(g => g.id)).toEqual(WONDER_IDS);
  });

  function feet(game: WonderGame, point: Vec2): Vec3 {
    const p = wonderLocalToWorld(game.site, point.x, point.z);
    return { ...p, y: host.ground(p.x,p.z) };
  }
  function at(game: WonderGame, point: Vec2, time: number): WonderInput {
    return { feet: feet(game,point), grounded: true, size: 1, time, wish: { x:0,z:0 } };
  }
  function waiting(game: WonderGame) {
    expect(game.status, game.id).toBe('won');
    expect(host.ledger.waiting.filter(id => id === game.id)).toEqual([game.id]);
    host.dismissOffer(game.id);
  }

  it('rings the maze bells once, defers an early offer and cannot reopen it through the floor', () => {
    const maze = host.game<MazeGame>('holly-maze')!;
    for (const bell of maze.maze.bells) maze.tick(at(maze,maze.centre(bell),2));
    maze.tick(at(maze,maze.centre(maze.maze.heart),3));
    const p = feet(maze,maze.giftSpot);
    expect(host.interact({...p,y:p.y+8},true,1,3.1,true)).toBe(false);
    expect(host.interact(p,true,1,3.2,true)).toBe(true);
    expect(host.interact(p,true,1,3.3,true)).toBe(true);
    expect(host.takeOffer(3.4)).toBe(maze.id);
    expect(host.takeOffer(10)).toBeUndefined();
    waiting(maze);
    const saved = new WonderLedger(host.ledger.toJSON());
    expect(saved.choose(maze.id,'gingerbread-cookie')).toBeDefined();
    expect(saved.choose(maze.id,'snowflake-halo')).toBeUndefined();
    expect(new WonderLedger(saved.toJSON()).owns('snowflake-halo')).toBe(false);
  });
  it('plays every verse, with a jump onto a pad ringing only on landing', () => {
    const game = host.game<BellsGame>('carol-bells')!;
    let time = 0;
    expect(game.bleat(at(game,game.startSpot,time))).toBe(true);
    for (const verse of CAROL_ROUNDS) {
      game.tick(at(game,game.startSpot,time+=2));
      game.tick(at(game,game.startSpot,time+=10));
      expect(game.carol.phase).toBe('listen');
      for (const bell of verse.notes) {
        const input = at(game,BELL_PADS[bell]!,time+=.5);
        const before = game.carol.matched;
        game.tick({...input,grounded:false});
        expect(game.carol.matched).toBe(before);
        game.tick(input);
      }
    }
    waiting(game);
  });
  it('lets the cookies leap off the tray before a catch, then accepts each once', () => {
    const game = host.game<ChaseGame>('gingerbread-runaways')!;
    const start = at(game,game.startSpot,0);
    game.bleat(start); game.tick(start,1/60);
    expect(game.caught).toBe(0);
    for (const [i,runner] of game.runners.entries()) game.tick({...start,feet:{...runner},time:1+i},1/60);
    waiting(game);
  });
  it('blocks the visible rails, leaves the entrance open and removes collisions when switched off', async () => {
    const game = host.game<HerdGame>('reindeer-roundup')!;
    const physics = await PhysicsWorld.create();
    try {
      host.syncColliders(physics, true);
      const count = physics.raw.colliders.len();
      function blocked(angle: number) {
        const point = feet(game, { x: PEN_CENTRE.x + HERD.pen * Math.sin(angle), z: PEN_CENTRE.z + HERD.pen * Math.cos(angle) });
        point.y += .5 * game.site.scale;
        let hit = false;
        physics.raw.forEachCollider(c => { if (c.isEnabled() && c.containsPoint(point)) hit = true; });
        return hit;
      }
      for (let i = 0; i <= 36; i++) {
        const angle = HERD.gateHalfAngle + i / 36 * (2 * Math.PI - 2 * HERD.gateHalfAngle);
        expect(blocked(angle), 'pen post ' + i).toBe(true);
      }
      for (const angle of [-.4, 0, .4]) expect(blocked(angle)).toBe(false);
      host.active = false;
      host.syncColliders(physics, true);
      physics.raw.forEachCollider(c => expect(c.isEnabled()).toBe(false));
      host.active = true;
      host.syncColliders(physics, true);
      expect(physics.raw.colliders.len()).toBe(count);
      expect(blocked(Math.PI)).toBe(true);
      host.dispose(physics);
      expect(physics.raw.colliders.len()).toBe(0);
    } finally {
      host.active = true;
      physics.dispose();
    }
  });
  it('only awards the pen once all the deer settle', () => {
    const game = host.game<HerdGame>('reindeer-roundup')!;
    for (const [i,deer] of game.deer.entries()) {
      expect(game.solved).toBe(false);
      Object.assign(deer,feet(game,PEN_CENTRE));
      game.tick(at(game,game.startSpot,i),0);
    }
    waiting(game);
  });
  it('resolves the sleigh drops from their real landing coordinates', () => {
    const game = host.game<CatchGame>('sleigh-drop')!;
    const start = at(game,game.startSpot,0);
    game.bleat(start);
    for (const p of game.parcels) game.tick({...start,feet:p.land,time:p.landAt-.1});
    waiting(game);
  });
  it('can push the three dock parcels to their targets in the rotated world frame', () => {
    const game = host.game<DockGame>('dock-shuffle')!, {yaw} = game.site;
    const pushes = [[0,1,0],[1,0,1],[1,0,1],[1,0,1],[0,1,0],[0,0,1],[0,0,1],[1,1,0],[1,1,0],
      [0,0,1],[1,1,0],[0,1,0],[0,1,0],[1,0,1],[1,-1,0],[2,1,0],[2,0,1],[2,1,0]] as const;
    for (const [i,[index,dx,dz]] of pushes.entries()) {
      const c = game.centre(game.parcels[index]!), dist = game.cell / 2 + .25;
      const input = at(game,{x:c.x-dist*dx,z:c.z-dist*dz},i);
      input.wish = { x:dx*Math.cos(yaw)+dz*Math.sin(yaw), z:dz*Math.cos(yaw)-dx*Math.sin(yaw) };
      game.tick(input,.1); game.tick({...input,time:i+.1},.1);
      expect(game.pushes).toBe(i+1);
    }
    waiting(game);
  });
  it('passes the mountain gates in order and accepts a crossing on the first live frame', () => {
    const game = host.game<SlalomGame>('bell-slalom')!, start = at(game,game.startSpot,0);
    game.bleat(start);
    for (const [i,g] of game.gates.entries()) {
      for (const side of [-1,1]) {
        const p = {x:g.position.x+side*Math.sin(g.yaw),z:g.position.z+side*Math.cos(g.yaw)};
        game.tick({...start,feet:{...p,y:g.position.y},time:game.goAt+i*1.4+side*.08});
      }
      expect(game.next).toBe(i+1);
    }
    waiting(game);
  });
  it('solves the lanterns by landing and never flips a pad in midair', () => {
    const game = host.game<LightsGame>('lantern-lights')!;
    for (const [i,pad] of lightsSolution(game.state).entries()) {
      const input = at(game,LIGHT_PADS[pad]!,i*.32);
      game.tick({...input,grounded:false});
      expect(game.presses).toBe(i);
      game.tick(input);
    }
    waiting(game);
  });
  it('clears the previous mistake before showing another riddle', () => {
    const game = host.game<RiddleGame>('frost-oracle')!;
    game.bleat(at(game,ORACLE_SPOT,0));
    const wrong = ORACLE_PILLARS[(ORACLE_RIDDLES[0]!.answer+1)%3]!;
    game.bleat(at(game,wrong,.2)); game.bleat(at(game,wrong,.4));
    expect(game.card(feet(game,wrong),.5)?.hint).toBeTruthy();
    for (const [i,q] of ORACLE_RIDDLES.entries()) {
      const input = at(game,ORACLE_PILLARS[q.answer]!,i+1);
      game.bleat(input);
      if (game.current) expect(game.card(input.feet,i+1.1)?.wrong).toBe(false);
    }
    waiting(game);
  });
  it('turns each ice mirror once and restores the solved path', () => {
    const game = host.game<MirrorsGame>('starlight-beam')!;
    for (const [i,m] of BEAM_MIRRORS.entries()) game.bleat(at(game,game.centre(m),i));
    waiting(game);
    game.reset(); game.tick();
    expect(game.trace.solved).toBe(true);
  });
});
