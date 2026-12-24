import { Bone, Matrix4, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three';

interface Limb { root: Object3D; mid: Object3D; end?: Object3D; bind?: Quaternion; tip: Vector3 }
const NAMES = { root: ['Arm', 'arm'], mid: ['ForeArm', 'forearm', 'Elbow'], end: ['Hand', 'hand', 'Wrist'] } as const;
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));

/** Reaches with somebody's arms after their own animation has run: a tray carried, a bite taken, a score held up. Sides are their own: 1 right, −1 left. */
export class Arms {
  private readonly limbs = new Map<number, Limb>(); private readonly head: Object3D | undefined; private readonly front: Object3D | undefined;
  private readonly a = new Vector3(); private readonly b = new Vector3(); private readonly c = new Vector3(); private readonly d = new Vector3(); private readonly e = new Vector3(); private readonly t = new Vector3();
  private readonly q = new Quaternion(); private readonly r = new Quaternion(); private readonly was = new Quaternion(); private readonly m = new Matrix4();
  /** `ahead` is which way the body looks along its own z: −1 for the player, 1 for islanders. */
  constructor(private readonly body: Object3D, private readonly ahead: 1 | -1 = 1) {
    const bones = new Map<string, Object3D>(), binds = new Map<Object3D, Quaternion>();
    body.traverse(o => { if (o instanceof Bone && !bones.has(o.name)) bones.set(o.name, o); });
    body.traverse(o => { if (o instanceof SkinnedMesh) o.skeleton.bones.forEach((bone, i) => { if (!binds.has(bone)) binds.set(bone, new Quaternion().setFromRotationMatrix(this.m.copy(o.skeleton.boneInverses[i]!).invert())); }); });
    const pick = (part: keyof typeof NAMES, side: number): Object3D | undefined => { for (const n of NAMES[part]) { const found = bones.get((side > 0 ? 'Right' : 'Left') + n) ?? bones.get(n + (side > 0 ? 'R' : 'L')); if (found) return found; } return undefined; };
    for (const side of [-1, 1]) { const root = pick('root', side), mid = pick('mid', side), end = pick('end', side); if (root && mid) this.limbs.set(side, { root, mid, end, bind: end && binds.get(end), tip: (end ?? mid).position.clone().multiplyScalar(end ? 1 : .95) }); }
    this.head = bones.get('Head') ?? bones.get('head'); this.front = bones.get('headfront');
  }
  get ready(): boolean { return this.limbs.size === 2; }
  private wrist(l: Limb, out: Vector3): Vector3 { return l.end ? l.end.getWorldPosition(out) : out.copy(l.tip).applyMatrix4(l.mid.matrixWorld); }
  /** Where a hand is now, in the world. Without a hand bone it is the end of the forearm. */
  hand(side: number, out: Vector3): Vector3 { const l = this.limbs.get(side); if (!l) return this.body.getWorldPosition(out); l.root.updateWorldMatrix(true, true); return this.wrist(l, out); }
  /** Roughly where food goes in. `far` is how far in front of the head bone the mouth is, in metres. */
  mouth(out: Vector3, far = .2): Vector3 {
    if (!this.head) return this.body.getWorldPosition(out).add(this.a.set(0, 1.2, 0)); this.head.updateWorldMatrix(true, true); this.body.getWorldQuaternion(this.q);
    if (this.front) return this.front.getWorldPosition(out); return this.head.getWorldPosition(out).add(this.a.set(0, .02, this.ahead * far).applyQuaternion(this.q));
  }
  private turn(bone: Object3D, from: Vector3, to: Vector3): void {
    if (from.lengthSq() < 1e-9 || to.lengthSq() < 1e-9) return; this.q.setFromUnitVectors(from.normalize(), to.normalize()); bone.parent!.getWorldQuaternion(this.r);
    bone.quaternion.premultiply(this.r).premultiply(this.q).premultiply(this.r.invert()); bone.updateWorldMatrix(false, true);
  }
  /** Puts a hand at a place in the world. `amount` blends from the animation, `out` swings the elbow away from the body, `palm` 1 turns it up under a tray. */
  reach(side: number, at: Vector3, amount = 1, { out = .5, palm = 0 }: { out?: number; palm?: number } = {}): void {
    const l = this.limbs.get(side); if (!l || amount <= .001) return; const { a, b, c, d, e, t } = this; l.root.updateWorldMatrix(true, true); const first = this.was.copy(l.root.quaternion).clone(), second = l.mid.quaternion.clone(), third = l.end?.quaternion.clone();
    l.root.getWorldPosition(a); l.mid.getWorldPosition(b); this.wrist(l, c); const upper = a.distanceTo(b), lower = b.distanceTo(c); if (upper < 1e-6 || lower < 1e-6) return;
    d.copy(at).sub(a); const far = clamp(d.length(), Math.abs(upper - lower) * 1.02 + 1e-5, (upper + lower) * .995); d.normalize(); t.copy(a).addScaledVector(d, far);
    this.body.getWorldQuaternion(this.q); e.set(side * out * -this.ahead, -1, -.25 * this.ahead).applyQuaternion(this.q); e.addScaledVector(d, -e.dot(d)).normalize();
    const cosine = clamp((upper * upper + far * far - lower * lower) / (2 * upper * far), -1, 1), sine = Math.sqrt(1 - cosine * cosine), elbow = a.clone().addScaledVector(d, cosine * upper).addScaledVector(e, sine * upper);
    this.turn(l.root, b.sub(a), elbow.sub(a)); l.mid.getWorldPosition(b); this.wrist(l, c); this.turn(l.mid, c.sub(b), t.clone().sub(b));
    if (palm && l.end && l.bind) {
      // Fingers carry on ahead, palm to the sky. In the bind pose the fingers point sideways and the back of the hand is up.
      this.body.getWorldQuaternion(this.q); const fingers = d.set(-side * .25 * -this.ahead, .1, this.ahead).applyQuaternion(this.q).normalize(), back = e.set(0, -palm, 0).addScaledVector(fingers, palm * fingers.y).normalize(), x = a.copy(fingers).multiplyScalar(side * -this.ahead), z = b.crossVectors(x, back);
      this.m.makeBasis(x, back, z); this.r.setFromRotationMatrix(this.m).multiply(l.bind); l.end.parent!.getWorldQuaternion(this.q).invert(); l.end.quaternion.copy(this.q.multiply(this.r)); l.end.updateWorldMatrix(false, true);
    }
    if (amount < 1) { l.root.quaternion.slerpQuaternions(first, l.root.quaternion.clone(), amount); l.mid.quaternion.slerpQuaternions(second, l.mid.quaternion.clone(), amount); if (l.end && third) l.end.quaternion.slerpQuaternions(third, l.end.quaternion.clone(), amount); l.root.updateWorldMatrix(false, true); }
  }
}
