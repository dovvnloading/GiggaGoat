import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CREW, type CrewMember, type IslandCrew } from '../core/IslandCrew';
import { publicAssetUrl } from './public-assets';
import { companionSteer, companionWheel, seatCompanionFigure } from './companion-poses';
import { isPerson, PersonMotion } from './people-motion';

// Only these islanders have illustrated portrait art. The named human residents
// speak through their animated character in the scene and a text caption.
const illustratedPortraits = new Set<CrewMember['id']>(['pip', 'vesper', 'marlo', 'lux', 'tavi']);

function release(scene: THREE.Object3D): void {
  const materials = new Set<THREE.Material>(),
    skeletons = new Set<THREE.Skeleton>();
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    }
    if (o instanceof THREE.SkinnedMesh) skeletons.add(o.skeleton);
  });
  for (const m of materials) {
    if (m instanceof THREE.MeshStandardMaterial) for (const map of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) map?.dispose();
    m.dispose();
  }
  for (const skeleton of skeletons) skeleton.dispose();
}

const joints = [
  'chest',
  'head',
  'armL',
  'armR',
  'forearmL',
  'forearmR',
  'thighL',
  'thighR',
  'shinL',
  'shinR',
] as const;
type Rig = Record<(typeof joints)[number], THREE.Object3D>;

class WorkingFigure {
  readonly root = new THREE.Group();
  private scene?: THREE.Object3D;
  private close?: THREE.Object3D;
  private street?: THREE.SkinnedMesh;
  private far?: THREE.SkinnedMesh;
  private motion?: PersonMotion;
  private readonly before = new THREE.Vector3(NaN);
  private rig?: Rig;
  private readonly elbows: { joint: THREE.Object3D; frame: THREE.Quaternion; inverse: THREE.Quaternion }[] = [];
  private readonly finishes: { material: THREE.Material; opacity: number; transparent: boolean; depthWrite: boolean }[] = [];
  private loading = false;
  private disposed = false;
  private retry = 0;

