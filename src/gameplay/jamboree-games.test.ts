import { describe, expect, it } from 'vitest';
import { JAMBOREE_GAMES, jamboreeGame } from './jamboree';
import { BOWL, CRACKER, CookieBowl, DOODLE, DOODLES, GAME_REST, GreatCracker, JUMP, JingleJump, PEEK, PEEK_BOXES, PeekabooPresents,
  SkyDoodle, createJamboreeGames, doodlePath, type GameCue, type GameInput, type JamboreeGame } from './jamboree-games';

const DT = 1 / 60;
const pose = (x: number, z: number, time: number, extra: Partial<GameInput> = {}): GameInput =>
  ({ x, y: 0, z, fx: 0, fz: 1, grounded: true, time, ...extra });
/** Plays a round with a little robot goat: `drive` says where it stands each frame. */
function run(game: JamboreeGame, from: number, seconds: number, drive: (time: number) => GameInput, cues: GameCue[] = []): number {
  let time = from;
  for (let frame = 0; frame < seconds / DT && game.status === 'playing'; frame++) {
    time += DT;
    game.tick(drive(time), DT);
    cues.push(...game.drain());
  }
  return time;
}

describe('every Jamboree game', () => {
  it('has rules for each game on the card, and starts idle', () => {
    const games = createJamboreeGames();
    expect(Object.keys(games).sort()).toEqual(JAMBOREE_GAMES.map(game => game.id).sort());
    for (const info of JAMBOREE_GAMES) {
      const game = games[info.id];
      expect(game.id).toBe(info.id);
      expect(game.status, info.id).toBe('idle');
      expect(game.takeResult(), info.id).toBeUndefined();
      const hud = game.hud(pose(0, 0, 0));
      expect(hud.task.length * hud.detail.length, info.id).toBeGreaterThan(0);
    }
  });

  it('hands a finished score over once, rests, then is ready for another go', () => {
    const game = new SkyDoodle();
    expect(game.begin(pose(0, -6, 1))).toBe(true);
    expect(game.drain().map(cue => cue.type)).toEqual(['start']);
    let time = 1;
    for (const dot of game.path) { time += .5; game.tick(pose(dot.x, dot.z, time), DT); }
    expect(game.status).toBe('done');
    expect(game.takeResult()).toBe(3);
    expect(game.takeResult()).toBeUndefined();
    game.tick(pose(0, 0, time + GAME_REST - .1), DT);
    expect(game.status).toBe('done');
    game.tick(pose(0, 0, time + GAME_REST + .1), DT);
    expect(game.status).toBe('idle');
    expect(game.begin(pose(0, -6, time + 9))).toBe(true);
    expect(game.plays).toBe(2);
  });

  it('packs away without a score when the goat wanders off', () => {
    const game = new PeekabooPresents();
    game.begin(pose(0, -2, 0));
    run(game, 0, 6, time => pose(0, -8, time));
    game.abandon();
    expect(game.status).toBe('idle');
    expect(game.ups).toHaveLength(0);
    expect(game.takeResult()).toBeUndefined();
  });
});

