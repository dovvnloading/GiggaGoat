import { describe, expect, it } from 'vitest';
import { CANE_SHAKES, CHAMPION_REWARD, CRITTERS, CRITTER_ORDER, CRITTER_REWARD, GAME_REWARD, GOLD_REWARD, JAMBOREE_GAMES, SWEET_REWARD,
  SWEET_SET_REWARD, jamboreeGame, type JamboreeGameId } from '../gameplay/jamboree';
import { CRACKER, GAME_REST, JUMP, PEEK, PEEK_BOXES, type GreatCracker, type JingleJump, type PeekabooPresents,
  type SkyDoodle } from '../gameplay/jamboree-games';
import { PARCELS } from '../gameplay/snow-pals';
import { WINTERLIGHT_ITEMS } from '../gameplay/winterlight';
import { terrainFaceHeight } from '../world/terrain';
import type { Vec2, Vec3 } from '../world/types';
import { winterlightGround } from '../world/winterlight-layout';
import { wonderLocalToWorld } from '../world/wonder-layout';
import { Game } from './Game';
import { OPENING_DELAY, type JamboreeCue } from './WinterlightJamboree';

const LONG = 150_000, FRAME = 1 / 30, NORTH: Vec2 = { x: 0, z: 1 };

/** Stands the goat wherever a check needs it and runs the Jamboree's own tick, as the game loop does. */
class Driver {
  time: number;
  readonly cues: JamboreeCue[] = [];
  constructor(readonly game: Game) {
    this.time = game.physics.time + 1;
    game.jamboree.listeners.add(cue => this.cues.push(cue));
  }
  tick(feet: Vec3, seconds = FRAME, facing: Vec2 = NORTH, grounded = true): void {
    for (let left = seconds; left > 1e-9; left -= FRAME) {
      this.time += FRAME;
      this.game.jamboree.tick(feet, facing, grounded, 1, this.time, true);
    }
  }
  count(type: JamboreeCue['type']): number { return this.cues.filter(cue => cue.type === type).length; }
  /** A point in a game's own metres, and the way its lane faces. */
  at(id: JamboreeGameId, x: number, z: number): Vec3 {
    const site = this.game.jamboree.site(id)!, point = wonderLocalToWorld(site, x, z);
    return { x: point.x, y: site.position.y, z: point.z };
  }
  lane(id: JamboreeGameId): Vec2 {
    const site = this.game.jamboree.site(id)!;
    return { x: Math.sin(site.yaw), z: Math.cos(site.yaw) };
  }
}

function finishSnowgoat(game: Game): void {
  const event = game.winterlight.event;
  for (const item of WINTERLIGHT_ITEMS.filter(entry => entry.kind === 'snowball')) event.collect(item.id);
  for (let stage = 0; stage < 3; stage++) event.interact('snowman');
  expect(event.snowmanStage).toBe(3);
}
const steps = (game: Game, frames: number): void => { for (let i = 0; i < frames; i++) game.step(); };

