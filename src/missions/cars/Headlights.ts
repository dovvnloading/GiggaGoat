import * as T from 'three';

/** A lit lamp on a car, in the car's own space: forward is −Z. `under` lights the ground straight below. */
export interface LampSpot { x: number; y: number; z: number; r: number; tint: T.Color; under?: boolean }
const ACROSS = 9, AHEAD = 12, COUNT = ACROSS * AHEAD, REACH = 13, HALOS = 8;

/** Night driving light: one patch of brightness laid over the ground in front of the car, and a glow round each lamp.
 * It is drawn on the land itself, so it bends over kerbs and hills and costs no real lights. */
export class Headlights {
  readonly root = new T.Group();
  private readonly pool: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly halo: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  private readonly at = new T.Vector3();
  private bright = 0;
  constructor(private readonly ground: (x: number, z: number, near: number) => number) {
    this.root.name = 'Headlights';
    const g = new T.BufferGeometry(), index: number[] = [], uv = new Float32Array(COUNT * 2);
    for (let i = 0; i < AHEAD; i++) for (let j = 0; j < ACROSS; j++) { const k = i * ACROSS + j; uv[k * 2] = j / (ACROSS - 1) * 2 - 1; uv[k * 2 + 1] = i / (AHEAD - 1); if (i + 1 < AHEAD && j + 1 < ACROSS) index.push(k, k + 1, k + ACROSS, k + 1, k + ACROSS + 1, k + ACROSS); }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(COUNT * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(index);
    this.pool = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
      uniforms: { tint: { value: new T.Color() }, power: { value: 0 }, under: { value: 0 }, apart: { value: .3 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // Two beams that start apart and run together, brightest a few metres out.
      fragmentShader: `uniform vec3 tint; uniform float power, under, apart; varying vec2 vU;
        float beam(float c){ float w = mix(.2, .62, vU.y), x = (vU.x - c * (1. - vU.y * .55)) / w; return exp(-x * x * 2.2); }
        void main(){ float ahead = smoothstep(0., .16, vU.y) * pow(1. - vU.y, 1.35), side = 1. - smoothstep(.72, 1., abs(vU.x)), a = (beam(apart) + beam(-apart)) * ahead * side;
          vec2 p = vec2(vU.x, vU.y * 2. - 1.); float ring = pow(max(0., 1. - length(p)), 1.3); gl_FragColor = vec4(tint * mix(a, ring, under) * power, 1.); }` }));
    const h = new T.BufferGeometry(); h.setAttribute('position', new T.BufferAttribute(new Float32Array(HALOS * 3), 3).setUsage(T.DynamicDrawUsage)); h.setAttribute('size', new T.BufferAttribute(new Float32Array(HALOS), 1)); h.setDrawRange(0, 0);
    this.halo = new T.Points(h, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { tint: { value: new T.Color() }, power: { value: 0 }, tall: { value: 900 } },
      vertexShader: 'attribute float size; uniform float tall; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = size * tall * projectionMatrix[1][1] / -p.z; }',
      fragmentShader: 'uniform vec3 tint; uniform float power; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(tint * (pow(1. - d, 2.6) + .5 * smoothstep(.3, 0., d)) * power, 1.); }' }));
    this.pool.frustumCulled = this.halo.frustumCulled = false; this.root.add(this.pool, this.halo); this.root.visible = false;
  }
  /** `car` is the drawn car while somebody is driving it. */
  update(car: T.Object3D | undefined, lamps: readonly LampSpot[] | undefined, night: boolean, dt: number): void {
    const wanted = car && lamps?.length && night ? 1 : 0; this.bright += (wanted - this.bright) * Math.min(1, dt * (wanted ? 9 : 20)); this.root.visible = this.bright > .02 && !!car && !!lamps?.length;
    if (!this.root.visible || !car || !lamps) return;
    car.updateWorldMatrix(true, false); const front = lamps.filter(l => l.under || l.z < -1), first = front[0]!, under = !!first.under, k = car.scale.x, h = -car.rotation.y, sn = Math.sin(h), cs = Math.cos(h), near = car.position.y;
    const p = this.pool.geometry.getAttribute('position') as T.BufferAttribute, wide = (under ? 2.7 : 4.4) * k, from = (under ? 2.7 : first.z - .1) * k, reach = under ? 5.4 * k : REACH * k;
    for (let i = 0; i < AHEAD; i++) for (let j = 0; j < ACROSS; j++) { const v = i / (AHEAD - 1), side = (j / (ACROSS - 1) * 2 - 1) * wide * (under ? 1 : .32 + .68 * v), ahead = -from + reach * v, x = car.position.x + sn * ahead + cs * side, z = car.position.z - cs * ahead + sn * side; p.setXYZ(i * ACROSS + j, x, this.ground(x, z, near) + .06, z); }
    p.needsUpdate = true; const u = this.pool.material.uniforms; (u['tint']!.value as T.Color).copy(first.tint); u['power']!.value = this.bright * (under ? .55 : .62); u['under']!.value = under ? 1 : 0; u['apart']!.value = .34;
    const q = this.halo.geometry.getAttribute('position') as T.BufferAttribute, s = this.halo.geometry.getAttribute('size') as T.BufferAttribute; let n = 0;
    if (!under) for (const l of lamps) { if (n >= HALOS) break; this.at.set(l.x, l.y, l.z - l.r).applyMatrix4(car.matrixWorld); q.setXYZ(n, this.at.x, this.at.y, this.at.z); s.setX(n++, l.r * 3.4 * k); }
    q.needsUpdate = s.needsUpdate = true; this.halo.geometry.setDrawRange(0, n); (this.halo.material.uniforms['tint']!.value as T.Color).copy(first.tint); this.halo.material.uniforms['power']!.value = this.bright * .8;
  }
  dispose(): void { this.pool.geometry.dispose(); this.pool.material.dispose(); this.halo.geometry.dispose(); this.halo.material.dispose(); }
}
