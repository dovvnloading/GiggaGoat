import { describe, expect, it } from 'vitest';
import { WINTERLIGHT_ITEMS, WINTERLIGHT_STATIONS } from '../gameplay/winterlight';
import { placeWinterlightSites, winterlightGround, type WinterlightStationSite } from '../world/winterlight-layout';
import { terrainFaceHeight } from '../world/terrain';
import { Game } from './Game';

const tick = (game: Game, frames = 10) => { for (let i = 0; i < frames; i++) game.step(); };
const beside = (game: Game, site: WinterlightStationSite) => {
  const x = site.position.x + site.radius + .7, z = site.position.z;
  return { x, y: terrainFaceHeight(game.island, x, z), z };
};

describe('Winterlight in the playable island', () => {
  it('places the complete campaign on safe production ground, clear of existing activities, with deterministic navigation', async () => {
    const game = await Game.create();
    try {
      const { island, winterlight } = game;
      const layout = winterlight.layout;
      expect(layout.items.map(item => item.id)).toEqual(WINTERLIGHT_ITEMS.map(item => item.id));
      expect(layout.stations.map(station => station.id)).toEqual(WINTERLIGHT_STATIONS.map(station => station.id));
      expect(new Set(layout.items.map(item => item.district)).size).toBe(8);
      const excluded = [...game.happenings.sites.map(site => site.position), ...game.town.sites.map(site => site.at),
        ...game.prizes.sites.map(site => site.at)];
      const travelAndPlaygrounds = [
        ...Object.values(game.travel.craft).flatMap(craft => [
          { id: craft.kind + '-home', position: craft.home }, { id: craft.kind + '-stop', position: craft.stop },
        ]),
        ...game.playgrounds.sites.flatMap(site => [
          { id: site.id, position: site.position }, ...site.targets.map((position, i) => ({ id: site.id + '-target-' + i, position })),
          ...site.gates.map((position, i) => ({ id: site.id + '-gate-' + i, position })),
        ]),
      ];
      excluded.push(...travelAndPlaygrounds.map(site => site.position));
      const all = [...layout.items.map(item => ({ ...item, radius: .85 })), ...layout.stations];
      const activityOverlaps: string[] = [];
      for (const site of all) {
        expect(winterlightGround(island, site.position, site.radius), site.id).toBeCloseTo(site.position.y, 5);
        for (const busy of excluded) {
          expect(Math.hypot(site.position.x - busy.x, site.position.z - busy.z), site.id).toBeGreaterThan(site.radius + 4.5);
        }
        for (const busy of travelAndPlaygrounds) {
          if (Math.abs(site.position.y - busy.position.y) > 8) continue;
          const distance = Math.hypot(site.position.x - busy.position.x, site.position.z - busy.position.z);
          if (distance <= site.radius + 2.5) activityOverlaps.push(`${site.id} / ${busy.id}: ${distance.toFixed(2)} m`);
        }
        for (const other of all) if (other.id !== site.id) {
          expect(Math.hypot(site.position.x - other.position.x, site.position.z - other.position.z), `${site.id} / ${other.id}`)
            .toBeGreaterThan(site.radius + other.radius + 1);
        }
      }
      expect(activityOverlaps).toEqual([]);
      expect(placeWinterlightSites(island, excluded)).toEqual(layout);
      winterlight.active = true;
      const last = layout.items.filter(item => item.kind === 'snowball').at(-1)!;
      expect(winterlight.destination(last.position)).toMatchObject({ id: last.id, distance: 0, kind: 'collectible' });
      winterlight.active = false;
      expect(winterlight.destination(last.position)).toBeUndefined();
    } finally { game.dispose(); }
  }, 90_000);

  it('collects through actual physics ticks, suspends during jobs, rounds and build mode, and restores without another payout', async () => {
    const game = await Game.create();
    try {
      const first = game.winterlight.layout.items.find(item => item.kind === 'snowball')!;
      const festivalRewards: number[] = [];
      game.rules.events.on('coins:changed', event => {
        if (event.reason === 'winterlight') festivalRewards.push(event.after - event.before);
      });
      game.teleport(first.position, 0);
      tick(game);
      expect(game.winterlight.event.hasCollected(first.id)).toBe(false);
      game.winterlight.active = true;
      game.buildMode = true;
      tick(game);
      expect(game.winterlightAvailable).toBe(false);
      expect(game.winterlight.event.hasCollected(first.id)).toBe(false);
      game.buildMode = false;

      const board = game.gigs.boards.find(candidate => candidate.poiId === 'hoofington')!;
      game.teleport(board.position, 0);
      game.gigs.accept(game.gigs.board(board.poiId)[0]!.id);
      expect(game.gigs.active?.status).toBe('running');
      game.teleport(first.position, 0);
      tick(game);
      expect(game.winterlightAvailable).toBe(false);
      expect(game.winterlight.event.hasCollected(first.id)).toBe(false);
      game.gigs.abandon();

      game.party.start('king-of-the-peak', 3, 'easy');
      game.teleport(first.position, 0);
      tick(game);
      expect(game.winterlightAvailable).toBe(false);
      expect(game.winterlight.event.hasCollected(first.id)).toBe(false);
      game.party.returnToFreeRoam();

      game.teleport({ ...first.position, y: first.position.y + 8 }, 0);
      tick(game);
      expect(game.winterlight.event.hasCollected(first.id)).toBe(false);
      game.teleport(first.position, 0);
      tick(game);
      expect(game.winterlightAvailable).toBe(true);
      expect(game.winterlight.event.hasCollected(first.id)).toBe(true);
      expect(festivalRewards).toEqual([3]);
      expect(game.winterlight.message(first.position, game.physics.time)?.detail.match(/Cud Coins/g)).toHaveLength(1);
      tick(game, 20);
      expect(festivalRewards).toEqual([3]);
      game.winterlight.event.track('presents');
      const saved = JSON.parse(JSON.stringify(game.exportProgress()));
      const coins = game.rules.wallet.coins;
      const loaded = await Game.create({ progress: saved });
      try {
        loaded.winterlight.active = true;
        loaded.teleport(first.position, 0);
        tick(loaded);
        expect(loaded.winterlight.event.hasCollected(first.id)).toBe(true);
        expect(loaded.winterlight.event.selectedQuest).toBe('presents');
        expect(loaded.rules.wallet.coins).toBe(coins);
      } finally { loaded.dispose(); }
    } finally { game.dispose(); }
  }, 90_000);

  it('builds all three snowman stages with real bleats, grows physical support and removes that support when the event is off', async () => {
    const game = await Game.create();
    try {
      game.winterlight.active = true;
      game.season = 'winter'; // Match the effective season applied by the production view.
      const { items, stations } = game.winterlight.layout;
      const snowman = stations.find(station => station.id === 'snowman')!;
      const snowballs = items.filter(item => item.kind === 'snowball');
      const rewards: number[] = [];
      game.rules.events.on('coins:changed', event => {
        if (event.reason === 'winterlight') rewards.push(event.after - event.before);
      });
      const crown = () => game.physics.raycast(
        { ...snowman.position, y: snowman.position.y + 11 }, { x: 0, y: -1, z: 0 }, 13,
        { predicate: collider => collider.parent()?.isFixed() ?? true })?.point.y ?? snowman.position.y;
      game.teleport(beside(game, snowman), 0);
      tick(game);
      expect(crown()).toBeCloseTo(snowman.position.y, 1);
      expect(game.atWinterlightStation).toBe(true);
      // Walking past a station must leave the main objective card available.
      expect(game.happeningMessage?.source).toBe('mission');
      // A ready snow-goat sculpture still prompts, unless a route is pinned.
      game.snowGoats.packed = 16;
      expect(game.happeningMessage?.task).toBe('Bleat on open snow to sculpt');
      game.exploration.track({ kind: 'district', id: 'old-lighthouse' });
      expect(game.happeningMessage).toBeUndefined();
      game.exploration.track(null);
      game.snowGoats.packed = 0;
      game.step({ bleat: true });
      expect(game.winterlight.event.snowmanStage).toBe(0);
      expect(rewards).toEqual([]);
      const stationReceipt = game.happeningMessage;
      expect(stationReceipt).toMatchObject({ source: 'winterlight', title: snowman.title });
      // A deliberate route keeps priority even while the bleat receipt is live.
      game.exploration.track({ kind: 'district', id: 'old-lighthouse' });
      expect(game.exploration.destination?.district.name).toBe('Old Lighthouse');
      expect(game.happeningMessage).toBeUndefined();
      game.exploration.track(null);
      expect(game.happeningMessage).toEqual(stationReceipt);
      tick(game, 60);
      for (let stage = 0; stage < 3; stage++) {
        for (const item of snowballs.slice(stage * 4, (stage + 1) * 4)) {
          game.teleport(item.position, 0);
          tick(game);
          expect(game.winterlight.event.hasCollected(item.id), item.id).toBe(true);
        }
        game.teleport(beside(game, snowman), 0);
        tick(game, 90);
        expect(game.atWinterlightStation).toBe(true);
        game.step({ bleat: true });
        tick(game);
        expect(game.winterlight.event.snowmanStage).toBe(stage + 1);
        expect(game.happeningMessage).toMatchObject({ source: 'winterlight' });
        expect(game.happeningMessage?.detail).toContain('Cud Coins');
        expect(crown() - snowman.position.y).toBeCloseTo([4.107, 6.3625, 8.15][stage]!, 1);
      }
      expect(rewards.filter(reward => reward !== 3)).toEqual([20, 30, 50]);
      expect(rewards.filter(reward => reward === 3)).toHaveLength(12);
      expect(game.winterlight.snapshot.quests[0]!.complete).toBe(true);
      tick(game, 180);
      game.step({ bleat: true });
      expect(rewards.filter(reward => reward !== 3)).toEqual([20, 30, 50]);
      const before = game.exportProgress().winterlight;
      game.winterlight.active = false;
      tick(game);
      expect(crown()).toBeCloseTo(snowman.position.y, 1);
      expect(game.exportProgress().winterlight).toEqual(before);
      game.winterlight.active = true;
      tick(game);
      expect(crown() - snowman.position.y).toBeCloseTo(8.15, 1);
    } finally { game.dispose(); }
  }, 90_000);
});
