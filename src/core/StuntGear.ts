import type { AbilityCommands } from '../gameplay';
import { forward, mul, sub, V, type Vec3 } from '../physics';
import type { Game, PlayerIntent } from './Game';

type StuntSound = 'jet-burst' | 'bubble-blow' | 'bubble-pop';

/** Transient effects of worn gear. All forces run on the fixed physics clock. */
export class StuntGear {
  jetAt = -Infinity;
  blowingAt = -Infinity;
  windmilling = false;
  bubble?: { handle: number; radius: number; position: Vec3; until: number };
  constructor(private game: Game, private sound: (type: StuntSound, position: Vec3) => void) {}

  reset(): void {
    this.bubble = undefined;
    this.windmilling = false;
    this.jetAt = this.blowingAt = -Infinity;
  }

  step(input: PlayerIntent, commands: AbilityCommands, dt: number): void {
    const g = this.game, goat = g.goat, worn = g.keepsakes.equipped, now = g.physics.time;
    if (!g.ambientLifeEnabled || goat.isRagdoll) { this.reset(); return; }
    const v = goat.torso.linvel();
    this.windmilling = worn.head === 'pinwheel-cap' && !!input.jump && !goat.locomotion.grounded &&
      !goat.locomotion.isClinging && v.y < -.45 && g.water.sample(goat.torso).fraction === 0;
    if (worn.back === 'soda-jumper' && commands.jump?.kind === 'flip') {
      const facing = forward(goat.locomotion.heading);
      const thrust = Math.max(0, 8 - v.x*facing.x - v.z*facing.z);
      this.kick(V(facing.x*thrust, Math.max(0, 8.6-v.y), facing.z*thrust));
      this.jetAt = now;
      this.sound('jet-burst', goat.torso.translation());
    } else if (this.windmilling) {
      // Brake progressively. Never turn the rotor into a source of upward flight.
      this.kick(V(0, Math.min(30*dt, Math.max(0, -1.85-v.y)), 0));
    }
    if (worn.back !== 'bubble-organ') { this.bubble = undefined; return; }
    if (commands.bleat) {
      this.blowingAt = now;
      this.sound('bubble-blow', goat.head.translation());
      if (!this.bubble) this.catchProp();
    }
    const bubble = this.bubble;
    if (!bubble) return;
    const body = g.physics.raw.getRigidBody(bubble.handle);
    if (!body || !body.isDynamic() || !g.propByBody.has(bubble.handle)) { this.bubble = undefined; return; }
    bubble.position = body.translation();
    if (now >= bubble.until) {
      this.sound('bubble-pop', bubble.position);
      this.bubble = undefined;
      return;
    }
    const speed = body.linvel();
    body.applyImpulse(mul(V(-speed.x*.8*dt, Math.min(32*dt, Math.max(0, 2.6-speed.y)),
      -speed.z*.8*dt), body.mass()), true);
  }

  private kick(delta: Vec3): void {
    for (const body of this.game.goat.bodies) body.applyImpulse(mul(delta, body.mass()), true);
  }

  private catchProp(): void {
    const g = this.game, from = g.goat.head.translation(), face = forward(g.goat.locomotion.heading);
    let nearest = 8;
    for (const [handle, prop] of g.propByBody) {
      const body = g.physics.raw.getRigidBody(handle);
      if (!body?.isEnabled() || !body.isDynamic() || handle === g.goat.interactions.tongueBody?.handle) continue;
      const radius = Math.hypot(prop.size.x,prop.size.y,prop.size.z)*.53;
      if (radius > 2.6) continue;
      const position = body.translation(), d = sub(position,from), distance = Math.hypot(d.x,d.y,d.z);
      if (distance >= nearest || distance < .01 || face.x*d.x+face.z*d.z < .35*Math.hypot(d.x,d.z)) continue;
      if (g.physics.raycast(from,d,distance,{predicate:c=>c.parent()?.isFixed()===true})) continue;
      nearest = distance;
      this.bubble = {handle, radius:Math.max(.55,radius), position, until:g.physics.time+2.4};
    }
  }
}
