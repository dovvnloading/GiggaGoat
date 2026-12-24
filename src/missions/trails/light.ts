import * as T from 'three';
import { Clay } from '../Clay';
import { SparkPool } from '../../core/wonder-effects';
import { Flock, type Trail, type TrailFrame } from './flock';
import type { Step } from './steps';

const { PI, sin, cos, max, min, random, hypot } = Math, ink = (hex: number): T.Color => new T.Color(hex), jitter = (by: number): number => (random() - .5) * 2 * by;
const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}';

/** Soap film: clear in the middle, rainbow at the rim, with a window reflected in it. */
function film(): T.ShaderMaterial {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, day: { value: 1 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vV = normalize(-p.xyz); vP = position; gl_Position = projectionMatrix * p; }',
    fragmentShader: NOISE + `uniform float time, day; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec3 N = normalize(vN); float face = max(0., dot(N, vV)), rim = pow(1. - face, 2.2), swirl = n(vP.xy * 3. + vec2(time * .5, vP.z * 3.)) + .5 * n(vP.zy * 7. - time * .4);
        vec3 band = .55 + .45 * cos(6.283 * (swirl * 1.3 + rim * 1.1 + vec3(0., .33, .67)));
        vec2 w = (N.xy - vec2(-.42, .46)) / vec2(.17, .2); float pane = step(max(abs(w.x), abs(w.y)), 1.) * step(.1, abs(w.x)) * step(.1, abs(w.y)), low = (1. - smoothstep(.0, .12, length(N.xy - vec2(.5, -.55))));
        float a = .07 + .62 * rim + .85 * pane + .5 * low; vec3 c = mix(band, vec3(1.), .25 + .75 * max(pane, low)); gl_FragColor = vec4(c * mix(.62, 1., day), min(.95, a)); #include <colorspace_fragment> }`.replace(' #include', '\n#include').replace('fragment> }', 'fragment>\n}') });
}
export class Bubbles implements Trail {
  readonly root = new T.Group(); private readonly material = film();
  private readonly flock = new Flock([new T.SphereGeometry(1, 28, 20)], this.material, 80, this.root);
  private readonly drops = new SparkPool('bubble drops', new T.SphereGeometry(.5, 6, 5), new T.MeshStandardMaterial({ color: 0xeaffff, roughness: .1, transparent: true, opacity: .8 }), 120);
  constructor() { this.root.add(this.drops.mesh); }
  step(s: Step): void { const n = s.speed > 6 * s.size ? 2 : 1; for (let i = 0; i < n; i++) { const big = random(); this.flock.add({ x: s.x + jitter(.12), y: s.y + .1, z: s.z + jitter(.12), vx: jitter(.35), vy: .55 + random() * .6, vz: jitter(.35), life: 1.4 + random() * 1.9, size: (.025 + .15 * big ** 3 + .03 * big) * s.size }); } }
  update({ dt, time, night }: TrailFrame): void {
    this.material.uniforms['time']!.value = time; this.material.uniforms['day']!.value = night ? 0 : 1; this.drops.update(dt, time);
    this.flock.update(dt, (b, d) => { b.vx += sin(time * 1.6 + b.seed) * .5 * d; b.vz += cos(time * 1.3 + b.seed) * .5 * d; b.vy *= 1 - .3 * d;
      if (b.life - b.age < d * 1.5) { b.age = b.life; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; this.drops.emit({ x: b.x + cos(a) * b.size, y: b.y + b.size * jitter(1), z: b.z + sin(a) * b.size, vx: cos(a) * .7, vy: .5 + random() * .4, vz: sin(a) * .7, life: .35, size: .02 + b.size * .12, colour: 0xeaffff, gravity: 5 }); } } },
    (b, at, put) => { const w = .1 * sin(time * 6 + b.seed), k = b.size * min(1, b.age / .3); at.rotation.set(b.seed, time * .4 + b.seed, 0); at.scale.set(k * (1 + w), k * (1 - w), k * (1 + .06 * cos(time * 5 + b.seed))); put(0); });
  }
  clear(): void { this.flock.clear(); this.drops.clear(); }
  dispose(): void { this.flock.dispose(); this.material.dispose(); this.drops.mesh.geometry.dispose(); (this.drops.mesh.material as T.Material).dispose(); this.drops.mesh.dispose(); }
}

