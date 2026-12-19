import { describe, expect, it } from 'vitest';
import { CHAMPION_REWARD, CRITTERS, CRITTER_ORDER, CRITTER_REWARD, GAME_REWARD, GOLD_REWARD, JAMBOREE_GAMES, JamboreeLedger,
  SWEETS, SWEET_KINDS, SWEET_REWARD, SWEET_SET_REWARD, TRAIL_STEPS, jamboreeGame, readJamboreeSave } from './jamboree';

const ids = (kind: string): string[] => SWEETS.filter(sweet => sweet.kind === kind).map(sweet => sweet.id);
const paid = (changes: ReadonlyArray<{ reward: number }>): number => changes.reduce((sum, change) => sum + change.reward, 0);

describe('Jamboree sweets', () => {
  it('gives every sweet its own name and every candy a stocking to lead to', () => {
    expect(new Set(SWEETS.map(sweet => sweet.id)).size).toBe(SWEETS.length);
    const stockings = new Map(SWEETS.filter(sweet => sweet.kind === 'stocking').map(sweet => [sweet.id, sweet]));
    for (const stocking of stockings.values()) {
      const trail = SWEETS.filter(sweet => sweet.trail === stocking.id);
      expect(trail.map(sweet => sweet.step), stocking.id).toEqual(Array.from({ length: TRAIL_STEPS }, (_, i) => i + 1));
      for (const candy of trail) {
        expect(candy.kind, candy.id).toBe('candy');
        expect(candy.district, candy.id).toBe(stocking.district);
      }
    }
    for (const candy of SWEETS.filter(sweet => sweet.kind === 'candy')) expect(stockings.has(candy.trail!), candy.id).toBe(true);
  });

  it('hides every kind of sweet in every district it uses', () => {
    const districts = new Set(SWEETS.map(sweet => sweet.district));
    expect(districts.size).toBeGreaterThan(4);
    for (const district of districts) for (const kind of SWEET_KINDS) {
      expect(SWEETS.some(sweet => sweet.district === district && sweet.kind === kind), `${kind} in ${district}`).toBe(true);
    }
    for (const sweet of SWEETS) {
      expect(sweet.distance, sweet.id).toBeGreaterThan(0);
      expect(sweet.distance, sweet.id).toBeLessThanOrEqual(1);
      expect(Number.isInteger(sweet.style) && sweet.style >= 0, sweet.id).toBe(true);
    }
  });

  it('pays for a sweet once, and for a whole set once', () => {
    const ledger = new JamboreeLedger();
    const canes = ids('cane');
    const first = ledger.collectSweet(canes[0]!, canes);
    expect(first.map(change => change.kind)).toEqual(['sweet']);
    expect(paid(first)).toBe(SWEET_REWARD.cane);
    expect(ledger.collectSweet(canes[0]!, canes)).toEqual([]);
    expect(ledger.collectSweet('cane-nowhere-9', canes)).toEqual([]);
    let total = paid(first);
    for (const id of canes.slice(1)) total += paid(ledger.collectSweet(id, canes));
    expect(total).toBe(canes.length * SWEET_REWARD.cane + SWEET_SET_REWARD);
    expect(ledger.count('cane')).toBe(canes.length);
    expect(ledger.snapshot({ candy: 0, cane: canes.length, stocking: 0 }).sweets.find(entry => entry.kind === 'cane'))
      .toEqual({ kind: 'cane', found: canes.length, total: canes.length, complete: true });
  });

  it('finishes a set from the sweets this island has room for, and never from an empty list', () => {
    const ledger = new JamboreeLedger();
    const stockings = ids('stocking'), placed = stockings.slice(0, 3);
    expect(ledger.collectSweet(placed[0]!, []).map(change => change.kind)).toEqual(['sweet']);
    expect(ledger.collectSweet(placed[1]!, placed).map(change => change.kind)).toEqual(['sweet']);
    expect(ledger.collectSweet(placed[2]!, placed).map(change => change.kind)).toEqual(['sweet', 'set']);
    // A stocking found later cannot pay the bonus a second time.
    expect(ledger.collectSweet(stockings[3]!, [...placed, stockings[3]!]).map(change => change.kind)).toEqual(['sweet']);
    // The page never shows more found than there are.
    expect(ledger.snapshot({ candy: 0, cane: 0, stocking: 3 }).sweets.find(entry => entry.kind === 'stocking'))
      .toEqual({ kind: 'stocking', found: 4, total: 4, complete: true });
  });
});

