import { Vector3 } from 'three';
import type { Vec3 } from '../../world/types';
import { PI, abs, max, min, sin, smoothstep } from '../things/kit';
import { Arm, Limb } from './Limb';
import type { Puppet } from './Puppet';

export type Step = 'jump' | 'bleat' | 'headbutt' | 'lick' | 'flop';
/** How long each move takes to show, in seconds. */
const LONG: Record<Step, number> = { jump: 1.05, bleat: 1.15, headbutt: 1.1, lick: 1.2, flop: 2 }, REST = 1.5;
const { exp } = Math, V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);

/** An islander who shows a dance move, waits for the player to copy it, and shows it again. In between they keep the beat. */
export class Dancer {
  private readonly left?: Arm; private readonly right?: Arm; private readonly head?: Limb; private t = 0; private move?: Step; private cheer = 9; private sigh = 9;
  constructor(private readonly puppet: Puppet) {
    puppet.pivot.rotation.order = 'YXZ'; this.left = Arm.of(puppet, 'left'); this.right = Arm.of(puppet, 'right'); const head = puppet.bone(/^head$/i); if (head) this.head = new Limb(head, V(0, .2, 0));
  }
  /** The player got it right. */
  yes(): void { this.cheer = 0; }
  no(): void { this.sigh = 0; }
  /** Starts the show from the top. */
  again(): void { this.t = -.45; }
  /** `metre` is a metre in the islander's own units. Returns how far through the move they are, or 0 between moves. */
  update(dt: number, move: Step | undefined, beat: number, player: Vec3, metre: number, calm: boolean): number {
    const { pivot } = this.puppet; if (move !== this.move) { this.move = move; this.again(); } this.t += dt; this.cheer += dt; this.sigh += dt; this.puppet.face(player, dt, 6);
    const long = move ? LONG[move] : 0, cycle = long + REST; if (this.t > cycle) this.t -= cycle; const on = !!move && this.t >= 0 && this.t < long && this.cheer > .55, t = on ? this.t / long : 0, in_ = on ? smoothstep(t, 0, .16) * (1 - smoothstep(t, .84, 1)) : 0;
    // Between moves: knees and shoulders on the beat.
    const part = beat % 1, sway = sin(beat * PI) * (1 - in_) * (calm ? .5 : 1), dip = abs(sin(part * PI)) * .045 * (1 - in_);
    const x = sway * .06; let y = 0, z = 0, pitch = .03 * sin(beat * PI * 2) * (1 - in_), lean = sway * .09, squash = -dip;
    const l = V(.7, -.75, .35), lf = V(.15, .1, 1), r = V(-.7, -.75, .35), rf = V(-.15, .1, 1); lf.y += sway * .7; rf.y -= sway * .7; let nod = 0;
    if (on) switch (move) {
      case 'jump': { const crouch = smoothstep(t, 0, .22) * (1 - smoothstep(t, .22, .32)), air = max(0, min(1, (t - .26) / .46)), land = t > .72 ? exp(-(t - .72) * 16) : 0; y = 4 * air * (1 - air) * .62; squash = -.2 * crouch - .16 * land + (air > 0 && air < 1 ? .06 : 0); const up = smoothstep(t, .24, .36) * (1 - smoothstep(t, .66, .8)); l.lerp(V(.45, 1, .1), up); r.lerp(V(-.45, 1, .1), up); lf.lerp(V(.3, 1, 0), up); rf.lerp(V(-.3, 1, 0), up); break; }
      case 'bleat': { const wind = smoothstep(t, 0, .2) * (1 - smoothstep(t, .26, .36)), out = smoothstep(t, .28, .4) * (1 - smoothstep(t, .82, .96)); pitch = -.22 * wind + .24 * out + .02 * sin(t * 90) * out; nod = -.5 * out; z = .1 * out; l.lerp(V(.55, -.35, .75), in_); r.lerp(V(-.55, -.35, .75), in_); lf.lerp(V(-.42, .9, .25), in_); rf.lerp(V(.42, .9, .25), in_); squash = -.05 * wind + .03 * out; break; }
      case 'headbutt': { const wind = smoothstep(t, 0, .3) * (1 - smoothstep(t, .34, .44)), go = smoothstep(t, .36, .5) * (1 - smoothstep(t, .66, .92)); z = -.28 * wind + .62 * go; pitch = .16 * wind + .72 * go; nod = .55 * go; squash = -.1 * wind; l.lerp(V(.45, -.35, -1), in_); r.lerp(V(-.45, -.35, -1), in_); lf.lerp(V(.2, -.2, -1), in_); rf.lerp(V(-.2, -.2, -1), in_); break; }
      case 'lick': { const reach = smoothstep(t, .12, .36) * (1 - smoothstep(t, .58, .72)), pull = smoothstep(t, .58, .72) * (1 - smoothstep(t, .8, .98)); pitch = .36 * reach - .16 * pull; z = .24 * reach - .06 * pull; nod = -.3 * reach; squash = -.07 * reach; r.lerp(V(-.12, .12, 1), max(reach, .4 * pull)); rf.lerp(V(.05, .16, 1), reach).lerp(V(.3, .8, .4), pull); l.lerp(V(.6, -.7, -.3), in_); lf.lerp(V(-.6, -.5, .4), in_); break; }
      case 'flop': { const back = smoothstep(t, .12, .3) * (1 - smoothstep(t, .78, .96)); const bump = t > .3 && t < .55 ? abs(sin((t - .3) * 26)) * exp(-(t - .3) * 14) * .12 : 0; pitch = -1.5 * back; y = .13 * back + bump; z = .35 * back; l.lerp(V(1, .25, -.1), in_); r.lerp(V(-1, .25, -.1), in_); lf.lerp(V(1, .3, 0), in_); rf.lerp(V(-1, .3, 0), in_); break; }
      default:
    }
    if (this.cheer < .9) { const c = smoothstep(this.cheer, 0, .12) * (1 - smoothstep(this.cheer, .6, .9)); y += abs(sin(this.cheer * 7)) * .16 * c; l.lerp(V(.4, 1, .2), c); r.lerp(V(-.4, 1, .2), c); lf.lerp(V(.1, 1, .2), c); rf.lerp(V(-.1, 1, .2), c); }
    if (this.sigh < 1.1) { const c = smoothstep(this.sigh, 0, .15) * (1 - smoothstep(this.sigh, .8, 1.1)); lean += sin(this.sigh * 14) * .07 * c; nod += .3 * c; }
    pivot.position.set(this.turned(x, z, 'x') * metre, y * metre, this.turned(x, z, 'z') * metre); pivot.rotation.x = pitch; pivot.rotation.z = lean; const wide = 1 - squash * .5; pivot.scale.set(wide, 1 + squash, wide);
    // Arms follow the body as it tips, so they are aimed in the body's own space.
    const q = pivot.getWorldQuaternion(this.puppet.root.quaternion.clone()); for (const v of [l, lf, r, rf]) v.normalize().applyQuaternion(q); this.left?.aim(l, lf, .85); this.right?.aim(r, rf, .85);
    if (this.head) { this.head.weight = 1; this.head.to.set(sway * .1, 1, nod).normalize().applyQuaternion(q); }
    return on ? t : 0;
  }
  /** From the body's sideways and forwards into its parent's axes. */
  private turned(x: number, z: number, axis: 'x' | 'z'): number { const a = this.puppet.pivot.rotation.y; return axis === 'x' ? x * Math.cos(a) + z * Math.sin(a) : -x * Math.sin(a) + z * Math.cos(a); }
  /** Stands easy again. */
  rest(dt: number): void { this.puppet.relax(dt); for (const arm of [this.left, this.right]) if (arm) arm.upper.weight = arm.fore.weight = arm.upper.weight * Math.max(0, 1 - dt * 5); if (this.head) this.head.weight *= Math.max(0, 1 - dt * 5); }
  release(): void { this.left?.release(); this.right?.release(); this.head?.release(); }
}
