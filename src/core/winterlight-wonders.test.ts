import { describe, expect, it } from 'vitest';
import { WONDERS } from '../gameplay/winterlight-wonders';
import { wonderLocalToWorld } from '../world/wonder-layout';
import { Game } from './Game';
import { RiddleGame } from './WinterlightWonders';

describe('Winterlight Wonders on Billy Isle', () => {
  it('places all ten wonders in their districts and runs them with the festival', async () => {
    const game = await Game.create();
    try {
      const { wonders } = game;
      const sites = wonders.layout.sites;
      expect(sites.map(site => site.id)).toEqual(WONDERS.map(wonder => wonder.id));
      for (const site of sites) {
        for (const value of [site.position.x, site.position.y, site.position.z, site.yaw, site.radius, site.arena]) {
          expect(Number.isFinite(value), site.id).toBe(true);
        }
        expect(game.island.pois.some(poi => poi.id === site.district), site.id).toBe(true);
      }
      for (let i = 0; i < sites.length; i++) for (let j = i + 1; j < sites.length; j++) {
        const a = sites[i]!, b = sites[j]!;
        expect(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z), a.id + ' / ' + b.id).toBeGreaterThan(Math.max(a.radius, b.radius));
      }
      game.winterlight.active = true;
      for (let i = 0; i < 30; i++) game.step();
      expect(wonders.active).toBe(true);
      expect(wonders.games).toHaveLength(10);
      game.winterlight.active = false;
      for (let i = 0; i < 5; i++) game.step();
      expect(wonders.active).toBe(false);
      expect(game.wonderPrompt).toBeUndefined();
    } finally { game.dispose(); }
  });

  it('offers a solved wonder once, keeps only the chosen gift, and remembers it after a reload', async () => {
    const game = await Game.create();
    try {
      const { wonders } = game;
      const maze = wonders.game('holly-maze')!;
      const position = { x: maze.site.position.x, y: maze.site.position.y, z: maze.site.position.z };
      wonders.solved(maze, 10, position);
      // The celebration plays before the gift dialog opens.
      expect(wonders.takeOffer(11)).toBeUndefined();
      expect(wonders.takeOffer(12.5)).toBe('holly-maze');
      expect(wonders.takeOffer(13)).toBeUndefined();
      expect(wonders.ledger.waiting).toEqual(['holly-maze']);

      expect(game.keepWonderGift('holly-maze', 'snowflake-halo')).toBe(true);
      expect(game.keepWonderGift('holly-maze', 'gingerbread-cookie')).toBe(false);
      expect(wonders.ledger.owns('gingerbread-cookie')).toBe(false);
      expect(wonders.ledger.aura).toBe('snowflake-halo');
      // Solving it again is just for fun.
      wonders.solved(maze, 40, position);
      expect(wonders.takeOffer(60)).toBeUndefined();

      const saved = JSON.parse(JSON.stringify(game.exportProgress()));
      expect(saved.wonders).toMatchObject({ chosen: { 'holly-maze': 'snowflake-halo' }, waiting: [], aura: 'snowflake-halo' });
      const loaded = await Game.create({ progress: saved });
      try {
        expect(loaded.wonders.ledger.toJSON()).toEqual(wonders.ledger.toJSON());
        expect(loaded.keepWonderGift('holly-maze', 'gingerbread-cookie')).toBe(false);
      } finally { loaded.dispose(); }
    } finally { game.dispose(); }
  });

  it('shows the Frost Oracle riddle card only while a riddle is being asked nearby', async () => {
    const game = await Game.create();
    try {
      const { wonders } = game;
      wonders.active = true;
      const oracle = wonders.game<RiddleGame>('frost-oracle')!;
      expect(oracle).toBeInstanceOf(RiddleGame);
      const at = (x: number, z: number) => {
        const p = wonderLocalToWorld(oracle.site, x, z);
        return { x: p.x, y: oracle.site.position.y, z: p.z };
      };
      const wake = at(0, -2.3 + 1.6);
      expect(wonders.riddleCard(wake, 1, true)).toBeUndefined();
      expect(wonders.interact(wake, true, 1, 1, true)).toBe(true);
      const card = wonders.riddleCard(wake, 1.2, true)!;
      expect(card).toMatchObject({ index: 0, total: 3, wrong: false, standing: -1 });
      expect(card.options).toHaveLength(3);

      // Stand beside each pillar in turn: the card follows the goat.
      expect(wonders.riddleCard(at(-2.7, 1.9), 1.3, true)?.standing).toBe(0);
      expect(wonders.riddleCard(at(0, 2.6), 1.3, true)?.standing).toBe(1);
      expect(wonders.riddleCard(at(2.7, 1.9), 1.3, true)?.standing).toBe(2);
      expect(wonders.riddleCard(wake, 1.3, false)).toBeUndefined();
      expect(wonders.riddleCard(at(0, 80), 1.3, true)).toBeUndefined();
    } finally { game.dispose(); }
  });
});