describe('Cane Critters', () => {
  it('names six critters, each with its own cane, colours and home', () => {
    expect([...CRITTER_ORDER].sort()).toEqual(Object.keys(CRITTERS).sort());
    expect(new Set(CRITTER_ORDER).size).toBe(CRITTER_ORDER.length);
    const all = CRITTER_ORDER.map(id => CRITTERS[id]);
    for (const key of ['name', 'kind', 'cane', 'district', 'color', 'sparkle'] as const) {
      expect(new Set(all.map(critter => critter[key])).size, key).toBe(all.length);
    }
    for (const critter of all) expect(new Set(critter.stripes).size, critter.name).toBe(3);
    expect(new Set(all.map(critter => critter.stripes.join())).size).toBe(all.length);
  });

  it('adopts each critter once, in sprouting order, and lets one follow at a time', () => {
    const ledger = new JamboreeLedger();
    expect(ledger.nextCritter()).toBe(CRITTER_ORDER[0]);
    expect(ledger.equip(CRITTER_ORDER[0])).toBe(false);
    const change = ledger.adopt(CRITTER_ORDER[0]!);
    expect(change).toMatchObject({ kind: 'critter', reward: CRITTER_REWARD });
    expect(ledger.adopt(CRITTER_ORDER[0]!)).toBeNull();
    expect(ledger.equipped).toBe(CRITTER_ORDER[0]);
    expect(ledger.nextCritter()).toBe(CRITTER_ORDER[1]);
    ledger.adopt(CRITTER_ORDER[1]!);
    expect(ledger.equipped).toBe(CRITTER_ORDER[1]);
    expect(ledger.equip(CRITTER_ORDER[1])).toBe(false);
    expect(ledger.equip(CRITTER_ORDER[0])).toBe(true);
    expect(ledger.snapshot().critters.filter(critter => critter.equipped).map(critter => critter.id)).toEqual([CRITTER_ORDER[0]]);
    expect(ledger.equip()).toBe(true);
    expect(ledger.equipped).toBeUndefined();
    expect(ledger.snapshot().equipped).toBeUndefined();
    for (const id of CRITTER_ORDER) ledger.adopt(id);
    expect(ledger.nextCritter()).toBeUndefined();
    expect(ledger.snapshot().critters.every(critter => critter.owned)).toBe(true);
  });
});

describe('Jamboree game card', () => {
  it('lists five games whose gold star is harder than the stamp', () => {
    expect(JAMBOREE_GAMES).toHaveLength(5);
    expect(new Set(JAMBOREE_GAMES.map(game => game.id)).size).toBe(5);
    for (const game of JAMBOREE_GAMES) {
      expect(jamboreeGame(game.id), game.id).toBe(game);
      expect(game.goal, game.id).toBeGreaterThan(0);
      expect(game.gold, game.id).toBeGreaterThan(game.goal);
      expect(game.radius, game.id).toBeGreaterThan(3);
      for (const text of [game.title, game.verb, game.blurb, game.how, ...game.unit]) expect(text.trim().length, game.id).toBeGreaterThan(0);
    }
  });

  it('never fails a round: a low score is kept and the stamp waits', () => {
    const ledger = new JamboreeLedger(), game = JAMBOREE_GAMES[0]!;
    const low = ledger.finish(game.id, game.goal - 1);
    expect(low).toHaveLength(1);
    expect(low[0]).toMatchObject({ kind: 'game', reward: 0, heading: 'Nice round!' });
    expect(ledger.record(game.id)).toEqual({ best: game.goal - 1, plays: 1, won: false, golden: false });
    expect(ledger.stamps).toBe(0);
    expect(ledger.finish(game.id, Number.NaN)).toEqual([]);
    expect(ledger.record(game.id)!.plays).toBe(1);
  });

  it('pays for the stamp, the gold star and the full card exactly once each', () => {
    const ledger = new JamboreeLedger();
    let coins = 0;
    for (const game of JAMBOREE_GAMES) {
      const stamp = ledger.finish(game.id, game.goal);
      coins += paid(stamp);
      expect(stamp[0], game.id).toMatchObject({ kind: 'game', reward: GAME_REWARD });
      expect(paid(ledger.finish(game.id, game.goal)), game.id).toBe(0);
    }
    expect(ledger.champion).toBe(true);
    expect(coins).toBe(JAMBOREE_GAMES.length * GAME_REWARD + CHAMPION_REWARD);
    for (const game of JAMBOREE_GAMES) {
      const gold = ledger.finish(game.id, game.gold + 2.9);
      expect(gold.map(change => change.kind), game.id).toEqual(['gold']);
      expect(paid(gold), game.id).toBe(GOLD_REWARD);
      // A worse round afterwards keeps the best score and the star.
      expect(paid(ledger.finish(game.id, 0)), game.id).toBe(0);
      expect(ledger.record(game.id), game.id).toEqual({ best: game.gold + 2, plays: 4, won: true, golden: true });
    }
    expect(ledger.snapshot()).toMatchObject({ stamps: 5, champion: true });
  });

  it('awards the stamp and the gold star together for a brilliant first round', () => {
    const ledger = new JamboreeLedger(), game = JAMBOREE_GAMES[2]!;
    const changes = ledger.finish(game.id, game.gold);
    expect(changes.map(change => change.kind)).toEqual(['game', 'gold']);
    expect(paid(changes)).toBe(GAME_REWARD + GOLD_REWARD);
  });
});

