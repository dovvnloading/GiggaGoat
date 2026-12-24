import * as T from 'three';
import type { Vec3 } from '../../world/types';

const { PI, sin, cos, min, max, random } = Math;
const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }`;
/** Metres across and along. */
const WIDE = 4.6, DEEP = 2.5, COLS = 10, ROWS = 6, RINGS = 5;

interface Puddle { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; at: Vec3; yaw: number; k: number; full: number; wanted: boolean; next: number }

/** Shallow puddles that ripple where they are stepped in, and wet footprints that dry from the edges inwards. */
export class WetGround {
  readonly root = new T.Group();
  private readonly puddles = new Map<number, Puddle>(); private readonly prints: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private cursor = 0; private time = 10; private day = 1;
  constructor(private readonly floor: (x: number, z: number, near: number) => number | undefined, private readonly most = 70) {
    const g = new T.BufferGeometry(), index: number[] = [];
    for (const [name, size] of [['position', 3], ['spot', 2], ['made', 3]] as const) g.setAttribute(name, new T.BufferAttribute(new Float32Array(most * 4 * size), size));
    (g.getAttribute('made') as T.BufferAttribute).array.fill(-99); for (let i = 0; i < most; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setIndex(index);
    this.prints = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { time: { value: 0 }, day: { value: 1 } },
      vertexShader: 'attribute vec2 spot; attribute vec3 made; varying vec2 vS; varying vec3 vM; void main(){ vS = spot; vM = made; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: NOISE + `uniform float time, day; varying vec2 vS; varying vec3 vM;
        float egg(vec2 p, vec2 c, vec2 r){ return length((p - c) / r) - 1.; }
        void main(){ float age = (time - vM.x) / 7.; if (age < 0. || age > 1.) discard;
          float s = vM.y < .5 ? egg(vec2(abs(vS.x), vS.y), vec2(.36, .06), vec2(.31, .86 - .2 * abs(vS.x))) : min(egg(vS, vec2(0., .36), vec2(.5, .58)), egg(vS, vec2(0., -.6), vec2(.4, .34)));
          s += .25 * (n2(vS * 5. + vM.z) - .5) + age * age * .95; float body = 1. - smoothstep(-.12, .05, s); if (body < .01) discard;
          float gleam = smoothstep(.62, .9, n2(vS * 2.4 + vM.z * 3.)) * (1. - age) * day; gl_FragColor = vec4(mix(vec3(.13, .1, .09), vec3(.62, .74, .82), gleam * .7), body * (.5 - .28 * age + .2 * gleam)); }` }));
    this.prints.frustumCulled = false; this.prints.renderOrder = 1; this.prints.name = 'wet prints'; this.root.add(this.prints);
  }
  print(kind: 'hoof' | 'boot', x: number, y: number, z: number, yaw: number, size: number): void {
    const g = this.prints.geometry, p = g.getAttribute('position') as T.BufferAttribute, s = g.getAttribute('spot') as T.BufferAttribute, m = g.getAttribute('made') as T.BufferAttribute, at = this.cursor * 4, sn = sin(yaw), cs = cos(yaw), seed = random() * 50;
    const wide = (kind === 'hoof' ? .088 : .065) * size, long = (kind === 'hoof' ? .105 : .155) * size; this.cursor = (this.cursor + 1) % this.most;
    for (let i = 0; i < 4; i++) { const a = i % 2 ? 1 : -1, b = i > 1 ? 1 : -1; p.setXYZ(at + i, x + cs * a * wide + sn * b * long, y + .025 * size, z + sn * a * wide - cs * b * long); s.setXY(at + i, a, b); m.setXYZ(at + i, this.time, kind === 'hoof' ? 0 : 1, seed); }
    p.needsUpdate = s.needsUpdate = m.needsUpdate = true;
  }
  /** Say which puddles there should be. Any other dries up. */
  keep(wanted: ReadonlyArray<{ id: number; position: Vec3; yaw: number }>, k: number): void {
    for (const p of this.puddles.values()) p.wanted = false;
    for (const { id, position, yaw } of wanted) {
      let p = this.puddles.get(id); if (p && (p.at.x !== position.x || p.at.z !== position.z)) { this.drop(id, p); p = undefined; }
      if (!p) this.puddles.set(id, p = this.lay(id, position, yaw, k)); p.wanted = true;
    }
  }
  private lay(id: number, at: Vec3, yaw: number, k: number): Puddle {
    const g = new T.PlaneGeometry(WIDE, DEEP, COLS, ROWS).rotateX(-PI / 2), p = g.getAttribute('position') as T.BufferAttribute, s = sin(yaw), c = cos(yaw);
    // It lies on the ground as it is, bumps and all.
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * k, z = p.getZ(i) * k, wx = at.x + c * x - s * z, wz = at.z + s * x + c * z, y = this.floor(wx, wz, at.y) ?? at.y; p.setXYZ(i, wx, (Math.abs(y - at.y) < .5 * k ? y : at.y) + .018 * k, wz); }
    const mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: T.DoubleSide,
      uniforms: { time: { value: 0 }, day: { value: 1 }, full: { value: 0 }, seed: { value: id * 7.3 + 1 }, rings: { value: Array.from({ length: RINGS }, () => new T.Vector3(0, 0, 9)) } },
      vertexShader: 'varying vec2 vP; varying vec3 vW; void main(){ vP = (uv - .5) * vec2(' + WIDE.toFixed(2) + ', ' + DEEP.toFixed(2) + '); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: NOISE + `uniform float time, day, full, seed; uniform vec3 rings[${RINGS}]; varying vec2 vP; varying vec3 vW;
        float tall(vec2 p){ float h = .011 * n2(p * 3.1 + vec2(time * .5, seed)) + .006 * n2(p * 7.3 - vec2(seed, time * .8));
          for (int i = 0; i < ${RINGS}; i++) { float d = length(p - rings[i].xy), a = rings[i].z, front = d - a * 1.5; h += .028 * sin(front * 24.) * exp(-front * front * 26.) * exp(-a * 1.9); } return h; }
        void main(){ float e = length(vP / vec2(${(WIDE / 2).toFixed(2)}, ${(DEEP / 2).toFixed(2)})) + .42 * (n2(vP * 1.25 + seed) - .5) + .1 * (n2(vP * 4. + seed) - .5), edge = .74 * full - e, body = smoothstep(0., .035, edge); if (body < .01) discard;
          float h = tall(vP); vec2 dh = vec2(tall(vP + vec2(.02, 0.)) - h, tall(vP + vec2(0., .02)) - h) / .02;
          // The rim stands up a little, as water does.
          vec3 N = normalize(vec3(-dh.x, 1., -dh.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N); float f = .06 + .94 * pow(1. - clamp(dot(N, V), 0., 1.), 4.), rim = smoothstep(.09, .0, edge);
          vec3 sky = mix(vec3(.86, .93, .97), vec3(.33, .62, .88), smoothstep(0., .8, R.y)); sky = mix(vec3(.10, .13, .26), sky, day);
          float cloud = smoothstep(.5, .75, n2(R.xz * 2.6 + 3.)) * .5; sky = mix(sky, vec3(1.), cloud * day);
          float glint = pow(clamp(dot(R, normalize(vec3(-.4, .75, .45))), 0., 1.), 240.) * (.35 + day * 1.4);
          vec3 deep = mix(vec3(.16, .27, .30), vec3(.10, .34, .40), smoothstep(0., .5, edge)) * mix(.4, 1., day);
          gl_FragColor = vec4(mix(deep, sky, clamp(f + .22 + 5. * abs(h - .008) * .6, 0., 1.)) + glint + rim * .12 * day, body * clamp(.62 + f * .4 + glint, 0., .97)); }`.replace('smoothstep(.09, .0, edge)', '(1. - smoothstep(0., .09, edge))') }));
    mesh.renderOrder = 1; mesh.name = 'puddle'; mesh.frustumCulled = false; this.root.add(mesh); return { mesh, at: { ...at }, yaw, k, full: 0, wanted: true, next: 0 };
  }
  /** A foot or a drop lands here. Returns true if there was water to land in. */
  touch(x: number, z: number): boolean {
    for (const p of this.puddles.values()) {
      if (p.full < .5) continue; const dx = (x - p.at.x) / p.k, dz = (z - p.at.z) / p.k, s = sin(p.yaw), c = cos(p.yaw), px = c * dx + s * dz, pz = -s * dx + c * dz;
      if (Math.hypot(px / (WIDE * .36), pz / (DEEP * .36)) > 1) continue;
      (p.mesh.material.uniforms['rings']!.value as T.Vector3[])[p.next]!.set(px, -pz, 0); p.next = (p.next + 1) % RINGS; return true;
    } return false;
  }
  /** False once everything has dried. */
  update(dt: number, night: boolean): boolean {
    this.time += dt; this.day += ((night ? 0 : 1) - this.day) * (1 - Math.exp(-3 * dt)); const u = this.prints.material.uniforms; u['time']!.value = this.time; u['day']!.value = this.day; let wet = false;
    for (const [id, p] of this.puddles) {
      p.full = p.wanted ? min(1, p.full + dt * 1.6) : max(0, p.full - dt * .7); const q = p.mesh.material.uniforms; q['time']!.value = this.time; q['day']!.value = this.day; q['full']!.value = 1 - (1 - p.full) ** 2; for (const r of q['rings']!.value as T.Vector3[]) r.z += dt;
      if (!p.wanted && p.full <= 0) this.drop(id, p); else wet = true;
    } return wet;
  }
  private drop(id: number, p: Puddle): void { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); p.mesh.material.dispose(); this.puddles.delete(id); }
  dispose(): void { for (const [id, p] of this.puddles) this.drop(id, p); this.prints.geometry.dispose(); this.prints.material.dispose(); }
}
