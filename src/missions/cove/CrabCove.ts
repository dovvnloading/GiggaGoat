import { RAPIER } from '../../physics';
import { terrainSurfaceHeight } from '../../world/terrain';
import type { Vec2, Vec3 } from '../../world/types';
import type { Game } from '../../core/Game';
import type { CoveSite } from './place';

/** His shell is this wide, in metres on the full-size island. */
export const CLAWD = { radius: 2.1, height: 3.3 } as const;
/** Seconds to come up and walk ashore, and to go back. */
export const RISE = 6.4, SINK = 4.2;
const LEAVE = 46;

export type CoveCue = { type: 'bonk' | 'rise' | 'land' | 'sink'; position: Vec3 };

/** King Clawd, and the coconut tree that wakes him up. */
export class CrabCove {
  readonly listeners = new Set<(cue: CoveCue) => void>();
  /** 0 asleep on the sea bed, 1 standing at the water's edge. */
  rise = 0;
  awake = false;
  /** Physics time of the last thump on the trunk. */
  shaken = -Infinity;
  private readonly shell: InstanceType<typeof RAPIER.Collider>;

  constructor(private readonly game: Game, readonly site: CoveSite) {
    const { tree, stand, scale: k } = site, world = game.physics.raw;
    // The trunk leans inland a touch, so the solid part follows its lowest two metres.
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.6 * k, .3 * k).setTranslation(tree.x, tree.y + 1.4 * k, tree.z).setFriction(.8));
    this.shell = world.createCollider(RAPIER.ColliderDesc.cylinder(CLAWD.height * .42 * k, CLAWD.radius * .86 * k)
      .setTranslation(stand.x, stand.y + CLAWD.height * .42 * k, stand.z).setFriction(.6));
    this.shell.setEnabled(false);
    game.travel.block({ x: tree.x, z: tree.z, hx: .35 * k, hz: .35 * k, base: tree.y, top: tree.y + 3 * k });
  }
  /** Up, settled, and in a mood to talk. */
  get up(): boolean { return this.awake && this.rise >= 1; }
  get position(): Vec3 { return this.site.stand; }
  /** Dry beach behind the tree. */
  get sand(): Vec3 {
    const { tree, heading, scale: k } = this.site, x = tree.x - Math.sin(heading) * 2.1 * k, z = tree.z + Math.cos(heading) * 2.1 * k;
    return { x, y: terrainSurfaceHeight(this.game.island, x, z), z };
  }

  private emit(type: CoveCue['type'], position: Vec3): void { for (const listener of this.listeners) listener({ type, position: { ...position } }); }

  /** One good headbutt to the trunk. Returns true when the tree was hit. */
  noteHeadbutt(feet: Vec3, facing: Vec2, reach: number): boolean {
    const { tree, scale: k } = this.site, dx = tree.x - feet.x, dz = tree.z - feet.z;
    const along = dx * facing.x + dz * facing.z, side = Math.abs(dx * facing.z - dz * facing.x);
    if (along < -.3 * k || along > reach + 1.1 * k || side > 1.1 * k + .3 * this.game.goat.size || Math.abs(tree.y - feet.y) > 2.4 * k) return false;
    this.shaken = this.game.physics.time;
    this.emit('bonk', tree);
    if (!this.awake) {
      this.awake = true;
      this.emit('rise', { ...this.site.bed, y: this.game.island.seaLevel });
    }
    return true;
  }

  /** Anyone standing on his spot is shouldered up the beach, never pinned. */
  private nudge(feet: Vec3): void {
    const { stand, heading, scale: k } = this.site, { torso } = this.game.goat, v = torso.linvel(), d = Math.hypot(feet.x - stand.x, feet.z - stand.z);
    const x = d > .3 * k ? (feet.x - stand.x) / d : -Math.sin(heading), z = d > .3 * k ? (feet.z - stand.z) / d : Math.cos(heading), along = v.x * x + v.z * z, want = 3.4 * k;
    if (along < want) torso.setLinvel({ x: v.x + x * (want - along), y: v.y, z: v.z + z * (want - along) }, true);
  }

  /** `busy` keeps him ashore while the goat is out on his job. */
  tick(feet: Vec3, dt: number, busy: boolean): void {
    const { stand, scale: k } = this.site, away = Math.hypot(feet.x - stand.x, feet.z - stand.z) / k;
    if (busy) this.awake = true;
    else if (this.awake && this.rise >= 1 && away > LEAVE) {
      this.awake = false;
      this.emit('sink', stand);
    }
    const before = this.rise;
    this.rise = Math.max(0, Math.min(1, before + (this.awake ? dt / RISE : -dt / SINK)));
    if (before < 1 && this.rise >= 1) this.emit('land', stand);
    if (this.awake && this.rise > .62 && away < CLAWD.radius + .55 + .5 * this.game.goat.size && !this.shell.isEnabled()) this.nudge(feet);
    // His shell only turns solid once nobody is standing where it goes.
    const solid = this.up && (this.shell.isEnabled() || away > CLAWD.radius + .5 + .5 * this.game.goat.size);
    if (solid !== this.shell.isEnabled()) this.shell.setEnabled(solid);
  }
}
