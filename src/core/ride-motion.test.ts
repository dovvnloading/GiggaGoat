import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Game, type PlayerIntent } from './Game';
import { craftRotation, type Ride } from './IslandTravel';
import { conjugate, inverseRotate, multiplyRotation, sub, type Quat, type Vec3 } from '../physics/math';

/** Rider torso expressed in the drawn vehicle's frame. */
function riderInCraft(game: Game, id: Ride, alpha: number): Vec3 {
  const pose = game.travel.pose(id, alpha);
  const torso = game.physics.getInterpolatedTransform(game.goat.torso, alpha).translation;
  // Wheelie lift and boat heave raise the whole rig vertically, as in TravelVisuals.
  const base = { ...pose.position, y: pose.position.y + pose.lift * pose.scale + pose.bob };
  return inverseRotate(craftRotation(pose), sub(torso, base));
}

function spread(points: Vec3[]): number {
  let worst = 0;
  for (const a of points) for (const b of points) worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
  return worst;
}

const angle = (q: Quat) => 2 * Math.acos(Math.min(1, Math.abs(q.w)));

describe('ride motion: vehicle, rider and camera share one interpolated pose', () => {
  let game: Game;
  beforeAll(async () => {
    game = await Game.create();
  });
  afterEach(() => {
    if (game.travel.active) game.leaveRide(true);
  });
  afterAll(() => game.dispose());

  const trips: Array<[Ride, (tick: number) => PlayerIntent]> = [
    // A climbing, banking floatplane turn is where the pilot used to slide out of the cockpit.
    // Roll into the turn inside the sampled ticks, so a seat that ignored bank would drift.
    ['plane', tick => tick < 322 ? { moveZ: 1, glide: true } : { moveZ: 1, moveX: 1, glide: true }],
    ['boat', tick => ({ moveZ: 1, moveX: tick > 120 ? -0.6 : 0 })],
    ['balloon', () => ({ jump: true, moveZ: 1, moveX: 0.5 })],
    ['tram', () => ({})],
    ['tub', tick => ({ moveZ: 1, moveX: tick % 90 < 45 ? 0.7 : -0.7 })],
  ];

  it.each(trips)('keeps the %s rider fixed in its seat at every render alpha', (id, intent) => {
    expect(game.boardRide(id)).toBe(true);
    for (let tick = 0; tick < 320; tick++) game.step(intent(tick));
    const samples: Vec3[] = [];
    for (let tick = 0; tick < 24; tick++) {
      game.step(intent(320 + tick));
      for (const alpha of [0, 0.25, 0.5, 0.75, 1]) samples.push(riderInCraft(game, id, alpha));
    }
    const craft = game.travel.craft[id];
    if (id === 'plane') {
      expect(craft.position.y).toBeGreaterThan(game.water.seaLevel + 8);
      expect(Math.abs(craft.bank)).toBeGreaterThan(0.3);
    }
    if (id !== 'tram') expect(Math.abs(craft.speed)).toBeGreaterThan(1);
    // Previously the hull was drawn at the latest tick while the ragdoll lagged by up to a tick
    // (0.6 m at floatplane speed), and the seat ignored bank, pitch and swell.
    expect(spread(samples), id).toBeLessThan(0.02);
  });

  it('carries the rider square to the hull, not in the pose it boarded in', () => {
    game.respawn();
    for (let i = 0; i < 40; i++) game.step({ moveZ: 1, moveX: 0.8, sprint: true });
    expect(game.boardRide('plane')).toBe(true);
    for (let i = 0; i < 300; i++) game.step({ moveZ: 1, glide: true, moveX: i > 240 ? 1 : 0 });
    const relative = multiplyRotation(conjugate(game.travel.riderRotation()), game.goat.torso.rotation());
    expect(angle(relative)).toBeLessThan(1e-3);
    for (const body of game.goat.bodies) {
      const local = multiplyRotation(conjugate(game.travel.riderRotation()), body.rotation());
      expect(angle(local)).toBeLessThan(1e-3);
    }
  });

  it('blends heading along the short way round and settles after boarding and landing', () => {
    expect(game.boardRide('boat')).toBe(true);
    const boat = game.travel.craft.boat;
    for (const alpha of [0, 0.5, 1]) {
      const pose = game.travel.pose('boat', alpha);
      expect(pose.position.x).toBeCloseTo(boat.home.x, 6);
      expect(pose.heading).toBeCloseTo(boat.homeHeading, 6);
    }
    for (let i = 0; i < 200; i++) game.step({ moveZ: 1, moveX: 1 });
    const before = game.travel.pose('boat', 0).heading, after = game.travel.pose('boat', 1).heading;
    expect(after).toBeCloseTo(boat.heading, 9);
    expect(Math.abs(after - before)).toBeLessThan(0.1);
    expect(Math.abs(game.travel.pose('boat', 0.5).heading - (before + after) / 2)).toBeLessThan(1e-9);
    game.leaveRide(true);
    for (const alpha of [0, 0.5]) expect(game.travel.pose('boat', alpha).position.x).toBeCloseTo(boat.home.x, 6);
  });

  it('draws the shopping cart rider on the same tick as the cart', () => {
    game.cart.recall();
    game.teleport({ ...game.cart.home, z: game.cart.home.z + 2.4 });
    expect(game.interactCart()).toBe(true);
    const samples: Vec3[] = [];
    for (let tick = 0; tick < 90; tick++) {
      game.step({ moveZ: 1, moveX: tick > 40 ? 0.6 : 0 });
      if (tick < 30) continue;
      for (const alpha of [0, 0.5, 1]) {
        const cart = game.physics.getInterpolatedTransform(game.cart.body, alpha);
        const torso = game.physics.getInterpolatedTransform(game.goat.torso, alpha).translation;
        samples.push(inverseRotate(cart.rotation, sub(torso, cart.translation)));
      }
    }
    const speed = game.cart.body.linvel();
    expect(Math.hypot(speed.x, speed.z)).toBeGreaterThan(0.5);
    expect(spread(samples)).toBeLessThan(0.02);
    game.interactCart();
  });
});
