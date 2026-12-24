import * as T from 'three';
import { PI, TAU, cos, ink, min, roll, sin, smoothstep, type Kit } from '../things/kit';
import type { Ground } from './Ground';

const COUNT = 44, HUES = [0xffffff, 0xff8ad0, 0x9fd8ff, 0xffe08a, 0xc9a2ff].map(ink);
/** A mirror ball on an arch over the back of a dance floor. Each of its lights is a soft spot that crawls over the ground, up slopes and down again. The arch stands at z = 0 and spans x. */
export class MirrorBall {
  readonly root = new T.Group();
  /** Hang this in the world, not in the scaled root: the spots work in world space. */
  readonly spots: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly arch: T.Object3D; private readonly ball = new T.Group(); private readonly o = new T.Object3D(); private readonly at = new T.Vector3(); private readonly up = new T.Vector3(); private readonly tint = new T.Color(); private twinkle = 0; private turn = 0;
  constructor(private readonly kit: Kit, wide: number, readonly high: number) {
    this.root.name = 'mirror ball'; const steel = ink(0xb9bdc9), dark = ink(0x1b1724);
    this.arch = kit.mesh('mirror ball arch ' + wide, c => {
      const bow = (r: number, y: number): [number, number, number][] => Array.from({ length: 15 }, (_, i) => { const a = PI * i / 14; return [-cos(a) * (wide + r), Math.max(0, sin(a)) ** .62 * (high + y), 0]; });
      const outer = bow(.075, .075), inner = bow(-.075, -.075); for (const z of [-.075, .075]) c.cord(outer.map(([x, y]) => [x, y, z] as const), .017, steel, 'chrome', { rings: 64, sides: 10 }); c.cord(inner, .017, steel, 'chrome', { rings: 64, sides: 10 });
      // Zigzag bracing, welded between the three tubes.
      const curve = (list: [number, number, number][], z: number): T.CatmullRomCurve3 => new T.CatmullRomCurve3(list.map(([x, y]) => new T.Vector3(x, y, z))), rails = [curve(outer, -.075), curve(outer, .075), curve(inner, 0)], n = 26;
      for (let i = 0; i < n; i++) for (const s of [0, 1]) { const a = rails[s]!.getPointAt((i + .02) / n), b = rails[2]!.getPointAt((i + .5) / n), d = rails[s]!.getPointAt((i + .98) / n); c.cord([a.toArray(), a.clone().lerp(b, .5).toArray(), b.toArray()], .0065, steel, 'steel', { rings: 2, sides: 6 }); c.cord([b.toArray(), b.clone().lerp(d, .5).toArray(), d.toArray()], .0065, steel, 'steel', { rings: 2, sides: 6 }); }
      for (const s of [-1, 1]) c.place([s * wide, 0, 0]).turned([[0, .05], [.2, .05], [.23, .04], [.25, 0], [.25, -.3]], dark, 'steel', 40).place();
      c.cord([[0, high - .1, 0], [0, high - .2, 0], [0, high - .42, 0]], .008, dark, 'steel', { rings: 8, sides: 8 }); c.place([0, high - .3, 0]).turned([[0, .06], [.05, .06], [.055, .045], [.055, -.05], [.03, -.07], [0, -.07]], dark, 'steel', 28).place();
    }, this.root);
    this.ball.position.y = high - .76; this.root.add(this.ball);
    kit.mesh('mirror ball tiles', c => {
      const r = .34; c.ball([0, 0, 0], [r * .985, r * .985, r * .985], ink(0x15121b), 'matte', 28); c.turned([[0, r + .05], [.045, r + .05], [.055, r + .02], [.06, r - .012]], steel, 'steel', 24); const rows = 21, n = new T.Vector3(), at = new T.Vector3();
      for (let j = 0; j < rows; j++) { const b = (j + .5) / rows * PI, around = Math.max(4, Math.round(sin(b) * rows * 2)); for (let i = 0; i < around; i++) { const a = (i + .5 * (j % 2)) / around * TAU, seed = j * 97 + i; n.set(sin(b) * cos(a), cos(b), sin(b) * sin(a)); at.copy(n).multiplyScalar(r + .004);
        n.x += (roll(seed) - .5) * .2; n.y += (roll(seed + 5) - .5) * .2; n.z += (roll(seed + 9) - .5) * .2; n.normalize(); const side = PI * r / rows * .9, tile = new T.PlaneGeometry(side, side).rotateX(-PI / 2), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), n), east = new T.Vector3(-sin(a), 0, cos(a)).applyQuaternion(q.clone().invert());
        c.placeOn(at, n, Math.atan2(-east.z, east.x)).mesh(tile, ink(0xf2f6ff).multiplyScalar(.6 + .4 * roll(seed + 2)), 'chrome'); } } c.place();
    }, this.ball);
    const spot = new T.CircleGeometry(1, 24).rotateX(-PI / 2);
    this.spots = new T.InstancedMesh(spot, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      vertexShader: 'varying vec2 vAt; varying vec3 vTint; void main() { vAt = position.xz; vTint = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      // A square mirror throws a square with soft corners.
      fragmentShader: 'varying vec2 vAt; varying vec3 vTint; void main() { vec2 q = abs(vAt) * 1.35; float d = pow(pow(q.x, 4.) + pow(q.y, 4.), .25); gl_FragColor = vec4(vTint * (1. - smoothstep(.45, 1., d)), 1.); }' }), COUNT);
    this.spots.name = 'mirror ball lights'; this.spots.frustumCulled = false; for (let i = 0; i < COUNT; i++) this.spots.setColorAt(i, this.tint.set(0));
  }
  update(dt: number, open: number, dim: number, calm: boolean, night: boolean, ground: Ground, k: number): void {
    this.root.visible = open > .01; this.spots.visible = open > .4; if (!this.root.visible) return;
    const rise = smoothstep(open, 0, .6), out = smoothstep(open, .5, 1); this.arch.scale.set(.25 + .75 * rise, .01 + .99 * rise, 1); this.ball.scale.setScalar(.001 + out); this.ball.position.y = this.high * (.01 + .99 * rise) - .76; this.turn += dt * (calm ? .12 : .42); this.ball.rotation.y = this.turn;
    this.ball.getWorldPosition(this.at); const { o, up } = this, light = out * (night ? .62 : .3) * (1 - .8 * dim);
    for (let i = 0; i < COUNT; i++) {
      const a = i * 2.399963 + this.turn, r = (1.3 + 6.2 * Math.sqrt((i + .5) / COUNT)) * k, x = this.at.x + cos(a) * r, z = this.at.z + sin(a) * r, y = ground.height(x, z), s = .3 * k, size = (.16 + .05 * r / k) * k;
      if (this.at.y - y > 12 * k) { o.scale.setScalar(0); o.updateMatrix(); this.spots.setMatrixAt(i, o.matrix); continue; }
      up.set(ground.height(x - s, z) - ground.height(x + s, z), 2 * s, ground.height(x, z - s) - ground.height(x, z + s)).normalize(); o.position.set(x, y + .02 * k, z); o.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, up); o.rotateY(-a);
      // The further it falls, the longer it stretches.
      o.scale.set(size * (1 + .16 * r / k), 1, size); o.updateMatrix(); this.spots.setMatrixAt(i, o.matrix); this.spots.setColorAt(i, this.tint.copy(HUES[i % 5]!).multiplyScalar(light * min(1, 4.5 * k / r)));
    }
    this.spots.instanceMatrix.needsUpdate = true; this.spots.instanceColor!.needsUpdate = true;
    if (!calm && (this.twinkle -= dt) < 0 && out > .9) { this.twinkle = .16; const a = Math.random() * TAU, h = Math.random() * 1.2 - .6; this.kit.loose('glint', this.ball, cos(a) * .36 * cos(h), .36 * sin(h), sin(a) * .36 * cos(h), 0, 0, 0, { size: .06, colour: 0xffffff, life: .35 }); }
  }
  /** It goes out with a shower of little mirrors. */
  burst(): void { for (let i = 0; i < 26; i++) { const a = i * 2.4, v = 1 + 1.6 * roll(i); this.kit.loose('glint', this.ball, cos(a) * .3, .1, sin(a) * .3, cos(a) * v, 1.4 * roll(i + 4), sin(a) * v, { size: .07 + .05 * roll(i + 8), colour: [0xffffff, 0xff8ad0, 0x9fd8ff, 0xffe08a][i % 4]!, life: 1.1, gravity: 3 }); } }
  dispose(): void { this.spots.removeFromParent(); this.spots.geometry.dispose(); this.spots.material.dispose(); this.spots.dispose(); }
}
