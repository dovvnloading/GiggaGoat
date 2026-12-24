import * as T from 'three';
import { bell } from '../Clay';
import { PI, TAU, abs, clamp, cos, hypot, ink, max, min, mix, sin, smoothstep, type Kit } from './kit';

const white = ink(0xfffaf0), vein = ink(0xe6c2ae), black = ink(0x0d0709), shine = ink(0xffffff);
export interface EyeLook { r: number; iris: number; /** Colour of the lid. */ lid: number; /** Half the gap between them. */ x: number; y: number; z: number; /** Turned outwards. */ splay?: number; pupil?: number }

/** A pair of wet, painted eyes with real lids. Everything looks along −z. */
export class Eyes {
  private readonly globes: T.Group[] = []; private readonly lids: T.Mesh[] = []; private readonly splay: number;
  constructor(kit: Kit, parent: T.Object3D, look: EyeLook) {
    const { r, iris, lid, splay = 0, pupil = .5 } = look, bright = mix(ink(iris), white, .4), deep = mix(ink(iris), black, .72); this.splay = splay;
    for (const side of [-1, 1]) {
      const seat = new T.Group(), globe = new T.Group(); seat.position.set(side * look.x, look.y, look.z); seat.rotation.y = -side * splay; seat.scale.setScalar(r); parent.add(seat); seat.add(globe);
      kit.mesh('eye ' + iris + pupil, c => {
        c.surface(32, 26, (u, v, out) => { const a = u * TAU, b = v * PI, bulge = 1 + .05 * smoothstep(cos(b), .8, .95); out.set(sin(b) * cos(a) * bulge, sin(b) * sin(a) * 1.05 * bulge, -cos(b) * bulge); }, (u, v) => {
          const b = v * PI, a = u * TAU, edge = .86;
          if (b > edge) return mix(mix(white, vein, .6 * smoothstep(b, 1.2, 2.2)), deep, .5 * bell(b - edge, .05));
          const colour = mix(ink(iris), bright, .55 * smoothstep(-sin(a), -.5, 1) + .3 * abs(sin(a * 13)) * b / edge);
          return mix(mix(colour, deep, smoothstep(b, edge * .82, edge)), black, 1 - smoothstep(b, pupil - .04, pupil + .04));
        }, 'eye');
        for (const [x, y, s] of [[-.3, .42, .17], [.25, -.3, .08]] as const) c.ball([x, y, -Math.sqrt(1 - x * x - y * y) * 1.04], [s, s, .03], shine, 'sign', 10);
      }, globe);
      const shut = kit.mesh('lid ' + lid, c => c.surface(28, 14, (u, v, out) => {
        const a = u * TAU, inner = v > .56, t = inner ? (1 - v) / .44 : v / .56, b = t * 1.5, thick = inner ? 1.05 : 1.14 + .05 * bell(t - 1, .12); out.set(sin(b) * cos(a) * thick, cos(b) * 1.05 * thick, sin(b) * sin(a) * thick);
      }, () => ink(lid), 'plastic'), seat);
      shut.rotation.order = 'ZXY'; this.globes.push(globe); this.lids.push(shut);
    }
  }
  /** `shut` 0–1, `mood` −1 worried to 1 cross, `x` and `y` where they look. */
  set({ x = 0, y = 0, shut = 0, mood = 0 }: { x?: number; y?: number; shut?: number; mood?: number }): void {
    this.globes.forEach((g, i) => { const side = i ? 1 : -1; g.rotation.set(clamp(y, -1, 1) * .5, -clamp(x, -1, 1) * .6 + side * this.splay * .6, 0); this.lids[i]!.rotation.set(.62 - shut * 2.1, 0, side * mood * .42); });
  }
}
/** Blinks now and then, never quite in step with anybody else. */
export const blink = (time: number, id: number): number => sin(time * .83 + id * 2.4) > .988 ? 1 : 0;

/** A mouth that is a smile when shut and a wet red hole with a tongue and teeth when open. One unit wide each way. */
export function mouth(kit: Kit, parent: T.Object3D, teeth = true): T.Group {
  const g = new T.Group(), red = ink(0x5a0f1c), lip = ink(0x2a0a10), tongue = ink(0xf2788c), bend = (x: number): number => .3 * x * x;
  kit.mesh('mouth', c => c.surface(44, 16, (u, v, out) => { const a = u * TAU, q = v * 1.02, x = cos(a) * min(1, q), y = sin(a) * min(1, q); out.set(x, y * (y > 0 ? .55 : 1) + bend(x) * .5, -.05 * (1 - q * q) + .02 + .13 * x * x); }, (_, v) => mix(red, lip, smoothstep(v, .8, .95)), 'icing'), g);
  kit.mesh('tongue', c => c.surface(28, 10, (u, v, out) => { const a = u * TAU, x = cos(a) * v * .58, y = sin(a) * v * .4 - .5; out.set(x, y, -.085 - .07 * (1 - v * v) + .035 * bell(x, .07)); }, () => tongue, 'icing'), g);
  if (teeth) kit.mesh('teeth', c => c.block([0, .33, -.055], [.78, .3, .07], .05, white, 'icing', { fill: 4, bend: p => { p.y += .4 * p.x * p.x - .02; } }), g);
  parent.add(g); return g;
}
export const gape = (g: T.Group, wide: number, open: number): void => { g.scale.set(wide, max(.006, open), wide * 1.1); g.children.forEach((m, i) => { m.visible = i === 0 || open > .03; }); };
/** Turn towards the player without spinning round the long way. */
export const facing = (at: T.Vector3): { x: number; y: number } => { const d = hypot(at.x, at.z) || 1; return { x: clamp(at.x / d * (at.z < 0 ? 1 : 2), -1, 1), y: clamp((1.1 - .4) / d, -.2, .8) }; };
