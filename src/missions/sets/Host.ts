import { Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../../world/types';
import { PI, abs, max, sin } from '../things/kit';
import { Arm, type Held } from './Limb';
import type { Puppet } from './Puppet';
import type { SetTools } from './set';

type V3 = readonly [number, number, number];
const UP = new Vector3(0, 1, 0);
/** The islander who gave the job, while their scenery is up: they watch the player, hop, point and hold things. Directions are their own: x to their left, y up, z ahead. */
export class Host {
  readonly left?: Arm; readonly right?: Arm; private readonly side = new Vector3(); private readonly ahead = new Vector3(); private readonly u = new Vector3(); private readonly f = new Vector3(); private readonly q = new Quaternion(); private readonly props: Held[] = []; private metre = 1;
  constructor(readonly puppet: Puppet, private readonly k: number) { puppet.pivot.rotation.order = 'YXZ'; this.left = Arm.of(puppet, 'left'); this.right = Arm.of(puppet, 'right'); }
  /** Asks for the islander until their model has loaded. */
  static when(tools: SetTools, id: string): () => Host | undefined { let host: Host | undefined; return () => { if (!host) { const p = tools.puppet(id); if (p) host = new Host(p, tools.k); } return host; }; }
  /** Call first each frame. */
  watch(player: Vec3, dt: number): void { this.puppet.face(player, dt); this.metre = this.k / max(1e-3, this.puppet.root.getWorldScale(this.u).y); this.puppet.root.getWorldQuaternion(this.q); this.ahead.set(0, 0, 1).applyQuaternion(this.q).applyAxisAngle(UP, this.puppet.pivot.rotation.y); this.side.set(1, 0, 0).applyQuaternion(this.q).applyAxisAngle(UP, this.puppet.pivot.rotation.y); }
  /** Bounces on the spot, `high` metres. */
  hop(time: number, high: number, rate = 1): void { this.puppet.pivot.position.y = abs(sin(time * PI * 2 * rate)) * high * this.metre; }
  lean(ahead: number, side = 0): void { this.puppet.pivot.rotation.x = ahead; this.puppet.pivot.rotation.z = side; }
  world(v: V3, out: Vector3): Vector3 { return out.copy(this.side).multiplyScalar(v[0]).addScaledVector(UP, v[1]).addScaledVector(this.ahead, v[2]).normalize(); }
  arm(which: 'left' | 'right', upper: V3, fore: V3, weight = 1): void { this[which]?.aim(this.world(upper, this.u), this.world(fore, this.f), weight); }
  /** Puts something in a hand. `turn` it with `face` or `along`. */
  give(which: 'left' | 'right', shift?: Vector3): Held | undefined { const held = this[which]?.give(shift); if (held) this.props.push(held); return held; }
  /** Turns a prop so its −z looks the way the islander does, then leans it by `pitch`, `yaw` and `rollBy`. */
  face(held: Held, turn: Quaternion): void { held.turn.setFromAxisAngle(UP, Math.atan2(this.ahead.x, this.ahead.z) + PI).multiply(turn); }
  /** Points a prop's own y along the forearm. */
  along(held: Held, which: 'left' | 'right'): void { const arm = this[which]; if (arm) held.turn.setFromUnitVectors(UP, this.f.copy(arm.fore.to).normalize()); }
  rest(dt: number): void { this.puppet.relax(dt); for (const a of [this.left, this.right]) if (a) a.upper.weight = a.fore.weight = a.upper.weight * max(0, 1 - dt * 5); }
  release(): void { for (const p of this.props) p.release(); this.left?.release(); this.right?.release(); }
}
