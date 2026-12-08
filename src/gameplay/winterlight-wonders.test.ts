import { describe, expect, it } from 'vitest';
import {
  AURA_IDS, BEAM_START, CAROL_ROUNDS, CarolGame, DECOR_IDS, dockPush, dockPuzzle, dockSolve, dockSolved,
  fireworksShow, generateHollyMaze, LIGHTS_ALL, LIGHTS_START, lightsPress, lightsSolution, mazeDistances, mazeNeighbours,
  ORACLE_RIDDLES, TREAT_IDS, traceBeam, WONDER_IDS, WONDER_REWARDS, WonderLedger, WONDERS, wonderDefinition, wonderForReward,
  type WonderRewardId,
} from './winterlight-wonders';

describe('Winterlight Wonders content', () => {
  it('offers ten wonders, each with two different gifts, and twenty gifts in all', () => {
    expect(WONDERS).toHaveLength(10);
    expect(new Set(WONDERS.map(w => w.id)).size).toBe(10);
    const gifts = WONDERS.flatMap(w => w.rewards);
    expect(new Set(gifts).size).toBe(20);
    expect(Object.keys(WONDER_REWARDS).sort()).toEqual([...gifts].sort());
    expect([...TREAT_IDS, ...AURA_IDS, ...DECOR_IDS].sort()).toEqual([...gifts].sort());
    for (const wonder of WONDERS) {
      expect(wonder.rewards[0], wonder.id).not.toBe(wonder.rewards[1]);
      for (const reward of wonder.rewards) expect(wonderForReward(reward).id).toBe(wonder.id);
    }
  });

  it('describes every gift, and gives every treat a limited number of uses', () => {
    for (const [id, gift] of Object.entries(WONDER_REWARDS)) {
      expect(gift.name.length, id).toBeGreaterThan(3);
      expect(gift.tagline.length, id).toBeGreaterThan(8);
      expect(gift.detail.length, id).toBeGreaterThan(20);
    }
    for (const id of TREAT_IDS) expect(WONDER_REWARDS[id].uses, id).toBeGreaterThanOrEqual(1);
    // The gingerbread horde is the headline treat: a parade that lasts a few minutes.
    expect(WONDER_REWARDS['gingerbread-cookie'].seconds).toBeGreaterThanOrEqual(120);
  });
});