describe('Cookie Bowl', () => {
  const bowl = (aims: ReadonlyArray<readonly [x: number, fx: number]>): { game: CookieBowl; cues: GameCue[] } => {
    const game = new CookieBowl(), cues: GameCue[] = [];
    let time = 0;
    game.begin(pose(0, -4.5, time));
    for (const [x, fx] of aims) {
      time = run(game, time, 1, at => pose(x, -4.5, at), cues);
      if (game.status !== 'playing') break;
      const length = Math.hypot(fx, 1);
      expect(game.act(pose(x, -4.5, time, { fx: fx / length, fz: 1 / length }))).toBe(true);
      time = run(game, time, 4, at => pose(x, -4.5, at), cues);
    }
    run(game, time, 4, at => pose(0, -4.5, at), cues);
    return { game, cues };
  };

  it('racks ten gingerbread pins in a triangle behind the candy line', () => {
    const game = new CookieBowl();
    expect(game.pins).toHaveLength(10);
    expect(game.pins.every(pin => pin.z > BOWL.foul + 4 && Math.abs(pin.x) < BOWL.half)).toBe(true);
    expect(game.pins[0]).toMatchObject({ x: 0, z: BOWL.pinZ, down: false });
  });

  it('lets one snowball down the middle earn the stamp, and three clear the rack', () => {
    const one = new CookieBowl(), cues: GameCue[] = [];
    one.begin(pose(0, -4.5, 0));
    const time = run(one, 0, 1, at => pose(0, -4.5, at), cues);
    expect(one.act(pose(0, -4.5, time))).toBe(true);
    run(one, time, 2.5, at => pose(0, -4.5, at), cues);
    expect(one.score).toBeGreaterThanOrEqual(jamboreeGame('cookie-bowl').goal);
    expect(cues.filter(cue => cue.type === 'pin')).toHaveLength(one.score);

    const { game, cues: all } = bowl([[0, 0], [-.9, 0], [.9, 0]]);
    expect(game.status).toBe('done');
    expect(game.score).toBe(10);
    expect(all.some(cue => cue.type === 'strike')).toBe(true);
    expect(all.at(-1)).toMatchObject({ type: 'finish', note: 10 });
    expect(game.takeResult()).toBe(10);
    expect(game.hud(pose(0, -4.5, 99)).task).toBe('Every pin down!');
  });

  it('only bowls from behind the line, one ball at a time, and keeps wild aims on the lane', () => {
    const game = new CookieBowl();
    game.begin(pose(0, -4.5, 0));
    expect(game.act(pose(0, -4.5, .1))).toBe(false);
    expect(game.act(pose(0, -1, 1))).toBe(false);
    expect(game.hud(pose(0, -1, 1)).task).toBe('Step behind the candy line.');
    expect(game.hud(pose(0, -4.5, 1)).task).toBe('Face the pins and headbutt to bowl!');
    // Facing backwards still rolls it straight down the lane.
    expect(game.act(pose(0, -4.5, 1, { fx: 0, fz: -1 }))).toBe(true);
    expect(game.ball).toMatchObject({ vx: 0, vz: BOWL.speed });
    expect(game.ballsLeft).toBe(BOWL.balls - 1);
    expect(game.act(pose(0, -4.5, 1.1))).toBe(false);
    expect(game.hud(pose(0, -4.5, 1.1)).task).toBe('There it goes!');

    // From the edge of the box, facing hard sideways, the throw is trimmed to the lane.
    const wild = new CookieBowl();
    wild.begin(pose(0, -4.5, 0));
    expect(wild.act(pose(9, -4.5, 1, { fx: .98, fz: .2 }))).toBe(false);
    expect(wild.act(pose(2.6, -4.5, 1, { fx: .98, fz: .2 }))).toBe(true);
    expect(wild.ball!.x).toBe(BOWL.half);
    expect(wild.ball!.vx / wild.ball!.vz).toBeCloseTo(BOWL.aim, 5);
    expect(Math.hypot(wild.ball!.vx, wild.ball!.vz)).toBeCloseTo(BOWL.speed, 5);
  });

  it('ends a round of three gutter balls kindly, with no pins and no failure', () => {
    const game = new CookieBowl(), cues: GameCue[] = [];
    game.begin(pose(0, -4.5, 0));
    let time = 0;
    for (let ball = 0; ball < BOWL.balls; ball++) {
      time = run(game, time, 1, at => pose(0, -4.5, at), cues);
      expect(game.act(pose(0, -4.5, time))).toBe(true);
      // Sweep the ball off the lane before it reaches the rack.
      game.ball!.x = BOWL.half + 2;
      time = run(game, time, .2, at => pose(0, -4.5, at), cues);
    }
    run(game, time, 3, at => pose(0, -4.5, at), cues);
    expect(game.status).toBe('done');
    expect(game.takeResult()).toBe(0);
    expect(cues.filter(cue => cue.type === 'gutter')).toHaveLength(BOWL.balls);
    expect(game.hud(pose(0, 0, 0)).task).toBe('You bowled 0!');
  });
});

