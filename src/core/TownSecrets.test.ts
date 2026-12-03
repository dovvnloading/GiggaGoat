import { afterAll, beforeAll, expect, it } from 'vitest';
import { Game } from './Game';
import { playTownSecret } from './town-playthrough.test-support';
import { TOWN_SECRETS } from './TownSites';
import { TownSecrets, type TownInput } from './TownSecrets';
import { makeLocalStreets } from '../world/roads';
import { segmentProjection } from '../world/terrain';
import { townWorld } from './TownSites';
let game: Game;
beforeAll(async () => {
  game = await Game.create({ seed: 'billy-isle' });
}, 60000);
afterAll(() => game?.dispose());
it('places every rumour at a separate, reachable town site', () => {
  expect(game.town.sites.map(s => s.entry[0])).toEqual(TOWN_SECRETS.map(e => e[0]));
  for (const s of game.town.sites) {
    expect(game.town.locate(s.at.x, s.at.y, s.at.z)).toBe(s);
    const road = makeLocalStreets(game.island).find(r => r.from === s.district)!;
    for (const x of [-2.35, 0, 2.35])
      for (const z of [-0.9, 1.55]) {
        const point = townWorld(s, x, z);
        const distance = Math.min(
          ...road.points.slice(1).map((p, i) => segmentProjection(point, road.points[i]!, p).distance),
        );
        expect(distance, s.entry[0]).toBeGreaterThan(road.width / 2 + 0.45 * s.scale);
      }
  }
});
it.each(TOWN_SECRETS.map(e => [e[0]] as const))(
  'discovers %s using movement and the normal goat controls',
  id => {
    const site = game.town.sites.find(s => s.entry[0] === id)!;
    const before = game.rules.wallet.coins;
    playTownSecret(game, site);
    expect(
      game.town.found.has(id),
      JSON.stringify({
        site: game.town.site?.entry[0],
        state: game.town.play,
        feet: game.goat.torso.translation(),
        at: site.at,
        yaw: site.yaw,
      }),
    ).toBe(true);
    expect(game.rules.wallet.coins).toBeGreaterThanOrEqual(before + 15);
  },
  45000,
);
it('saves the book, filters unknown entries, and pays each secret once', async () => {
  const saved = game.exportProgress();
  expect(saved.townSecrets).toHaveLength(20);
  const restored = new TownSecrets(
    game.town.sites,
    [...saved.townSecrets!, 'bogus', 'pumpkin'],
    () => {},
    () => {},
  );
  expect(restored.snapshot()).toEqual(saved.townSecrets);
  const reload = await Game.create({ progress: saved });
  try {
    expect(reload.town.snapshot()).toEqual(saved.townSecrets);
    expect(reload.town.site).toBeUndefined();
  } finally {
    reload.dispose();
  }
  const before = game.rules.wallet.coins;
  playTownSecret(game, game.town.sites.find(s => s.entry[0] === 'magnet')!);
  expect(game.rules.wallet.coins).toBe(before);
}, 60000);

it('drops a rushed egg, retracts a missed magnet, and cancels a half-finished crossing on departure', () => {
  const town = new TownSecrets(
    game.town.sites,
    undefined,
    () => {
      throw Error('unexpected payout');
    },
    () => {},
  );
  const neutral: TownInput = {
    x: 0,
    y: 0,
    z: 0,
    speed: 0,
    lookX: 0,
    lookZ: -1,
    grounded: true,
    sprint: false,
    jump: false,
    ram: false,
    baa: false,
    lick: false,
  };
  const act = (id: 'egg' | 'magnet' | 'ducks', patch: Partial<TownInput>) =>
    town.tick(town.sites.find(s => s.entry[0] === id)!, { ...neutral, ...patch }, 1 / 60);
  act('egg', { x: -2, lick: true });
  act('egg', { jump: true });
  expect(town.play.phase).toBe('missed');
  act('magnet', { z: 0.7, lick: true });
  act('magnet', { z: 0.7 });
  expect(town.play.phase).toBe('missed');
  act('ducks', { x: -2, baa: true });
  expect(town.play.phase).toBe('playing');
  town.tick(undefined, neutral, 1 / 60);
  expect(town.site).toBeUndefined();
  expect(town.play.phase).toBe('idle');
  expect(town.snapshot()).toEqual([]);
});
