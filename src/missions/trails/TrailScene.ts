import * as T from 'three';
import type { Game } from '../../core/Game';
import { rearWheels } from '../../core/MidwayRides';
import type { TrailId } from '../catalogue';
import type { MissionFrame, MissionSound } from '../MissionScene';
import { Butterflies, Coins, Hearts, Notes, Popcorn } from './bits';
import type { Trail, TrailFrame } from './flock';
import { Gilded } from './gilded';
import { Golden, Lightning } from './ground';
import { Bubbles, Comet, Fireflies, Rainbow } from './light';
import { HotSauce } from './sauce';
import { Stepper } from './steps';

const MAKE: Record<TrailId, (paint: T.Material) => Trail> = {
  butterflies: p => new Butterflies(p), popcorn: p => new Popcorn(p), hearts: p => new Hearts(p), comet: () => new Comet(), lightning: () => new Lightning(), bubbles: () => new Bubbles(),
  rainbow: () => new Rainbow(), coins: p => new Coins(p), fireflies: p => new Fireflies(p), notes: p => new Notes(p), golden: () => new Golden(), 'hot-sauce': p => new HotSauce(p),
};
/** Draws whichever trail the player has switched on, behind the goat, Roman or whatever he is driving. */
export class TrailScene {
  readonly root = new T.Group();
  private readonly made = new Map<TrailId, Trail>(); private readonly steps = new Stepper(); private readonly gilded = new Gilded(); private id?: TrailId;
  constructor(private readonly game: Game, private readonly paint: T.Material, private readonly sound: MissionSound) { this.root.name = 'Trails'; }

  update(frame: MissionFrame): void {
    const { game } = this, id = frame.active ? game.missions.trail : undefined;
    this.gilded.update(frame.goat, id === 'golden', frame.dt);
    if (id !== this.id) { const old = this.id && this.made.get(this.id); if (old) { old.clear(); old.root.visible = false; } this.id = id; if (id) this.current(id).root.visible = true; }
    if (!id) return;
    const trail = this.current(id), { travel, goat } = game, ride = travel?.active ? travel.craft[travel.active] : undefined;
    const now: TrailFrame = { time: frame.time, dt: frame.dt, motion: this.steps.motion, night: frame.night, calm: frame.reducedMotion, camera: frame.camera, pluck: (at, power) => this.sound(id === 'notes' ? 'wonder-music-box' : 'wonder-sparkle', at, power, id === 'notes' ? .6 : .5) };
    // In the sea a trail floats: it is laid on the surface, not on the bottom.
    const at = ride?.position ?? frame.player, sea = game.water?.seaLevel, wet = sea !== undefined && at.y < sea;
    this.steps.update(wet ? { x: at.x, y: sea, z: at.z } : at, ride?.heading ?? frame.heading, ride?.scale ?? frame.size, ride ? Math.abs(ride.vertical) < 1.2 : ((wet || goat.locomotion.grounded) && !goat.isRagdoll), ride ? 'wheel' : frame.isRoman ? 'boot' : 'hoof', frame.dt, step => trail.step?.({ ...step, wet }, now), ride && rearWheels(ride.kind));
    trail.update(now);
  }
  private current(id: TrailId): Trail { let trail = this.made.get(id); if (!trail) { this.made.set(id, trail = MAKE[id](this.paint)); this.root.add(trail.root); } return trail; }
  dispose(): void { this.made.forEach(t => t.dispose()); this.made.clear(); this.root.removeFromParent(); }
}