describe('Peekaboo Presents', () => {
  it('sets seven presents apart from one another', () => {
    expect(PEEK_BOXES).toHaveLength(7);
    for (const [i, a] of PEEK_BOXES.entries()) for (const b of PEEK_BOXES.slice(i + 1)) {
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.5);
    }
  });

  it('rewards a goat that trots to each pop-up with a gold-star score', () => {
    const game = new PeekabooPresents(), cues: GameCue[] = [];
    game.begin(pose(0, -2, 0));
    let x = 0, z = -2, crowded = 0;
    run(game, 0, PEEK.seconds + 2, time => {
      const up = game.ups.find(entry => entry.booped === undefined);
      crowded = Math.max(crowded, game.ups.filter(entry => entry.booped === undefined).length);
      expect(new Set(game.ups.map(entry => entry.box)).size).toBe(game.ups.length);
      if (up) {
        const box = PEEK_BOXES[up.box]!, dx = box.x - x, dz = box.z - z, distance = Math.hypot(dx, dz), stride = 4.5 * DT;
        if (distance > .5) { x += dx / distance * Math.min(stride, distance); z += dz / distance * Math.min(stride, distance); }
      }
      return pose(x, z, time);
    }, cues);
    expect(game.status).toBe('done');
    expect(game.score).toBeGreaterThanOrEqual(jamboreeGame('peekaboo-presents').gold);
    expect(crowded).toBeLessThanOrEqual(2);
    const pops = cues.filter(cue => cue.type === 'pop');
    expect(pops.some(cue => cue.note === 1), 'a golden cookie').toBe(true);
    expect(cues.filter(cue => cue.type === 'boop').length).toBeGreaterThan(pops.length * .8);
    expect(game.takeResult()).toBe(game.score);
  });

  it('counts a golden cookie for three and a headbutt from a little further away', () => {
    const game = new PeekabooPresents();
    game.begin(pose(0, -9, 0));
    run(game, 0, 1.2, time => pose(0, -9, time));
    const up = game.ups[0]!, box = PEEK_BOXES[up.box]!;
    up.golden = true;
    // Facing away, or too far off, the headbutt finds nothing.
    expect(game.act(pose(box.x, box.z - 2, 1.3, { fz: -1 }))).toBe(false);
    expect(game.act(pose(box.x, box.z - PEEK.front - .2, 1.3))).toBe(false);
    expect(game.act(pose(box.x, box.z - 2, 1.3))).toBe(true);
    expect(game.score).toBe(PEEK.golden);
    expect(game.act(pose(box.x, box.z - 2, 1.35))).toBe(false);
  });

  it('lets a daydreaming goat finish with no boops and no fuss', () => {
    const game = new PeekabooPresents(), cues: GameCue[] = [];
    game.begin(pose(0, -9, 0));
    run(game, 0, PEEK.seconds + 2, time => pose(0, -9, time), cues);
    expect(game.status).toBe('done');
    expect(game.takeResult()).toBe(0);
    expect(cues.filter(cue => cue.type === 'duck').length).toBeGreaterThan(8);
    expect(game.ups).toHaveLength(0);
  });
});

describe('Jingle Jump', () => {
  const bearing = Math.atan2(0, -3);
  const near = (game: JingleJump): boolean => {
    const offset = Math.atan2(Math.sin(game.angle - bearing), Math.cos(game.angle - bearing));
    return Math.abs(offset) < .45;
  };

  it('starts the cane across the ring and waits before the first sweep', () => {
    const game = new JingleJump();
    game.begin(pose(0, -3, 0));
    expect(Math.abs(Math.atan2(Math.sin(game.angle - bearing), Math.cos(game.angle - bearing)))).toBeCloseTo(Math.PI, 5);
    const angle = game.angle;
    run(game, 0, JUMP.wait - .1, time => pose(0, -3, time));
    expect(game.angle).toBe(angle);
    expect(game.hud(pose(0, -3, 1)).task).toBe('Get ready to hop…');
    expect(game.hud(pose(0, 0, 1)).task).toBe('Step onto the snow ring!');
  });

  it('counts a hop every time the goat is in the air as the cane sweeps under it', () => {
    const game = new JingleJump(), cues: GameCue[] = [];
    game.begin(pose(0, -3, 0));
    run(game, 0, 200, time => pose(0, -3, time, { grounded: !near(game) }), cues);
    expect(game.status).toBe('done');
    expect(game.score).toBe(JUMP.max);
    expect(game.bonks).toBe(0);
    expect(cues.filter(cue => cue.type === 'hop')).toHaveLength(JUMP.max);
    // The cane changes direction now and then, but only on the far side of the ring.
    expect(cues.filter(cue => cue.type === 'turn').length).toBeGreaterThan(1);
    expect(game.takeResult()).toBe(JUMP.max);
    expect(game.hud(pose(0, -3, 0)).detail).toBe('A perfect jingle!');
  });

  it('gives three bumps, with a pause to get set after each one', () => {
    const game = new JingleJump(), cues: GameCue[] = [];
    game.begin(pose(0, -3, 0));
    let bumpedAt = 0, time = 0;
    while (game.status === 'playing' && time < 60) {
      time += DT;
      const before = game.bonks;
      game.tick(pose(0, -3, time), DT);
      cues.push(...game.drain());
      if (game.bonks > before && game.status === 'playing') {
        bumpedAt = time;
        expect(game.pauseUntil).toBeCloseTo(time + .9, 5);
        expect(game.heartsLeft).toBe(JUMP.hearts - game.bonks);
      }
    }
    expect(bumpedAt).toBeGreaterThan(0);
    expect(game.status).toBe('done');
    expect(game.bonks).toBe(JUMP.hearts);
    expect(game.takeResult()).toBe(0);
    expect(cues.filter(cue => cue.type === 'bonk').map(cue => cue.note)).toEqual([1, 2, 3]);
  });

  it('cannot be dodged from the hub, and ends quietly if the goat leaves', () => {
    const hiding = new JingleJump();
    hiding.begin(pose(0, -3, 0));
    run(hiding, 0, 20, time => pose(0, -.5, time));
    expect(hiding.score + hiding.bonks).toBe(0);
    expect(hiding.status).toBe('playing');

    const leaving = new JingleJump();
    leaving.begin(pose(0, -3, 0));
    const time = run(leaving, 0, JUMP.leave + 1, at => pose(0, -12, at));
    expect(leaving.status).toBe('done');
    expect(time).toBeGreaterThan(JUMP.leave);
    expect(leaving.takeResult()).toBe(0);
  });
});

