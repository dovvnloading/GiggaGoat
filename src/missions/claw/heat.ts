import * as T from 'three';

const { min, exp, random } = Math;
const KINDS = { flame: 0, smoke: 1, steam: 2, ember: 3, shimmer: 4 } as const;
export type HeatKind = keyof typeof KINDS;
export interface HeatOptions {
  size: number; life: number;
  /** Flames only: how tall. */
  long?: number;
  /** Size at the end of its life, as a multiple. */
  grow?: number;
  alpha?: number; drag?: number;
  /** Metres a second, every second. Heat climbs. */
  rise?: number;
  /** Which way a flame points when that is not where it is going. */
  way?: readonly [number, number, number];
}
interface Lick { p: T.Vector3; v: T.Vector3; way: T.Vector3 | undefined; kind: number; age: number; life: number; size: number; long: number; grow: number; alpha: number; drag: number; rise: number; seed: number }

const VERTEX = `attribute vec3 at; attribute vec3 way; attribute vec4 look; attribute vec2 state;
varying vec2 vUv; varying vec4 vLook; varying vec2 vState;
void main(){ vUv = vec2(position.x, position.y); vLook = look; vState = state; vec3 p;
  if (look.w < .5 || look.w > 3.5) { vec3 view = cameraPosition - at; vec3 side = normalize(cross(way, view) + vec3(1e-5, 0., 0.)); p = at + side * position.x * look.x + way * position.y * look.y; }
  else { vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); p = at + (r * position.x + u * (position.y * 2. - 1.)) * look.x; }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const FRAGMENT = `uniform float time; varying vec2 vUv; varying vec4 vLook; varying vec2 vState;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){ float kind = vLook.w, seed = vLook.z, age = vState.x, strength = vState.y; vec3 c = vec3(1.); float a = 0., cover = 1.;
  if (kind < .5) {
    float x = vUv.x, y = vUv.y, t = time * 2.1 + seed, slow = n(vec2(x * 1.3 + seed * 3., y * 2. - t * 1.5)), fast = n(vec2(x * 3.4 - seed, y * 4.2 - t * 3.));
    x += ((slow - .5) * 1.1 + (fast - .5) * .4) * y;
    float w = 1.32 * pow(y + .015, .38) * pow(max(0., 1. - y), .8), body = 1. - smoothstep(.2, 1., abs(x) / max(w, .001));
    float eaten = smoothstep(.02, .34, body - age * age * 1.05 - (1. - fast) * .5 * y - .05), core = smoothstep(.4, .95, body) * (1. - .85 * y) * (1. - age);
    c = mix(vec3(.92, .045, .003), vec3(1., .2, .01), smoothstep(.04, .5, body)); c = mix(c, vec3(1., .66, .16), core);
    float blue = 1. - smoothstep(.02, .3, y); c = mix(c, vec3(.015, .085, .95), blue * (1. - .45 * core)); 
    a = eaten * (.92 - .3 * blue) * strength; cover = .8;
  } else if (kind < 2.5) {
    vec2 q = vec2(vUv.x, vUv.y * 2. - 1.); float r = length(q), f = n(q * 1.7 + seed + vec2(0., -time * .35)) * .65 + n(q * 4.1 - seed + vec2(0., -time * .6)) * .35;
    a = smoothstep(0., .5, (1. - r) * 1.25 - (1. - f) * .7 - age * .25) * strength; float lit = .72 + .28 * smoothstep(-.6, .8, q.y + q.x * -.4 + (f - .5));
    c = kind < 1.5 ? mix(vec3(.2, .17, .16), vec3(.42, .39, .38), f) * lit : vec3(.93, .96, 1.) * lit;
  } else if (kind < 3.5) {
    float r = length(vec2(vUv.x, vUv.y * 2. - 1.)), core = 1. - smoothstep(.12, .3, r); c = mix(vec3(1., .09, .005), vec3(1., .55, .12), core) * 1.3; a = (core + .45 * pow(max(0., 1. - r), 2.)) * strength; cover = .2;
  } else {
    float x = vUv.x, y = vUv.y, wave = n(vec2(x * 3. + seed, y * 5. - time * 1.6)); x += (wave - .5) * .9 * y;
    a = smoothstep(.72, 1., sin(x * 7. + seed + wave * 5.)) * (1. - smoothstep(.35, 1., abs(vUv.x))) * smoothstep(0., .25, y) * (1. - smoothstep(.45, 1., y)) * strength; c = vec3(1., .86, .7); cover = .3;
  }
  if (a < .004) discard;
  gl_FragColor = linearToOutputTexel(vec4(c, 1.)); gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover);
}`;

/** Real-looking fire and everything that comes off it, all in one draw: flames, smoke, steam, embers and heat haze. */
export class Heat {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  private readonly live: Lick[] = []; private cursor = 0; private readonly way = new T.Vector3();
  private readonly at: T.InstancedBufferAttribute; private readonly axis: T.InstancedBufferAttribute; private readonly look: T.InstancedBufferAttribute; private readonly state: T.InstancedBufferAttribute;
  constructor(private readonly most = 260) {
    const g = new T.InstancedBufferGeometry(), buffer = (n: number): T.InstancedBufferAttribute => { const a = new T.InstancedBufferAttribute(new Float32Array(most * n), n); a.setUsage(T.DynamicDrawUsage); return a; };
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('at', this.at = buffer(3)); g.setAttribute('way', this.axis = buffer(3)); g.setAttribute('look', this.look = buffer(4)); g.setAttribute('state', this.state = buffer(2)); g.instanceCount = 0;
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: T.DoubleSide,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    this.mesh.name = 'heat'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
  }
  emit(kind: HeatKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, { size, life, long = size * 3, grow = 1, alpha = 1, drag = 0, rise = 0, way }: HeatOptions): void {
    this.live[this.cursor] = { p: new T.Vector3(x, y, z), v: new T.Vector3(vx, vy, vz), way: way && new T.Vector3(...way).normalize(), kind: KINDS[kind], age: 0, life, size, long, grow, alpha, drag, rise, seed: random() * 40 };
    this.cursor = (this.cursor + 1) % this.most;
  }
  update(dt: number, time: number): void {
    let n = 0; const { at, axis, look, state } = this; this.mesh.material.uniforms['time']!.value = time;
    for (const l of this.live) {
      if (!l || l.age >= l.life) continue; l.age += dt; if (l.age >= l.life) continue;
      const t = l.age / l.life, flame = l.kind === 0; l.v.multiplyScalar(exp(-l.drag * dt)); l.v.y += l.rise * dt; l.p.addScaledVector(l.v, dt);
      const way = l.way ?? (l.v.lengthSq() > 1e-4 ? this.way.copy(l.v).normalize() : this.way.set(0, 1, 0)), swell = min(1, l.age / (flame ? .09 : .05)), k = l.size * swell * (1 + (l.grow - 1) * (1 - (1 - t) ** 2));
      l.p.toArray(at.array, n * 3); way.toArray(axis.array, n * 3); look.setXYZW(n, k, l.long * swell * (flame ? 1 - .3 * t : 1), l.seed, l.kind);
      state.setXY(n++, t, l.alpha * (flame ? 1 : l.kind === 3 ? (1 - t) * (.6 + .4 * Math.sin(time * 26 + l.seed)) : min(1, l.age / .08) * (1 - t)));
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const a of [at, axis, look, state]) a.needsUpdate = true;
  }
  clear(): void { this.live.length = this.cursor = 0; this.mesh.visible = false; }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
