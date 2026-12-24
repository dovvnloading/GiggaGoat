import * as T from 'three';
import { Clay, noise } from '../Clay';

const { PI, sin, cos, abs, min, max, exp } = Math, ink = (hex: number): T.Color => new T.Color(hex), PARTY = [0xffc62e, 0xff5d8f, 0x7a4cff, 0x57d8e8, 0x9be23c].map(ink);
/** A stubby brass and red-enamel party gun, .9 m long, muzzle to −z, held round its middle at the origin. */
export class ConfettiCannon {
  readonly root = new T.Group(); private readonly cord = new T.Group(); private readonly made: T.BufferGeometry[] = [];
  constructor(paint: T.Material) {
    this.root.name = 'Confetti cannon'; const red = ink(0xd3182c), cream = ink(0xfff1d6), brass = ink(0xe9ab35), dark = ink(0x231319);
    const mesh = (to: T.Object3D, build: (c: Clay) => void): void => { const c = new Clay(); build(c); const g = c.geometry(), m = new T.Mesh(g, paint); this.made.push(g); m.castShadow = m.receiveShadow = true; to.add(m); };
    mesh(this.root, c => {
      c.place([0, 0, .3], [-PI / 2, 0, 0]).surface(64, 60, (u, v, p) => { const a = u * PI * 2, r = .105 + .035 * v + .004 * sin(v * 5) - .02 * max(0, noise(cos(a) * 2.2 + 4, v * 6, sin(a) * 2.2) - .7); p.set(cos(a) * r, v * .72, sin(a) * r); }, (u, v) => { const s = (u * 5 + v * 2.2) % 1; const chip = noise(u * 40, v * 22, 5) > .83; return chip ? ink(0x8d5a2b) : s < .5 ? red : cream; }, 'paint');
      for (const [y, r, h] of [[.0, .122, .05], [.3, .131, .035], [.69, .155, .05]] as const) c.turned([[r * .9, y - .004], [r, y + .004], [r * 1.03, y + h * .5], [r, y + h - .004], [r * .9, y + h + .004]], brass, 'brass', 60);
      c.turned([[.12, .735], [.152, .74], [.178, .775], [.186, .79], [.176, .797], [.155, .782], [.118, .74], [.1, .6], [0, .58]], (_, __, p) => Math.hypot(p.x, p.y) < .11 ? dark : brass, 'brass', 60); c.turned([[0, -.06], [.05, -.058], [.095, -.035], [.118, .002]], brass, 'brass', 48); c.place();
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; c.ball([cos(a) * .134, sin(a) * .134, -.02], [.009, .009, .009], brass, 'brass', 8); }
      for (const z of [.18, -.16]) c.cord([[0, -.12, z], [0, -.2, z + .005], [0, -.245, z + (z > 0 ? -.03 : .03)]], .017, brass, 'brass', { rings: 16, sides: 10 }); c.cord([[0, -.245, .16], [0, -.252, 0], [0, -.245, -.13]], .026, ink(0x5b2fa8), 'rubber', { rings: 30, sides: 14, bump: t => 1 + .1 * abs(sin(t * 28)) });
      const star = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + PI / 2, r = i % 2 ? .022 : .05; if (i) star.lineTo(cos(a) * r, sin(a) * r); else star.moveTo(cos(a) * r, sin(a) * r); } for (const s of [-1, 1]) c.place([s * .118, .01, .1], [0, s * PI / 2, 0]).mesh(new T.ExtrudeGeometry(star, { depth: .008, bevelEnabled: true, bevelSize: .006, bevelThickness: .005, bevelSegments: 3 }), brass, 'brass').place();
    });
    this.cord.position.set(0, 0, .36); this.root.add(this.cord); mesh(this.cord, c => { for (let i = 0; i < 8; i++) c.ball([0, -.018 * i, .012 * i], [.0085, .0085, .0085], brass, 'brass', 8); c.ball([0, -.165, .1], [.03, .034, .03], red, 'gloss', 18); PARTY.forEach((p, i) => c.cord([[0, -.19, .1], [.02 * cos(i * 1.3), -.24, .1 + .02 * sin(i * 1.3)], [.034 * cos(i * 1.3), -.29, .1 + .034 * sin(i * 1.3)]], .006, p, 'cloth', { rings: 8, sides: 6 })); });
  }
  /** `age` since it went off. */
  update(age: number, time: number): number {
    const kick = age < .04 ? age / .04 : exp(-(age - .04) * 7) * cos((age - .04) * 11), swell = exp(-age * 16); this.root.scale.set(1 + .16 * swell, 1 + .16 * swell, 1 - .14 * swell); this.cord.rotation.x = .25 * sin(time * 7) + kick * 1.2; return kick;
  }
  dispose(): void { this.made.forEach(g => g.dispose()); }
}

