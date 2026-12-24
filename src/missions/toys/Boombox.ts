import * as T from 'three';
import { Clay } from '../Clay';

const { PI, sin, cos, abs, min, max, exp } = Math, ink = (hex: number): T.Color => new T.Color(hex);
const PUFFS = 30;
/** Dust shaken loose by each thump: soft puffs that ride out behind the first ring of sound and settle. */
class ThumpDust {
  readonly points: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  constructor() {
    const g = new T.BufferGeometry(), seed = new Float32Array(PUFFS * 3); for (let i = 0; i < PUFFS; i++) { const n = (k: number): number => { const v = sin(i * 91.7 + k * 37.1) * 4375.85; return v - Math.floor(v); }; seed.set([(i + n(1) * .7) / PUFFS * PI * 2, n(2), n(3)], i * 3); } g.setAttribute('position', new T.BufferAttribute(seed, 3));
    this.points = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uAge: { value: 9 }, uTall: { value: 720 }, uLight: { value: 1 } },
      vertexShader: 'uniform float uAge, uTall; varying float vFade, vTurn; void main() { float t = clamp(uAge / (.55 + .3 * position.z), 0., 1.), out_ = .62 + 2.1 * (1. - pow(1. - t, 2.2)) * (.75 + .5 * position.y); vec4 at = modelViewMatrix * vec4(sin(position.x) * out_, .05 + .34 * position.z * t, cos(position.x) * out_, 1.); vFade = smoothstep(0., .08, t) * pow(1. - t, 1.4); vTurn = position.x * 3.; gl_Position = projectionMatrix * at; gl_PointSize = (.22 + .42 * t) * (.7 + .6 * position.y) * length(modelMatrix[0].xyz) * projectionMatrix[1][1] * uTall * .5 / max(.1, -at.z); }',
      fragmentShader: `uniform float uLight; varying float vFade, vTurn; void main() { vec2 p = gl_PointCoord * 2. - 1.; float a = atan(p.y, p.x) + vTurn, r = length(p) * (1. + .12 * sin(a * 3.) + .07 * sin(a * 7.)); float soft = pow(max(0., 1. - r), 1.5); gl_FragColor = vec4(mix(vec3(.62, .52, .38), vec3(1., .93, .78), .5 - .5 * p.y) * uLight, min(1., soft * vFade * 1.25));
        #include <colorspace_fragment>
      }` })); this.points.frustumCulled = false; this.points.renderOrder = 3; const size = new T.Vector2(); this.points.onBeforeRender = r => { this.points.material.uniforms.uTall!.value = r.getDrawingBufferSize(size).y; };
  }
  update(beat: number, on: boolean): void { this.points.visible = on && beat < .86; this.points.material.uniforms.uAge!.value = beat; }
  dispose(): void { this.points.geometry.dispose(); this.points.material.dispose(); }
}
/** A fat 1980s tape player, 1 m wide, standing on y = 0 with its speakers to −z. */
export class Boombox {
  readonly root = new T.Group(); private readonly body = new T.Group(); private readonly cones: T.Object3D[] = []; private readonly reels: T.Object3D[] = []; private readonly bars: T.Object3D[] = [];
  private readonly rings: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = []; private readonly aerial = new T.Group(); private readonly made: T.BufferGeometry[] = []; private readonly dust = new ThumpDust();
  constructor(paint: T.Material) {
    this.root.name = 'Boombox'; this.root.add(this.body, this.dust.points);
    const mesh = (to: T.Object3D, build: (c: Clay) => void): T.Mesh => { const c = new Clay(); build(c); const g = c.geometry(), m = new T.Mesh(g, paint); this.made.push(g); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    const black = ink(0x17151d), silver = ink(0xb9bcc6), gold = ink(0xf2b632), plum = ink(0x5b2fa8), face = -.158;
    mesh(this.body, c => {
      c.block([0, .3, 0], [1.02, .54, .3], .055, black, 'plastic', { steps: 5, fill: 3 }); c.block([0, .3, -.012], [.97, .49, .3], .04, silver, 'steel', { steps: 4, fill: 3 });
      for (const s of [-1, 1]) { c.place([s * .31, .245, face], [-PI / 2, 0, 0]).turned([[.15, 0], [.152, .02], [.166, .03], [.182, .022], [.187, 0]], gold, 'brass', 56).place(); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + .2; c.ball([s * .31 + cos(a) * .168, .245 + sin(a) * .168, face - .027], [.009, .009, .006], black, 'chrome', 8); } c.block([s * .42, .03, 0], [.12, .06, .24], .02, black, 'rubber'); }
      c.block([0, .2, face], [.23, .19, .03], .02, plum, 'gloss', { steps: 4 }).block([0, .2, face - .012], [.18, .125, .02], .012, ink(0x08070c), 'gloss').block([0, .212, face - .02], [.14, .07, .012], .006, ink(0xefe3c4), 'matte').block([0, .238, face - .026], [.128, .014, .004], .002, ink(0xe4305f), 'matte');
      c.block([0, .43, face], [.42, .09, .02], .012, black, 'gloss').block([0, .43, face - .009], [.38, .055, .012], .005, ink(0xffe1a1), 'sign'); for (let i = 0; i < 15; i++) c.block([-.17 + i * .0243, .43 + (i % 5 ? 0 : .006), face - .016], [.0035, i % 5 ? .02 : .034, .002], .001, black, 'matte', { steps: 1 }); c.block([.06, .43, face - .018], [.006, .055, .004], .002, ink(0xe4102f), 'glow', { steps: 1 });
      for (const s of [-1, 1]) for (const [i, r] of [[0, .034], [1, .024]] as const) c.place([s * (.29 + i * .1), .435, face], [-PI / 2, 0, 0]).turned([[0, .042], [r * .82, .042], [r, .034], [r * 1.08, 0]], t => t < .25 ? silver : black, 'steel', 30).place().block([s * (.29 + i * .1), .435 + r * .55, face - .044], [.005, r * .7, .004], .002, gold, 'brass', { steps: 1 });
      for (let i = 0; i < 6; i++) c.block([-.15 + i * .06, .578, -.07], [.05, .03, .06], .01, i === 5 ? ink(0xe4305f) : silver, 'steel', { steps: 3 });
      for (const s of [-1, 1]) c.cord([[s * .43, .5, .03], [s * .43, .62, .03], [s * .425, .71, .03], [s * .36, .755, .03]], .022, silver, 'chrome', { rings: 24, sides: 12 }); c.cord([[-.37, .755, .03], [0, .76, .03], [.37, .755, .03]], .033, black, 'rubber', { rings: 40, sides: 16, bump: t => 1 + .06 * sin(t * 120) });
      // Stickers: a star, a smiling melon and a stripe, all rubbed at the edge.
      const star = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + PI / 2, r = i % 2 ? .024 : .055; if (i) star.lineTo(cos(a) * r, sin(a) * r); else star.moveTo(cos(a) * r, sin(a) * r); }
      c.place([.515, .4, .03], [0, PI / 2, .2]).mesh(new T.ExtrudeGeometry(star, { depth: .004, bevelEnabled: true, bevelSize: .004, bevelThickness: .002, bevelSegments: 2 }), ink(0xffd23c), 'gloss').place(); c.ball([-.513, .3, 0], [.006, .06, .06], p => abs(Math.hypot(p.y - .3, p.z) - .05) < .009 ? ink(0x2f9e44) : ink(0xff4b5c), 'gloss', 20); c.place([.514, .22, -.02], [0, 0, 0]).block([0, 0, 0], [.004, .05, .16], .003, ink(0x38c6f4), 'gloss', { steps: 1 }).place();
    });
    for (const s of [-1, 1]) {
      const cone = new T.Group(); cone.position.set(s * .31, .245, face); this.body.add(cone); this.cones.push(cone);
      mesh(cone, c => c.place([0, 0, 0], [-PI / 2, 0, 0]).turned([[.15, .004], [.142, .016], [.13, .016], [.121, .004], [.05, -.03], [.046, -.012], [.03, .004], [0, .01]], (_, __, p) => { const r = Math.hypot(p.x, p.y); return r > .118 ? ink(0x26222e) : r > .05 ? ink(0x4a4454).lerp(ink(0x2b2733), .5 + .5 * sin(r * 460)) : gold; }, 'cloth', 56).place());
      const reel = new T.Group(); reel.position.set(s * .036, .2, face - .028); this.body.add(reel); this.reels.push(reel);
      mesh(reel, c => { c.place([0, 0, 0], [-PI / 2, 0, 0]).turned([[.019, 0], [.019, .005], [.009, .005], [.009, 0]], ink(0xfff7e2), 'matte', 24).place(); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; c.place([cos(a) * .011, sin(a) * .011, -.005], [0, 0, a]).block([0, 0, 0], [.013, .005, .004], .001, black, 'matte', { steps: 1 }).place(); } });
    }
    for (let i = 0; i < 9; i++) { const bar = new T.Group(); bar.position.set(-.084 + i * .021, .325, face - .004); this.body.add(bar); this.bars.push(bar); mesh(bar, c => c.block([0, .025, 0], [.014, .05, .008], .002, p => p.y > .036 ? ink(0xff4268) : p.y > .022 ? ink(0xffd23c) : ink(0x47e08a), 'glow', { steps: 1 })); }
    this.aerial.position.set(.44, .56, .08); this.body.add(this.aerial); mesh(this.aerial, c => c.loft([[0, 0, 0], [0, .18, 0], [0, .181, 0], [0, .36, 0], [0, .361, 0], [0, .52, 0]], [.011, .011, .008, .008, .005, .005], [.011, .011, .008, .008, .005, .005], silver, 'chrome', { rings: 40, sides: 12, caps: [0, 0] }).ball([0, .52, 0], [.014, .014, .014], silver, 'chrome', 12));
    for (let i = 0; i < 4; i++) { const g = new T.RingGeometry(.86, 1, 72, 1).rotateX(-PI / 2), m = new T.Mesh(g, new T.MeshBasicMaterial({ color: [0x5fe9ff, 0xff70b4, 0xffd34d, 0xb58cff][i]!, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })); this.made.push(g); m.visible = false; m.position.y = .04; this.root.add(m); this.rings.push(m); }
  }
  /** `age` since it was dropped, `beat` since the last thump, `left` beats to go, `n` which thump this is. */
  update(age: number, beat: number, left: number, time: number, calm: boolean): void {
    const thump = exp(-beat * 9), drop = min(1, age / .16), hop = age < .16 ? (1 - drop) * 1.1 : .22 * abs(sin((age - .16) * 9)) * exp(-(age - .16) * 5), fold = left <= 1 ? min(1, beat / .4) : 0, squash = (age > .14 ? .22 * exp(-(age - .14) * 11) : 0) + (calm ? 0 : .055 * thump);
    this.body.position.y = hop; this.body.rotation.z = calm ? 0 : .035 * thump * (left % 2 ? 1 : -1); const k = min(1, .35 + age * 5) * (1 - fold * fold); this.body.scale.set(k * (1 + squash), k * (1 - squash), k * (1 + squash)); this.body.rotation.y = fold * fold * 7;
    this.cones.forEach(c => { c.position.z = -.158 - .034 * thump; c.scale.setScalar(1 + .05 * thump); }); this.reels.forEach(r => { r.rotation.z = -time * 4; }); this.aerial.rotation.set(-.18 + .1 * thump * sin(time * 40), 0, -.42 + .14 * thump * sin(time * 47));
    this.bars.forEach((b, i) => { b.scale.y = .2 + max(thump * (.5 + .5 * sin(i * 2.4 + left)), .3 + .3 * sin(time * (7 + i) + i)) * .9; });
    this.dust.update(beat, left > 0 && age > .16);
    this.rings.forEach((r, i) => { const a = beat + i * .13; r.visible = left > 0 && a < .75 && i < (calm ? 1 : 3); if (r.visible) { r.scale.setScalar(.6 + a * 5.2); r.material.opacity = .75 * (1 - a / .75) ** 1.5; } });
  }
  dispose(): void { this.dust.dispose(); this.made.forEach(g => g.dispose()); this.rings.forEach(r => r.material.dispose()); }
}
