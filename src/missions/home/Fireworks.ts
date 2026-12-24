import * as T from 'three';
import type { Vec3 } from '../../world/types';
import type { SoundId } from '../../audio/logic';
import { Clay } from '../Clay';
import type { Kit } from '../things/kit';
import { ROCKETS, fuse, fuseTip, labels, rocket, spin, stand, wrapper } from './Rocket';

const { PI, sin, cos, min, max, exp, random, floor, sqrt } = Math, TAU = PI * 2, { lerp, clamp } = T.MathUtils, MOST = 14000, TAIL = 7;
const UP = new T.Vector3(0, 1, 0);
interface Shell { i: number; body: T.Group; string: T.Mesh; state: 'rack' | 'lit' | 'up' | 'away'; t: number; fuse: number; flight: number; to: T.Vector3; way: T.Vector3; puff: number; }
interface Star { v: T.Vector3; life: number; drag: number; fall: number; size: number; colour: number; twinkle?: number; tail?: number; lag?: number; delay?: number }

/** A goat's head in lines, one unit from middle to edge: horns, ears, a long face, a beard and two eyes. */
const GOAT: ReadonlyArray<readonly [x: number, y: number, colour: number]> = (() => {
  const out: Array<readonly [number, number, number]> = [], line = (n: number, colour: number, at: (t: number) => readonly [number, number]): void => { for (let i = 0; i < n; i++) { const [x, y] = at((i + .5) / n); out.push([x, y, colour]); } };
  for (const s of [-1, 1]) {
    line(30, 0, t => [s * (.3 + .02 * sin(t * PI) - .17 * t ** 1.6), .3 - .95 * t]); // cheek to chin
    line(44, 1, t => { const a = -.35 + t * 4.9, r = .4 * (1 - .62 * t); return [s * (.5 - cos(a) * r), .5 + sin(a) * r * 1.05]; }); // horn, curling out and round
    line(18, 0, t => { const a = t * TAU; return [s * (.52 + .2 * cos(a)), .17 + .075 * sin(a) - .12 * (cos(a) + 1) * .5]; }); // ear
    line(9, 2, t => [s * .15 + .05 * cos(t * TAU), .06 + .05 * sin(t * TAU)]); line(4, 2, t => [s * (.045 + .03 * t), -.5]); // eye, nostril
    line(9, 1, t => [s * .1 * (1 - t), -.68 - .27 * t]); // beard
  }
  line(12, 0, t => [lerp(-.3, .3, t), .3 + .06 * sin(t * PI)]); line(8, 0, t => [lerp(-.13, .13, t), -.65]); return out;
})();

