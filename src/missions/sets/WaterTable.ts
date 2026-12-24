import * as T from 'three';
import { Clay, noise } from '../Clay';
import { TAU, abs, cos, floor as whole, hypot, ink, max, min, mix, roll, rough, sin, smoothstep, type Kit } from '../things/kit';

const paper = ink(0xf7fbff), blue = ink(0x2f8fe0), cloth = ink(0x7a4bd0), gold = ink(0xffc93a), steel = ink(0xc6ccd2), wood = ink(0xc99a62), woodDark = ink(0x7b5230);
const LONG = 1.9, WIDE = .72, TOP = .76, ACROSS = 6, DEEP = 3, BOTTOM = .036, TALL = .115;
interface Cup { node: T.Object3D; water: T.Object3D; home: T.Vector3; v: T.Vector3; spin: T.Vector3; loose: number }

/** A trestle table of paper cups. Come close at a run and the cups go flying. */
export class WaterTable {
  readonly root = new T.Group();
  private readonly table = new T.Group(); private readonly cups: Cup[] = []; private readonly turn = new T.Quaternion(); private readonly axis = new T.Vector3(); private readonly push = new T.Vector3(); private spin = 0; private knocked = 0; private shake = 0; private show = 0;
  constructor(private readonly kit: Kit) {
    this.root.add(this.table);
    kit.mesh('water table', c => {
      c.block([0, TOP - .02, 0], [LONG, .035, WIDE], .012, p => mix(wood, woodDark, .55 * rough(p, 6) + .25 * smoothstep(sin(p.z * 60 + 5 * rough(p, 3)), .2, 1)), 'wood', { steps: 2 });
      for (const s of [-1, 1]) for (const z of [-1, 1]) { c.place([s * LONG * .36, 0, 0], [0, 0, 0]).cord([[0, TOP - .05, z * .1], [0, .4, z * .2], [0, .012, z * .31]], .017, steel, 'steel', { sides: 12 }); c.place().ball([s * LONG * .36, .015, z * .31], [.026, .018, .026], ink(0x24242a), 'rubber', 14); }
      for (const s of [-1, 1]) c.place().cord([[s * LONG * .36, .36, -.21], [s * LONG * .36, .36, .21]], .011, steel, 'steel', { sides: 10 });
    }, this.table);
    // A cloth that hangs in folds on all four sides, with the race's stripe round the hem.
    kit.mesh('water cloth', c => {
      // Once round the table top with rounded corners: where, which way is out, and how far along.
      const R = .07, w = LONG + .03, d = WIDE + .03, sides = [w - 2 * R, d - 2 * R, w - 2 * R, d - 2 * R], bend = R * TAU / 4, round = 2 * (w + d) - 8 * R + 4 * bend;
      const edge = (u: number): [x: number, z: number, nx: number, nz: number, along: number] => { let at = u * round, i = 0; while (i < 3 && at > sides[i]! + bend) at -= sides[i++]! + bend; const turn = max(0, at - sides[i]!) / R + i * TAU / 4, run = min(at, sides[i]!) - sides[i]! / 2, nx = sin(turn), nz = -cos(turn), corner = at > sides[i]!, cx = (i === 0 || i === 1 ? 1 : -1) * (w / 2 - R), cz = (i === 1 || i === 2 ? 1 : -1) * (d / 2 - R);
        return corner ? [cx + nx * R, cz + nz * R, nx, nz, u * round] : i === 0 ? [run, -d / 2, 0, -1, u * round] : i === 1 ? [w / 2, run, 1, 0, u * round] : i === 2 ? [-run, d / 2, 0, 1, u * round] : [-w / 2, -run, -1, 0, u * round]; };
      const flutes = Math.round(round * 2.6), wave = (s: number): number => .5 + .5 * sin(s / round * TAU * flutes + 1.1 * sin(s / round * TAU * 5)), hem = [0, .02, .06, .14, .26, .4, .55, .68, .78, .8, .8, .87, .87, .92, .93, .93, .98, 1];
      c.surface(300, hem.length - 1, (u, v, out) => { const [x, z, nx, nz, s] = edge(u), t = hem[Math.round(v * (hem.length - 1))]!, corner = 1 - max(abs(nx), abs(nz)), lift = .012 * smoothstep(t, 0, .06), out2 = lift + (.05 * wave(s) + .16 * corner) * t ** .8 + .02 * t; out.set(x + nx * out2, TOP + .006 - .43 * t + .006 * (1 - t) - .06 * corner * t, z + nz * out2); }, (_, v) => { const i = Math.round(v * (hem.length - 1)); return i > 14 ? gold : i > 9 && i < 12 ? paper : cloth; }, 'canvas');
      const inner = (v: number): number => [0, .6, .9, .97, 1][Math.round(v * 4)]!; c.surface(300, 4, (u, v, out) => { const [x, z] = edge(u), q = inner(v); out.set(x * q, TOP + .012 + .003 * noise(x * q * 5, 1, z * q * 5), z * q); }, () => cloth, 'canvas');
      c.surface(4, 40, (u, v, out) => { const q = v * 2 - 1; out.set(q * (LONG / 2 + .01), TOP + .0165 + .003 * noise(q * LONG * 2.5, 1, 0), (u - .5) * .07); }, () => gold, 'canvas', true);
      // A printed drop, front and back.
      for (const s of [-1, 1]) c.surface(48, 60, (u, v, out) => { const a = u * TAU, r = v * .12, p = 1 - .34 * max(0, cos(a)) * (1 - 0); out.set(sin(a) * r * p, TOP - .2 + cos(a) * r * (1 + .55 * max(0, cos(a)) ** 3), s * (WIDE / 2 + .095)); }, (_, v) => v > .84 ? paper : blue, 'canvas');
    }, this.table);
    for (let i = 0; i < ACROSS * DEEP + 5; i++) {
      const upper = i >= ACROSS * DEEP, j = i - ACROSS * DEEP, x = upper ? (j - 2) * .16 + .08 : (i % ACROSS - (ACROSS - 1) / 2) * .27 + .03 * (roll(i) - .5), z = upper ? .02 : (whole(i / ACROSS) - 1) * .2 + .03 * (roll(i + 9) - .5), node = new T.Group();
      kit.mesh('paper cup', c => {
        const rows: Array<[r: number, y: number, tone: T.Color, wavy?: number]> = [[0, .012, paper], [BOTTOM - .003, .012, paper], [.0468, TALL - .002, paper], [.05, TALL + .006, paper], [.0528, TALL + .005, paper], [.053, TALL, paper], [.0495, TALL - .003, paper], [.0465, .083, paper, 1], [.0465, .083, blue, 1], [.043, .054, blue, 1], [.043, .054, paper, 1], [.0424, .049, paper, 1], [.0424, .049, blue, 1], [.0416, .042, blue, 1], [.0416, .042, paper, 1], [BOTTOM, .004, paper], [BOTTOM - .002, 0, paper], [BOTTOM - .005, .005, paper], [0, .005, paper]], pick = (v: number) => rows[Math.round(v * (rows.length - 1))]!;
        Clay.at(1, () => c.surface(36, rows.length - 1, (u, v, out) => { const [r, y, , wavy] = pick(v), a = u * TAU; out.set(cos(a) * r, y + (wavy ? .006 * sin(a * 4) : 0), sin(a) * r); }, (_, v) => pick(v)[2], 'matte'));
      }, node);
      const water = kit.mesh('cup water', c => { c.turned([[0, .098], [.03, .098], [.0465, .099]], ink(0x9fd8ee), 'gloss', 26); }, node); node.rotation.y = roll(i + 3) * TAU; node.position.set(x, TOP + .016, z); if (upper) node.position.set((j - 2) * .3, TOP + .016, -.29);
      this.root.add(node); this.cups.push({ node, water, home: node.position.clone(), v: new T.Vector3(), spin: new T.Vector3(), loose: -1 });
    }
  }
  /** Everything back in its place for another go. */
  reset(): void { this.knocked = 0; this.push.set(0, 0, 0); this.spin = 0; for (const c of this.cups) { c.loose = -1; c.node.position.copy(c.home); c.node.rotation.set(0, c.node.rotation.y, 0); c.node.scale.setScalar(1); c.node.visible = c.water.visible = true; } }
  /** `player` and `v` are in the table's own space. Returns how many cups were sent flying just now. */
  update(dt: number, player: T.Vector3, v: T.Vector3, wanted: boolean): number {
    this.show = max(0, min(1, this.show + (wanted ? dt * 2.2 : -dt * 2))); const s = 1 - (1 - this.show) ** 3; this.root.visible = s > .01; this.root.scale.setScalar(max(.01, s) * (1 + .06 * sin(this.show * 3.14))); let hit = 0; const speed = hypot(v.x, v.z);
    // Nobody can stand in a table. Whoever runs into it shoves it along, and it swings round when caught by an end.
    if (wanted && player.y < 1 && this.show > .9) {
      const c = cos(this.spin), n = sin(this.spin), ox = player.x - this.push.x, oz = player.z - this.push.z, lx = c * ox - n * oz, lz = n * ox + c * oz, px = LONG / 2 + .42 - abs(lx), pz = WIDE / 2 + .42 - abs(lz);
      if (px > 0 && pz > 0) { const mx = px < pz ? -Math.sign(lx) * px : 0, mz = px < pz ? 0 : -Math.sign(lz) * pz; this.push.x += c * mx + n * mz; this.push.z += -n * mx + c * mz; this.spin -= mz * lx * .55; this.shake = max(this.shake, min(1, speed * .16)); }
    }
    const dx = max(0, abs(player.x) - LONG / 2), dz = max(0, abs(player.z) - WIDE / 2), near = hypot(dx, dz);
    for (const c of this.cups) {
      const n = c.node.position;
      if (c.loose < 0) {
        const h = c.home, a = cos(this.spin), b = sin(this.spin); n.set(this.push.x + a * h.x + b * h.z, h.y, this.push.z - b * h.x + a * h.z);
        const d = hypot(n.x - player.x, n.z - player.z); if (wanted && this.show > .9 && speed > 1.2 && near < .6 && d < 1.05 && player.y < 1.2) {
          c.loose = 0; hit++; const push = .45 + .55 * Math.random(), a = Math.random() * TAU; c.v.set(v.x * push + cos(a) * 1.3, 1.9 + Math.random() * 2.6, v.z * push + sin(a) * 1.3); c.spin.set((Math.random() - .5) * 22, (Math.random() - .5) * 10, (Math.random() - .5) * 22); c.water.visible = false; this.shake = 1;
          for (let i = 0; i < 7; i++) this.kit.loose('crumb', this.root, n.x, n.y + .1, n.z, c.v.x * .8 + (Math.random() - .5) * 2, c.v.y * .8 + Math.random() * 1.6, c.v.z * .8 + (Math.random() - .5) * 2, { size: .035 + .035 * Math.random(), colour: i % 3 ? 0xaee2f5 : 0xffffff, life: .9, gravity: 9.5 });
        } continue;
      }
      c.loose += dt; if (c.loose > 9) { c.node.scale.setScalar(max(.01, 10 - c.loose)); if (c.loose > 10) c.node.visible = false; continue; } if (c.loose > 4) continue;
      c.v.y -= 11 * dt; n.addScaledVector(c.v, dt); const w = c.spin.length(); if (w > .05) c.node.quaternion.premultiply(this.turn.setFromAxisAngle(this.axis.copy(c.spin).divideScalar(w), w * dt));
      if (n.y < .05) { n.y = .05; if (c.v.y < -1.2) { c.v.y *= -.38; c.v.x *= .7; c.v.z *= .7; } else { c.v.y = 0; c.v.multiplyScalar(Math.exp(-2.6 * dt)); } this.lie(c, dt); }
    }
    this.shake *= Math.exp(-3 * dt); this.table.position.copy(this.push); this.table.rotation.set(.05 * this.shake * sin(this.shake * 30), this.spin, .035 * this.shake * sin(this.shake * 26), 'YXZ'); this.knocked += hit; return hit;
  }
  /** On the ground a cup ends up on its side and rolls. */
  private lie(c: Cup, dt: number): void { const up = this.axis.set(0, 1, 0).applyQuaternion(c.node.quaternion), flat = new T.Vector3(up.x, 0, up.z); if (flat.lengthSq() < .01) flat.set(1, 0, 0); this.turn.setFromUnitVectors(up.clone(), flat.normalize()); c.node.quaternion.premultiply(new T.Quaternion().slerp(this.turn, min(1, dt * 10))); c.spin.set(c.v.z / .05, 0, -c.v.x / .05).clampLength(0, 16); }
  get spilt(): number { return this.knocked; }
  get gone(): boolean { return this.show <= 0; }
}