/** Real beetles with lamps in their tails. They keep to the player's shoulders and never fly in front of the face. */
export class Fireflies implements Trail {
  readonly root = new T.Group(); private static readonly COUNT = 26;
  private readonly halo: T.Points<T.BufferGeometry, T.ShaderMaterial>; private readonly bugs: T.InstancedMesh; private readonly wings: T.InstancedMesh; private readonly glassy = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35, side: T.DoubleSide, depthWrite: false });
  private readonly at = Array.from({ length: Fireflies.COUNT }, () => new T.Vector3()); private readonly go = Array.from({ length: Fireflies.COUNT }, () => new T.Vector3()); private readonly pose = new T.Object3D(); private placed = false;
  constructor(paint: T.Material) {
    const n = Fireflies.COUNT, c = new Clay(); c.loft([[0, 0, -.5], [0, .03, -.2], [0, 0, .15]], [.12, .24, .2], [.12, .18, .16], ink(0x2b2119), 'gloss', { rings: 8, sides: 10 }).loft([[0, 0, .12], [0, -.02, .4], [0, -.02, .62]], [.2, .22, .08], [.16, .18, .07], ink(0xe9ff6a), 'glow', { rings: 7, sides: 10 }).ball([0, 0, -.55], [.13, .12, .12], ink(0xb5452a), 'gloss', 10);
    this.bugs = new T.InstancedMesh(c.geometry(), paint, n); const wing = new T.CircleGeometry(.36, 10).scale(.5, 1, 1).rotateX(-PI / 2).translate(.26, .18, .1); this.wings = new T.InstancedMesh(wing, this.glassy, n * 2);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('light', new T.BufferAttribute(new Float32Array(n), 1));
    this.halo = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { size: { value: 1 }, power: { value: 1 } },
      vertexShader: 'attribute float light; varying float vL; uniform float size; void main(){ vL = light; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = size * (.5 + .5 * light) * projectionMatrix[1][1] * 420. / -p.z; }',
      fragmentShader: 'varying float vL; uniform float power; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float core = smoothstep(.22, 0., d), glow = pow(1. - d, 2.4); gl_FragColor = vec4(mix(vec3(.62, .95, .12), vec3(1., 1., .72), core) * (glow * .8 + core) * vL * power, 1.); }' }));
    for (const m of [this.halo, this.bugs, this.wings]) { m.frustumCulled = false; this.root.add(m); }
  }
  update({ dt, time, motion, night }: TrailFrame): void {
    const { feet, size, speed, yaw } = motion, p = this.halo.geometry.getAttribute('position') as T.BufferAttribute, l = this.halo.geometry.getAttribute('light') as T.BufferAttribute, wide = (.75 + min(1.6, speed * .12)) * size, back = min(1.4, speed * .13) * size;
    this.at.forEach((q, i) => {
      const a = i * 2.4 + time * (.35 + (i % 5) * .09), r = wide * (.75 + .4 * sin(i * 7.1 + time * .8)), wantX = feet.x + cos(a) * r - sin(yaw) * back, wantZ = feet.z + sin(a) * r + cos(yaw) * back, wantY = feet.y + (.35 + (i % 7) * .19 + .15 * sin(time * 1.3 + i)) * size, v = this.go[i]!;
      if (!this.placed || hypot(q.x - wantX, q.z - wantZ) > 14) { q.set(wantX, wantY, wantZ); v.set(0, 0, 0); }
      // Springy, so a sprint leaves them behind for a moment.
      const pull = 7 + (i % 4) * 3; v.x += ((wantX - q.x) * pull - v.x * 4) * dt; v.y += ((wantY - q.y) * pull - v.y * 4) * dt; v.z += ((wantZ - q.z) * pull - v.z * 4) * dt; q.addScaledVector(v, min(dt, .05));
      const blink = max(.06, sin(time * (1.4 + (i % 6) * .23) + i * 1.9)) ** 1.5; p.setXYZ(i, q.x, q.y, q.z); l.setX(i, blink);
      this.pose.position.copy(q); this.pose.rotation.set(0, Math.atan2(-v.x, -v.z), 0); this.pose.scale.setScalar(.045 * size); this.pose.updateMatrix(); this.bugs.setMatrixAt(i, this.pose.matrix);
      for (const s of [0, 1]) { this.pose.rotation.z = (s ? 1 : -1) * (.5 + .5 * sin(time * 60 + i)); this.pose.scale.set((s ? 1 : -1) * .045 * size, .045 * size, .045 * size); this.pose.updateMatrix(); this.wings.setMatrixAt(i * 2 + s, this.pose.matrix); }
    });
    this.placed = true; p.needsUpdate = l.needsUpdate = true; this.bugs.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
    this.halo.material.uniforms['size']!.value = (night ? .42 : .26) * size; this.halo.material.uniforms['power']!.value = night ? 1.1 : .55;
  }
  clear(): void { this.placed = false; }
  dispose(): void { this.halo.geometry.dispose(); this.halo.material.dispose(); this.bugs.geometry.dispose(); this.bugs.dispose(); this.wings.geometry.dispose(); this.wings.dispose(); this.glassy.dispose(); }
}

