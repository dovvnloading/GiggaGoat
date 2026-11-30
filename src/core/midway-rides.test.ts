import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Game } from './Game';
import { midwayIds, MIDWAY, MidwayDrive } from './MidwayRides';
import type { Craft } from './IslandTravel';
import type { PlayerIntent } from './Game';

describe('Free Roam midway rides', () => {
  let game: Game;
  beforeAll(async () => {
    game = await Game.create();
  });
  afterAll(() => game.dispose());
  it.each(midwayIds)('boards %s on foot, drives away, parks and reboards at its parked position', (id) => {
    const c = game.travel.craft[id];
    game.teleport(c.stop);
    expect(game.travel.station(game.goat.torso.translation())).toBe(id);
    expect(game.boardRide(id, true)).toBe(true);
    for (let i = 0; i < 113; i++) game.step({ moveZ: 1, moveX: i > 65 ? 0.15 : 0 });
    expect(Math.hypot(c.position.x - c.home.x, c.position.z - c.home.z)).toBeGreaterThan(7);
    expect(Math.abs(c.heading - c.homeHeading)).toBeGreaterThan(0.02);
    for (let i = 0; i < 120; i++) game.step({ sprint: true });
    expect(game.leaveRide()).toBe(true);
    expect(game.goat.bodies.every((b) => b.isEnabled())).toBe(true);
    const parked = { ...c.position },
      heading = c.heading;
    expect(game.boardRide(id, true)).toBe(true);
    expect(c.position).toEqual(parked);
    expect(c.heading).toBe(heading);
    expect(game.leaveRide(true)).toBe(true);
    expect(c.position).toEqual(c.home);
  });
  it('launches the physical midway pinball with the plunger and restores it for a new departure', () => {
    game.boardRide('bumper');
    const ball = game.midwayBall,
      home = { ...ball.translation() };
    for (let i = 0; i < 24; i++) game.step({ moveZ: 1 });
    game.step({ jump: true });
    expect(ball.linvel().y).toBeGreaterThan(3);
    for (let i = 0; i < 30; i++) game.step();
    expect(Math.hypot(ball.translation().x - home.x, ball.translation().z - home.z)).toBeGreaterThan(2);
    game.leaveRide(true);
    game.boardRide('bumper');
    expect(ball.translation().x).toBeCloseTo(home.x);
    expect(ball.translation().z).toBeCloseTo(home.z);
    game.leaveRide(true);
  });

  type Id = (typeof midwayIds)[number];
  function drive(id: Id, ground = (x: number, z: number) => 2, top = (x: number, z: number) => -Infinity) {
    const d = new MidwayDrive(),
      start = { x: 0, y: ground(0, 0), z: 0 },
      c: Craft = {
        kind: id,
        position: { ...start },
        home: start,
        stop: start,
        heading: 0,
        homeHeading: 0,
        speed: 0,
        vertical: 0,
        pitch: 0,
        bank: 0,
      };
    let time = 0;
    const advance = (n: number, input: PlayerIntent) => {
      for (let i = 0; i < n; i++) {
        time += 1 / 60;
        d.tick(id, c, 1 / 60, input, 0, time, 400, ground, top, () => {});
      }
    };
    return { d, c, advance };
  }
  it('charges a leap on release and floats farther while the manta wings are spread', () => {
    const frog = drive('frog');
    frog.advance(65, { jump: true });
    expect(frog.d.charge).toBe(1);
    frog.advance(18, {});
    expect(frog.c.position.y).toBeGreaterThan(4.8);
    const glide = drive('manta'),
      drop = drive('manta');
    glide.advance(100, { jump: true });
    drop.advance(1, { jump: true });
    drop.advance(99, {});
    expect(glide.c.position.y - drop.c.position.y).toBeGreaterThan(4);
  });
  it('spends a drift on release, limits tap bursts and lifts the sofa front axle', () => {
    const pizza = drive('pizza');
    pizza.advance(96, { moveZ: 1 });
    pizza.advance(60, { moveZ: 1, jump: true, moveX: 0.85 });
    expect(pizza.d.charge).toBeGreaterThan(0.8);
    const v = pizza.c.speed;
    pizza.advance(1, { moveZ: 1 });
    expect(pizza.c.speed).toBeGreaterThan(v + 3);
    const tub = drive('tub');
    tub.advance(1, { jump: true });
    expect(tub.c.speed).toBeGreaterThan(16);
    expect(tub.d.cooldown).toBeGreaterThan(2);
    tub.advance(160, { jump: true });
    expect(tub.d.cooldown).toBe(0);
    expect(tub.d.pulse).toBe(0);
    const couch = drive('sofa');
    couch.advance(130, { moveZ: 1, jump: true });
    expect(couch.c.pitch).toBeGreaterThan(0.42);
    expect(couch.d.lift).toBeGreaterThan(0.34);
  });
  it('kicks once per plunger stroke and ricochets off solid objects', () => {
    const bumper = drive(
      'bumper',
      () => 2,
      (_x, z) => (z < -3 ? 6 : -Infinity),
    );
    bumper.advance(1, { jump: true });
    expect(bumper.d.takeKick()).toBe(true);
    expect(bumper.d.takeKick()).toBe(false);
    bumper.advance(80, { moveZ: 1 });
    expect(bumper.c.heading).toBeCloseTo(Math.PI);
    expect(bumper.c.position.z).toBeGreaterThan(-3);
  });
  it('paddles across the shoreline and leaves dry-land vehicles at the edge', () => {
    const shore = (_x: number, z: number) => Math.max(-4, 1 + z * 0.2);
    const duck = drive('duck', shore),
      sofa = drive('sofa', shore);
    duck.advance(230, { moveZ: 1, jump: true });
    sofa.advance(230, { moveZ: 1 });
    expect(duck.d.submerged).toBe(true);
    expect(duck.c.speed).toBeGreaterThan(MIDWAY.duck.speed);
    expect(duck.c.position.y).toBe(0);
    expect(sofa.c.position.z).toBeGreaterThan(-6);
  });
  it('paints the driven route, breaks the ribbon on colour change or remount, and expires it', () => {
    const roller = drive('roller');
    roller.advance(120, { moveZ: 1 });
    const last = roller.d.trails.at(-1)!;
    roller.advance(1, { moveZ: 1, jump: true });
    expect(roller.d.trails.at(-1)!.color).not.toBe(last.color);
    expect(roller.d.trails.at(-1)!.start).toBe(true);
    roller.d.reset();
    roller.advance(1, { moveZ: 1 });
    expect(roller.d.trails.at(-1)!.start).toBe(true);
    roller.d.expirePaint(99);
    expect(roller.d.trails).toHaveLength(0);
  });
});