describe('The Great Cracker', () => {
  it('goes bang on the sixth bop and showers sweets all round', () => {
    const game = new GreatCracker(), cues: GameCue[] = [];
    expect(game.begin(pose(0, -9, 0))).toBe(false);
    expect(game.status).toBe('idle');
    for (let bop = 1; bop <= CRACKER.bops; bop++) {
      expect(game.burst).toBe(false);
      expect(game.act(pose(0, -2, bop))).toBe(true);
      expect(game.bops).toBe(bop);
    }
    cues.push(...game.drain());
    expect(cues.map(cue => cue.type)).toEqual(['start', 'bop', 'bop', 'bop', 'bop', 'bop', 'bop', 'burst']);
    expect(game.burst).toBe(true);
    expect(game.act(pose(0, -2, 6.5))).toBe(false);
    expect(game.sweets).toHaveLength(CRACKER.sweets);
    for (const sweet of game.sweets) {
      const radius = Math.hypot(sweet.x, sweet.z);
      expect(radius).toBeGreaterThanOrEqual(CRACKER.inner - 1e-9);
      expect(radius).toBeLessThanOrEqual(CRACKER.outer + 1e-9);
      expect(sweet.landAt).toBeGreaterThan(CRACKER.bops);
    }
  });

  it('lets a quick goat gobble every sweet, and a slow one keep what it reached', () => {
    const quick = new GreatCracker();
    for (let bop = 0; bop < CRACKER.bops; bop++) quick.act(pose(0, -2, bop * .3));
    let time = 2;
    for (const sweet of quick.sweets) { time += .3; quick.tick(pose(sweet.x, sweet.z, time), DT); }
    expect(quick.status).toBe('done');
    expect(quick.takeResult()).toBeGreaterThanOrEqual(jamboreeGame('great-cracker').gold);

    const slow = new GreatCracker(), cues: GameCue[] = [];
    for (let bop = 0; bop < CRACKER.bops; bop++) slow.act(pose(0, -2, bop * .3));
    const first = slow.sweets[0]!;
    const end = run(slow, 1.5, CRACKER.scramble + 2, at => pose(first.x, first.z, at), cues);
    expect(slow.status).toBe('done');
    expect(end).toBeCloseTo(1.5 + CRACKER.scramble, 1);
    expect(slow.score).toBeGreaterThanOrEqual(1);
    expect(slow.score).toBeLessThan(CRACKER.sweets);
    expect(cues.filter(cue => cue.type === 'gobble')).toHaveLength(slow.score);
  });

  it('forgets a half-bopped cracker that is left alone', () => {
    const game = new GreatCracker();
    game.act(pose(0, -2, 0)); game.act(pose(0, -2, 1));
    expect(game.hud(pose(0, -2, 1)).detail).toBe('2 of 6 bops');
    run(game, 1, CRACKER.patience + 1, time => pose(0, -30, time));
    expect(game.status).toBe('idle');
    expect(game.bops).toBe(0);
    expect(game.takeResult()).toBeUndefined();
  });
});

