import { describe, expect, it } from 'vitest';
import { GameSimulation } from '../gameplay';
import { generateIsland } from '../world';
import { Game } from './Game';
import { DISTRICT_REWARD, IslandExploration, RELIC_REWARD, waypointBearing } from './IslandExploration';

describe('Billy Isle field guide', () => {
  it('closes each set once and restores only valid discoveries without replaying rewards', () => {
    const island = generateIsland({ seed: 'billy-isle', resolution: 97 });
    const { wallet } = new GameSimulation(1);
    const guide = new IslandExploration(island, wallet);
    const first = island.relics[0]!;
    guide.track({ kind: 'relic', id: first.id });
    guide.step({ ...first.position, y: first.position.y - 7 }, .6, undefined, 1);
    expect(guide.collected.size).toBe(0);
    expect(guide.destination?.position).toEqual(first.position);
    for (const relic of island.relics) {
      const count = guide.collected.size;
      guide.step(relic.position, .6, island.pois.find(p => p.id === relic.poiId), 2);
      guide.step(relic.position, .6, undefined, 3);
      expect(guide.collected.size, relic.id).toBe(count + 1);
    }
    expect(guide.collected.size).toBe(50);
    expect(guide.visited.size).toBe(8);
    expect(guide.waypoint).toBeNull();
    expect(guide.notice?.heading).toBe('Island collection complete');
    const payout = 50 * RELIC_REWARD + 8 * DISTRICT_REWARD;
    expect(wallet.coins).toBe(payout);

    const saved = guide.toJSON();
    saved.collected.push('unknown', first.id);
    saved.waypoint = { kind: 'relic', id: first.id };
    const loaded = new IslandExploration(island, wallet, saved);
    loaded.step(first.position, 3, undefined, 4);
    expect(loaded.collected.size).toBe(50);
    expect(loaded.nextRelic(first.poiId, first.position)).toBeNull();
    expect(loaded.waypoint).toBeNull();
    expect(wallet.coins).toBe(payout);
  });

  it('picks up on a real free-roam physics tick, suspends during jobs and rounds, and retains the save', async () => {
    const game = await Game.create({ resolution: 97 });
    try {
      const board = game.gigs.boards.find(b => b.poiId === 'hoofington')!;
      const relic = game.exploration.nextRelic('hoofington', board.position)!;
      const target = { kind: 'relic', id: relic.id } as const;
      game.exploration.track(target);
      game.teleport(board.position);
      game.gigs.accept(game.gigs.board(board.poiId)[0]!.id);
      game.teleport(relic.position);
      game.step();
      expect(game.exploration.collected.has(relic.id)).toBe(false);
      game.gigs.abandon();
      game.party.start('king-of-the-peak', 3, 'easy');
      game.teleport(relic.position);
      game.step();
      expect(game.exploration.collected.has(relic.id)).toBe(false);
      game.party.returnToFreeRoam();
      game.teleport(relic.position);
      game.step();
      expect(game.exploration.collected.has(relic.id)).toBe(true);
      expect(game.exploration.waypoint).toBeNull();
      game.exploration.track({ kind: 'district', id: 'old-lighthouse' });
      const before = game.rules.wallet.coins;
      const loaded = await Game.create({ resolution: 97, progress: JSON.parse(JSON.stringify(game.exportProgress())) });
      try {
        expect(loaded.exploration.waypoint).toEqual({ kind: 'district', id: 'old-lighthouse' });
        loaded.teleport(relic.position);
        loaded.step();
        expect(loaded.exploration.collected.has(relic.id)).toBe(true);
        expect(loaded.rules.wallet.coins).toBe(before);
        loaded.teleport(loaded.island.pois.find(p => p.id === 'old-lighthouse')!.center);
        loaded.step();
        expect(loaded.exploration.waypoint).toBeNull();
        expect(loaded.exploration.visited.has('old-lighthouse')).toBe(true);
      } finally { loaded.dispose(); }
    } finally { game.dispose(); }
  });

  it('gives camera-relative directions with a north-up bearing and separates height from distance', () => {
    const origin = { x: 0, y: 0, z: 0 };
    expect(waypointBearing(origin, { x: 10, y: 0, z: 0 }, Math.PI / 2)).toBe('↑ 10 m E');
    expect(waypointBearing(origin, { x: 0, y: -8, z: -20 }, Math.PI / 2)).toBe('← 20 m N · 8 m below');
    expect(waypointBearing(origin, { x: .5, y: 9, z: .5 }, 0)).toBe('9 m above');
  });
});
