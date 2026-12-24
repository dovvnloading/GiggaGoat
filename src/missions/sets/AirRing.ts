import * as T from 'three';
import type { Vec3 } from '../../world/types';
import type { Job } from '../Missions';
import { PI, TAU, cos, ink, max, min, sin, smoothstep, type Kit } from '../things/kit';

/** Seconds in the air the job asks for. */
export function airGoal(job: Job): number { for (const s of job.steps) if (s.kind === 'airtime') return s.seconds; return 1.5; }
export type RingLook = 'gold' | 'dial';
const RADIUS = 1.12, HEAD = `
  uniform float uFill, uFlash, uShow, uTime, uGoal; uniform vec3 uCool, uHot; varying vec2 vAt;
  float line(float d, float w) { float p = fwidth(d); return 1. - smoothstep(w, w + p * 1.4, abs(d)); }`;
/** A band round whoever is in the air. It fills as they float, and flashes gold when they have been up long enough. */
export class AirRing {
  readonly root = new T.Group(); private readonly band: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private readonly bezel: T.Mesh; private readonly needle?: T.Mesh; private readonly halo: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly up = new T.Vector3(0, 1, 0); private readonly side = new T.Vector3(); private readonly ahead = new T.Vector3(); private readonly m = new T.Matrix4(); private air = 0; private shown = 0; private flash = 9; private last = 0; private rang = false; private lost = 9;
  constructor(kit: Kit, private readonly goal: number, private readonly look: RingLook) {
    this.root.name = 'air ring'; const dial = look === 'dial', uniforms = { uFill: { value: 0 }, uFlash: { value: 0 }, uShow: { value: 0 }, uTime: { value: 0 }, uGoal: { value: goal }, uCool: { value: ink(dial ? 0x35d0ff : 0xff4f9a) }, uHot: { value: ink(dial ? 0x54ff9a : 0xffc22e) } }, vertexShader = 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
    // Zero is at the far side of the band, and it fills clockwise.
    this.band = new T.Mesh(new T.RingGeometry(RADIUS - .115, RADIUS + .115, 128, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms, vertexShader, defines: dial ? { DIAL: 1 } : {}, fragmentShader: HEAD + `
      void main() {
        float r = length(vAt), a = fract(atan(vAt.x, vAt.y) / 6.2831853 + 1.), t = (r - ${(RADIUS - .115).toFixed(4)}) / .23, edge = smoothstep(0., .04, t) * (1. - smoothstep(.96, 1., t)), on = 1. - smoothstep(uFill - .0015, uFill + .0015, a), hot = clamp(uFlash, 0., 1.);
        float tip = exp(-pow(max(0., uFill - a) * 26., 1.)) * on, bulge = .55 + .45 * sin(clamp((t - .12) / .76, 0., 1.) * 3.14159); vec3 c; float alpha;
        #ifdef DIAL
          float n = uGoal * 10., tick = abs(fract(a * n + .5) - .5) / n * 6.2831853 * r, wide = abs(fract(a * n / 5. + .5) - .5) / n * 5. * 6.2831853 * r;
          float marks = max(line(tick, .0045) * step(.70, t) * step(t, .92), line(wide, .009) * step(.5, t) * step(t, .92)); vec3 face = vec3(.018, .022, .03) * (1. + .6 * t);
          float lane = smoothstep(.12, .16, t) * (1. - smoothstep(.40, .44, t)); c = mix(face, vec3(.05, .06, .075), lane); c = mix(c, mix(uCool, uHot, smoothstep(.72, 1., a)) * (.8 + .9 * tip), lane * on); c = mix(c, vec3(.96, .95, .88), marks); alpha = .94;
        #else
          float lane = smoothstep(.10, .2, t) * (1. - smoothstep(.80, .9, t)), beads = .82 + .18 * smoothstep(.2, .5, abs(fract(a * 48.) - .5)); vec3 track = mix(vec3(.10, .035, .22), vec3(.30, .13, .55), bulge); c = track; alpha = .62;
          vec3 hue = mix(uCool, uHot, smoothstep(.1, 1., a)); vec3 lit = hue * (.62 + .62 * bulge) * beads + tip * vec3(1., .9, .7) + pow(max(0., 1. - abs(t - .34) * 9.), 2.) * .45; c = mix(c, lit, lane * on); alpha = mix(alpha, 1., lane * on);
        #endif
        c = mix(c, mix(vec3(1., .62, .08), vec3(1., .93, .6), .5 + .5 * sin(a * 40. - uTime * 14.)), hot * (.35 + .65 * bulge)); gl_FragColor = vec4(c, alpha * edge * uShow);
        #include <colorspace_fragment>
      }` })); this.band.renderOrder = 3; this.root.add(this.band);
    this.halo = new T.Mesh(new T.RingGeometry(RADIUS - .5, RADIUS + .75, 96, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms, vertexShader, fragmentShader: `uniform float uFlash, uShow; varying vec2 vAt; void main() { float d = abs(length(vAt) - ${RADIUS.toFixed(3)}); gl_FragColor = vec4(vec3(1., .62, .16) * exp(-d * 9.) * (1. - smoothstep(.3, .5, d)) * uFlash * uShow * .9, 1.); }` })); this.halo.renderOrder = 2; this.root.add(this.halo);
    const metal = ink(dial ? 0xd3a24a : 0xf0b83c), dark = ink(0x17181d);
    this.bezel = kit.mesh('air ring bezel ' + look, c => {
      c.place([0, 0, 0], [PI / 2, 0, 0]); for (const [r, thick] of [[RADIUS + .12, dial ? .03 : .02], [RADIUS - .12, dial ? .018 : .014]] as const) c.surface(120, 12, (u, v, p) => { const a = u * TAU, b = v * TAU, q = r + cos(b) * thick * (1 + (dial && r > RADIUS ? .06 * sin(a * 90) : 0)); p.set(cos(a) * q, sin(b) * thick * .9, sin(a) * q); }, () => metal, dial ? 'brass' : 'chrome'); c.place();
      if (dial) for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU, x = sin(a) * (RADIUS + .165), y = cos(a) * (RADIUS + .165); c.place([x, y, 0], [PI / 2, 0, 0]).turned([[0, .022], [.022, .02], [.028, .008], [.028, -.012], [0, -.014]], ink(0xb9bdc8), 'steel', 20).place([x, y, .021], [0, 0, a + i]).block([0, 0, 0], [.036, .006, .004], .001, dark, 'matte', { steps: 1 }).place(); }
      else for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; c.place([sin(a) * (RADIUS + .12), cos(a) * (RADIUS + .12), 0], [0, 0, -a]).ball([0, .01, 0], [.04, .055, .034], ink(0xff4f9a), 'gloss', 20).place(); }
    }, this.root); this.bezel.castShadow = this.bezel.receiveShadow = false;
    if (dial) { this.needle = kit.mesh('air ring needle', c => { c.loft([[0, RADIUS - .16, .02], [0, RADIUS, .026], [0, RADIUS + .1, .02]], [.03, .018, .003], [.008, .009, .003], ink(0xff4a22), 'gloss', { rings: 12, sides: 12 }); }, this.root); this.needle.castShadow = false; }
  }
  /** Seconds in the air, Returns 'gold' the moment the time is reached and 'down' on landing after a good one. */
  update(dt: number, time: number, flying: boolean, enabled: boolean, at: T.Vector3, camera: Vec3, k: number, calm: boolean): 'gold' | 'down' | 'short' | undefined {
    let news: 'gold' | 'down' | 'short' | undefined; const up = flying && enabled;
    if (up) { if (!this.last) { this.air = 0; this.rang = false; } this.air += dt; if (this.air >= this.goal && !this.rang) { this.rang = true; this.flash = 0; news = 'gold'; } } else if (this.last) { news = this.rang ? 'down' : 'short'; this.lost = 0; }
    this.last = up ? 1 : 0; this.flash += dt; this.lost += dt;
    // A hop is not a flight: it only shows once the feet have been off the ground for a moment.
    const want = up && this.air > .16 ? 1 : !up && this.lost < (this.rang ? .5 : .2) && this.air > .16 ? 1 : 0; this.shown += (want - this.shown) * min(1, dt * (want ? 14 : 9)); this.root.visible = this.shown > .01; if (!this.root.visible) return news;
    // It leans to the camera, so the whole band can be read, and never crosses the player's face.
    const { side, ahead, m } = this; ahead.copy(camera).sub(at).normalize(); this.up.set(0, 1, 0).lerp(ahead, .42).normalize(); side.crossVectors(T.Object3D.DEFAULT_UP, ahead).normalize(); ahead.crossVectors(this.up, side); m.makeBasis(side, ahead, this.up); this.root.quaternion.setFromRotationMatrix(m);
    const pop = this.rang ? .10 * Math.exp(-this.flash * 7) * sin(min(1, this.flash * 14) * PI / 2) : 0; this.root.position.copy(at); this.root.scale.setScalar(k * (.55 + .45 * smoothstep(this.shown, 0, 1) + (calm ? 0 : pop)));
    const u = this.band.material.uniforms; u.uFill!.value = min(1, this.air / this.goal); u.uShow!.value = this.shown; u.uTime!.value = calm ? 0 : time; u.uFlash!.value = this.rang ? calm ? .55 : max(.42, Math.exp(-this.flash * 3)) : 0;
    if (this.needle) this.needle.rotation.z = -min(1.04, this.air / this.goal) * TAU + (this.rang && !calm ? .03 * sin(time * 50) : 0); return news;
  }
  dispose(): void { for (const m of [this.band, this.halo]) { m.geometry.dispose(); m.material.dispose(); } }
}
