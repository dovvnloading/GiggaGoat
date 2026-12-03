import { expect, it } from 'vitest';
import { applyPhysicsMaterial } from '../chaos/SurfaceSystem';
import { buildRapierColliders } from '../world/colliders';
import { generateIsland } from '../world/island';
import { gridSample } from '../world/terrain';
import { collisionGroups } from './CollisionGroups';
import { GoatRagdoll } from './GoatRagdoll';
import { PhysicsWorld } from './PhysicsWorld';
import { V } from './math';

const DT = 1 / 60;
const island = generateIsland({ seed: 'billy-isle', resolution: 193 });

async function marketCurb() {
  const world = await PhysicsWorld.create({ solverIterations: 8 });
  // Keep the actual production terrain and pavement meshes. Removing distant
  // props isolates the road contact from traffic and unrelated dynamic bodies.
  const floor = buildRapierColliders(world.raw, { ...island, colliders: island.colliders.slice(0, 1) });
  for (const collider of [floor.terrain, ...floor.paths]) {
    applyPhysicsMaterial(collider, 'grass');
    collider.setCollisionGroups(collisionGroups('terrain'));
  }
  // The Market service court approach crosses a 27 cm pavement lip near x147.6.
  const goat = new GoatRagdoll(world, {
    size: .6, position: V(150, gridSample(island, 150, 75.43), 75.43), yaw: Math.PI / 2,
  });
  for (let tick = 0; tick < 40; tick++) world.step(DT);
  goat.locomotion.setInput({ z: 1, cameraYaw: -Math.PI / 2, canClimb: false });
  return { world, goat, dispose: () => { goat.dispose(); world.dispose(); } };
}

function upwardVelocity(goat: GoatRagdoll): number {
  const bodies = goat.bodies;
  return bodies.reduce((momentum, body) => momentum + body.mass() * body.linvel().y, 0) /
    bodies.reduce((mass, body) => mass + body.mass(), 0);
}

it.each([0, Math.PI / 2, Math.PI, Math.PI * 1.5])(
  'walks over the real Market pavement lip without an airtime trick at gait phase %s',
  async phase => {
    const { world, goat, dispose } = await marketCurb();
    try {
      const landings: number[] = [];
      goat.events.on(event => { if (event.type === 'landed') landings.push(event.airtime); });
      goat.phase = phase;
      for (let tick = 0; tick < 130 && goat.torso.translation().x > 146.25; tick++) world.step(DT);
      expect(goat.torso.translation().x).toBeLessThanOrEqual(146.25);
      goat.locomotion.setInput({ z: 0 });
      for (let tick = 0; tick < 35; tick++) world.step(DT);
      expect(goat.locomotion.grounded).toBe(true);
      expect(goat.isRagdoll).toBe(false);
      // Game awards an airtime trick beyond .48 s. A passive curb contact
      // must remain below that existing gameplay threshold, at every stride.
      expect(Math.max(0, ...landings)).toBeLessThan(.48);
    } finally { dispose(); }
  },
);

it.each([false, true])('preserves a deliberate jump over the same curb (flip: %s)', async flip => {
  const { world, goat, dispose } = await marketCurb();
  try {
    for (let tick = 0; tick < 12; tick++) world.step(DT);
    expect(goat.locomotion.grounded).toBe(true);
    const launchY = goat.torso.translation().y;
    const landings: number[] = [];
    let jumps = 0, flips = 0;
    goat.events.on(event => {
      if (event.type === 'landed') landings.push(event.airtime);
      if (event.type === 'jumped') jumps++;
      if (event.type === 'flipped') flips++;
    });
    goat.locomotion.requestJump();
    let peak = launchY;
    for (let tick = 0; tick < 90; tick++) {
      if (flip && tick === 4) {
        goat.locomotion.requestFlip();
        expect(goat.locomotion.isFlipping).toBe(true);
      }
      world.step(DT);
      peak = Math.max(peak, goat.torso.translation().y);
    }
    expect(jumps).toBe(1);
    expect(flips).toBe(flip ? 1 : 0);
    expect(peak - launchY).toBeGreaterThan(.6);
    expect(Math.max(0, ...landings)).toBeGreaterThan(.48);
  } finally { dispose(); }
});

it('preserves upward flight from a ragdoll impact beside the same curb', async () => {
  const { world, goat, dispose } = await marketCurb();
  try {
    for (let tick = 0; tick < 12; tick++) world.step(DT);
    const launchY = goat.torso.translation().y;
    goat.balance.handleImpact(goat.mass * 8, null);
    expect(goat.isRagdoll).toBe(true);
    goat.torso.applyImpulse(V(0, goat.mass * 5, 0), true);
    let peak = launchY;
    for (let tick = 0; tick < 30; tick++) {
      world.step(DT);
      peak = Math.max(peak, goat.torso.translation().y);
    }
    expect(goat.isRagdoll).toBe(true);
    expect(goat.locomotion.grounded).toBe(false);
    expect(peak - launchY).toBeGreaterThan(.8);
  } finally { dispose(); }
});

it('preserves an intentional linked-body boost without consuming a controller jump', async () => {
  const { world, goat, dispose } = await marketCurb();
  try {
    for (let tick = 0; tick < 12; tick++) world.step(DT);
    expect(goat.locomotion.grounded).toBe(true);
    let jumps = 0;
    goat.events.on(event => { if (event.type === 'jumped') jumps++; });
    goat.applyVelocityChange(V(0, 9.5 - goat.torso.linvel().y, 0));
    goat.locomotion.update(0);
    expect(goat.locomotion.grounded).toBe(false);
    expect(goat.locomotion.jumpedFromSupport).toBe(false);
    // Isolate the suspension from gravity and drag: it must not remove any
    // launch momentum while the boost is still beside its recent support.
    const launched = upwardVelocity(goat);
    goat.balance.update(DT);
    expect(upwardVelocity(goat)).toBeCloseTo(launched, 6);
    world.step(DT);
    expect(goat.locomotion.grounded).toBe(false);
    expect(jumps).toBe(0);
  } finally { dispose(); }
});

it('restores passive support immediately when a grounded respawn clears an intentional lift', async () => {
  const { world, goat, dispose } = await marketCurb();
  try {
    for (let tick = 0; tick < 12; tick++) world.step(DT);
    expect(goat.locomotion.grounded).toBe(true);
    const bodies = goat.bodies;
    const velocities = bodies.map(body => ({ ...body.linvel() }));
    goat.applyVelocityChange(V(0, 9.5, 0));
    // A rescue restores the physical pose separately from the controller.
    // Restore this known supported pose without allowing the lift to expire.
    goat.resetForRespawn();
    bodies.forEach((body, index) => body.setLinvel(velocities[index]!, true));
    goat.locomotion.update(0);
    expect(goat.locomotion.grounded).toBe(true);
    // A subsequent contact kick carries no gameplay launch intent.
    for (const body of bodies) body.applyImpulse(V(0, body.mass() * 3.5, 0), true);
    goat.locomotion.update(0);
    const kicked = upwardVelocity(goat);
    goat.balance.update(DT);
    expect(upwardVelocity(goat)).toBeLessThan(kicked - .1);
  } finally { dispose(); }
});
