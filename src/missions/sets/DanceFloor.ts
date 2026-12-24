import * as T from 'three';
import { ink, PI, TAU, clamp, cos, min, sin, smoothstep, type Kit } from '../things/kit';

/** Metres from the middle to the edge of the glass. */
export const FLOOR = 2.4;
const HEAD = `
  uniform float uBeat, uSmooth, uPulse, uHit, uMiss, uOpen, uCalm;
  varying vec3 vPlace;
  float dHash(vec3 p) { p = fract(p * .3183099 + vec3(.71, .113, .419)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 dColour(float n) { return n < .2 ? vec3(1., .015, .26) : n < .4 ? vec3(.26, .02, 1.) : n < .6 ? vec3(.0, .38, 1.) : n < .8 ? vec3(1., .34, .0) : vec3(.0, .82, .22); }
  float dGrain(vec2 p) { return dHash(vec3(floor(p), 3.)); }
  float dSoft(vec2 p) { vec2 f = fract(p); f = f * f * (3. - 2. * f); vec2 i = floor(p); return mix(mix(dGrain(i), dGrain(i + vec2(1., 0.)), f.x), mix(dGrain(i + vec2(0., 1.)), dGrain(i + vec2(1.)), f.x), f.y); }
  /* Which tile, how far to its edge, and where inside it. */
  vec4 dTile(vec2 p, out vec2 inside, out vec2 outward) {
    float r = length(p), wide = .4, ring = floor(r / wide), a = atan(p.y, p.x) / 6.2831853 + .5; vec2 along = p / max(r, 1e-4), across = vec2(-along.y, along.x);
    if (ring < .5) { inside = p; outward = along; return vec4(0., 0., wide - r, r / wide); }
    float n = ring * 6., s = a * n + ring * .5, cell = floor(s), x = (fract(s) - .5) * 6.2831853 * r / n, y = r - (ring + .5) * wide; vec2 h = vec2(3.1415927 * r / n, wide * .5), q = abs(vec2(x, y)) - h + .035;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .035; inside = vec2(x, y); outward = q.x > q.y ? across * sign(x) : along * sign(y); if (min(q.x, q.y) > 0.) outward = normalize(across * sign(x) * q.x + along * sign(y) * q.y);
    return vec4(ring, mod(cell, n), -d, length(vec2(x, y) / h));
  }
  float dLit(vec2 id, float beat) { return smoothstep(.36, .5, dHash(vec3(id * 1.7 + 2.3, beat * .37 + 1.))); }
  vec3 dGlow(vec2 id, float beat) { return dColour(dHash(vec3(id + 11., beat * .73 + 5.))) * mix(.10, 1., dLit(id, beat)); }`;