describe('Jamboree save', () => {
  it('round-trips everything the ledger knows', () => {
    const ledger = new JamboreeLedger();
    ledger.open();
    const candies = ids('candy');
    for (const id of candies.slice(0, 5)) ledger.collectSweet(id, candies);
    ledger.adopt('gumdrop'); ledger.adopt('plum'); ledger.equip('gumdrop');
    ledger.finish('cookie-bowl', 10); ledger.finish('sky-doodle', 0);
    const saved = JSON.parse(JSON.stringify(ledger)) as unknown;
    const again = new JamboreeLedger(saved);
    expect(again.toJSON()).toEqual(ledger.toJSON());
    expect(again.snapshot()).toEqual(ledger.snapshot());
    expect(again.opened).toBe(true);
    expect(again.open()).toBeNull();
    expect(again.collectSweet(candies[0]!, candies)).toEqual([]);
  });

  it('opens once and counts every change for the autosave', () => {
    const ledger = new JamboreeLedger();
    expect(ledger.revision).toBe(0);
    expect(ledger.open()).toMatchObject({ kind: 'opening', reward: 0 });
    expect(ledger.open()).toBeNull();
    ledger.collectSweet(ids('cane')[0]!, []); ledger.adopt('toffee'); ledger.equip(); ledger.finish('jingle-jump', 3);
    expect(ledger.revision).toBe(5);
  });

  it('reads an old, broken or hostile save as a clean one', () => {
    for (const raw of [undefined, null, 7, 'jamboree', [], { v: 2, sweets: ids('candy'), critters: ['plum'], opened: true }]) {
      expect(readJamboreeSave(raw), JSON.stringify(raw)).toEqual({ v: 1, sweets: [], sets: [], critters: [], games: {}, champion: false, opened: false });
    }
    const cane = ids('cane')[0]!;
    const clean = readJamboreeSave({ sweets: [cane, cane, 'made-up', 4, null], sets: ['cane', 'gold', 3], critters: ['comet', 'dragon', 'plum', 'plum'],
      equipped: 'flurry', champion: true, opened: 'yes',
      games: { 'cookie-bowl': { best: 7.9, plays: -4, won: false, golden: true }, 'sky-doodle': { best: -1 }, 'jingle-jump': 'lots',
        'great-cracker': { best: Number.POSITIVE_INFINITY }, bogus: { best: 99 } } });
    expect(clean).toEqual({ v: 1, sweets: [cane], sets: ['cane'], critters: ['plum', 'comet'],
      games: { 'cookie-bowl': { best: 7, plays: 1, won: true, golden: false } }, champion: false, opened: false });
    // A champion needs all five stamps behind the claim.
    const games = Object.fromEntries(JAMBOREE_GAMES.map(game => [game.id, { best: game.goal, plays: 2 }]));
    expect(readJamboreeSave({ champion: true, games }).champion).toBe(true);
    expect(readJamboreeSave({ equipped: 'plum', critters: ['plum'] }).equipped).toBe('plum');
  });
});
