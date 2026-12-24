import * as T from 'three';
import { PI, TAU, cos, ink, max, min, sin, smoothstep, type Kit } from '../things/kit';
import { Painted, flecks, wear } from './Painted';

const LONG = 5, WIDE = 2.1;
function markings(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = '#3b3f47'; c.fillRect(0, 0, w, h); flecks(c, w, h, 26000, '#1c1e23', 3, .5); flecks(c, w, h, 16000, '#8d929c', 2.4, .35);
  // The paint goes on its own sheet, so it can be scuffed without scuffing the canvas under it.
  const sheet = document.createElement('canvas'); sheet.width = w; sheet.height = h; const p = sheet.getContext('2d'); if (!p) return; p.fillStyle = '#f4f0e2';
  p.fillRect(26, 26, w - 52, 9); p.fillRect(26, h - 35, w - 52, 9); for (const s of [0, 1]) for (let i = 0; i < 6; i++) p.fillRect(s ? w - 60 - 170 : 60, 74 + i * (h - 148 - 44) / 5, 170, 44);
  for (let i = 0; i < 3; i++) for (const s of [0, 1]) p.fillRect(s ? w - 280 - i * 96 - 62 : 280 + i * 96, h / 2 - 9, 62, 18);
  // A hoof in a ring marks the spot.
  p.lineWidth = 20; p.strokeStyle = '#ffb22e'; p.beginPath(); p.arc(w / 2, h / 2, 196, 0, TAU); p.stroke(); p.lineWidth = 8; p.strokeStyle = '#f4f0e2'; p.beginPath(); p.arc(w / 2, h / 2, 168, 0, TAU); p.stroke(); p.fillStyle = '#ffb22e';
  for (const s of [-1, 1]) { p.beginPath(); p.moveTo(w / 2 - 104, h / 2 + s * 20); p.bezierCurveTo(w / 2 - 128, h / 2 + s * 96, w / 2 + 10, h / 2 + s * 118, w / 2 + 122, h / 2 + s * 34); p.bezierCurveTo(w / 2 + 128, h / 2 + s * 14, w / 2 + 40, h / 2 + s * 18, w / 2 - 104, h / 2 + s * 20); p.fill(); }
  wear(p, w, h, 1500, 90); c.drawImage(sheet, 0, 0);
  // Skid marks where somebody came in hot.
  c.save(); c.lineCap = 'round'; for (let i = 0; i < 16; i++) { const y = h * (.24 + .52 * Math.random()), x = w * Math.random() * .7; c.globalAlpha = .05 + .12 * Math.random(); c.strokeStyle = '#101114'; c.lineWidth = 9 + 9 * Math.random(); for (const o of [0, 34]) { c.beginPath(); c.moveTo(x, y + o); c.quadraticCurveTo(x + 150, y + o + 16 * Math.random(), x + 230 + 260 * Math.random(), y + o + 30 * Math.random() - 15); c.stroke(); } } c.restore();
}
/** A rolled-out canvas runway with a hoof on the spot and four chequered flags. Long along x. */
export class Runway {
  readonly root = new T.Group(); private readonly picture = new Painted(1536, 640, markings, { rough: .92 }); private readonly mat: T.Mesh; private readonly flag: T.PlaneGeometry; private readonly cloth: T.MeshStandardMaterial; private readonly poles: T.Group[] = []; private readonly hem: T.Mesh; private readonly rollUp: T.Mesh; private readonly chequer: Painted;
  constructor(kit: Kit) {
    this.root.name = 'runway'; const yellow = ink(0xe9a92a), brass = ink(0xd9a441), steel = ink(0xc3c7d0), white = ink(0xf4f1e6), red = ink(0xff5a1f);
    const g = new T.PlaneGeometry(LONG, WIDE, 40, 16).rotateX(-PI / 2), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), corner = smoothstep(Math.abs(x), LONG / 2 - .4, LONG / 2) * smoothstep(Math.abs(z), WIDE / 2 - .4, WIDE / 2); p.setY(i, .02 + .004 * sin(x * 5.1) * sin(z * 6.3) + .05 * corner * corner * (x * z > 0 ? 1 : .25)); } g.computeVertexNormals();
    this.mat = new T.Mesh(g, this.picture.material); this.mat.receiveShadow = true; this.root.add(this.mat);
    this.hem = kit.mesh('runway hem', c => {
      const lift = (x: number, z: number): number => .018 + .05 * (Math.abs(x) > LONG / 2 - .05 && Math.abs(z) > WIDE / 2 - .05 ? (x * z > 0 ? 1 : .25) : 0), side = (a: [number, number], b: [number, number]): void => { const at = (t: number): [number, number, number] => { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; return [x, t === 0 || t === 1 ? lift(x, z) : t < .1 || t > .9 ? .026 : .018, z]; }; c.loft([0, .08, .3, .5, .7, .92, 1].map(at), [.034, .034], [.013, .013], yellow, 'canvas', { rings: 24, sides: 10, side: a[0] === b[0] ? [1, 0, 0] : [0, 0, 1], caps: [.004, .004] }); };
      const x = LONG / 2, z = WIDE / 2; side([-x, -z], [x, -z]); side([-x, z], [x, z]); side([-x, -z], [-x, z]); side([x, -z], [x, z]); for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) { c.place([sx * (x - .16), .024, sz * (z - .11)]).turned([[.017, 0], [.018, .006], [.026, .008], [.034, .005], [.036, 0]], brass, 'brass', 26, 3); } c.place();
    }, this.root); this.hem.castShadow = false;
    this.rollUp = kit.mesh('runway roll', c => c.loft([[0, 0, -WIDE / 2], [0, 0, 0], [0, 0, WIDE / 2]], [.13, .13], [.13, .13], ink(0x3b3f47), 'canvas', { rings: 10, sides: 32, caps: [.01, .01], bump: (_, a) => 1 + .04 * (a / TAU) }), this.root);
    this.flag = new T.PlaneGeometry(.62, .38, 18, 8).translate(.31, 0, 0); this.chequer = new Painted(256, 160, (c, w, h) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { c.fillStyle = (i + j) % 2 ? '#ff6a1a' : '#fbf6ea'; c.fillRect(i * w / 8, j * h / 5, w / 8 + 1, h / 5 + 1); } flecks(c, w, h, 2400, '#30180a', 2, .12); }, { rough: .85, both: true }); this.cloth = this.chequer.material;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const pole = new T.Group(); pole.position.set(sx * (LONG / 2 + .22), 0, sz * (WIDE / 2 + .2)); this.root.add(pole); this.poles.push(pole);
      kit.mesh('runway pole', c => { c.turned([[0, .05], [.05, .05], [.1, .035], [.13, .012], [.13, -.12], [0, -.12]], ink(0x2a2d34), 'rubber', 36); c.turned([[.016, .04], [.016, 1.6]], white, 'gloss', 18, 1); for (let i = 0; i < 8; i += 2) c.turned([[.0166, .2 * i + .2], [.0166, .2 * i + .4]], red, 'gloss', 18, 1); c.ball([0, 1.63, 0], [.03, .034, .03], brass, 'brass', 20); for (const y of [1.2, 1.55]) c.turned([[.017, y - .012], [.023, y - .008], [.023, y + .008], [.017, y + .012]], steel, 'steel', 18, 2); }, pole);
      const cloth = new T.Mesh(this.flag, this.cloth); cloth.position.y = 1.375; cloth.castShadow = true; pole.add(cloth);
    }
  }
  /** `out` 0 to 1 rolls it out along the ground and raises the flags. */
  update(time: number, out: number, calm: boolean): void {
    this.root.visible = out > .005; if (!this.root.visible) return; const e = smoothstep(out, 0, .75), up = smoothstep(out, .6, 1);
    this.mat.scale.x = this.hem.scale.x = max(.001, e); this.mat.position.x = this.hem.position.x = -LONG / 2 * (1 - e); const left = 1 - e; this.rollUp.visible = left > .01; this.rollUp.scale.set(.25 + .9 * Math.sqrt(left), .25 + .9 * Math.sqrt(left), 1); this.rollUp.position.set(-LONG / 2 + LONG * e, .13 * (.25 + .9 * Math.sqrt(left)), 0); this.rollUp.rotation.z = -e * LONG / .11;
    this.poles.forEach((p, i) => { p.scale.setScalar(max(.001, up)); p.scale.y = max(.001, up * (1 + .12 * sin(min(1, up) * PI))); p.rotation.y = .5 + .18 * sin(time * .7 + i); });
    const g = this.flag.getAttribute('position') as T.BufferAttribute, w = calm ? .5 : 1; for (let i = 0; i < g.count; i++) { const u = (i % 19) / 18, v = Math.floor(i / 19) / 8 - .5; g.setZ(i, (.085 * sin(u * 7 - time * 8 * w + v * .8) + .03 * sin(u * 15 - time * 13 * w)) * u ** .8); g.setY(i, -v * .38 - .07 * u * u + .012 * cos(u * 8 - time * 8 * w) * u); } g.needsUpdate = true; this.flag.computeVertexNormals();
  }
  dispose(): void { this.picture.dispose(); this.chequer.dispose(); this.mat.geometry.dispose(); this.flag.dispose(); }
}
