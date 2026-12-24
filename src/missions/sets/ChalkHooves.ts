import * as T from 'three';
import type { Vec3 } from '../../world/types';
import { TAU, min, smoothstep } from '../things/kit';
import { lay } from './Ground';
import { Painted } from './Painted';
import type { SetTools } from './set';

type Ctx = CanvasRenderingContext2D;
const MOST = 8;
/** Runs a stick of chalk along a line a few times. Chalk skips, so the line is thousands of crumbs. */
function chalk(c: Ctx, points: ReadonlyArray<readonly [number, number]>, hue: string, thick = 7): void {
  c.fillStyle = hue; for (let i = 0; i < points.length; i++) { const [ax, ay] = points[i]!, [bx, by] = points[(i + 1) % points.length]!, n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2.6); for (let j = 0; j < n; j++) { const t = j / n, press = .55 + .45 * Math.sin(i * .9 + t * 2); if (Math.random() > .86) continue; const spread = (Math.random() + Math.random() - 1) * thick; c.globalAlpha = press * (.35 + .5 * Math.random()); const s = .8 + 2 * Math.random(); c.fillRect(ax + (bx - ax) * t + spread, ay + (by - ay) * t + (Math.random() + Math.random() - 1) * thick, s, s); } } c.globalAlpha = 1;
}
const smudge = (c: Ctx, x: number, y: number, r: number): void => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.17)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
/** Half of a cloven hoof: straight on the inside, round outside, pointed at the front. */
const toe = (x: number, y: number, s: number, side: number): Array<[number, number]> => Array.from({ length: 34 }, (_, i) => { const a = i / 34 * TAU, up = Math.cos(a), out = Math.sin(a); return [x + side * s * (.10 + (out > 0 ? .50 * out * (1 - .32 * up) : .05 * out) + .1 * up * up), y - s * (up > 0 ? 1.0 * up : .74 * up)]; });
const sole = (x: number, y: number, s: number, side: number): Array<[number, number]> => Array.from({ length: 48 }, (_, i) => { const a = i / 48 * TAU, up = Math.cos(a), wide = up > 0 ? .46 : .36; return [x + side * s * (Math.sin(a) * (wide - .06 * Math.sin(up * 3)) - .07 * up), y - s * 1.12 * up]; });
/** Chalk drawn round the player's feet wherever they land a flip. */
export class ChalkHooves {
  readonly root = new T.Group(); private readonly goat: Painted; private readonly shoes: Painted; private readonly plane = new T.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2); private readonly marks: Array<{ at: T.Group; mesh: T.Mesh; age: number }> = []; private readonly looks: T.MeshStandardMaterial[] = [];
  constructor(private readonly tools: SetTools) {
    this.root.name = 'chalk marks'; const colours = ['#ffffff', '#ffd9ec', '#fff0b0', '#c9f1ff'];
    this.goat = new Painted(768, 768, (c, w, h) => { [[-.2, -.25], [.2, -.25], [-.2, .25], [.2, .25]].forEach(([x, y], i) => { const px = w * (.5 + x! * .62), py = h * (.5 + y! * .9); smudge(c, px, py, 96); for (const s of [-1, 1]) for (let n = 0; n < 2; n++) chalk(c, toe(px + n * 2, py - n, 58, s), colours[i]!, 5); }); rays(c, w); }, { clear: true, decal: true, rough: 1, glow: .16 });
    this.shoes = new Painted(768, 768, (c, w, h) => { for (const s of [-1, 1]) { const px = w * (.5 + s * .085), py = h * .5; smudge(c, px, py, 120); for (let n = 0; n < 2; n++) chalk(c, sole(px + n * 2, py - n, 72, s), colours[s > 0 ? 0 : 2]!, 5); for (let j = -3; j < 4; j++) chalk(c, [[px - 16, py + j * 17], [px + 16, py + j * 17 + 5]], colours[1]!, 2.4); } rays(c, w); }, { clear: true, decal: true, rough: 1, glow: .16 });
  }
  add(at: Vec3, heading: number, size: number, shoes: boolean): void {
    const g = new T.Group(), look = (shoes ? this.shoes : this.goat).material.clone(); this.looks.push(look); lay(g, this.tools, at, .7, heading, size); const mesh = new T.Mesh(this.plane, look); mesh.position.y = .025; mesh.receiveShadow = true; g.add(mesh); this.root.add(g); this.marks.push({ at: g, mesh, age: 0 }); if (this.marks.length > MOST) this.marks.shift()!.at.removeFromParent();
  }
  /** `gone` 0 to 1 washes them away. */
  update(dt: number, gone: number): void { for (const m of this.marks) { m.age += dt; const t = min(1, m.age / .16); m.mesh.scale.setScalar(1.18 - .18 * smoothstep(t, 0, 1)); (m.mesh.material as T.MeshStandardMaterial).opacity = t * (1 - gone); } }
  dispose(): void { this.plane.dispose(); this.looks.forEach(m => m.dispose()); this.goat.dispose(); this.shoes.dispose(); }
}
/** Short strokes all round, the way a cartoon shows a thump. */
function rays(c: Ctx, w: number): void { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + .1, r = w * (.40 + .02 * (i % 2)), l = w * (.05 + .025 * (i % 2)); chalk(c, [[w / 2 + Math.sin(a) * r, w / 2 - Math.cos(a) * r], [w / 2 + Math.sin(a) * (r + l), w / 2 - Math.cos(a) * (r + l)]], '#ffffff', 3); } }
