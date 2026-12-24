import * as T from 'three';
import { Clay, noise } from '../Clay';
import { GOAT, Poser, ROMAN } from '../sets/Pose';
import { Portrait, masterpiece, onKeep, signature } from '../sets/Portrait';

const { PI, sin, cos, abs, max } = Math, TAU = PI * 2, ink = (hex: number): T.Color => new T.Color(hex), W = 1.52, H = 1.14;
/** A carved gilt frame, a brass plate and a picture light. The painting faces −z. */
function frame(): T.BufferGeometry {
  const c = new Clay(), gold = ink(0xe2b04a), deep = ink(0x7e4f16), profile = [[0, -.012], [.012, .012], [.03, .014], [.04, .034], [.07, .056], [.1, .05], [.118, .03], [.13, .034], [.146, .02], [.15, -.03]] as const;
  // One moulding swept round all four sides with mitred corners and a running leaf.
  for (const [hx, hy, turn] of [[W / 2, H / 2, 0], [H / 2, W / 2, PI / 2], [W / 2, H / 2, PI], [H / 2, W / 2, -PI / 2]] as const) c.place([0, 0, 0], [0, 0, turn]).surface(150, 27, (u, v, p) => {
    const s = u * 2 - 1, at = v * (profile.length - 1), i = Math.min(profile.length - 2, Math.floor(at)), t = at - i, a = profile[i]!, b = profile[i + 1]!, out = a[0] + (b[0] - a[0]) * t, up = a[1] + (b[1] - a[1]) * t, long = s * (hx + out), leaf = Math.exp(-(((out - .075) / .024) ** 2)) * .012 * abs(sin(long * 34)) ** .6, bead = Math.exp(-(((out - .024) / .007) ** 2)) * .006 * abs(sin(long * 90)); p.set(long, hy + out, -(up + leaf + bead));
  }, (_, v, p) => gold.clone().lerp(deep, .55 * noise(p.x * 14, p.y * 14, p.z * 40) * (1 - .4 * v) + .3 * (1 - abs(sin(p.x * 34)))), 'gold', true);
  for (const x of [-1, 1]) for (const y of [-1, 1]) { c.place([x * (W / 2 + .078), y * (H / 2 + .078), -.052], [PI / 2, 0, 0]); c.surface(60, 12, (u, v, p) => { const a = u * TAU, r = v * (.082 + .018 * cos(a * 8)); p.set(cos(a) * r, -(.028 * (1 - v * v) + .008 * cos(a * 8) * v * (1 - v) * 3), sin(a) * r); }, (_, v) => gold.clone().lerp(deep, .5 * v), 'gold'); c.ball([0, -.03, 0], [.02, .016, .02], gold, 'gold', 16); } c.place();
  c.block([0, 0, .012], [W + .02, H + .02, .03], .004, ink(0x4a2f1c), 'wood', { steps: 1 }).block([0, -H / 2 - .09, -.066], [.36, .075, .012], .005, ink(0xe6c069), 'brass', { steps: 3 });
  // The light: a bracket, a swan neck and a long brass shade.
  c.cord([[0, H / 2 + .16, .02], [0, H / 2 + .3, -.05], [0, H / 2 + .36, -.2], [0, H / 2 + .3, -.33]], .013, gold, 'brass', { rings: 30, sides: 12 }).place([0, H / 2 + .285, -.34]).surface(30, 24, (u, v, p) => { const a = PI * (.12 + .96 * u) + .3; p.set((v - .5) * .62, sin(a) * .058, -cos(a) * .058); }, () => gold, 'brass', true).place();
  return c.geometry();
}
/** The Painter's masterpiece, on the front of the house where everybody can see it. */
export class Painting {
  readonly root = new T.Group(); private readonly canvas: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>; private readonly glow: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; private readonly bulb: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; private readonly plain: T.MeshStandardMaterial;
  private own?: Portrait; private hung?: Portrait; private readonly stop: () => void; private stale = true;
  constructor(paint: T.Material) {
    this.root.name = 'the masterpiece'; const body = new T.Mesh(Clay.at(.6, frame), paint); body.castShadow = body.receiveShadow = true; this.plain = new T.MeshStandardMaterial({ color: 0xe9dfc8, roughness: .8 }); this.canvas = new T.Mesh(new T.PlaneGeometry(W, H), this.plain); this.canvas.rotation.y = PI; this.canvas.position.z = -.012; this.canvas.receiveShadow = true;
    // A soft pool of lamplight down the picture.
    const pool = new T.PlaneGeometry(W, H, 24, 18), p = pool.getAttribute('position'), tone = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i) / W * 2, y = p.getY(i) / H + .5; tone.set([1, .78, .46].map(c => c * max(0, 1 - x * x * .75) * (.2 + .8 * y * y)), i * 3); } pool.setAttribute('color', new T.BufferAttribute(tone, 3)); this.glow = new T.Mesh(pool, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); this.glow.rotation.y = PI; this.glow.position.z = -.016;
    this.bulb = new T.Mesh(new T.CapsuleGeometry(.018, .5, 6, 14).rotateZ(PI / 2), new T.MeshBasicMaterial({ color: 0xffe2a6 })); this.bulb.position.set(0, H / 2 + .278, -.34); this.root.add(body, this.canvas, this.glow, this.bulb); this.stop = onKeep(() => { this.stale = true; });
  }
  /** `sitter` is asked to pose if nobody was painted this session. `scale` is world units to a metre. */
  update(sitter: T.Object3D | undefined, roman: boolean, scale: number, night: boolean, dt: number, near: boolean): void {
    this.glow.material.opacity += ((night ? .07 : .03) - this.glow.material.opacity) * Math.min(1, dt * 2); this.bulb.material.color.set(night ? 0xfff0c8 : 0xe8d6ac); this.canvas.material.emissiveIntensity += ((night ? .38 : 0) - this.canvas.material.emissiveIntensity) * Math.min(1, dt * 2);
    const kept = masterpiece(); if (kept) { if (this.stale || this.hung !== kept) { this.stale = false; this.own?.dispose(); this.own = undefined; this.show(kept); } return; }
    if (this.own || !near || !sitter) return; const portrait = this.own = new Portrait(), poser = new Poser(), tall = (roman ? 1.85 : 1.55) * scale, poses = roman ? ROMAN : GOAT; this.root.add(portrait.hook); portrait.sky(.5);
    portrait.sit(() => { const turn = new T.Vector3(0, 0, -1).transformDirection(sitter.matrixWorld); return { sitter, at: sitter.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, tall * .54, 0)), reach: tall * .62, turn: Math.atan2(turn.x, -turn.z) + .7, up: .03, place: [0, -.1, .96], gain: night ? 5 : 2.1, pose: () => poser.apply(sitter, poses[0]!, 1), relax: () => poser.release() }; }, .8); const words = signature(); if (words) portrait.sign(words); this.show(portrait);
  }
  private show(portrait: Portrait): void { if (this.canvas.material !== this.plain) this.canvas.material.dispose(); this.hung = portrait; const lit = this.canvas.material = portrait.material(); lit.emissive.set(0xffdca8); lit.emissiveMap = portrait.map; lit.emissiveIntensity = 0; if (!portrait.dry) this.root.add(portrait.hook); }
  /** Taken off the wall first, so clearing the house never throws out a painting the session is keeping. */
  dispose(): void { this.stop(); this.root.removeFromParent(); this.hung?.hook.removeFromParent(); this.own?.dispose(); for (const o of this.root.children) if (o instanceof T.Mesh) (o.geometry as T.BufferGeometry).dispose(); if (this.canvas.material !== this.plain) this.canvas.material.dispose(); this.plain.dispose(); this.glow.material.dispose(); this.bulb.material.dispose(); }
}