describe('Sky Doodle', () => {
  it('draws closed pictures that fit on the snow', () => {
    expect(DOODLES.length).toBeGreaterThan(2);
    for (const [index, doodle] of DOODLES.entries()) {
      const path = doodlePath(index);
      expect(path).toHaveLength(doodle.dots.length + 1);
      expect(path.at(-1)).toEqual(path[0]);
      for (const [i, dot] of path.entries()) {
        expect(Math.hypot(dot.x, dot.z), doodle.name).toBeLessThanOrEqual(DOODLE.size * 1.5);
        // Neighbouring dots sit apart, so a goat never ticks two off by accident.
        if (i) expect(Math.hypot(dot.x - path[i - 1]!.x, dot.z - path[i - 1]!.z), `${doodle.name} dot ${i}`).toBeGreaterThan(DOODLE.reach * .6);
      }
    }
    expect(doodlePath(-1)).toEqual(doodlePath(DOODLES.length - 1));
  });

  /** Walks the whole picture, `pace` seconds from each dot to the next. */
  const draw = (game: SkyDoodle, from: number, pace: (game: SkyDoodle) => number): number => {
    let time = from;
    game.begin(pose(0, -6, time));
    const step = pace(game);
    for (const [index, dot] of game.path.entries()) {
      expect(game.next).toBe(index);
      time += step;
      game.tick(pose(dot.x, dot.z, time), DT);
    }
    return time;
  };

  it('ticks the dots off in order and gives more stars for a quicker doodle', () => {
    const game = new SkyDoodle(), cues: GameCue[] = [];
    game.begin(pose(0, -6, 0));
    // Standing on a later dot does nothing until its turn comes.
    game.tick(pose(game.path[3]!.x, game.path[3]!.z, 1), DT);
    expect(game.next).toBe(0);
    let time = 1;
    for (const dot of game.path) { time += .4; game.tick(pose(dot.x, dot.z, time), DT); cues.push(...game.drain()); }
    expect(cues.filter(cue => cue.type === 'dot').map(cue => cue.note)).toEqual(game.path.map((_, index) => index));
    expect(cues.slice(-2).map(cue => cue.type)).toEqual(['doodle', 'finish']);
    expect(game.score).toBe(3);
    expect(game.hud().task).toBe('You drew a Christmas star!');

    // However long it takes, a finished doodle earns its stamp.
    const steady = new SkyDoodle();
    draw(steady, 0, doodle => doodle.par);
    expect(steady.score).toBe(1);
    expect(steady.takeResult()).toBe(jamboreeGame('sky-doodle').goal);
    const brisk = new SkyDoodle();
    draw(brisk, 0, doodle => doodle.par * 1.4 / (doodle.path.length - 1));
    expect(brisk.seconds).toBeCloseTo(brisk.par * 1.4, 5);
    expect(brisk.score).toBe(2);
  });

  it('offers a new picture each round and tidies up if the goat leaves', () => {
    const game = new SkyDoodle();
    const names: string[] = [];
    let time = 0;
    for (let round = 0; round < DOODLES.length + 1; round++) {
      time = draw(game, time, () => .3);
      names.push(game.name);
      expect(game.takeResult(), game.name).toBe(jamboreeGame('sky-doodle').gold);
      game.tick(pose(0, 0, time += GAME_REST + 1), DT);
    }
    expect(names.slice(0, DOODLES.length)).toEqual(DOODLES.map(doodle => doodle.name));
    expect(names.at(-1)).toBe(DOODLES[0]!.name);

    game.begin(pose(0, -6, time));
    game.tick(pose(game.path[0]!.x, game.path[0]!.z, time + 1), DT);
    expect(game.next).toBe(1);
    run(game, time + 1, DOODLE.leave + 1, at => pose(0, DOODLE.away + 5, at));
    expect(game.status).toBe('idle');
    expect(game.next).toBe(0);
    expect(game.takeResult()).toBeUndefined();
  });
});