interface Streamer { mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>; at: T.Vector3; go: T.Vector3; floor: number; age: number; seed: number; dir: T.Vector3 }
const LINKS = 46, LIFE = 6.5;
/** Paper streamers that shoot out rolled up, uncoil as they fly, and lie down on the ground. */
export class Streamers {
  readonly root = new T.Group(); private readonly all: Streamer[] = [];
  constructor() { for (let i = 0; i < 8; i++) { const g = new T.BufferGeometry(), index: number[] = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(LINKS * 6), 3)); for (let j = 0; j + 1 < LINKS; j++) index.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); g.setIndex(index); const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ color: PARTY[i % 5]!, roughness: .4, side: T.DoubleSide })); mesh.castShadow = true; mesh.frustumCulled = false; mesh.visible = false; this.root.add(mesh); this.all.push({ mesh, at: new T.Vector3(), go: new T.Vector3(), floor: 0, age: 99, seed: i * 7.3, dir: new T.Vector3() }); } }
  fire(from: T.Vector3, facing: T.Vector3, size: number, floor: number): void { for (const s of this.all) { const r = (): number => (Math.random() - .5) * 2; s.age = 0; s.floor = floor; s.at.copy(from); s.dir.set(facing.x + r() * .34, facing.y + .34 + Math.random() * .3, facing.z + r() * .34).normalize(); s.go.copy(s.dir).multiplyScalar((8 + Math.random() * 5) * size); } }
  update(dt: number, size: number): void {
    for (const s of this.all) {
      s.age += dt; s.mesh.visible = s.age < LIFE; if (!s.mesh.visible) continue; const drag = exp(-1.9 * dt); s.go.multiplyScalar(drag); s.go.y -= 4.2 * dt; if (s.go.y < -1.5) s.go.y = -1.5; s.at.addScaledVector(s.go, dt); if (s.at.y < s.floor + .02) { s.at.y = s.floor + .02; s.go.set(0, 0, 0); }
      const p = s.mesh.geometry.getAttribute('position') as T.BufferAttribute, open = min(1, s.age * 1.5), long = 1.7 * size * open, w = .026 * size * min(1, (LIFE - s.age) / .6), sx = -s.dir.z, sz = s.dir.x;
      for (let j = 0; j < LINKS; j++) { const t = j / (LINKS - 1), turn = t * 34 + s.age * 4 * (s.at.y > s.floor + .1 ? 1 : 0) + s.seed, coil = (.075 - .035 * open) * size, back = t * long, x = s.at.x - s.dir.x * back + sx * cos(turn) * coil, z = s.at.z - s.dir.z * back + sz * cos(turn) * coil, y = max(s.floor + .02 + .03 * size * abs(sin(turn)), s.at.y - s.dir.y * back * .4 - .5 * t * t * s.age * .4 + sin(turn) * coil + .06 * sin(s.age * 5 + t * 6) * open); p.setXYZ(j * 2, x + s.dir.x * w, y, z + s.dir.z * w); p.setXYZ(j * 2 + 1, x - s.dir.x * w, y, z - s.dir.z * w); }
      p.needsUpdate = true; s.mesh.geometry.computeVertexNormals();
    }
  }
  clear(): void { this.all.forEach(s => { s.age = 99; s.mesh.visible = false; }); }
  dispose(): void { this.all.forEach(s => { s.mesh.geometry.dispose(); s.mesh.material.dispose(); }); }
}
