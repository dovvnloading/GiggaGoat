import * as T from 'three';
import type { Game } from '../../core/Game';
import type { SparkPool } from '../../core/wonder-effects';
import type { MissionFrame } from '../MissionScene';
import { Balloons } from './Balloons';
import { Boombox } from './Boombox';
import { Fist } from '../sets/Fist';
import { Chicken } from './Chicken';
import { ConfettiCannon, Streamers } from './ConfettiCannon';

const { sin, cos, exp, PI, random, max } = Math, PARTY = [0xffc62e, 0xff5d8f, 0x7a4cff, 0x57d8e8, 0x9be23c], SHOW = 1.8;
/** Draws the four toys islanders give away: in the goat's mouth, in Roman's hand, in the air or on the ground. */
export class ToyScene {
  readonly root = new T.Group();
  private boombox?: Boombox; private balloons?: Balloons; private chicken?: Chicken; private cannon?: ConfettiCannon; private streamers?: Streamers;
  private readonly hand = new T.Vector3(); private readonly spot = new T.Vector3(); private readonly aim = new T.Vector3(); private readonly puff: T.Mesh<T.TorusGeometry, T.MeshStandardMaterial>;
  private picked = ''; private pickedAt = -99; private dropped = 0; private home = -99; private hit = -99; private bonks = 0; private shotAt = -99; private wasFlying = false;
  constructor(private readonly game: Game, private readonly paint: T.Material, private readonly paper: SparkPool, private readonly glints: SparkPool) {
    this.root.name = 'Gift toys'; this.puff = new T.Mesh(new T.TorusGeometry(1, .34, 16, 48), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, depthWrite: false, roughness: 1, emissive: 0x777777 })); this.puff.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ndiffuseColor.a *= pow(max(0., dot(normalize(vNormal), normalize(vViewPosition))), 2.);'); }; this.puff.visible = false; this.root.add(this.puff);
  }
  update(f: MissionFrame): void {
    const { toys } = this.game, gifts = toys?.gifts; if (!gifts) return; const { time, dt, size, heading } = f, id = toys.selected.id;
    if (!f.active) { this.root.visible = false; this.streamers?.clear(); return; } this.root.visible = true;
    if (id !== this.picked) { if (this.picked) this.pickedAt = time; this.picked = id; }
    const riding = !!this.game.travel?.active, showing = time - this.pickedAt < SHOW && !riding, floating = gifts.float > 0, shot = gifts.shot, fired = shot ? time - shot.at : 99, shooting = fired >= 0 && fired < 1.2, flying = !!gifts.chicken;
    if (this.wasFlying && !flying) this.home = time; this.wasFlying = flying; const caught = time - this.home;
    const chickenHeld = !flying && (caught < .9 || (showing && id === 'chicken')), cannonHeld = shooting || (showing && id === 'confetti'), held = floating || chickenHeld || cannonHeld || (showing && (id === 'boombox' || id === 'balloons')), roman = this.grip(f, held), sn = sin(heading), cs = cos(heading);

    // Boombox: shown in the hand when picked, then stood on the ground for the song.
    const box = gifts.boombox; if (box) { const b = this.boombox ??= this.add(new Boombox(this.paint)); if (!this.dropped) this.dropped = time; b.root.visible = true; b.root.position.set(box.position.x, box.position.y, box.position.z); b.root.rotation.set(0, -box.heading + PI + .5, 0); b.root.scale.setScalar(1.05 * size); b.update(time - this.dropped, time - gifts.thumpAt, gifts.beats + 1, time, f.reducedMotion);
      if (time - gifts.thumpAt < dt * 1.5) for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2 + random() * .3; this.glints.emit({ x: box.position.x + cos(a) * .7 * size, y: box.position.y + .05, z: box.position.z + sin(a) * .7 * size, vx: cos(a) * 2.6, vy: .5 + random() * .5, vz: sin(a) * 2.6, life: .55, size: (.02 + random() * .035) * size, colour: 0xcdbb97, gravity: 1.2, drag: 3, grow: 1 }); }
    } else { this.dropped = 0; const show = showing && id === 'boombox'; if (show) { const b = this.boombox ??= this.add(new Boombox(this.paint)); b.update(9, 2, 8, time, true); this.carry(b.root, f, roman ? [0, -.48, 0] : [0, -.45, 0], roman ? .62 : .58); b.root.rotation.y += roman ? PI / 2 : 0; } if (this.boombox) this.boombox.root.visible = show; }

    // Balloons.
    if (floating || (showing && id === 'balloons')) { const b = this.balloons ??= this.add(new Balloons(this.paint)); b.root.visible = true; for (const p of b.update(this.hand, size, floating ? gifts.float : 7.5, time, dt)) for (let i = 0; i < 12; i++) { const a = random() * 7, u = random() * 2 - .4; this.paper.emit({ x: p.at.x, y: p.at.y, z: p.at.z, vx: cos(a) * 3, vy: u * 3, vz: sin(a) * 3, life: .8, size: .11 * size, colour: p.colour.getHex(), gravity: 7, drag: 2, spin: 9 }); } } else if (this.balloons) { this.balloons.root.visible = false; this.balloons.rest(); }

    // Rubber chicken.
    if (flying || chickenHeld) { const c = this.chicken ??= this.add(new Chicken(this.paint)), bird = gifts.chicken; c.root.visible = true; if (bird) { if (bird.bonks !== this.bonks) { this.bonks = bird.bonks; if (bird.bonks) this.hit = time; } const v = bird.velocity; c.root.position.set(bird.position.x, bird.position.y, bird.position.z); c.root.rotation.set(-time * 15, -Math.atan2(v.x, -v.z), 0, 'YXZ'); c.update(time, dt, 1, 1.2, exp(-(time - this.hit) * 9)); c.root.scale.multiplyScalar(size * 1.05); }
      else { c.update(time, dt, caught < .4 ? .6 * (1 - caught / .4) : 0, .5 * sin(time * 6) * (f.reducedMotion ? .3 : 1), .5 * exp(-max(0, caught) * 8)); const keep = c.root.scale.clone(); this.carry(c.root, f, [0, -.1, 0], 1); c.root.scale.copy(keep).multiplyScalar(size * (roman ? .8 : .9)); c.root.rotation.z = roman ? 0 : .1 * sin(time * 5); } if (!bird) this.bonks = 0;
    } else if (this.chicken) this.chicken.root.visible = false;

    // Confetti cannon: jumps back, blows a smoke ring, and rains paper.
    if (cannonHeld) { const c = this.cannon ??= this.add(new ConfettiCannon(this.paint)), kick = c.update(shooting ? fired : 9, time); c.root.visible = true; if (shot && shooting) this.aim.set(shot.facing.x, shot.facing.y, shot.facing.z); else this.aim.set(sn, .12, -cs); const k = size * (roman ? .85 : 1); c.root.position.copy(this.hand); c.root.rotation.set(Math.asin(T.MathUtils.clamp(this.aim.y, -1, 1)) + kick * .5, -Math.atan2(this.aim.x, -this.aim.z), 0, 'YXZ'); this.spot.set(0, .25, .2 * kick).multiplyScalar(k).applyEuler(c.root.rotation); c.root.position.add(this.spot); c.root.scale.multiplyScalar(k); } else if (this.cannon) this.cannon.root.visible = false;
    if (shot && shot.at !== this.shotAt && shooting) { this.shotAt = shot.at; const s = this.streamers ??= this.add(new Streamers()), a = this.aim; this.spot.copy(this.cannon!.root.position).addScaledVector(a, .55 * size); s.fire(this.spot, a, size, f.player.y); this.puff.position.copy(this.spot); this.puff.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), a);
      for (let i = 0; i < 90; i++) { const r = (): number => (random() - .5) * 2, v = (7 + random() * 8) * size; this.paper.emit({ x: this.spot.x, y: this.spot.y, z: this.spot.z, vx: (a.x + r() * .4) * v, vy: (a.y + .25 + r() * .35) * v, vz: (a.z + r() * .4) * v, life: 2.4 + random() * 1.6, size: (.1 + random() * .1) * size, colour: PARTY[i % 5]!, gravity: 3.4, drag: 1.9, spin: 7 }); } }
    this.streamers?.update(dt, size); const ring = time - this.shotAt; this.puff.visible = ring >= 0 && ring < .8; if (this.puff.visible) { this.puff.position.addScaledVector(this.aim, dt * 4.5 * exp(-ring * 3) * size); const g = (.2 + ring * .75) * size; this.puff.scale.set(g, g, g * (1 - ring * .6)); this.puff.material.opacity = .75 * (1 - ring / .8); }
  }
  /** Roman's fist, or between the goat's teeth. */
  private fist?: Fist; private body?: T.Object3D;
  private grip(f: MissionFrame, held: boolean): boolean {
    const roman = f.hold?.(held, this.hand) ?? false, { gifts, selected } = this.game.toys;
    // Balloons pull upwards, so Roman holds them over his head.
    if (f.isRoman && f.goat && this.body !== f.goat) { this.fist?.release(); this.body = f.goat; this.fist = new Fist(f.goat); }
    if (f.isRoman && this.fist?.update(f.dt, held && (gifts.float > 0 || selected.id === 'balloons'), f.heading, f.size, sin(f.time * 2), this.hand, 'up')) return true;
    if (roman) { this.hand.x += sin(f.heading) * .085 * f.size; this.hand.z -= cos(f.heading) * .085 * f.size; return true; }
    f.mounts.head.updateWorldMatrix(true, false); this.hand.set(0, MOUTH[0], MOUTH[1]).applyMatrix4(f.mounts.head.matrixWorld); return false;
  }
  private carry(root: T.Object3D, f: MissionFrame, off: readonly [number, number, number], scale: number): void { root.visible = true; root.rotation.set(0, -f.heading, 0); root.scale.setScalar(scale * f.size); this.spot.set(...off).multiplyScalar(f.size).applyEuler(root.rotation); root.position.copy(this.hand).add(this.spot); }
  private add<A extends { root: T.Object3D }>(toy: A): A { this.root.add(toy.root); return toy; }
  dispose(): void { this.fist?.release(); this.boombox?.dispose(); this.balloons?.dispose(); this.chicken?.dispose(); this.cannon?.dispose(); this.streamers?.dispose(); this.puff.geometry.dispose(); this.puff.material.dispose(); this.root.removeFromParent(); }
}
/** Up and forward from the crown to the front teeth, in the head socket's own space. */
const MOUTH = [-.4, .09] as const;
