import * as T from 'three';
import { SparkPool } from '../../core/wonder-effects';
import type { Trail, TrailFrame } from './flock';
import type { Step } from './steps';

const { PI, sin, cos, random, max } = Math;
const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}\nvec2 cell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),o=vec2(h(i+g),h(i+g+31.));float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return vec2(a,b);}';
type Stamp = 'flash' | 'scorch' | 'hoof' | 'boot' | 'wheel';
const KINDS: Stamp[] = ['flash', 'scorch', 'hoof', 'boot', 'wheel'];

/** Marks painted flat on the ground. Each one carries when it was made, so nothing has to be updated while it fades. */
class Stamps {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private cursor = 0;
  constructor(private readonly most: number, glow: boolean) {
    const g = new T.BufferGeometry(), index: number[] = []; for (const [name, size] of [['position', 3], ['spot', 2], ['made', 3]] as const) g.setAttribute(name, new T.BufferAttribute(new Float32Array(most * 4 * size), size)); (g.getAttribute('made') as T.BufferAttribute).array.fill(-99);
    for (let i = 0; i < most; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setIndex(index);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, ...(glow ? { blending: T.AdditiveBlending } : {}), uniforms: { time: { value: 0 }, day: { value: 1 } },
      vertexShader: 'attribute vec2 spot; attribute vec3 made; varying vec2 vS; varying vec3 vM; void main(){ vS = spot; vM = made; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: NOISE + `uniform float time, day; varying vec2 vS; varying vec3 vM;
        float egg(vec2 p, vec2 c, vec2 r){ return length((p - c) / r) - 1.; }
        void main(){ float age = time - vM.x, kind = vM.y, seed = vM.z, d = length(vS); if (age < 0. || age > 4.5) discard;
          if (kind < .5) { float a = max(0., 1. - age / .22) * pow(max(0., 1. - d), 2.); gl_FragColor = vec4(vec3(1., .78, .3) * a * .75, 1.); return; }
          if (kind < 1.5) { float a = smoothstep(1., .15, d + .55 * n(vS * 4. + seed)) * (1. - smoothstep(.6, 2.6, age)) * .72, hot = smoothstep(.5, 0., age); gl_FragColor = vec4(mix(vec3(.02, .015, .02), vec3(1., .35, .03), hot * (1. - smoothstep(.1, .5, d))), a); return; }
          float s = kind < 2.5 ? min(egg(vec2(abs(vS.x), vS.y), vec2(.36, .06), vec2(.31, .86 - .2 * abs(vS.x))), 9.) : kind < 3.5 ? min(egg(vS, vec2(0., .36), vec2(.5, .58)), egg(vS, vec2(0., -.6), vec2(.4, .34))) : max(abs(vS.x) - .8, abs(vS.y) - 1.);
          if (kind > 2.5 && kind < 3.5) s = max(s, .5 - abs(fract(vS.y * 4.5) - .5) * 5.); if (kind > 3.5) s = max(s, .35 - abs(fract(vS.y * 3. + abs(vS.x)) - .5) * 3.);
          float body = (1. - smoothstep(-.06, .06, s)); if (body < .01) discard; vec2 c = cell(vS * 3.4 + seed); float crack = (1. - smoothstep(.02, .13, c.y - c.x)), cool = smoothstep(.1, 1.9, age + .5 * n(vS * 3. + seed) - .25);
          vec3 molten = mix(vec3(1., .5, .04), vec3(1., .95, .55), n(vS * 3. + vec2(age * .9, seed))), metal = mix(vec3(.42, .25, .04), vec3(.95, .68, .2), smoothstep(-.5, .05, s) * .8 + .3 * n(vS * 9.)) * mix(.35, 1., day);
          vec3 col = mix(molten * 1.25, metal, cool); col = mix(col, mix(vec3(1., .45, .05), vec3(.05, .03, .01), smoothstep(1.6, 3., age)), crack * cool); gl_FragColor = vec4(col, body * (1. - smoothstep(3.4, 4.4, age))); }
      `.replace(/\n\s*$/, '\n') })); this.mesh.frustumCulled = false; this.mesh.renderOrder = glow ? 3 : 1;
  }
  add(kind: Stamp, x: number, y: number, z: number, yaw: number, wide: number, long: number, time: number): void {
    const g = this.mesh.geometry, p = g.getAttribute('position') as T.BufferAttribute, s = g.getAttribute('spot') as T.BufferAttribute, m = g.getAttribute('made') as T.BufferAttribute, seed = random() * 50, sn = sin(yaw), cs = cos(yaw), at = this.cursor * 4; this.cursor = (this.cursor + 1) % this.most;
    for (let i = 0; i < 4; i++) { const a = i % 2 ? 1 : -1, b = i > 1 ? 1 : -1; p.setXYZ(at + i, x + (cs * a * wide + sn * b * long), y + .03, z + (sn * a * wide - cs * b * long)); s.setXY(at + i, a, b); m.setXYZ(at + i, time, KINDS.indexOf(kind), seed); } p.needsUpdate = s.needsUpdate = m.needsUpdate = true;
  }
  tick(time: number, night: boolean): void { this.mesh.material.uniforms['time']!.value = time; this.mesh.material.uniforms['day']!.value = night ? 0 : 1; }
  clear(): void { const m = this.mesh.geometry.getAttribute('made') as T.BufferAttribute; m.array.fill(-99); m.needsUpdate = true; }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Forked lightning that runs out along the ground from each foot. Every bolt is drawn fresh. */
export class Lightning implements Trail {
  readonly root = new T.Group(); private static readonly BOLTS = 26; private static readonly LINKS = 9; private cursor = 0;
  private readonly flash = new Stamps(12, true); private readonly scorch = new Stamps(26, false); private readonly bolts: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly spits = new SparkPool('lightning sparks', new T.OctahedronGeometry(.5), new T.MeshBasicMaterial(), 90);
  constructor() {
    const { BOLTS, LINKS } = Lightning, g = new T.BufferGeometry(), n = BOLTS * LINKS * 4, index: number[] = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('info', new T.BufferAttribute(new Float32Array(n * 3).fill(-99), 3)); for (let i = 0; i < BOLTS * LINKS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setIndex(index);
    this.bolts = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { time: { value: 0 }, calm: { value: 0 } },
      vertexShader: 'attribute vec3 info; varying vec3 vI; void main(){ vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float time, calm; varying vec3 vI; void main(){ float age = time - vI.x, a = abs(vI.y); if (age < 0. || age > .34) discard; float live = mix(step(.25, fract(age * 23. + .3)) * (1. - age / .34), sin(3.14159 * age / .34) * .6, calm) * step(vI.z, age / .05 + .2); float core = (1. - smoothstep(.12, .3, a)), glow = pow(1. - a, 2.); vec3 c = mix(vec3(1., .62, .05) * glow, vec3(1., 1., .92), core) * live; gl_FragColor = vec4(c, max(core, glow * .55) * live); }' })); this.bolts.frustumCulled = false; this.bolts.renderOrder = 4;
    this.root.add(this.scorch.mesh, this.flash.mesh, this.bolts, this.spits.mesh);
  }
  private bolt(x: number, y: number, z: number, way: number, long: number, thick: number, time: number, links: number, from = 0): void {
    const { BOLTS, LINKS } = Lightning, g = this.bolts.geometry, p = g.getAttribute('position') as T.BufferAttribute, info = g.getAttribute('info') as T.BufferAttribute, slot = this.cursor; this.cursor = (this.cursor + 1) % BOLTS; let a = way, px = x, pz = z, py = y + .07;
    for (let i = 0; i < LINKS; i++) { const at = (slot * LINKS + i) * 4, live = i < links; a = way + (random() - .5) * 1.7; const l = long / links * (.7 + random() * .6), nx = px + sin(a) * l, nz = pz - cos(a) * l, ny = y + .05 + random() * .1 * (1 - i / links), w = thick * (1 - .75 * i / links), ox = cos(a) * w, oz = sin(a) * w;
      for (const [k, sx, sy, sz, s] of [[0, px, py, pz, -1], [1, px, py, pz, 1], [2, nx, ny, nz, -1], [3, nx, ny, nz, 1]] as const) { p.setXYZ(at + k, sx + ox * s, sy, sz + oz * s); info.setXYZ(at + k, live ? time : -99, s, from + i / links * .8); }
      if (live && from === 0 && (i === 2 || i === 4) && links > 5) this.bolt(nx, y, nz, a + (random() < .5 ? -1 : 1) * (.7 + random() * .5), long * .42, thick * .6, time, 4, i / links); px = nx; pz = nz; py = ny; }
    p.needsUpdate = info.needsUpdate = true;
  }
  step(s: Step, { time, calm }: TrailFrame): void {
    if (s.speed < 5 * s.size && s.count % 2) return; const k = s.size, out = s.yaw + s.side * (1 + random() * 1.1) + PI * .1; this.bolt(s.x, s.y, s.z, out, (.95 + random() * .7) * k, .1 * k, time, 7);
    if (s.speed > 7 * k) this.bolt(s.x, s.y, s.z, s.yaw + PI + (random() - .5), .9 * k, .075 * k, time, 5, .01);
    if (!calm) this.flash.add('flash', s.x, s.y, s.z, 0, .8 * k, .8 * k, time); if (!s.wet) this.scorch.add('scorch', s.x, s.y, s.z, random() * 6, .26 * k, .26 * k, time);
    for (let i = 0; i < 3; i++) { const a = out + (random() - .5) * 2; this.spits.emit({ x: s.x, y: s.y + .06, z: s.z, vx: sin(a) * 2.4, vy: 1.4 + random() * 1.4, vz: -cos(a) * 2.4, life: .4, size: .035 * k, colour: 0xfff0a0, gravity: 9, spin: 9 }); }
  }
  update({ time, dt, calm, night }: TrailFrame): void { this.bolts.material.uniforms['time']!.value = time; this.bolts.material.uniforms['calm']!.value = calm ? 1 : 0; this.flash.tick(time, night); this.scorch.tick(time, night); this.spits.update(dt, time); }
  clear(): void { this.flash.clear(); this.scorch.clear(); this.spits.clear(); const i = this.bolts.geometry.getAttribute('info') as T.BufferAttribute; i.array.fill(-99); i.needsUpdate = true; }
  dispose(): void { this.flash.dispose(); this.scorch.dispose(); this.bolts.geometry.dispose(); this.bolts.material.dispose(); this.spits.mesh.geometry.dispose(); (this.spits.mesh.material as T.Material).dispose(); this.spits.mesh.dispose(); }
}

/** Footprints of liquid gold. They glow, set, and crack. */
export class Golden implements Trail {
  readonly root = new T.Group(); private readonly prints = new Stamps(90, false); private owed = 0;
  private readonly dust = new SparkPool('gold dust', new T.OctahedronGeometry(.5), new T.MeshBasicMaterial(), 220);
  constructor() { this.root.add(this.prints.mesh, this.dust.mesh); }
  step(s: Step, { time }: TrailFrame): void {
    const k = s.size; if (!s.wet) this.prints.add(s.kind, s.x, s.y, s.z, s.yaw + s.side * .06, (s.kind === 'hoof' ? .085 : s.kind === 'boot' ? .06 : .16) * k, (s.kind === 'hoof' ? .1 : s.kind === 'boot' ? .15 : .56) * k, time);
    for (let i = 0; i < 4; i++) { const a = random() * PI * 2; this.dust.emit({ x: s.x, y: s.y + .04, z: s.z, vx: sin(a) * .9, vy: 1.2 + random() * 1.2, vz: cos(a) * .9, life: .5, size: .035 * k, colour: 0xffd24a, gravity: 7, twinkle: 9 }); }
  }
  update({ time, dt, motion, night }: TrailFrame): void {
    this.prints.tick(time, night); const { feet, size, speed } = motion; this.owed += dt * 42 * max(0, speed / size - 5) / 5;
    while (this.owed > 1) { this.owed--; const a = random() * PI * 2, r = random() * .55 * size; this.dust.emit({ x: feet.x + sin(a) * r, y: feet.y + (.15 + random() * 1.1) * size, z: feet.z + cos(a) * r, vx: motion.vx * .12, vy: .1, vz: motion.vz * .12, life: 1.6 + random(), size: (.015 + random() * .03) * size, colour: random() < .7 ? 0xffc93a : 0xfff3b8, gravity: .12, drag: .9, twinkle: 7, spin: 3 }); }
    this.dust.update(dt, time);
  }
  clear(): void { this.prints.clear(); this.dust.clear(); this.owed = 0; }
  dispose(): void { this.prints.dispose(); this.dust.mesh.geometry.dispose(); (this.dust.mesh.material as T.Material).dispose(); this.dust.mesh.dispose(); }
}
