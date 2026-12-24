import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { publicAssetUrl } from '../../world/public-assets';

const { sin, max } = Math, SAMPLES = 24;
interface Joint { bone: T.Object3D; mean: T.Quaternion; stretch: number }

/** A see-through runner made from an islander. Their walk is stretched into a proper run. */
export class Ghost {
  readonly root = new T.Group();
  private readonly lean = new T.Group(); private readonly joints: Joint[] = []; private readonly own: Array<{ dispose(): void }> = [];
  private readonly look = { strength: { value: 0 }, time: { value: 0 }, tint: { value: new T.Color() }, day: { value: 1 }, map: { value: null as T.Texture | null } };
  private mixer?: T.AnimationMixer; private action?: T.AnimationAction; private stride = 1; private gone = false; private phase = 0; private bounce = 0; private flex = 0;
  constructor(id: string, private readonly high: number, tint: number) { this.root.name = 'ghost'; this.root.add(this.lean); this.look.tint.value.setHex(tint); this.root.visible = false; void this.load(id); }
  private async load(id: string): Promise<void> {
    try {
      const gltf = await new GLTFLoader().loadAsync(publicAssetUrl(`assets/characters/guests/${id}.glb`)), body = gltf.scene, clip = T.AnimationClip.findByName(gltf.animations, 'Walk');
      const drop = (): void => body.traverse(o => { if (!(o instanceof T.Mesh)) return; o.geometry.dispose(); if (o instanceof T.SkinnedMesh) o.skeleton.dispose(); for (const m of [o.material].flat() as T.MeshStandardMaterial[]) { for (const v of Object.values(m)) if (v instanceof T.Texture) v.dispose(); m.dispose(); } });
      if (this.gone || !clip) { drop(); return; } this.own.push({ dispose: drop }); this.stride = ((gltf.parser.json as { asset: { extras?: { stride?: number } } }).asset.extras?.stride ?? .65);
      body.updateMatrixWorld(true); const box = new T.Box3().setFromObject(body, true), tall = box.max.y - box.min.y; body.scale.multiplyScalar(1 / tall); body.position.y -= box.min.y / tall; this.stride /= tall;
      this.mixer = new T.AnimationMixer(body); this.action = this.mixer.clipAction(clip).play(); this.study(body, clip.duration); this.dress(body); this.lean.add(body);
    } catch (error) { console.warn('ghost runner', error); }
  }
  /** Finds the middle of every joint's swing, so the swing can be made bigger around it. */
  private study(body: T.Object3D, long: number): void {
    const add = (name: string, stretch: number): void => { const bone = body.getObjectByName(name); if (bone) this.joints.push({ bone, mean: new T.Quaternion(0, 0, 0, 0), stretch }); };
    for (const side of ['Left', 'Right']) { add(side + 'UpLeg', 1.75); add(side + 'Leg', 1.9); add(side + 'Foot', 1.3); add(side + 'Arm', 2.1); add(side + 'ForeArm', 1.5); } add('Hips', 1.2); add('Spine2', 1.5); add('Spine', 1.4);
    for (let i = 0; i < SAMPLES; i++) { this.mixer!.setTime(i / SAMPLES * long); for (const { bone, mean: m } of this.joints) { const q = bone.quaternion, s = q.dot(m) < 0 ? -1 : 1; m.set(m.x + q.x * s, m.y + q.y * s, m.z + q.z * s, m.w + q.w * s); } }
    for (const { mean } of this.joints) mean.normalize();
  }
  private dress(body: T.Object3D): void {
    const skins: T.SkinnedMesh[] = []; body.traverse(o => { if (o instanceof T.SkinnedMesh) skins.push(o); });
    const vertexShader = `#include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN, vV; varying vec2 vMap; varying float vUp;
      void main(){ vMap = uv;
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vN = normalize(normalMatrix * objectNormal); vUp = (modelMatrix * vec4(transformed, 1.)).y - modelMatrix[3].y; vec4 e = modelViewMatrix * vec4(transformed, 1.); vV = -e.xyz; gl_Position = projectionMatrix * e; }`;
    const shape = new T.ShaderMaterial({ vertexShader, fragmentShader: 'uniform float strength; void main(){ if (strength < .02) discard; gl_FragColor = vec4(1.); }', uniforms: this.look, colorWrite: false });
    const glow = new T.ShaderMaterial({ vertexShader, uniforms: this.look, transparent: true, depthWrite: false, depthFunc: T.LessEqualDepth, fragmentShader: `uniform float strength, time, day; uniform vec3 tint; uniform sampler2D map; varying vec3 vN, vV; varying vec2 vMap; varying float vUp;
      void main(){ float face = clamp(dot(normalize(vN), normalize(vV)), 0., 1.), rim = pow(1. - face, 2.2), flow = .5 + .5 * sin(vUp * 9. - time * 5.); vec3 own = texture2D(map, vMap).rgb; float light = dot(own, vec3(.3, .6, .1));
        vec3 c = mix(tint * (.55 + .7 * light), own, .22) + rim * mix(tint, vec3(1.), .55) * .85 + flow * .05 * tint; gl_FragColor = vec4(c * mix(.8, 1.05, day), strength * clamp(.34 + .62 * rim + .05 * flow, 0., 1.)); }` });
    for (const s of skins) { const old = s.material as T.MeshStandardMaterial; this.look.map.value = old.map; const inside = new T.SkinnedMesh(s.geometry, shape); inside.bind(s.skeleton, s.bindMatrix); inside.renderOrder = 4; s.material = glow; s.renderOrder = 5; s.castShadow = false; for (const m of [s, inside]) m.frustumCulled = false; s.parent!.add(inside); inside.position.copy(s.position); inside.quaternion.copy(s.quaternion); inside.scale.copy(s.scale); this.own.push(old); }
    this.own.push(shape, glow, { dispose: () => this.look.map.value?.dispose() });
  }
  /** Runs on the spot at speed 0. `strength` 0 is invisible, 1 is as solid as a ghost gets. */
  update(dt: number, at: { x: number; y: number; z: number }, yaw: number, speed: number, strength: number, night: boolean): void {
    const u = this.look, k = this.high; u.time.value += dt; u.day.value = night ? 0 : 1; u.strength.value = strength; this.root.visible = strength > .02 && !!this.action; if (!this.root.visible) return;
    const pace = max(speed / k, 1.5), hard = Math.min(1, pace / 2.6); this.phase = (this.phase + dt * pace / (this.stride * 1.9)) % 1; this.action!.time = this.phase * this.action!.getClip().duration; this.mixer!.update(0);
    this.flex += (hard - this.flex) * Math.min(1, dt * 6); for (const { bone, mean, stretch } of this.joints) bone.quaternion.copy(Ghost.reach(mean, bone.quaternion, 1 + (stretch - 1) * this.flex));
    // Both feet leave the ground twice in every stride.
    this.bounce = .035 * Math.abs(sin(this.phase * Math.PI * 2 + .6)) * this.flex; this.root.position.set(at.x, at.y + this.bounce * k, at.z); this.root.rotation.y = Math.PI - yaw; this.lean.rotation.x = .2 * this.flex * Math.min(1, speed / k); this.root.scale.setScalar(k);
  }
  private static reach(from: T.Quaternion, to: T.Quaternion, much: number): T.Quaternion {
    const way = from.clone().invert().multiply(to); if (way.w < 0) way.set(-way.x, -way.y, -way.z, -way.w); const s = Math.hypot(way.x, way.y, way.z); if (s < 1e-5) return to.clone(); const half = Math.atan2(s, way.w) * much, r = sin(half) / s; way.set(way.x * r, way.y * r, way.z * r, Math.cos(half)); return from.clone().multiply(way);
  }
  dispose(): void { this.gone = true; this.root.removeFromParent(); for (const o of this.own) o.dispose(); }
}