  constructor(
    readonly actor: CrewMember,
    readonly scale: number,
    private readonly prepareModel?: (scene: THREE.Object3D) => Promise<unknown>,
    private readonly companionFrame?: () => THREE.Object3D | undefined,
  ) {
    this.root.name = CREW[actor.id].name;
    this.root.visible = false;
    this.root.scale.setScalar(CREW[actor.id].height * scale);
  }
  private async load(): Promise<void> {
    this.loading = true;
    try {
      const { scene } = await new GLTFLoader().loadAsync(
        publicAssetUrl('assets/islanders/' + this.actor.id + '.glb'),
      );
      const close = scene.getObjectByName('close'),
        street = scene.getObjectByName('street'),
        far = scene.getObjectByName('far');
      const bones = joints.map((j) => scene.getObjectByName(j));
      if (this.disposed || !(close instanceof THREE.SkinnedMesh) || !(street instanceof THREE.SkinnedMesh) || bones.some((b) => !b)) {
        release(scene);
        this.retry = performance.now() + 30000;
        return;
      }
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.receiveShadow = true;
        // Keep faces legible in the deep shadow cast by the shop awnings.
        if (o.material instanceof THREE.MeshStandardMaterial && o.material.map) {
          o.material.emissiveMap = o.material.map;
          o.material.emissive.set(0xffffff);
          o.material.emissiveIntensity = .1;
        }
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
          if (this.finishes.some(finish => finish.material === material)) continue;
          this.finishes.push({ material, opacity: material.opacity, transparent: material.transparent,
            depthWrite: material.depthWrite });
        }
      });
      await this.prepareModel?.(scene);
      if (this.disposed) { release(scene); return; }
      this.rig = Object.fromEntries(joints.map((j, i) => [j, bones[i]])) as Rig;
      for (const joint of [this.rig.forearmL, this.rig.forearmR]) {
        // Each A-pose sleeve has its own hinge across the arm, perpendicular to the upper arm.
        const angle = Math.atan2(joint.position.x, -joint.position.y);
        const frame = new THREE.Quaternion(0, 0, Math.sin(angle / 2), Math.cos(angle / 2));
        this.elbows.push({ joint, frame, inverse: frame.clone().invert() });
      }
      this.scene = scene;
      this.close = close;
      this.street = street;
      if (far instanceof THREE.SkinnedMesh) this.far = far;
      this.motion = PersonMotion.of(this.actor.id, scene);
      this.root.add(scene);
      this.actor.ready = true;
    } catch {
      this.retry = performance.now() + 30000;
    } finally {
      this.loading = false;
    }
  }
  /** How far from the camera, in metres. */
  distance(camera: THREE.Camera): number { return this.root.position.copy(this.actor.position).distanceTo(camera.position) / this.scale; }
  /** `favoured` is one of the few people near enough to be drawn in every detail; `talking` always is. */
  update(time: number, camera: THREE.Camera, reduced: boolean, enabled: boolean, nearBoost = 1, favoured = true, talking = false): void {
    const a = this.actor,
      dist = this.root.position.copy(a.position).distanceTo(camera.position) / this.scale;
    // Load the two real occupants before an unseen departure is allowed, even
    // when the player has not visited their Downtown hangout yet.
    const companion = a.id === 'beth' || a.id === 'skyler';
    if (enabled && (dist < 72 || companion) && !this.scene && !this.loading && performance.now() >= this.retry)
      void this.load();
    const chassis = a.riding && this.companionFrame?.();
    this.root.visible = enabled && a.onDuty && !!this.rig &&
      (a.riding ? !!chassis?.visible : dist < 56);
    if (!this.root.visible || !this.close || !this.street || !this.rig) return;
    const fade = chassis ? Number(chassis.userData.trafficOpacity ?? 1) : 1;
    for (const finish of this.finishes) {
      const { material } = finish, transparent = finish.transparent || fade < .999;
      if (material.transparent !== transparent) {
        material.transparent = transparent;
        material.needsUpdate = true;
      }
      material.opacity = finish.opacity * fade;
      material.depthWrite = fade < .999 ? false : finish.depthWrite;
    }
    if (companion && a.riding && chassis)
      seatCompanionFigure(this.root, a.id as 'beth' | 'skyler', CREW[a.id].height * this.scale, chassis);
    else this.root.rotation.set(0, a.heading, 0);
    const detailed = talking || favoured && !reduced && dist < (this.close.visible ? 12 : 10) * nearBoost;
    this.close.visible = detailed;
    if (this.motion && this.far) { this.move(time, dist, reduced, detailed, talking, chassis || undefined); return; }
    // The cheaper animated silhouette also casts the near character's sun shadow.
    // Layer one is seen by the shadow camera only.
    this.street.layers.set(detailed ? 1 : 0);
    this.street.castShadow = !reduced && dist < 23;
    this.street.visible = !detailed || this.street.castShadow;
    const r = this.rig,
      phase = time * 2.3 + a.id.length,
      leg = Math.sin(a.gait) * a.walk;
    const wave = THREE.MathUtils.clamp((time - a.greetedAt) / 1.6, 0, 1);
    const salute = Math.sin(wave * Math.PI) ** 2,
      work = (1 - a.walk) * (1 - salute);
    const beat = Math.sin(phase * (a.work ? 1.9 : 1)),
      lift = (0.5 + 0.5 * beat) * work;
    r.thighL.rotation.set(-leg * 0.32, 0, 0);
    r.thighR.rotation.set(leg * 0.32, 0, 0);
    r.shinL.rotation.set(Math.max(0, -leg) * 0.4, 0, 0);
    r.shinR.rotation.set(Math.max(0, leg) * 0.4, 0, 0);
    r.armL.rotation.set(leg * 0.22, 0, -0.22);
    r.armR.rotation.set(-leg * 0.22, 0, 0.22);
    r.forearmL.rotation.set(-0.12, 0, 0);
    r.forearmR.rotation.set(-0.12, 0, 0);
    r.chest.rotation.set(0.025 * beat, 0, 0.025 * leg);
    r.head.rotation.set(0.045 * beat, Math.sin(phase * 0.37) * 0.13 * (a.near ? 0.35 : 1), 0);
    switch (a.id) {
      case 'pip': // Knead with alternating hands, then lift the batch clear.
        r.armL.rotation.x -= work * (0.42 + 0.16 * beat);
        r.armR.rotation.x -= work * (0.42 - 0.16 * beat);
        r.forearmL.rotation.x -= 0.52 * lift;
        r.forearmR.rotation.x -= 0.52 * (work - lift);
        break;
      case 'vesper': // Cue the platter with one hand and mark the backbeat with the other.
        r.head.rotation.x += 0.14 * lift;
        r.armL.rotation.x -= 0.62 * work;
        r.forearmL.rotation.x -= 0.37 * work;
        r.forearmR.rotation.x -= 0.5 * lift;
        r.chest.rotation.z += 0.055 * beat * work;
        break;
      case 'marlo': // A hand-over-hand line check beside the runabout.
        r.forearmL.rotation.x -= work * (0.54 + 0.3 * beat);
        r.forearmR.rotation.x -= work * (0.54 - 0.3 * beat);
        r.armR.rotation.x -= 0.38 * lift;
        r.chest.rotation.y += 0.095 * beat * work;
        break;
      case 'lux': // Scan the horizon, shading the eyes with one wing.
        r.armR.rotation.z -= 0.52 * lift;
        r.armR.rotation.x -= 0.87 * lift;
        r.forearmR.rotation.x -= 0.93 * lift;
        r.head.rotation.y += 0.3 * Math.sin(phase * 0.68) * work;
        break;
      case 'tavi': // Signal clearance toward the cable, then bring the arm back in.
        r.armL.rotation.z += (a.work ? 1.48 : 0.73) * lift;
        r.forearmL.rotation.x -= 0.52 * work;
        r.head.rotation.x -= 0.17 * lift;
        break;
    }
    r.armL.rotation.z += 1.35 * salute;
    r.forearmL.rotation.x -= 0.86 * salute;
    r.forearmL.rotation.z += salute * (0.22 + 0.2 * Math.sin(wave * 24));
    for (const { joint, frame, inverse } of this.elbows) {
      joint.quaternion.premultiply(frame).multiply(inverse);
    }
  }
  /** The real people: three levels of detail on one set of joints, moved by their own motion. */
  private move(time: number, dist: number, reduced: boolean, detailed: boolean, talking: boolean, chassis?: THREE.Object3D): void {
    const a = this.actor, street = this.street!, far = this.far!, height = CREW[a.id].height * this.scale;
    // Each level holds on a little past where it took over, so nobody flickers between two.
    street.visible = !detailed && dist < (reduced ? 7 : 24) * (street.visible ? 1.12 : 1); far.layers.set(detailed || street.visible ? 1 : 0); far.castShadow = !reduced && dist < 30; far.visible = far.castShadow || !detailed && !street.visible; street.castShadow = this.close!.castShadow = false;
    if (a.riding && chassis) {
      this.motion!.sit({ time, driving: a.id === 'beth', steer: companionSteer(a.riding.pose.curvature * this.scale), answered: time - a.riding.answeredAt, wheel: companionWheel, reach: chassis.scale.x / height }); this.before.x = NaN; return;
    }
    const { position } = this.root, moved = Number.isNaN(this.before.x) ? 0 : Math.hypot(position.x - this.before.x, position.z - this.before.z) / height; this.before.copy(position);
    this.motion!.update({ time, heading: a.heading, moved: moved < .3 ? moved : 0, walk: a.walk, near: a.near, talking, work: a.work, greetedAt: a.greetedAt,
      toward: { yaw: a.bearing - a.heading, pitch: Math.atan2(CREW[a.id].height * .9 - .85, Math.max(1, a.playerDistance)) } });
  }
  dispose(): void {
    this.disposed = true;
    this.actor.ready = false;
    if (this.scene) release(this.scene);
    this.finishes.length = 0;
    this.root.clear();
  }
}