/** The rack in the yard at work. The fuses fizz one after another, each rocket goes up on a tail of smoke, and the sky and the garden light up. */
export class Fireworks {
  /** Belongs in the world, not in anything that is ever hidden, so that switching it never makes the game rebuild its shaders. */
  readonly light = new T.PointLight(0xffffff, 0, 1, 1.5);
  private readonly shells: Shell[] = []; private readonly sky: T.Points<T.BufferGeometry, T.ShaderMaterial>; private readonly paper: T.MeshStandardMaterial; private readonly shapes: T.BufferGeometry[] = [];
  private rack?: T.Object3D; private cursor = 0; private time = 0; private calm = false; private dark = false; private flash = 0; private glow = 0; private readonly eye = new T.Vector3(0, 2, -9); private readonly a = new T.Vector3(); private readonly b = new T.Vector3(); private readonly q = new T.Quaternion(); private readonly tint = new T.Color();
  constructor(private readonly kit: Kit, private readonly sound: (id: SoundId, at: Vec3, loud: number, size?: number) => void) {
    const g = new T.BufferGeometry(); for (const [name, size] of [['position', 3], ['speed', 3], ['made', 4], ['tint', 3], ['look', 3]] as const) g.setAttribute(name, new T.BufferAttribute(new Float32Array(MOST * size), size)); (g.getAttribute('made') as T.BufferAttribute).array.fill(-999);
    this.sky = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { time: { value: 0 }, tall: { value: 900 }, day: { value: 1 } },
      vertexShader: `attribute vec3 speed, tint, look; attribute vec4 made; uniform float time, tall; varying vec3 vT; varying float vA, vHot;
        void main(){ float t = time - made.x, life = made.y; vT = tint; vA = 0.; vHot = 0.; gl_PointSize = 0.; gl_Position = vec4(2., 2., 2., 1.); if (t < 0. || t > life) return;
          float k = made.z, e = (1. - exp(-k * t)) / k, left = 1. - t / life; vec3 p = position + speed * e; p.y -= made.w * (t - e) / k;
          vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float flick = look.y > 0. ? mix(1., step(.35, fract(sin(dot(position.xy + speed.xz, vec2(12.9, 78.2)) + floor(time * 14.)) * 4375.5)), look.y * smoothstep(.35, .8, t / life)) : 1.;
          vA = smoothstep(0., .35, left) * (1. - look.z) * flick; vHot = smoothstep(.55, 1., left) * (1. - look.z);
          gl_PointSize = max(1.5, look.x * (1. - .55 * look.z) * (.45 + .55 * left) * length(modelViewMatrix[0].xyz) * tall * projectionMatrix[1][1] / max(.1, -v.z)); }`,
      fragmentShader: `uniform float day; varying vec3 vT; varying float vA, vHot; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (r > 1. || vA < .01) discard;
          float core = 1. - smoothstep(.12, .42, r), halo = (1. - r) * (1. - r), a = vA * max(core, halo * .55); vec3 c = mix(vT, vec3(1.), core * (.18 + .55 * vHot * vHot) * mix(1., .35, day));
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * mix(.25, .95, day)); }` }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 5; this.sky.name = 'sky full of sparks'; const tall = this.sky.material.uniforms['tall']!, size = new T.Vector2(); this.sky.onBeforeRender = r => { tall.value = r.getDrawingBufferSize(size).y; };
    const map = labels(); this.paper = new T.MeshStandardMaterial({ map: map ?? null, color: map ? 0xffffff : 0xf4e6c6, roughness: .78 }); this.light.name = 'firework light';
  }
  /** Stands the rockets on their rack. */
  mount(rack: T.Object3D): void {
    this.rack = rack; rack.add(this.sky);
    ROCKETS.forEach((plan, i) => Clay.at(.4, () => {
      const body = new T.Group(), string = this.kit.mesh('touch paper ' + i, fuse(i), body), label = new T.Mesh(wrapper(i), this.paper); this.kit.mesh('rocket ' + plan.name, rocket(plan, i), body); label.castShadow = label.receiveShadow = true; this.shapes.push(label.geometry); body.add(label); string.position.y = .012;
      const shell: Shell = { i, body, string, state: 'rack', t: 9, fuse: 1, flight: 1, to: new T.Vector3(), way: new T.Vector3(0, 1, 0), puff: 0 }; this.shells.push(shell); this.rest(shell); rack.add(body);
    }));
  }
  private rest(s: Shell): void { s.state = 'rack'; s.body.position.set(...stand(s.i)); s.body.rotation.set(0, spin(s.i), ROCKETS[s.i]!.lean); s.string.scale.setScalar(1); s.string.visible = true; }
  private world(p: T.Vector3): T.Vector3 { return this.rack ? this.rack.localToWorld(this.b.copy(p)) : this.b.copy(p); }

  /** Light them all. They go up ahead of whoever bleated, so they can be seen. `heading` is the way that is, in the world. */
  launch(heading: number, calm: boolean): void {
    if (!this.rack) return; this.calm = calm; this.rack.updateWorldMatrix(true, false); const ahead = this.a.set(sin(heading), 0, -cos(heading)).applyQuaternion(this.rack.getWorldQuaternion(this.q).invert()).clone().setY(0).normalize(), side = new T.Vector3(-ahead.z, 0, ahead.x), order = [0, 5, 1, 2, 4, 6, 3];
    order.forEach((i, n) => { const s = this.shells[i]!; if (s.state !== 'rack') return; const wide = [-3.4, 3.2, -1.2, 4.6, -4.4, 1.6, 0][n]!; s.state = 'lit'; s.t = -n * (calm ? 1.15 : .62) - .1; s.fuse = calm ? 1.1 : .75; s.flight = calm ? 1.9 : 1.35; s.to.set(...stand(i)).addScaledVector(ahead, 8.5 + 1.5 * sin(n * 2)).addScaledVector(side, wide); s.to.y += (n === 6 ? 11.5 : 8.5 + 2.6 * ((n * .618) % 1)); });
  }
  private emit(p: T.Vector3, s: Star): void {
    const g = this.sky.geometry, get = (n: string): T.BufferAttribute => g.getAttribute(n) as T.BufferAttribute, at = get('position'), speed = get('speed'), made = get('made'), tint = get('tint'), look = get('look'), tail = s.tail ?? 1, c = this.tint.setHex(s.colour);
    for (let j = 0; j < tail; j++) { const i = this.cursor; this.cursor = (i + 1) % MOST; at.setXYZ(i, p.x, p.y, p.z); speed.setXYZ(i, s.v.x, s.v.y, s.v.z); made.setXYZW(i, this.time + (s.delay ?? 0) + j * (s.lag ?? .035), s.life, s.drag, s.fall); tint.setXYZ(i, c.r, c.g, c.b); look.setXYZ(i, s.size, s.twinkle ?? 0, j / tail); for (const b of [at, speed, made, tint, look]) b.needsUpdate = true; }
  }
  private burst(s: Shell, p: T.Vector3): void {
    const { pattern, colours } = ROCKETS[s.i]!, soft = this.calm, wide = soft ? .82 : 1, long = soft ? 1.6 : 1, twinkle = soft ? 0 : 1, v = new T.Vector3(), [one, two] = colours as [number, number], ball = (n: number, r: number, star: Omit<Star, 'v'>, even = true): void => { for (let i = 0; i < n; i++) { const y = even ? 1 - 2 * (i + .5) / n : 2 * random() - 1, a = i * 2.39996 + (even ? 0 : random()), q = sqrt(1 - y * y), m = r * star.drag * wide * (.94 + .1 * random()); v.set(cos(a) * q * m, y * m, sin(a) * q * m); this.emit(p, { ...star, v }); } }, slow = soft ? .6 : 1;
    if (pattern === 'ball') { ball(150, 3.9, { life: 1.9 * long, drag: 2.1 * slow, fall: .9, size: .3, colour: one, tail: TAIL, twinkle: twinkle * .6 }); ball(50, 1.9, { life: 1.6 * long, drag: 2.3 * slow, fall: .7, size: .26, colour: two, tail: 4, twinkle }); }
    else if (pattern === 'willow') { ball(110, 4.1, { life: 3.2 * long, drag: 1.5 * slow, fall: 2.3, size: .2, colour: one, tail: 15, lag: .05, twinkle: twinkle * .8 }); ball(26, 1.4, { life: 1 * long, drag: 2.4 * slow, fall: .5, size: .34, colour: two, tail: 3 }); }
    else if (pattern === 'ring') { ball(80, 1.7, { life: 1.9 * long, drag: 2.4 * slow, fall: .6, size: .3, colour: two, tail: 4, twinkle: twinkle * .5 }); const tip = new T.Quaternion().setFromEuler(new T.Euler(.5, 0, .35)); for (const r of [3.7, 4.3]) for (let i = 0; i < 78; i++) { const a = i / 78 * TAU; v.set(cos(a), 0, sin(a)).multiplyScalar(r * 2.2 * slow * wide).applyQuaternion(tip); this.emit(p, { v, life: 2 * long, drag: 2.2 * slow, fall: .5, size: .3, colour: one, tail: 5 }); } }
    else {
      // Flat pictures, turned to face whoever is watching.
      const away = this.a.copy(p).sub(this.eye).normalize(), right = new T.Vector3().crossVectors(away, UP).normalize(), up = new T.Vector3().crossVectors(right, away), draw = (x: number, y: number, r: number, star: Omit<Star, 'v'>): void => { v.copy(right).multiplyScalar(x).addScaledVector(up, y).multiplyScalar(r * star.drag * wide); this.emit(p, { ...star, v }); };
      if (pattern === 'goat') for (const [x, y, c] of GOAT) draw(x, y, 5.2, { life: 3.3 * long, drag: 2.6 * slow, fall: .16, size: c === 2 ? .4 : .32, colour: c === 0 ? 0xfff1cf : c === 1 ? one : two, tail: 3, lag: .03 });
      else { for (let r = 1; r < 3; r++) for (let i = 0; i < 90; i++) { const t = i / 90 * 10, n = floor(t), f = t - n, at = (m: number): readonly [number, number] => { const a = m * PI / 5 + PI / 2, d = m % 2 ? .42 : 1; return [cos(a) * d, sin(a) * d]; }, [ax, ay] = at(n), [bx, by] = at((n + 1) % 10); draw(lerp(ax, bx, f), lerp(ay, by, f), r === 1 ? 2.2 : 4.4, { life: 2.3 * long, drag: 2.4 * slow, fall: .3, size: .3, colour: r === 1 ? two : one, tail: 5, twinkle: twinkle * .4 }); } }
    }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, y = (i % 3 - 1) * .5; this.kit.puff(this.sky, p.x + cos(a) * .5, p.y + y, p.z + sin(a) * .5, cos(a) * 1.2 + .3, y + .2, sin(a) * 1.2, { size: 1.1, grow: 3, life: 2.4 + random(), alpha: .26, colour: 0xcfd0d8, drag: 1.3 }); }
    const w = this.world(p), k = this.rack!.getWorldScale(this.a).x; this.light.position.copy(w); this.light.color.setHex(pattern === 'goat' ? 0xffd890 : one).lerp(this.tint.setHex(0xffffff), .25); this.light.distance = 48 * k; this.light.decay = 1.5; this.flash = (pattern === 'goat' ? 1.25 : 1) * (soft ? .45 : 1) * k ** 1.5;
    this.sound('wonder-boom', w, soft ? .5 : 1); if (pattern === 'willow' || pattern === 'star') this.sound('wonder-crackle', w, soft ? .3 : .7); if (pattern === 'goat') this.sound('wonder-fanfare', w, .8);
  }
  update({ time, dt, night, camera }: { time: number; dt: number; night: boolean; camera: Vec3 }): void {
    const { rack } = this; if (!rack) return; this.time = time; this.dark = night; const u = this.sky.material.uniforms; u['time']!.value = time; u['day']!.value += ((night ? 0 : 1) - (u['day']!.value as number)) * min(1, dt * 2); rack.updateWorldMatrix(true, false); rack.worldToLocal(this.eye.set(camera.x, camera.y, camera.z));
    // It jumps up and dies away; the gentle kind swells and fades instead.
    this.flash *= exp(-(this.calm ? .9 : 2) * dt); this.glow += (this.flash - this.glow) * min(1, dt * (this.calm ? 2.5 : 30)); this.light.intensity = this.glow < .004 ? 0 : 130 * this.glow * (night ? 1 : .35);
    for (const s of this.shells) this.fly(s, dt);
  }
  private fly(s: Shell, dt: number): void {
    const { body, string } = s, p = this.a; if (s.state === 'rack') { s.t += dt; body.scale.setScalar(s.t > .7 ? 1 : max(.01, 1 - exp(-7 * s.t) * cos(s.t * 14))); return; } const was = s.t; s.t += dt; if (s.t < 0) return;
    if (s.state === 'lit') {
      if (was < 0) this.sound('toy-gas', this.world(body.position), .35); const left = 1 - s.t / s.fuse; string.scale.setScalar(max(.06, left)); const [x, y, z] = fuseTip(s.i, 1), f = max(.06, left); for (let i = 0; i < 2; i++) this.kit.loose('glint', string, x, y, z, (random() - .5) * 1.4 / f, (.4 + random()) / f, (random() - .5) * 1.4 / f, { size: (.018 + .018 * random()) / f, colour: random() < .5 ? 0xfff2b0 : 0xffa030, life: .16 + .2 * random(), gravity: 4 / f }); if (random() < .3) this.kit.puff(body, x * f, y * f, z * f, 0, .4, -.1, { size: .05, grow: 4, life: .8, alpha: .4, colour: 0xd8d8de });
      body.position.x = stand(s.i)[0] + .004 * sin(s.t * 90) * (1 - left); if (s.t < s.fuse) return;
      s.state = 'up'; s.t = 0; string.visible = false; this.sound('wonder-rocket', this.world(body.position), this.calm ? .45 : .8); for (let i = 0; i < 7; i++) this.kit.puff(body, 0, -.05, 0, (random() - .5) * 1.6, -.3 * random(), (random() - .5) * 1.6, { size: .22, grow: 3.4, life: 1.3, alpha: .5, colour: 0xd9d9de }); return;
    }
    if (s.state === 'up') {
      const t = clamp(s.t / s.flight, 0, 1), from = stand(s.i), rise = 1 - (1 - t) ** 1.9, out = t ** 1.45, sway = .16 * sin(s.t * 13 + s.i) * t; p.set(lerp(from[0], s.to.x, out) + sway, lerp(from[1], s.to.y, rise), lerp(from[2], s.to.z, out) + .16 * cos(s.t * 11 + s.i) * t); s.way.copy(p).sub(body.position); if (s.way.lengthSq() > 1e-8) body.quaternion.slerp(this.q.setFromUnitVectors(UP, s.way.normalize()), min(1, dt * 14)); body.position.copy(p);
      if (t < .9) { const back = new T.Vector3(); for (let i = 0; i < 7; i++) { back.copy(s.way).multiplyScalar(-1 - 5 * random()).add(this.b.set(random() - .5, random() - .5, random() - .5)); this.emit(p, { v: back, life: .3 + .35 * random(), drag: 1.6, fall: 3, size: .05 + .05 * random(), colour: random() < .4 ? 0xfff0b8 : 0xffa040, delay: random() / 60 }); } this.emit(p, { v: back.copy(s.way).multiplyScalar(9), life: .05, drag: 1, fall: 0, size: .42, colour: 0xffb060 }); }
      if ((s.puff -= dt) < 0) { s.puff = .02; this.kit.puff(this.sky, p.x - s.way.x * .15, p.y - s.way.y * .15, p.z - s.way.z * .15, (random() - .5) * .3 + .12, (random() - .5) * .3, (random() - .5) * .3, { size: .2, grow: 3.6, life: 1.1 + .5 * random(), alpha: .6, colour: this.dark ? 0x8d8fa6 : 0xf0f0f2, drag: .8 }); }
      if (t < 1) return; this.burst(s, p.clone()); s.state = 'away'; s.t = 0; body.visible = false; return;
    }
    // A fresh one is stood on the rack for next time.
    if (s.t > 1.4) { body.visible = true; this.rest(s); s.t = 0; body.scale.setScalar(.01); }
  }
  dispose(): void { this.sky.geometry.dispose(); this.sky.material.dispose(); this.paper.map?.dispose(); this.paper.dispose(); for (const g of this.shapes) g.dispose(); this.light.removeFromParent(); this.light.dispose(); }
}
