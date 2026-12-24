import * as T from 'three';
import type { Vec3 } from '../../world/types';

/** A shaft of lamplight with dust turning in it. It starts at its own origin and runs along −z. */
export class Beam {
  readonly mesh: T.Mesh<T.CylinderGeometry, T.ShaderMaterial>;
  private readonly uniforms = { uPower: { value: 0 }, uTime: { value: 0 }, uTint: { value: new T.Color(0xffc27a) } };
  constructor(long: number, near: number, far: number) {
    const g = new T.CylinderGeometry(far, near, long, 48, 24, true).translate(0, long / 2, 0).rotateX(-Math.PI / 2);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: 'varying vec2 vR; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vR = uv; vP = position; vec4 e = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -e.xyz; gl_Position = projectionMatrix * e; }',
      fragmentShader: `uniform float uPower, uTime; uniform vec3 uTint; varying vec2 vR; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float away = pow(1. - vR.y, 1.5) * smoothstep(0., .02, vR.y), body = smoothstep(.04, .85, abs(dot(normalize(vN), normalize(vV)))), close = smoothstep(1.5, 9., length(vV));
          float dust = .75 + .35 * n(vec2(vP.x * .5 + uTime * .3, vP.z * .22 - uTime * .5)) ; gl_FragColor = vec4(uTint, uPower * away * body * dust * close);
          #include <colorspace_fragment>
        }` }));
    this.mesh.frustumCulled = false; this.mesh.name = 'swinging beam'; this.mesh.renderOrder = 4; this.mesh.visible = false;
  }
  /** Shines from `from` along a compass heading, `dip` radians below level. */
  aim(from: Vec3, yaw: number, dip: number, power: number, time: number): void {
    this.mesh.visible = power > .002; this.mesh.position.set(from.x, from.y, from.z); this.mesh.rotation.set(-dip, -yaw, 0, 'YXZ'); this.uniforms.uPower.value = power; this.uniforms.uTime.value = time;
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
