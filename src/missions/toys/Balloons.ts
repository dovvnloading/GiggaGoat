import * as T from 'three';
import { Clay } from '../Clay';

const { PI, sin, cos, max, min, exp } = Math, ink = (hex: number): T.Color => new T.Color(hex), COUNT = 9, GOAT = 4;
const COLOURS = [0xff2f56, 0xffb21e, 0x35c759, 0x2f8dff, 0xfff3e0, 0xb04dff, 0xff6fb5, 0x20d0d8, 0xff7a1a].map(ink);
/** Thin rubber: strong colour face on, clear and bright where you look through the edge. */
function skin(): T.MeshPhysicalMaterial {
  const m = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .12, clearcoat: 1, clearcoatRoughness: .06, transparent: true, depthWrite: true, side: T.FrontSide });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 seen = normalize(vViewPosition); float edge = pow(1. - max(0., dot(normalize(vNormal), seen)), 2.2); diffuseColor.a = mix(.96, .62, edge); totalEmissiveRadiance += diffuseColor.rgb * (.1 + .5 * edge);
      vec3 r = reflect(-seen, normalize(vNormal)); vec2 w = (r.xy - vec2(-.42, .62)) / vec2(.13, .17); totalEmissiveRadiance += .75 * step(max(abs(w.x), abs(w.y)), 1.) * step(.09, abs(w.x));`); }; return m;
}
/** Nine balloons on ribbons that all meet in one hand. Each floats, bumps its neighbours and lags behind on its own spring. */
export class Balloons {
  readonly root = new T.Group(); private readonly film = skin(); private readonly each: T.Group[] = []; private readonly at: T.Vector3[] = []; private readonly go: T.Vector3[] = []; private readonly made: T.BufferGeometry[] = [];
  private readonly ribbons: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>; private fresh = true; private readonly gone = new Set<number>();
  constructor(private readonly paint: T.Material) {
    this.root.name = 'Balloons';
    for (let i = 0; i < COUNT; i++) {
      const g = new T.Group(), c = new Clay(), knot = new Clay(), hue = COLOURS[i]!; if (i === GOAT) {
        c.ball([0, .05, 0], [.24, .27, .22], hue, 'gloss', 34).ball([0, -.03, -.17], [.13, .1, .12], ink(0xffd9c9), 'gloss', 24); for (const s of [-1, 1]) { c.loft([[s * .1, .26, .02], [s * .22, .4, .06], [s * .37, .34, .08], [s * .36, .19, .05], [s * .27, .17, .02]], [.06, .062, .055, .042, .02], [.06, .062, .055, .042, .02], ink(0xf2b13a), 'gloss', { rings: 44, sides: 20, bump: t => 1 + .06 * sin(t * 50) }).loft([[s * .2, .08, .02], [s * .32, .06, .02], [s * .4, 0, .02]], [.05, .055, .02], [.02, .022, .01], ink(0xffc4c4), 'gloss', { rings: 18, sides: 16 }); knot.ball([s * .09, .12, -.2], [.036, .05, .018], ink(0x1b1220), 'gloss', 16).ball([s * .08, .14, -.216], [.011, .013, .006], ink(0xffffff), 'gloss', 8).ball([s * .04, -.02, -.288], [.012, .009, .008], ink(0x8a4a4a), 'gloss', 8); } knot.cord([[-.05, -.07, -.27], [0, -.09, -.275], [.05, -.07, -.27]], .007, ink(0x8a4a4a), 'gloss', { rings: 12, sides: 7 });
      } else c.surface(48, 40, (u, v, p) => { const a = u * PI * 2, t = v * PI, r = .225 * sin(t) * (1 - .16 * max(0, -cos(PI - t))), y = -cos(t) * .28 - .035 * exp(-v * 9); p.set(cos(a) * r, y + .03, sin(a) * r); }, () => hue, 'gloss');
      const y = i === GOAT ? -.22 : -.285; knot.loft([[0, y + .02, 0], [0, y - .012, 0], [0, y - .02, 0], [0, y - .045, 0]], [.016, .011, .02, .034], [.016, .011, .02, .034], hue.clone().multiplyScalar(.8), 'rubber', { rings: 18, sides: 16, caps: [0, 0], bump: (t, a) => 1 + .12 * t * sin(a * 7) });
      const a = c.geometry(), b = knot.geometry(), skinMesh = new T.Mesh(a, this.film), end = new T.Mesh(b, this.paint); skinMesh.castShadow = end.castShadow = true; this.made.push(a, b); g.add(skinMesh, end); this.root.add(g); this.each.push(g); this.at.push(new T.Vector3()); this.go.push(new T.Vector3());
    }
    const steps = 30, g = new T.BufferGeometry(), index: number[] = []; for (const n of ['position', 'normal', 'color']) g.setAttribute(n, new T.BufferAttribute(new Float32Array(COUNT * steps * 6), 3)); const colour = g.getAttribute('color') as T.BufferAttribute;
    for (let i = 0; i < COUNT; i++) for (let j = 0; j < steps; j++) { const k = (i * steps + j) * 2; for (const o of [0, 1]) colour.setXYZ(k + o, ...(COLOURS[i]!.clone().lerp(ink(0xffffff), .35).toArray() as [number, number, number])); if (j + 1 < steps) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(index); this.made.push(g);
    this.ribbons = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .3, side: T.DoubleSide })); this.ribbons.frustumCulled = false; this.root.add(this.ribbons);
  }
  /** `left` seconds of float remain. Returns the balloons that popped this frame. */
  update(hand: T.Vector3, size: number, left: number, time: number, dt: number): Array<{ at: T.Vector3; colour: T.Color }> {
    const popped: Array<{ at: T.Vector3; colour: T.Color }> = []; if (left > 7.7) this.gone.clear(); const alive = min(COUNT, Math.ceil(left / 7.4 * COUNT)), fill = min(1, (8 - left) / .45), d = min(dt, .04);
    this.each.forEach((g, i) => {
      const p = this.at[i]!, v = this.go[i]!; if (i >= alive) { if (!this.gone.has(i)) { this.gone.add(i); popped.push({ at: p.clone(), colour: COLOURS[i]! }); } g.visible = false; return; } g.visible = true;
      const a = i * 2.4 + .3, r = i ? .16 + .062 * i : 0, up = (1.55 + .3 * cos(i * 1.9) + (i === GOAT ? .42 : 0)) * size, wx = hand.x + (cos(a) * r + .05 * sin(time * 1.3 + i)) * size, wz = hand.z + (sin(a) * r + .05 * cos(time * 1.1 + i)) * size, wy = hand.y + up + .04 * sin(time * 1.9 + i * 2) * size;
      if (this.fresh || p.distanceToSquared(hand) > 30 * size * size) { p.set(wx, wy, wz); v.set(0, 0, 0); } v.x += ((wx - p.x) * 34 - v.x * 5.5) * d; v.y += ((wy - p.y) * 60 - v.y * 7) * d; v.z += ((wz - p.z) * 34 - v.z * 5.5) * d;
      for (let j = 0; j < i; j++) { const q = this.at[j]!, dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, near = Math.hypot(dx, dy * .85, dz) || 1, push = .47 * size - near; if (push > 0 && j < alive) { const k = push / near * .5; p.x += dx * k; p.y += dy * k; p.z += dz * k; q.x -= dx * k; q.y -= dy * k; q.z -= dz * k; } } p.addScaledVector(v, d);
    }); this.fresh = false;
    const g = this.ribbons.geometry, pos = g.getAttribute('position') as T.BufferAttribute, nor = g.getAttribute('normal') as T.BufferAttribute, steps = 30;
    this.each.forEach((b, i) => { const p = this.at[i]!, dx = p.x - hand.x, dy = p.y - hand.y, dz = p.z - hand.z; b.position.copy(p); b.rotation.set(dz * .5 / size, i === GOAT ? .25 * sin(time * .8) : i, -dx * .5 / size); b.scale.setScalar(size * fill * (1 + .012 * sin(time * 5 + i)));
      for (let j = 0; j < steps; j++) { const t = j / (steps - 1), sag = sin(t * PI) * .05 * size, curl = t < .12 ? 0 : .012 * size, w = .006 * size, k = (i * steps + j) * 2, q = t * 30 + i, x = hand.x + dx * t + cos(q) * curl + sag * cos(i * 2), y = hand.y + (dy - .3 * size * fill) * t, z = hand.z + dz * t + sin(q) * curl + sag * sin(i * 2), gone = b.visible ? 1 : 0; pos.setXYZ(k, hand.x + (x - hand.x - cos(q) * w) * gone, hand.y + (y - hand.y) * gone, hand.z + (z - hand.z - sin(q) * w) * gone); pos.setXYZ(k + 1, hand.x + (x - hand.x + cos(q) * w) * gone, hand.y + (y + w - hand.y) * gone, hand.z + (z - hand.z + sin(q) * w) * gone); nor.setXYZ(k, sin(q), .3, -cos(q)); nor.setXYZ(k + 1, sin(q), .3, -cos(q)); } });
    pos.needsUpdate = nor.needsUpdate = true; return popped;
  }
  rest(): void { this.fresh = true; }
  dispose(): void { this.made.forEach(g => g.dispose()); this.film.dispose(); this.ribbons.material.dispose(); }
}