export class IslandCrewVisual {
  readonly root = new THREE.Group();
  private readonly figures: WorkingFigure[];
  private readonly bubble: HTMLDivElement;
  private readonly portrait: HTMLImageElement;
  private readonly name: HTMLElement;
  private readonly words: HTMLElement;
  private readonly point = new THREE.Vector3();
  private lastGreeting = -Infinity;
  private captionUntil = -Infinity;
  constructor(crew: IslandCrew, host: HTMLElement, private readonly viewport: THREE.Vector2,
    prepareModel?: (scene: THREE.Object3D) => Promise<unknown>,
    companionFrame?: () => THREE.Object3D | undefined) {
    this.figures = crew.members.map((a) => new WorkingFigure(a, crew.scale, prepareModel, companionFrame));
    for (const f of this.figures) this.root.add(f.root);
    this.bubble = document.createElement('div');
    this.bubble.className = 'gg-crew-caption';
    this.bubble.hidden = true;
    this.bubble.style.cssText =
      'position:absolute;top:0;left:0;z-index:4;will-change:transform;width:max-content;max-width:min(270px,55%);box-sizing:border-box;padding:6px 10px 7px 46px;border:2px solid #ddb46d;border-radius:13px;background:#fff3dbee;color:#392518;font:600 13px/1.25 system-ui;box-shadow:0 2px 5px #38250f36;pointer-events:none';
    this.portrait = document.createElement('img');
    this.portrait.alt = '';
    this.portrait.style.cssText =
      'position:absolute;left:5px;top:50%;transform:translateY(-50%);width:35px;height:35px';
    this.name = document.createElement('strong');
    this.name.style.display = 'block';
    this.words = document.createElement('span');
    this.bubble.append(this.name, this.words);
    host.append(this.bubble);
  }
  /** `quiet` keeps their passing remarks off the screen while the player is in the middle of a job. */
  update(time: number, camera: THREE.Camera, reduced: boolean, enabled: boolean, nearBoost = 1, quiet = false, talking?: string): void {
    let speaker: WorkingFigure | undefined;
    // Two people at a time in every detail; a crowd round the record shop would otherwise cost more than the street it stands in.
    const nearest = this.figures.filter(f => isPerson(f.actor.id) && f.root.visible).map(f => ({ f, d: f.distance(camera) })).sort((p, q) => p.d - q.d).slice(0, 2).map(({ f }) => f);
    for (const f of this.figures) {
      f.update(time, camera, reduced, enabled, nearBoost, !isPerson(f.actor.id) || nearest.includes(f), f.actor.id === talking);
      if (f.root.visible && f.actor.near && (!speaker || f.actor.playerDistance < speaker.actor.playerDistance))
        speaker = f;
    }
    if (!speaker || quiet) {
      this.bubble.hidden = true;
      return;
    }
    const { actor: a, scale } = speaker,
      info = CREW[a.id];
    this.point.copy(speaker.root.position);
    this.point.y += (info.height + 0.24) * scale;
    this.point.project(camera);
    if (Math.abs(this.point.x) > 0.86 || Math.abs(this.point.y) > 0.82 || Math.abs(this.point.z) > 1) {
      this.bubble.hidden = true;
      return;
    }
    // Give the player time to read after turning toward a worker.
    if (this.bubble.dataset.speaker !== a.id || a.greetedAt !== this.lastGreeting) {
      this.lastGreeting = a.greetedAt;
      this.captionUntil = time + 5.4;
    }
    if (time > this.captionUntil) {
      this.bubble.hidden = true;
      return;
    }
    if (this.bubble.dataset.speaker !== a.id) {
      this.bubble.dataset.speaker = a.id;
      if (illustratedPortraits.has(a.id)) {
        this.portrait.src = publicAssetUrl('assets/islanders/' + a.id + '.webp');
        this.bubble.prepend(this.portrait);
        this.bubble.style.paddingLeft = '46px';
      } else {
        this.portrait.remove();
        this.portrait.removeAttribute('src');
        this.bubble.style.paddingLeft = '10px';
      }
      this.name.textContent = info.name;
    }
    const line = a.riding ? (a.id === 'beth' ? 'Taking the scenic route. See you back at Noni’s!' :
      'Best seats on the island. Beth, give our friend a wave!') : a.work ? info.working : info.hello;
    if (this.words.textContent !== line) this.words.textContent = line;
    // Keep the speech and portrait on one composited surface as the camera moves.
    const x = Math.round(THREE.MathUtils.clamp((this.point.x + 1) / 2, .26, .74) * this.viewport.x);
    const y = Math.round(THREE.MathUtils.clamp((1 - this.point.y) / 2, .25, .79) * this.viewport.y);
    this.bubble.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-100%)`;
    this.bubble.hidden = false;
  }
  dispose(): void {
    for (const f of this.figures) f.dispose();
    this.root.clear();
    this.bubble.remove();
  }
}