/** The path the player has just taken, newest first. */
class Path {
  readonly points: Array<{ x: number; y: number; z: number; age: number; gone: number }> = []; private gone = 0;
  constructor(private readonly gap: number, private readonly most: number, private readonly life: number) {}
  add(x: number, y: number, z: number, dt: number, on: boolean): void {
    for (const p of this.points) p.age += dt; while (this.points.length && (this.points.at(-1)!.age > this.life || this.points.length > this.most)) this.points.pop();
    const last = this.points[1] ?? this.points[0]; if (!on) return; const step = last ? hypot(x - last.x, y - last.y, z - last.z) : Infinity; if (step > 8) { this.points.length = 0; }
    if (step >= this.gap || this.points.length < 2) { this.gone += min(step, 1); this.points.unshift({ x, y, z, age: 0, gone: this.gone }); } else Object.assign(this.points[0]!, { x, y, z, age: 0 });
  }
  clear(): void { this.points.length = 0; }
}
/** A strip of quads with room for `most` points along it and `cols` across. */
function strip(most: number, cols: number, material: T.Material): T.Mesh<T.BufferGeometry> {
  const g = new T.BufferGeometry(), n = most * cols, index: number[] = []; for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['fade', 1]] as const) g.setAttribute(name, new T.BufferAttribute(new Float32Array(n * size), size).setUsage(T.DynamicDrawUsage));
  for (let i = 0; i + 1 < most; i++) for (let j = 0; j + 1 < cols; j++) { const a = i * cols + j; index.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); } g.setIndex(index); g.setDrawRange(0, 0);
  const m = new T.Mesh(g, material); m.frustumCulled = false; return m;
}