describe('the gift ledger: keep one, lose the other', () => {
  const solveAndChoose = (ledger: WonderLedger, reward: WonderRewardId) => {
    const wonder = wonderForReward(reward).id;
    ledger.solve(wonder);
    return ledger.choose(wonder, reward);
  };

  it('keeps exactly one of the two gifts, and the other can never be claimed afterwards', () => {
    const ledger = new WonderLedger();
    expect(ledger.solve('holly-maze')).toBe(true);
    expect(ledger.solve('holly-maze')).toBe(false);
    expect(ledger.waiting).toEqual(['holly-maze']);
    expect(ledger.choose('holly-maze', 'jingle-collar')).toBeUndefined();
    expect(ledger.choose('holly-maze', 'gingerbread-cookie')?.kind).toBe('treat');
    expect(ledger.choose('holly-maze', 'snowflake-halo')).toBeUndefined();
    expect(ledger.choose('holly-maze', 'gingerbread-cookie')).toBeUndefined();
    expect(ledger.owns('gingerbread-cookie')).toBe(true);
    expect(ledger.owns('snowflake-halo')).toBe(false);
    expect(ledger.waiting).toEqual([]);
    // Solving again is just for fun: no second gift.
    expect(ledger.solve('holly-maze')).toBe(false);
    expect(ledger.snapshot().wonders.find(w => w.id === 'holly-maze')).toMatchObject({ status: 'chosen', chosen: 'gingerbread-cookie' });
  });

  it('cannot choose a gift for a wonder that has not been solved', () => {
    const ledger = new WonderLedger();
    expect(ledger.choose('frost-oracle', 'frost-breath')).toBeUndefined();
    expect(ledger.owns('frost-breath')).toBe(false);
  });

  it('fills a treat bundle, counts it down and empties it for good', () => {
    const ledger = new WonderLedger();
    solveAndChoose(ledger, 'reindeer-whistle');
    const uses = WONDER_REWARDS['reindeer-whistle'].uses!;
    expect(ledger.treatCount('reindeer-whistle')).toBe(uses);
    for (let i = 0; i < uses; i++) expect(ledger.useTreat('reindeer-whistle')).toBe(true);
    expect(ledger.useTreat('reindeer-whistle')).toBe(false);
    expect(ledger.snapshot().treats).toEqual([]);
    expect(ledger.useTreat('fireworks-crate')).toBe(false);
  });

  it('wears a kept aura at once, and only owned auras can be worn', () => {
    const ledger = new WonderLedger();
    solveAndChoose(ledger, 'starlight-wake');
    expect(ledger.aura).toBe('starlight-wake');
    expect(ledger.equip('aurora-ribbons')).toBe(false);
    expect(ledger.equip(null)).toBe(true);
    expect(ledger.aura).toBeNull();
    solveAndChoose(ledger, 'frost-breath');
    expect(ledger.auras).toEqual(['starlight-wake', 'frost-breath']);
    expect(ledger.equip('starlight-wake')).toBe(true);
  });

  it('round-trips through a save and rejects a damaged save that tries to grant both gifts', () => {
    const ledger = new WonderLedger();
    solveAndChoose(ledger, 'gingerbread-cookie');
    solveAndChoose(ledger, 'music-box-carousel');
    ledger.solve('dock-shuffle');
    ledger.useTreat('gingerbread-cookie');
    ledger.record('bell-slalom', 41.2, true);
    const restored = new WonderLedger(JSON.parse(JSON.stringify(ledger.toJSON())));
    expect(restored.toJSON()).toEqual(ledger.toJSON());

    const damaged = new WonderLedger({
      v: 1,
      chosen: { 'holly-maze': 'gingerbread-cookie', 'carol-bells': 'gingerbread-cookie', 'frost-oracle': 'not-a-gift' },
      waiting: ['holly-maze', 'dock-shuffle', 'dock-shuffle', 'nowhere'],
      treats: { 'gingerbread-cookie': 999, 'fireworks-crate': 4 },
      aura: 'snowflake-halo',
      best: { 'bell-slalom': -3, 'sleigh-drop': 12 },
    });
    expect(damaged.chosenReward('holly-maze')).toBe('gingerbread-cookie');
    expect(damaged.chosenReward('carol-bells')).toBeUndefined();
    expect(damaged.chosenReward('frost-oracle')).toBeUndefined();
    expect(damaged.waiting).toEqual(['dock-shuffle']);
    expect(damaged.treatCount('gingerbread-cookie')).toBe(WONDER_REWARDS['gingerbread-cookie'].uses);
    expect(damaged.treatCount('fireworks-crate')).toBe(0);
    expect(damaged.aura).toBeNull();
    expect(damaged.bestOf('bell-slalom')).toBeUndefined();
    expect(damaged.bestOf('sleigh-drop')).toBe(12);
    for (const value of [undefined, null, 7, 'save', []]) expect(new WonderLedger(value).snapshot().solved).toBe(0);
  });

  it('keeps race bests low and scores high', () => {
    const ledger = new WonderLedger();
    expect(ledger.record('bell-slalom', 40, true)).toBe(true);
    expect(ledger.record('bell-slalom', 44, true)).toBe(false);
    expect(ledger.record('bell-slalom', 38.5, true)).toBe(true);
    expect(ledger.record('sleigh-drop', 11, false)).toBe(true);
    expect(ledger.record('sleigh-drop', 10, false)).toBe(false);
    expect(ledger.record('sleigh-drop', Number.NaN, false)).toBe(false);
    expect(ledger.bestOf('bell-slalom')).toBe(38.5);
    expect(ledger.bestOf('sleigh-drop')).toBe(11);
  });

  it('returns snapshots the menus cannot use to change progress', () => {
    const ledger = new WonderLedger();
    ledger.solve('lantern-lights');
    const snapshot = ledger.snapshot();
    snapshot.wonders.length = 0;
    snapshot.auras.push('aurora-ribbons');
    expect(ledger.snapshot().wonders).toHaveLength(10);
    expect(ledger.auras).toEqual([]);
    expect(WONDER_IDS.every(id => wonderDefinition(id).id === id)).toBe(true);
  });
});