/** A round disco floor of glass tiles with a lamp under each one. */
export class DanceFloor {
  readonly root = new T.Group();
  /** The colour the floor throws about right now. */
  readonly shine = new T.Color();
  private readonly own = { uBeat: { value: 0 }, uSmooth: { value: 1 }, uPulse: { value: 0 }, uHit: { value: 0 }, uMiss: { value: 0 }, uOpen: { value: 0 }, uCalm: { value: 0 } };
  private readonly glass: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>; private readonly spill: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private readonly bulbs: T.InstancedMesh; private readonly spot = new T.Object3D(); private readonly tint = new T.Color();
  constructor(kit: Kit) {
    const { root, own } = this; root.name = 'dance floor';
    kit.mesh('dance floor rim', c => {
      const steel = ink(0xc9ccd8), dark = ink(0x1b1724);
      c.turned([[FLOOR - .015, .012], [FLOOR - .015, .05], [FLOOR - .015, .05], [FLOOR + .01, .062], [FLOOR + .035, .064], [FLOOR + .035, .064], [FLOOR + .2, .034], [FLOOR + .2, .034], [FLOOR + .235, .026], [FLOOR + .25, 0], [FLOOR + .25, -.4]], (_, __, p) => { const r = Math.hypot(p.x, p.z); return r > FLOOR + .05 && r < FLOOR + .19 ? dark : steel; }, 'steel', 120, 3);
      c.turned([[0, -.02], [FLOOR + .02, -.02], [FLOOR + .1, -.4]], dark, 'matte', 60, 1);
    }, root);
    const material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .16 });
    material.customProgramCacheKey = () => 'dance floor glass';
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, own); s.vertexShader = 'varying vec3 vPlace;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 dIn, dOut, dUnder; vec4 dT = dTile(vPlace.xz, dIn, dOut); float dPx = max(fwidth(vPlace.x), fwidth(vPlace.z)), dGlass = smoothstep(.007, .007 + dPx * 1.5, dT.z), dSlope = dGlass * (1. - smoothstep(.007, .04, dT.z));
          diffuseColor.rgb = mix(vec3(.20, .20, .23), vec3(.022, .02, .034), dGlass);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 dRip = vec2(dSoft(vPlace.xz * 34.) - .5, dSoft(vPlace.xz * 34. + 9.) - .5) * .05 * (1. - smoothstep(.004, .02, dPx)); vec3 dN = normalize(vec3(dOut.x * dSlope * .75 + dRip.x, 1., dOut.y * dSlope * .75 + dRip.y)); normal = normalize(mat3(viewMatrix) * mat3(vWorldTurn) * dN); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.42, .1 + .12 * dSoft(vPlace.xz * 7.), dGlass);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(.9, 0., dGlass);')
        .replace('#include <opaque_fragment>', `{
          vec3 dEye = normalize(vViewPosition); float dFace = clamp(dot(normal, dEye), 0., 1.);
          /* The lamp hangs under the glass, so it slides about as you look from the side. */
          vec3 dLook = transpose(mat3(vWorldTurn)) * (transpose(mat3(viewMatrix)) * dEye); dUnder = dIn + (dT.x < .5 ? dLook.xz : vec2(dot(dLook.xz, vec2(-normalize(vPlace.xz).y, normalize(vPlace.xz).x)), dot(dLook.xz, normalize(vPlace.xz)))) * .09;
          float dLamp = exp(-dot(dUnder, dUnder) * 34.), dFrost = .86 + .28 * dSoft(vPlace.xz * 90.), dHere = length(vPlace.xz);
          vec3 dC = mix(dGlow(dT.xy, uBeat - 1.), dGlow(dT.xy, uBeat), uSmooth);
          float dWave = uHit * (.55 + .45 * smoothstep(0., .5, .5 - abs(dHere / ${FLOOR.toFixed(1)} - (1. - uHit) * 1.7)));
          dC = mix(dC, mix(vec3(1., .30, .0), vec3(1., .46, .02), dWave) * 1.25, min(1., dWave * 1.15));
          dC *= (1. - .88 * uMiss) * (.72 + .5 * uPulse) * (1. - smoothstep(uOpen - .1, uOpen, dHere / ${(FLOOR + .3).toFixed(1)}));
          vec3 dLight = dC * (.42 + 1.25 * dLamp) * dFrost + dC * dSlope * .7 + pow(dLamp, 3.) * dC * .5;
          vec3 dSky = mix(vec3(.62, .55, .44), vec3(.5, .74, 1.), .8) * clamp(dot(irradiance, vec3(.3, .5, .2)), .03, 1.4);
          outgoingLight += dLight * dGlass + dSky * (.03 + .5 * pow(1. - dFace, 4.)) * dGlass + dC * (1. - dGlass) * .10;
        }
        #include <opaque_fragment>`);
      s.vertexShader = 'varying mat3 vWorldTurn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldTurn = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));');
      s.fragmentShader = 'varying mat3 vWorldTurn;\n' + s.fragmentShader;
    };
    this.glass = new T.Mesh(new T.CircleGeometry(FLOOR, 128).rotateX(-PI / 2), material); this.glass.position.y = .042; this.glass.receiveShadow = true; root.add(this.glass);
    this.spill = new T.Mesh(new T.RingGeometry(FLOOR + .1, FLOOR + 2.3, 96, 4).rotateX(-PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4, uniforms: { uTint: { value: this.shine }, uPower: { value: 0 } },
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uTint; uniform float uPower; varying vec2 vAt; void main() { float t = clamp((length(vAt) - ${FLOOR.toFixed(1)}) / 2.3, 0., 1.); gl_FragColor = vec4(uTint * uPower * pow(1. - t, 2.6), 1.); }` }));
    this.spill.position.y = .03; root.add(this.spill);
    this.bulbs = new T.InstancedMesh(new T.SphereGeometry(.028, 16, 10), new T.MeshBasicMaterial(), 40); this.bulbs.frustumCulled = false; root.add(this.bulbs);
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; this.spot.position.set(cos(a) * (FLOOR + .118), .05, sin(a) * (FLOOR + .118)); this.spot.scale.set(1, .8, 1); this.spot.updateMatrix(); this.bulbs.setMatrixAt(i, this.spot.matrix); this.bulbs.setColorAt(i, this.tint.set(0xffffff)); }
  }
  /** `beat` counts beats, with the part of the beat after the point. `open` runs from 0, folded, to 1. */
  update(beat: number, hit: number, miss: number, open: number, calm: boolean, night: boolean): void {
    const { own } = this, slow = calm ? beat / 4 : beat, part = slow % 1; this.root.visible = open > .002;
    own.uBeat.value = Math.floor(slow) % 512; own.uSmooth.value = smoothstep(part, 0, calm ? 1 : .22); own.uPulse.value = calm ? .3 : (1 - part) ** 3; own.uHit.value = calm ? hit * .5 : hit; own.uMiss.value = Math.sqrt(miss); own.uOpen.value = open * 1.25;
    const s = .02 + .98 * smoothstep(open, 0, .45); this.root.children.forEach(o => { if (o !== this.spill) o.scale.set(s, o === this.bulbs ? s : 1, s); });
    this.shine.setHSL(slow * .137 % 1, .85, .5).lerp(this.tint.set(0xffb040), hit); this.spill.material.uniforms.uPower!.value = open * (night ? .5 : .16) * (1 - .85 * miss) * (.7 + .5 * own.uPulse.value + .6 * own.uHit.value);
    for (let i = 0; i < 40; i++) { const lit = calm ? .7 : (i + Math.floor(beat * 2)) % 4 === 0 ? 1.6 : .35, on = clamp(max0(lit + hit) * (1 - .8 * miss), .08, 2.2); this.bulbs.setColorAt(i, this.tint.setRGB(1.0 * on, .78 * on, .38 * on)); }
    this.bulbs.instanceColor!.needsUpdate = true; this.bulbs.count = min(40, Math.round(open * 60));
  }
  dispose(): void { this.glass.geometry.dispose(); this.glass.material.dispose(); this.spill.geometry.dispose(); this.spill.material.dispose(); this.bulbs.geometry.dispose(); (this.bulbs.material as T.Material).dispose(); this.bulbs.dispose(); }
}
const max0 = (v: number): number => Math.max(0, v);