/** A blue-white streak that pours off the back and curls, with ice falling out of it. */
export class Comet implements Trail {
  readonly root = new T.Group(); private readonly path = new Path(.16, 60, .9); private heat = 0; private owed = 0;
  private readonly material = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, heat: { value: 0 } },
    vertexShader: 'attribute float fade; varying vec2 vU; varying float vF; void main(){ vU = uv; vF = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: NOISE + `uniform float time, heat; varying vec2 vU; varying float vF; void main(){ float across = abs(vU.y * 2. - 1.), wisp = n(vec2(vU.x * 2.2 + time * 7., vU.y * 7.)) * .6 + n(vec2(vU.x * 6. + time * 12., vU.y * 15.)) * .4;
      float body = smoothstep(1., .1, across + (1. - vF) * wisp * 1.1), core = smoothstep(.42, 0., across) * vF; float a = body * pow(vF, 1.25) * mix(.55 + .6 * wisp, 1., core) * heat; vec3 c = mix(vec3(.08, .32, 1.), vec3(.45, .85, 1.), body * wisp); c = mix(c, vec3(1.), core * .85); gl_FragColor = vec4(c * a, 1.); }` });
  private readonly strips = [0, 1].map(() => strip(62, 3, this.material));
  private readonly ice = new SparkPool('comet ice', new T.OctahedronGeometry(.5), new T.MeshBasicMaterial({ color: 0xffffff }), 150);
  constructor() { this.root.add(...this.strips, this.ice.mesh); }
  update({ dt, time, motion, camera }: TrailFrame): void {
    const { feet, size, speed, yaw, axle } = motion, wide = axle ? axle[0] * size : 0, run = min(1, max(0, (speed / size - 3.2) / 6)); this.heat += (run - this.heat) * min(1, dt * 5); this.material.uniforms['time']!.value = time; this.material.uniforms['heat']!.value = this.heat;
    const back = axle?.[1] ?? .45, x = feet.x - sin(yaw) * back * size, z = feet.z + cos(yaw) * back * size, y = feet.y + (axle ? .3 : .72) * size; this.path.add(x, y, z, dt, this.heat > .02);
    const pts = this.path.points; for (const [k, m] of this.strips.entries()) { const g = m.geometry, p = g.getAttribute('position') as T.BufferAttribute, uv = g.getAttribute('uv') as T.BufferAttribute, f = g.getAttribute('fade') as T.BufferAttribute;
      pts.forEach((q, i) => { const next = pts[min(pts.length - 1, i + 1)]!, prev = pts[max(0, i - 1)]!, t = min(1, q.age / .9), fade = (1 - t) * (1 - i / pts.length) ** .4, curl = t * (axle ? .22 : .5) * size, turn = q.gone * 1.6 + k * PI, off = cos(turn) * curl + (k ? -wide : wide);
        const dx = prev.x - next.x, dz = prev.z - next.z, dl = hypot(dx, dz) || 1, cx = q.x + dz / dl * off, cy = q.y + sin(turn) * curl + t * .1, cz = q.z - dx / dl * off;
        // Turned to face the camera, so it never goes edge-on.
        const vx = camera.x - cx, vy = camera.y - cy, vz = camera.z - cz; let sx = -dz / dl * vy, sy = dz / dl * vx - dx / dl * vz, sz = dx / dl * vy; const sl = hypot(sx, sy, sz) || 1, w = (axle ? .34 : k ? .2 : .42) * size * fade ** .7 * min(1, .35 + i * .16) / sl; sx *= w; sy *= w; sz *= w;
        for (let j = 0; j < 3; j++) { const n = i * 3 + j, s = j - 1; p.setXYZ(n, cx + sx * s, cy + sy * s, cz + sz * s); uv.setXY(n, q.gone, j / 2); f.setX(n, fade); } });
      p.needsUpdate = uv.needsUpdate = f.needsUpdate = true; g.setDrawRange(0, max(0, pts.length - 1) * 12); }
    this.owed += dt * 46 * this.heat; while (this.owed > 1) { this.owed--; const side = random() < .5 ? wide : -wide; this.ice.emit({ x: x + cos(yaw) * side + jitter(.22) * size, y: y + jitter(.25) * size, z: z + sin(yaw) * side + jitter(.22) * size, vx: motion.vx * .25 + jitter(.6), vy: jitter(.5), vz: motion.vz * .25 + jitter(.6), life: .7 + random() * .7, size: (.02 + random() * .045) * size, colour: random() < .5 ? 0xffffff : 0x8fdcff, gravity: 1.8, drag: 1.4, spin: 5, twinkle: 13 }); }
    this.ice.update(dt, time);
  }
  clear(): void { this.path.clear(); this.ice.clear(); this.heat = 0; }
  dispose(): void { this.strips.forEach(m => m.geometry.dispose()); this.material.dispose(); this.ice.mesh.geometry.dispose(); (this.ice.mesh.material as T.Material).dispose(); this.ice.mesh.dispose(); }
}

/** Seven stripes of wet paint, rolled out along the ground behind, with drips over both edges. */
export class Rainbow implements Trail {
  readonly root = new T.Group(); private static readonly COLS = 22; /** Keeps a drip the same real size however wide the paint is. */ private readonly slim = { value: 1 }; private readonly path = new Path(.22, 78, 3.4);
  private readonly material = new T.MeshStandardMaterial({ roughness: .16, transparent: true, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); private readonly mesh: T.Mesh<T.BufferGeometry>;
  constructor() {
    this.material.onBeforeCompile = s => { s.vertexShader = 'attribute float fade; varying float vF; varying vec2 vR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = fade; vR = uv;');
      s.uniforms['slim'] = this.slim; s.fragmentShader = 'uniform float slim; varying float vF; varying vec2 vR;\n' + NOISE + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float edgeOf = step(.5, vR.y) * 7., side = min(vR.y, 1. - vR.y), run = vR.x * 1.7 + edgeOf + 1.5 * n(vec2(vR.x * .9, edgeOf)), cell = h(vec2(floor(run), edgeOf + 3.)), lobe = (fract(run) * 2. - 1. - (cell - .5) * .7) * (1.9 + 1.2 * cell), far = max(0., h(vec2(floor(run), edgeOf)) * 1.45 - .45); float drip = slim * (.012 + .02 * n(vec2(vR.x * 1.3, edgeOf)) + .085 * far * sqrt(max(0., 1. - lobe * lobe)) + .022 * far * exp(-lobe * lobe * .8)), edge = smoothstep(.0, .012, side - .14 + drip), at = clamp((vR.y - .14) / .72, 0., .999) * 7., k = floor(at);
        vec3 a = k < 1. ? vec3(.86,.05,.07) : k < 2. ? vec3(1.,.27,.02) : k < 3. ? vec3(1.,.72,.03) : k < 4. ? vec3(.09,.62,.13) : k < 5. ? vec3(.02,.42,.92) : k < 6. ? vec3(.12,.13,.72) : vec3(.45,.09,.72);
        diffuseColor.rgb = a * (1.05 + .3 * n(vec2(vR.x * 1.4, vR.y * 60.))); diffuseColor.a = edge * vF * .96;`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .22;'); };
    this.mesh = strip(80, Rainbow.COLS, this.material); this.mesh.receiveShadow = true; this.root.add(this.mesh);
  }
  update({ dt, motion }: TrailFrame): void {
    const { feet, size, speed, yaw, axle } = motion, back = (axle?.[1] ?? .25) * size, half = axle ? axle[0] + .34 : .52; this.slim.value = .52 / half; this.path.add(feet.x - sin(yaw) * back, feet.y, feet.z + cos(yaw) * back, dt, speed > .4 * size); // Jumping carries the paint up and over, like a real rainbow.
    const pts = this.path.points, cols = Rainbow.COLS, g = this.mesh.geometry, p = g.getAttribute('position') as T.BufferAttribute, nn = g.getAttribute('normal') as T.BufferAttribute, uv = g.getAttribute('uv') as T.BufferAttribute, f = g.getAttribute('fade') as T.BufferAttribute;
    pts.forEach((q, i) => { const next = pts[min(pts.length - 1, i + 2)]!, prev = pts[max(0, i - 2)]!, dx = prev.x - next.x, dz = prev.z - next.z, l = hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l, w = half * size * min(1, .3 + i * .2), fade = min(1, (3.4 - q.age) / 1.3) * min(1, (pts.length - 1 - i) / 5);
      for (let j = 0; j < cols; j++) { const t = j / (cols - 1), s = t * 2 - 1, n = i * cols + j, ridge = .5 + .5 * cos((t - .14) / .72 * 7 * PI * 2), lift = .035 + .02 * (1 - s * s); p.setXYZ(n, q.x + sx * w * s, q.y + lift * size, q.z + sz * w * s); const tip = .3 * s - .25 * (ridge - .5); nn.setXYZ(n, sx * tip, 1, sz * tip); uv.setXY(n, q.gone, t); f.setX(n, max(0, fade)); } });
    p.needsUpdate = nn.needsUpdate = uv.needsUpdate = f.needsUpdate = true; g.setDrawRange(0, max(0, pts.length - 1) * (cols - 1) * 6);
  }
  clear(): void { this.path.clear(); }
  dispose(): void { this.mesh.geometry.dispose(); this.material.dispose(); }
}
