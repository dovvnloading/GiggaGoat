import * as T from 'three';

/** Soft round pools of light in the air that always face the camera. They add to what is behind them. */
export class Halos {
  readonly points: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  constructor(readonly count: number) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('look', new T.BufferAttribute(new Float32Array(count * 2), 2)); g.setAttribute('tint', new T.BufferAttribute(new Float32Array(count * 3), 3));
    const material = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTall: { value: 900 } },
      vertexShader: 'attribute vec2 look; attribute vec3 tint; varying float vA; varying vec3 vT; uniform float uTall; void main(){ vA = look.y; vT = tint; vec4 e = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * e; vec4 near = projectionMatrix * vec4(e.xyz * (1. - min(.6, look.x * 2.2 / length(e.xyz))), 1.); gl_Position.z = near.z / near.w * gl_Position.w; gl_PointSize = look.y > .004 ? min(420., look.x * uTall * projectionMatrix[1][1] / max(.1, -e.z) * .5) : 0.; }',
      fragmentShader: 'varying float vA; varying vec3 vT; void main(){ float d = length(gl_PointCoord * 2. - 1.); if (d > 1. || vA < .004) discard; float core = 1. - smoothstep(0., .3, d); gl_FragColor = vec4(mix(vT, vec3(1.), core * .5) * (pow(1. - d, 2.6) + core * .35) * vA, 1.);\n#include <colorspace_fragment>\n}' });
    this.points = new T.Points(g, material); this.points.frustumCulled = false; this.points.name = 'set halos'; this.points.renderOrder = 3;
    const tall = material.uniforms['uTall']!, size = new T.Vector2(); this.points.onBeforeRender = renderer => { tall.value = renderer.getDrawingBufferSize(size).y; };
  }
  /** `size` is its width in world units and `light` how bright it is, 0 to 1. */
  set(i: number, x: number, y: number, z: number, size: number, colour: T.Color, light: number): void {
    const { position, look, tint } = this.points.geometry.attributes as Record<string, T.BufferAttribute>;
    position!.setXYZ(i, x, y, z); look!.setXY(i, size, light); tint!.setXYZ(i, colour.r, colour.g, colour.b); position!.needsUpdate = look!.needsUpdate = tint!.needsUpdate = true;
  }
  dispose(): void { this.points.geometry.dispose(); this.points.material.dispose(); this.points.removeFromParent(); }
}