describe('The Snowgoat’s Jamboree on Billy Isle', () => {
  it('hides sweets from the first day, pays for each once and keeps them found after a reload', async () => {
    const game = await Game.create();
    try {
      const jam = game.jamboree, drive = new Driver(game);
      // Switched off, the festival places and shows nothing.
      expect(jam.active).toBe(false);
      expect(jam.view).toMatchObject({ open: false, placed: [], stamps: 0, champion: false });
      game.winterlight.active = true;
      const { sweets } = jam.layout, wallet = game.rules.wallet, before = wallet.coins;
      const candy = sweets.find(sweet => sweet.kind === 'candy')!;
      const stockings = sweets.filter(sweet => sweet.kind === 'stocking');

      drive.tick(candy.position, .2);
      expect(jam.ledger.hasSweet(candy.id)).toBe(true);
      expect(wallet.coins - before).toBe(SWEET_REWARD.candy);
      expect(drive.cues.at(-1)).toMatchObject({ type: 'sweet', kind: 'candy', note: candy.style, position: candy.position });
      expect(jam.message(candy.position, NORTH, true, drive.time, true)).toMatchObject({ source: 'winterlight', task: 'A wrapped sweet!' });
      expect(jam.engaged(drive.time)).toBe(true);
      drive.tick(candy.position, 1);
      expect(wallet.coins - before).toBe(SWEET_REWARD.candy);

      // A stocking is shaken with a baa from nearby, or with a headbutt that faces it.
      const beside = (site: { position: Vec3 }): Vec3 => ({ ...site.position, x: site.position.x + 2.5 });
      expect(jam.prompt(beside(stockings[0]!), drive.time, true)).toBe('SHAKE THE STOCKING');
      expect(jam.message(beside(stockings[0]!), NORTH, true, drive.time + 30, true)).toMatchObject({ title: 'A stuffed stocking!' });
      expect(jam.headbutt(beside(stockings[0]!), { x: 1, z: 0 }, true, 1, 1.4, drive.time, true)).toBe(false);
      expect(jam.headbutt(beside(stockings[0]!), { x: -1, z: 0 }, true, 1, 1.4, drive.time, true)).toBe(true);
      expect(drive.cues.at(-1)).toMatchObject({ type: 'stocking', kind: 'stocking' });
      expect(jam.headbutt(beside(stockings[0]!), { x: -1, z: 0 }, true, 1, 1.4, drive.time, true)).toBe(false);
      expect(jam.interact(beside(stockings[1]!), NORTH, true, drive.time, true)).toBe(true);
      expect(jam.interact(beside(stockings[1]!), NORTH, true, drive.time, true)).toBe(false);
      expect(jam.prompt(beside(stockings[1]!), drive.time, true)).toBeUndefined();

      // Everything else is simply walked into, stockings included.
      for (const sweet of sweets) drive.tick(sweet.position, .2);
      const counts = { candy: 0, cane: 0, stocking: 0 };
      for (const sweet of sweets) counts[sweet.kind]++;
      expect(wallet.coins - before).toBe(counts.candy * SWEET_REWARD.candy + counts.cane * SWEET_REWARD.cane +
        counts.stocking * SWEET_REWARD.stocking + 3 * SWEET_SET_REWARD);
      expect(drive.count('set')).toBe(3);
      expect(drive.count('sweet') + drive.count('stocking')).toBe(sweets.length);
      expect(jam.view.sweets).toEqual((['candy', 'cane', 'stocking'] as const).map(kind =>
        ({ kind, found: counts[kind], total: counts[kind], complete: true })));
      // Sweets alone never open the party.
      expect(jam.open).toBe(false);
      expect(drive.count('open')).toBe(0);

      const saved = JSON.parse(JSON.stringify(game.exportProgress())) as ReturnType<Game['exportProgress']>;
      expect(saved.jamboree?.sweets).toHaveLength(sweets.length);
      const loaded = await Game.create({ progress: saved });
      try {
        loaded.winterlight.active = true;
        expect(loaded.jamboree.ledger.toJSON()).toEqual(jam.ledger.toJSON());
        const coins = loaded.rules.wallet.coins;
        new Driver(loaded).tick(candy.position, .5);
        expect(loaded.rules.wallet.coins).toBe(coins);
        expect(loaded.jamboree.layout).toEqual(jam.layout);
      } finally { loaded.dispose(); }

      // With the festival off, nothing answers.
      game.winterlight.active = false;
      expect(jam.prompt(beside(stockings[2]!), drive.time, true)).toBeUndefined();
      expect(jam.interact(beside(stockings[2]!), NORTH, true, drive.time, true)).toBe(false);
      expect(jam.message(candy.position, NORTH, true, drive.time + 60, true)).toBeUndefined();
    } finally { game.dispose(); }
  }, LONG);

  it('opens after the Snowgoat’s own celebration and stamps a champion’s card across all five games', async () => {
    const game = await Game.create();
    try {
      game.winterlight.active = true;
      const jam = game.jamboree, drive = new Driver(game), wallet = game.rules.wallet;
      const plaza = jam.layout.plaza!;
      const host: Vec3 = { x: plaza.position.x + plaza.radius + 1, y: plaza.position.y, z: plaza.position.z };
      const box = drive.at('cookie-bowl', 0, -4.5), lane = drive.lane('cookie-bowl');

      // Until the Snowgoat is built, the booths are packed away.
      drive.tick(box, .5);
      expect(jam.open).toBe(false);
      expect(jam.prompt(box, drive.time, true)).toBeUndefined();
      expect(jam.interact(box, lane, true, drive.time, true)).toBe(false);
      expect(jam.prompt(host, drive.time, true)).toBeUndefined();
      expect(jam.view).toMatchObject({ open: false, placed: JAMBOREE_GAMES.map(info => info.id) });

      finishSnowgoat(game);
      drive.tick(host, OPENING_DELAY - 1);
      expect(jam.open).toBe(false);
      expect(drive.count('open')).toBe(0);
      drive.tick(host, 2);
      expect(jam.open).toBe(true);
      expect(drive.count('open')).toBe(1);
      expect(jam.message(host, NORTH, true, drive.time, true)).toMatchObject({ source: 'winterlight', task: 'The Jamboree has begun!' });
      expect(jam.view.open).toBe(true);
      const before = wallet.coins;

      // Sir Snow-a-Lot points the way to the first game without a stamp.
      expect(jam.prompt(host, drive.time, true)).toBe('ASK SIR SNOW-A-LOT');
      expect(jam.interact(host, NORTH, true, drive.time, true)).toBe(true);
      expect(drive.cues.at(-1)!.type).toBe('host');
      expect(jam.guide).toMatchObject({ id: 'cookie-bowl', label: 'Cookie Bowl' });
      drive.tick(box, .1, lane);
      expect(jam.guide).toBeUndefined();

      // Cookie Bowl: a baa starts the round, headbutts bowl.
      expect(jam.prompt(box, drive.time, true)).toBe('PLAY COOKIE BOWL');
      expect(jam.interact(box, lane, true, drive.time, true)).toBe(true);
      expect(jam.engaged(drive.time + 60)).toBe(true);
      drive.tick(box, 1, lane);
      expect(jam.prompt(box, drive.time, true)).toBe('BOWL!');
      expect(jam.message(box, lane, true, drive.time + 60, true)).toMatchObject({ title: 'Cookie Bowl', task: 'Face the pins and headbutt to bowl!' });
      for (const x of [0, -.9, .9]) {
        if (jam.games['cookie-bowl'].status !== 'playing') break;
        expect(jam.headbutt(drive.at('cookie-bowl', x, -4.5), lane, true, 1, 1.4, drive.time, true)).toBe(true);
        drive.tick(box, 4, lane);
      }
      drive.tick(box, 3, lane);
      expect(jam.ledger.record('cookie-bowl')).toEqual({ best: 10, plays: 1, won: true, golden: true });
      expect(drive.cues.some(cue => cue.type === 'game' && cue.game === 'cookie-bowl' && cue.cue === 'strike')).toBe(true);
      expect(drive.cues.filter(cue => cue.type === 'round').at(-1)).toMatchObject({ game: 'cookie-bowl', note: 10 });

      // The Great Cracker: headbutts and baas both bop it, then the sweets are there to gobble.
      const cracker = jam.games['great-cracker'] as GreatCracker, near = drive.at('great-cracker', 0, -2), face = drive.lane('great-cracker');
      expect(jam.prompt(near, drive.time, true)).toBe('BOP THE CRACKER');
      for (let bop = 0; bop < CRACKER.bops; bop++) {
        const used = bop % 2 ? jam.interact(near, face, true, drive.time, true) : jam.headbutt(near, face, true, 1, 1.4, drive.time, true);
        expect(used, 'bop ' + bop).toBe(true);
        drive.tick(near, .3, face);
      }
      expect(cracker.burst).toBe(true);
      drive.tick(near, 1.1, face);
      for (const sweet of [...cracker.sweets]) drive.tick(drive.at('great-cracker', sweet.x, sweet.z), .2);
      drive.tick(near, 1, face);
      expect(jam.ledger.record('great-cracker')).toEqual({ best: CRACKER.sweets, plays: 1, won: true, golden: true });

      // Sky Doodle: walk the dots.
      const doodle = jam.games['sky-doodle'] as SkyDoodle;
      expect(jam.interact(drive.at('sky-doodle', 0, -5.5), NORTH, true, drive.time, true)).toBe(true);
      for (const dot of [...doodle.path]) drive.tick(drive.at('sky-doodle', dot.x, dot.z), .3);
      expect(jam.ledger.record('sky-doodle')).toEqual({ best: 3, plays: 1, won: true, golden: true });
      expect(drive.cues.some(cue => cue.type === 'game' && cue.cue === 'doodle')).toBe(true);

      // Jingle Jump: be in the air whenever the cane comes round.
      const jump = jam.games['jingle-jump'] as JingleJump, ring = drive.at('jingle-jump', 0, -3), bearing = Math.atan2(0, -3);
      expect(jam.interact(ring, NORTH, true, drive.time, true)).toBe(true);
      for (let frame = 0; frame < 9000 && jump.status === 'playing'; frame++) {
        const offset = Math.atan2(Math.sin(jump.angle - bearing), Math.cos(jump.angle - bearing));
        drive.tick(ring, FRAME, NORTH, Math.abs(offset) > .45);
      }
      expect(jam.ledger.record('jingle-jump')).toEqual({ best: JUMP.max, plays: 1, won: true, golden: true });

      // Peekaboo Presents: trot to each pop-up.
      const peek = jam.games['peekaboo-presents'] as PeekabooPresents;
      let x = 0, z = -2;
      expect(jam.interact(drive.at('peekaboo-presents', x, z), NORTH, true, drive.time, true)).toBe(true);
      for (let frame = 0; frame < (PEEK.seconds + 3) / FRAME && peek.status === 'playing'; frame++) {
        const up = peek.ups.find(entry => entry.booped === undefined);
        if (up) {
          const present = PEEK_BOXES[up.box]!, dx = present.x - x, dz = present.z - z, distance = Math.hypot(dx, dz), stride = 4.5 * FRAME;
          if (distance > .5) { x += dx / distance * Math.min(stride, distance); z += dz / distance * Math.min(stride, distance); }
        }
        drive.tick(drive.at('peekaboo-presents', x, z));
      }
      expect(jam.ledger.record('peekaboo-presents')!.best).toBeGreaterThanOrEqual(jamboreeGame('peekaboo-presents').gold);

      expect(jam.view).toMatchObject({ stamps: 5, champion: true });
      expect(drive.count('champion')).toBe(1);
      expect(drive.count('stamp')).toBe(5);
      expect(drive.count('gold')).toBe(5);
      expect(drive.count('round')).toBe(5);
      // Sweet Showers and Cookie Congas may drop in between rounds and add a few coins of their own.
      expect(wallet.coins - before).toBeGreaterThanOrEqual(5 * GAME_REWARD + 5 * GOLD_REWARD + CHAMPION_REWARD);
      for (const cue of drive.cues) expect(Number.isFinite(cue.position.x + cue.position.y + cue.position.z), cue.type).toBe(true);
      drive.tick(host, GAME_REST + 6);
      expect(jam.interact(host, NORTH, true, drive.time, true)).toBe(true);
      expect(jam.message(host, NORTH, true, drive.time, true)).toMatchObject({ title: 'Sir Snow-a-Lot', task: '“My Jamboree Champion!”' });
      expect(jam.guide).toBeUndefined();

      // Wandering off mid-round tidies the booth without a score; so does switching the festival off.
      expect(jam.interact(box, lane, true, drive.time, true)).toBe(true);
      expect(jam.games['cookie-bowl'].status).toBe('playing');
      drive.tick({ x: box.x + 70, y: box.y, z: box.z }, 8);
      expect(jam.games['cookie-bowl'].status).toBe('idle');
      expect(jam.interact(box, lane, true, drive.time, true)).toBe(true);
      game.winterlight.active = false;
      drive.tick(box, .1, lane);
      expect(jam.games['cookie-bowl'].status).toBe('idle');
      expect(jam.ledger.record('cookie-bowl')!.plays).toBe(1);

      // A saved party is open at once the next time, with nothing announced twice.
      const saved = JSON.parse(JSON.stringify(game.exportProgress())) as ReturnType<Game['exportProgress']>;
      const loaded = await Game.create({ progress: saved });
      try {
        loaded.winterlight.active = true;
        const again = new Driver(loaded);
        expect(loaded.jamboree.open).toBe(true);
        again.tick(host, 1);
        expect(again.count('open')).toBe(0);
        expect(loaded.jamboree.view).toMatchObject({ stamps: 5, champion: true, open: true });
      } finally { loaded.dispose(); }
    } finally { game.dispose(); }
  }, LONG);

  it('wakes the Cane Critters once every Snow Pal is home, one themed cane at a time', async () => {
    const game = await Game.create();
    try {
      game.winterlight.active = true;
      const jam = game.jamboree, drive = new Driver(game), wallet = game.rules.wallet;
      const home: Vec3 = { ...game.island.spawns[0]!.position };
      drive.tick(home, 30);
      expect(jam.cane).toBeUndefined();
      expect(jam.view).toMatchObject({ crittersAwake: false, pals: 0, palsNeeded: 10 });
      expect(jam.stage('cane', home, NORTH, drive.time)).toBe(true);
      jam.cane = undefined; jam.guide = undefined;

      for (const parcel of PARCELS) game.winterlight.event.openParcel(parcel.id);
      expect(jam.pals).toBe(jam.palsNeeded);
      expect(jam.view.crittersAwake).toBe(true);
      const pal = game.winterlight.snapshot.parcels!.pals[0]!;
      game.winterlight.event.equipPal(pal);
      const before = wallet.coins;

      for (const [index, critter] of CRITTER_ORDER.entries()) {
        drive.tick(home, index ? 41 : 13);
        const cane = jam.cane!;
        expect(cane?.site.critter, critter).toBe(critter);
        expect(drive.cues.at(-1)).toMatchObject({ type: 'cane-sprout', critter });
        expect(jam.guide).toMatchObject({ id: 'cane-' + critter, label: CRITTERS[critter].cane, position: cane.site.position });
        const district = game.island.pois.find(poi => poi.id === cane.site.district)!.name;
        expect(jam.view.cane).toEqual({ critter, district });
        expect(jam.guideToCane()).toBe(true);

        const beside: Vec3 = { x: cane.site.position.x + 1.2, y: cane.site.position.y, z: cane.site.position.z };
        expect(jam.prompt(beside, drive.time, true)).toBe('SHAKE THE CANE');
        expect(jam.message(beside, NORTH, true, drive.time + 30, true)).toMatchObject({ title: 'The ' + CRITTERS[critter].cane });
        expect(jam.headbutt(beside, { x: 1, z: 0 }, true, 1, 1.4, drive.time, true)).toBe(false);
        for (let shake = 1; shake <= CANE_SHAKES; shake++) {
          expect(jam.ledger.hasCritter(critter)).toBe(false);
          const used = shake % 2 ? jam.headbutt(beside, { x: -1, z: 0 }, true, 1, 1.4, drive.time, true)
            : jam.interact(beside, NORTH, true, drive.time, true);
          expect(used, `${critter} shake ${shake}`).toBe(true);
          expect(drive.cues.at(shake === CANE_SHAKES ? -2 : -1)).toMatchObject({ type: 'cane-shake', critter, note: shake });
          drive.tick(beside, .5);
        }
        expect(jam.ledger.hasCritter(critter)).toBe(true);
        expect(jam.ledger.equipped).toBe(critter);
        expect(drive.cues.filter(cue => cue.type === 'critter').at(-1)).toMatchObject({ critter });
        expect(jam.cane).toBeUndefined();
        expect(jam.guide).toBeUndefined();
        expect(jam.view.cane).toBeUndefined();
        // The newcomer takes the Snow Pal's place at the goat's side.
        expect(game.winterlight.snapshot.parcels?.equipped).toBeUndefined();
      }
      expect(wallet.coins - before).toBe(CRITTER_ORDER.length * CRITTER_REWARD);
      drive.tick(home, 90);
      expect(jam.cane).toBeUndefined();
      expect(jam.stage('cane', home, NORTH, drive.time)).toBe(false);
      expect(jam.view.critters.every(critter => critter.owned)).toBe(true);

      // One little friend at a time.
      expect(game.winterlight.event.equipPal(pal)).toBe(true);
      expect(jam.equip('plum')).toBe(true);
      expect(game.winterlight.snapshot.parcels?.equipped).toBeUndefined();
      expect(jam.equip('plum')).toBe(false);
      expect(jam.equip()).toBe(true);
      expect(jam.view.equipped).toBeUndefined();
      expect(jam.equip('comet')).toBe(true);

      const saved = JSON.parse(JSON.stringify(game.exportProgress())) as ReturnType<Game['exportProgress']>;
      expect(saved.jamboree).toMatchObject({ critters: [...CRITTER_ORDER], equipped: 'comet' });
      const loaded = await Game.create({ progress: saved });
      try {
        expect(loaded.jamboree.view).toMatchObject({ equipped: 'comet' });
        expect(loaded.jamboree.ledger.critters).toEqual([...CRITTER_ORDER]);
      } finally { loaded.dispose(); }
    } finally { game.dispose(); }
  }, LONG);

  it('runs inside the real game loop: a walk-over, a baa, a headbutt, the prompt, the card and the save', async () => {
    const game = await Game.create();
    try {
      game.winterlight.active = true;
      game.season = 'winter'; // Match the effective season applied by the production view.
      const jam = game.jamboree, { island } = game, { sweets } = jam.layout;
      const rewards: number[] = [];
      game.rules.events.on('coins:changed', event => {
        if (event.reason === 'winterlight') rewards.push(event.after - event.before);
      });
      const candy = sweets.find(sweet => sweet.kind === 'candy')!;
      game.teleport(candy.position, 0);
      steps(game, 12);
      expect(jam.ledger.hasSweet(candy.id)).toBe(true);
      expect(rewards).toEqual([SWEET_REWARD.candy]);
      expect(game.happeningMessage).toMatchObject({ source: 'winterlight', task: 'A wrapped sweet!' });

      /** Open, level ground a couple of metres from a stocking, and the heading that faces it. */
      const approach = (target: Vec3): { feet: Vec3; heading: number } | undefined => {
        for (let turn = 0; turn < 12; turn++) {
          const angle = turn * Math.PI / 6, x = target.x + Math.sin(angle) * 2.3, z = target.z + Math.cos(angle) * 2.3;
          const y = winterlightGround(island, { x, z }, .9);
          if (y === undefined || Math.abs(y - target.y) > .6 || Math.abs(terrainFaceHeight(island, x, z) - y) > .2) continue;
          // The goat's nose points along (sin heading, -cos heading).
          return { feet: { x, y, z }, heading: Math.atan2(target.x - x, z - target.z) };
        }
      };
      const reachable = sweets.filter(sweet => sweet.kind === 'stocking').map(sweet => ({ sweet, spot: approach(sweet.position) }))
        .filter((entry): entry is typeof entry & { spot: NonNullable<typeof entry.spot> } => !!entry.spot);
      expect(reachable.length).toBeGreaterThan(1);

      const [first, second] = reachable as [typeof reachable[number], typeof reachable[number]];
      game.teleport(first.spot.feet, first.spot.heading);
      steps(game, 30);
      expect(game.wonderPrompt).toBe('SHAKE THE STOCKING');
      game.step({ bleat: true });
      steps(game, 6);
      expect(jam.ledger.hasSweet(first.sweet.id)).toBe(true);
      expect(game.wonderPrompt).toBeUndefined();

      game.teleport(second.spot.feet, second.spot.heading);
      steps(game, 30);
      expect(jam.ledger.hasSweet(second.sweet.id)).toBe(false);
      // Hold the charge for a moment, looking at the stocking, then let go.
      const look = second.spot.heading;
      for (let tick = 0; tick < 8; tick++) game.step({ cameraYaw: look, chargeHeadbutt: true });
      game.step({ cameraYaw: look, chargeHeadbutt: false });
      for (let tick = 0; tick < 25; tick++) game.step({ cameraYaw: look });
      expect(jam.ledger.hasSweet(second.sweet.id)).toBe(true);
      expect(rewards).toEqual([SWEET_REWARD.candy, SWEET_REWARD.stocking, SWEET_REWARD.stocking]);

      // The finished Snowgoat keeps its own celebration; the party is announced a few seconds later.
      const snowman = game.winterlight.layout.stations.find(station => station.id === 'snowman')!;
      const x = snowman.position.x + snowman.radius + .7, z = snowman.position.z;
      game.teleport({ x, y: terrainFaceHeight(island, x, z), z }, 0);
      finishSnowgoat(game);
      steps(game, 120);
      expect(jam.open).toBe(false);
      steps(game, Math.round((OPENING_DELAY - 1) * 60));
      expect(jam.open).toBe(true);
      expect(game.happeningMessage).toMatchObject({ source: 'winterlight', task: 'The Jamboree has begun!' });
      expect(game.wonderPrompt).toBe('ASK SIR SNOW-A-LOT');
      game.step({ bleat: true });
      steps(game, 4);
      expect(game.happeningMessage).toMatchObject({ title: 'Sir Snow-a-Lot' });
      expect(jam.guide).toMatchObject({ id: 'cookie-bowl' });

      const saved = game.exportProgress();
      expect(saved.jamboree).toMatchObject({ v: 1, opened: true, sweets: [first.sweet.id, second.sweet.id, candy.id].sort((a, b) =>
        sweets.findIndex(sweet => sweet.id === a) - sweets.findIndex(sweet => sweet.id === b)) });

      game.winterlight.active = false;
      steps(game, 6);
      expect(game.wonderPrompt).toBeUndefined();
      expect(jam.open).toBe(false);
    } finally { game.dispose(); }
  }, LONG);
});