describe('the puzzles are fair', () => {
  it('grows perfect holly mazes with every cell reachable and the bells in dead ends', () => {
    for (const size of [7, 6, 5]) for (const seed of [1, 99, 123456, 0xdecaf]) {
      const maze = generateHollyMaze(size, seed);
      const distances = mazeDistances(maze, maze.entrance);
      expect(distances.every(d => d >= 0), `${size}:${seed}`).toBe(true);
      expect(maze.bells).toHaveLength(3);
      expect(new Set(maze.bells.map(b => b.y * size + b.x)).size).toBe(3);
      for (const bell of maze.bells) expect(mazeNeighbours(maze, bell)).toHaveLength(1);
      // A perfect maze is a tree: one fewer passage than cells.
      const passages = Array.from({ length: size * size }, (_, i) => mazeNeighbours(maze, { x: i % size, y: Math.floor(i / size) }).length)
        .reduce((sum, n) => sum + n, 0) / 2;
      expect(passages).toBe(size * size - 1);
    }
  });

  it('plays the carols back note by note and restarts a round after a slip', () => {
    const carol = new CarolGame();
    carol.start(0);
    expect(carol.phase).toBe('demo');
    expect(carol.press(0, 0)).toBe('free');
    let time = 30;
    expect(carol.update(time)).toBe(true);
    const first = CAROL_ROUNDS[0]!.notes;
    expect(carol.press((first[0]! + 1) % 5, time)).toBe('wrong');
    expect(carol.mistakes).toBe(1);
    for (let round = 0; round < CAROL_ROUNDS.length; round++) {
      time += 30; carol.update(time); time += 30; carol.update(time);
      expect(carol.phase).toBe('listen');
      const notes = CAROL_ROUNDS[round]!.notes;
      notes.forEach((bell, i) => {
        const result = carol.press(bell, time);
        expect(result).toBe(i < notes.length - 1 ? 'note' : round < CAROL_ROUNDS.length - 1 ? 'round' : 'won');
      });
    }
    expect(carol.phase).toBe('won');
  });

  it('starts the Lantern Glade dark in places and cures it in five steps', () => {
    expect(LIGHTS_START).not.toBe(LIGHTS_ALL);
    const steps = lightsSolution(LIGHTS_START);
    expect(steps).toHaveLength(5);
    expect(steps.reduce(lightsPress, LIGHTS_START)).toBe(LIGHTS_ALL);
    // Every stone flips itself back: two presses cancel out.
    for (let i = 0; i < 9; i++) expect(lightsPress(lightsPress(LIGHTS_START, i), i)).toBe(LIGHTS_START);
  });

  it('can always load the dock, and never lets a parcel leave it or pass through a crate', () => {
    const puzzle = dockPuzzle();
    expect(puzzle.parcels).toHaveLength(3);
    expect(puzzle.marks).toHaveLength(3);
    expect(dockSolved(puzzle.parcels, puzzle.marks)).toBe(false);
    const pushes = dockSolve(puzzle);
    expect(pushes).toBeDefined();
    expect(pushes!).toBeGreaterThanOrEqual(8);
    // The parcel in the north-west corner cannot be pushed off the dock.
    expect(dockPush(puzzle.crates, puzzle.parcels, 0, -1, 0)).toBeUndefined();
    expect(dockPush(puzzle.crates, puzzle.parcels, 0, 0, -1)).toBeUndefined();
    expect(dockPush(puzzle.crates, puzzle.parcels, 0, 1, 1)).toBeUndefined();
  });

  it('starts every mirror turned the wrong way, and has one true path to the sleigh star', () => {
    expect(traceBeam(BEAM_START).solved).toBe(false);
    const solutions: number[][] = [];
    for (let k = 0; k < 32; k++) {
      const states = [0, 1, 2, 3, 4].map(i => (k >> i) & 1);
      if (traceBeam(states).solved) solutions.push(states);
    }
    expect(solutions).toHaveLength(1);
    expect(solutions[0]!.every((state, i) => state !== BEAM_START[i])).toBe(true);
    expect(traceBeam(solutions[0]!).end).toBe('star');
  });

  it('moves the answer pillar every riddle', () => {
    expect(ORACLE_RIDDLES).toHaveLength(3);
    expect(new Set(ORACLE_RIDDLES.map(r => r.answer)).size).toBe(3);
    for (const riddle of ORACLE_RIDDLES) expect(new Set(riddle.options).size).toBe(3);
  });

  it('lights a different six-shell volley for each fuse, always opening on a peony', () => {
    const shows = [1, 2, 3, 4, 5].map(seed => fireworksShow(seed));
    for (const show of shows) {
      expect(show).toHaveLength(6);
      expect(show[0]!.kind).toBe('peony');
      show.forEach((shell, i) => {
        expect(shell.burst).toBeGreaterThan(shell.launch);
        if (i) expect(shell.launch).toBeGreaterThan(show[i - 1]!.launch);
      });
      expect(show[5]!.height).toBeGreaterThan(Math.min(...show.slice(0, 5).map(s => s.height)));
    }
    expect(fireworksShow(7)).toEqual(fireworksShow(7));
    expect(new Set(shows.map(show => JSON.stringify(show))).size).toBe(5);
  });
});
