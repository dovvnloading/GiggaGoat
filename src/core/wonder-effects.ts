import * as THREE from 'three';
import { kit, starGeometry } from '../world/winterlight-visuals';
import {
  WONDER_PALETTE as W, bigStarGeometry, collarGeometry, crownGeometry, gingerbreadGeometry, reindeerParts,
  skyLanternGeometry, snowflakeGeometry, gift, type ReindeerParts,
} from './wonder-models';
import { fireworksShow, type AuraId, type FireworkShell } from '../gameplay/winterlight-wonders';
import type { TreatEffect } from './WinterlightWonders';
import type { Vec3 } from '../physics';
import type { SoundId } from '../audio/logic';

export type WonderSoundHook = (sound: SoundId, position: Vec3, intensity: number, combo?: number) => void;

/* ───────────────────────── Pooled particles ───────────────────────── */

export interface SparkOptions {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  life: number;
  /** World size at full bloom. */
  size: number;
  colour: number;
  gravity?: number;
  /** Exponential air drag per second. */
  drag?: number;
  spin?: number;
  /** Twinkle frequency; 0 for a steady spark. */
  twinkle?: number;
  /** Grow by this fraction over the spark's life (snow puffs swell as they fade). */
  grow?: number;
}
interface Spark {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  age: number; life: number; size: number; gravity: number; drag: number; spin: number; twinkle: number; grow: number;
  r: number; g: number; b: number; rx: number; ry: number; seed: number;
}

/** A fixed ring of sparks drawn as one instanced mesh. Old sparks give way to new ones,
 * so no burst can grow the scene or the frame cost. */
export class SparkPool {
  readonly mesh: THREE.InstancedMesh;
  private readonly sparks: Spark[] = [];
  private cursor = 0;
  private readonly pose = new THREE.Object3D();
  private readonly colour = new THREE.Color();
  constructor(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, readonly capacity: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, this.colour.setRGB(1, 1, 1));
    for (let i = 0; i < capacity; i++) {
      this.sparks.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 0, size: 0, gravity: 0, drag: 0, spin: 0, twinkle: 0, grow: 0,
        r: 1, g: 1, b: 1, rx: 0, ry: 0, seed: i * 2.399 });
    }
  }
  emit(o: SparkOptions): void {
    const s = this.sparks[this.cursor]!;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.colour.setHex(o.colour);
    Object.assign(s, { x: o.x, y: o.y, z: o.z, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, age: 0, life: o.life, size: o.size,
      gravity: o.gravity ?? 0, drag: o.drag ?? 0, spin: o.spin ?? 0, twinkle: o.twinkle ?? 0, grow: o.grow ?? 0,
      r: this.colour.r, g: this.colour.g, b: this.colour.b, rx: Math.random() * 6.3, ry: Math.random() * 6.3 });
  }
  update(dt: number, time: number): void {
    let n = 0;
    for (const s of this.sparks) {
      if (s.age >= s.life) continue;
      s.age += dt;
      if (s.age >= s.life) continue;
      s.vy -= s.gravity * dt;
      const k = Math.exp(-s.drag * dt);
      s.vx *= k; s.vy *= k; s.vz *= k;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const u = s.age / s.life;
      let size = s.size * Math.min(1, u / .1) * (1 - u * u * u) * (1 + s.grow * u);
      if (s.twinkle) size *= .55 + .45 * Math.abs(Math.sin(time * s.twinkle + s.seed));
      if (size <= 1e-4) continue;
      this.pose.position.set(s.x, s.y, s.z);
      this.pose.rotation.set(s.rx + s.spin * s.age, s.ry + s.spin * .7 * s.age, s.spin * .4 * s.age);
      this.pose.scale.setScalar(size);
      this.pose.updateMatrix();
      this.mesh.setMatrixAt(n, this.pose.matrix);
      this.mesh.setColorAt(n, this.colour.setRGB(s.r, s.g, s.b));
      n++;
    }
    this.mesh.count = n;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  }
  clear(): void { for (const s of this.sparks) s.age = s.life; this.mesh.count = 0; }
}

/** A little eighth note: the carol bells send these floating up. */
function noteGeometry(): THREE.BufferGeometry {
  const head = new THREE.SphereGeometry(.42, 10, 6).scale(1.25, .9, .55).rotateZ(.45).translate(0, 0, 0);
  const stem = new THREE.BoxGeometry(.11, 1.5, .1).translate(.42, .72, 0);
  const flag = new THREE.BoxGeometry(.5, .14, .1).rotateZ(-.7).translate(.62, 1.28, 0);
  const parts = [head, stem, flag].map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; });
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [], normals: number[] = [];
  for (const p of parts) {
    positions.push(...(p.getAttribute('position').array as Float32Array));
    normals.push(...(p.getAttribute('normal').array as Float32Array));
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.translate(-.3, -.6, 0).scale(.5, .5, .5);
  [head, stem, flag, ...parts].forEach(g => g.dispose());
  return geometry;
}

/* ───────────────────────── A reindeer that can walk, gallop and fly ───────────────────────── */

export class ReindeerRig {
  readonly root = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private stride = 0;
  constructor(parts: ReindeerParts, material: THREE.Material, name: string) {
    this.root.name = name;
    const body = new THREE.Mesh(parts.body, material); body.castShadow = true; this.root.add(body);
    parts.hips.forEach(hip => {
      const pivot = new THREE.Group(); pivot.position.copy(hip);
      const leg = new THREE.Mesh(parts.leg, material); leg.castShadow = true; pivot.add(leg);
      this.root.add(pivot); this.legs.push(pivot);
    });
  }
  /** speed in local metres per second (before island scale). */
  pose(x: number, y: number, z: number, yaw: number, scale: number, speed: number, dt: number, mode: 'walk' | 'graze' | 'fly', time: number, phase = 0): void {
    this.root.position.set(x, y, z); this.root.rotation.order = 'YXZ'; this.root.scale.setScalar(scale);
    this.root.rotation.y = yaw;
    if (mode === 'fly') {
      // A flying gallop: front legs reach forward, back legs kick out behind.
      this.stride += dt * 7.5;
      const s = Math.sin(this.stride + phase);
      this.legs.forEach((leg, i) => { leg.rotation.x = i < 2 ? -.75 + s * .45 : .8 - s * .45; });
      this.root.rotation.x = -.08 + Math.sin(this.stride + phase) * .05;
      this.root.position.y += Math.sin(this.stride + phase) * .12 * scale;
      return;
    }
    this.stride += dt * (2.2 + speed * 2.4);
    const amp = Math.min(.62, speed * .16);
    // A trot: diagonal pairs move together.
    this.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(this.stride + phase + (i === 0 || i === 3 ? 0 : Math.PI)) * amp; });
    this.root.position.y += Math.abs(Math.sin(this.stride + phase)) * Math.min(.09, speed * .025) * scale;
    this.root.rotation.x = mode === 'graze' ? .13 + Math.sin(time * 2.6 + phase) * .035 : -Math.min(.08, speed * .012);
  }
}

/* ───────────────────────── The goat's gifts: treats and auras ───────────────────────── */

export interface PlayerFrame {
  time: number; dt: number;
  /** Torso position. */
  player: Vec3;
  heading: number; size: number; grounded: boolean;
  reducedMotion: boolean;
  /** 0 by day, 1 at night. */
  dark: number;
}
interface Follower { x: number; y: number; z: number; yaw: number; phase: number; seen: boolean; gone: boolean }
interface ShootingStar { from: THREE.Vector3; to: THREE.Vector3; start: number; length: number }

const rand = (seed: number): number => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const HORDE = 24;
const AURORA_POINTS = 26;
const SNOW_GLOBE_FLAKES = 150;

/** Shared particle pools plus everything the goat carries: the parade, the reindeer friend,
 * the crown, the fireworks, the lanterns, the shooting stars and the six auras. */
export class WonderEffects {
  readonly group = new THREE.Group();
  readonly glints: SparkPool;
  readonly stars: SparkPool;
  readonly flakes: SparkPool;
  readonly confetti: SparkPool;
  readonly puffs: SparkPool;
  readonly notes: SparkPool;
  private readonly owned: Array<THREE.BufferGeometry | THREE.Material> = [];
  private readonly horde: THREE.InstancedMesh;
  private readonly followers: Follower[] = [];
  private trail: Array<{ x: number; z: number }> = [];
  private stillSince = 0;
  private readonly companion: ReindeerRig;
  private companionState?: { x: number; z: number; yaw: number; speed: number; seed: number; left: boolean };
  private readonly crowns: THREE.Mesh[];
  private readonly collar: THREE.Mesh;
  private readonly crates: THREE.InstancedMesh;
  private readonly lanterns: THREE.InstancedMesh;
  private readonly starHeads: THREE.InstancedMesh;
  private readonly globeFlakes: THREE.InstancedMesh;
  private readonly dome: THREE.Mesh;
  private readonly halo: THREE.InstancedMesh;
  private readonly ribbons: THREE.Mesh[] = [];
  private readonly ribbonTrail: Array<{ x: number; y: number; z: number }> = [];
  private ribbonClock = 0;
  private readonly shows = new Map<number, { shells: FireworkShell[]; fired: boolean[]; launched: boolean[] }>();
  private readonly shooting = new Map<number, ShootingStar[]>();
  private readonly pose = new THREE.Object3D();
  private last?: Vec3;
  private speed = 0;
  private wasGrounded = true;
  private airborneSince = 0;
  private emitClock = 0;
  private breathAt = 0;
  private giggleAt = 0;
  private trotAt = 0;
  private stride = 0;
  /** Sounds that must land exactly with a visual moment: shells, shooting stars, the parade. */
  onSound?: WonderSoundHook;

  constructor(private readonly scale: number, private readonly ground: (x: number, z: number) => number,
    private readonly paint: THREE.Material, private readonly lit: THREE.Material) {
    this.group.name = 'winterlight-wonder-effects';
    const own = <T extends THREE.BufferGeometry | THREE.Material>(r: T): T => { this.owned.push(r); return r; };
    const basic = own(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const basicDouble = own(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    const snow = own(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
    const pool = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number) => {
      const p = new SparkPool(name, own(geometry), material, capacity); this.group.add(p.mesh); return p;
    };
    this.glints = pool('wonder-glints', new THREE.OctahedronGeometry(.5, 0), basic, 320);
    this.stars = pool('wonder-stars', starGeometry(.5, .16), basic, 260);
    this.flakes = pool('wonder-flakes', snowflakeGeometry(.5), basic, 160);
    this.confetti = pool('wonder-confetti', new THREE.PlaneGeometry(1, .55), basicDouble, 220);
    this.puffs = pool('wonder-puffs', new THREE.IcosahedronGeometry(.5, 0), snow, 160);
    this.notes = pool('wonder-notes', noteGeometry(), basicDouble, 48);

    this.horde = new THREE.InstancedMesh(own(gingerbreadGeometry(1)), paint, HORDE);
    this.horde.name = 'gingerbread-horde'; this.horde.frustumCulled = false; this.horde.count = 0; this.horde.castShadow = true;
    this.horde.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.horde);
    for (let i = 0; i < HORDE; i++) this.followers.push({ x: 0, y: 0, z: 0, yaw: 0, phase: i * 1.37, seen: false, gone: false });

    const deer = reindeerParts(W.berry);
    own(deer.body); own(deer.leg);
    this.companion = new ReindeerRig(deer, paint, 'reindeer-companion');
    this.companion.root.visible = false; this.group.add(this.companion.root);

    this.crowns = [0xf2c14e, 0xe8505b, 0x63c98a, 0x8fc8ff, 0xc9a0ff].map(colour => {
      const mesh = new THREE.Mesh(own(crownGeometry(colour)), paint); mesh.visible = false; this.group.add(mesh); return mesh;
    });
    this.collar = new THREE.Mesh(own(collarGeometry()), paint); this.collar.visible = false; this.group.add(this.collar);

    const crate = kit();
    crate.box(0, .32, 0, .8, .62, .6, W.timber);
    for (const x of [-.36, .36]) crate.box(x, .32, 0, .08, .66, .64, W.timberDark);
    gift(crate, 0, .64, 0, .3, .2, .3, W.scarlet, 0xf2c14e, .3);
    for (let i = 0; i < 6; i++) crate.cylinder(-.25 + (i % 3) * .25, .74 + (i < 3 ? 0 : .05), i < 3 ? -.12 : .12, .05, .05, .32, i % 2 ? W.scarlet : W.navy, 6);
    this.crates = new THREE.InstancedMesh(own(crate.merged('fireworks-crate')), paint, 6);
    this.crates.name = 'fireworks-crates'; this.crates.frustumCulled = false; this.crates.count = 0; this.group.add(this.crates);

    this.lanterns = new THREE.InstancedMesh(own(skyLanternGeometry()), lit, 48);
    this.lanterns.name = 'sky-lanterns'; this.lanterns.frustumCulled = false; this.lanterns.count = 0; this.group.add(this.lanterns);
    this.starHeads = new THREE.InstancedMesh(own(bigStarGeometry(.42)), lit, 12);
    this.starHeads.name = 'shooting-star-heads'; this.starHeads.frustumCulled = false; this.starHeads.count = 0; this.group.add(this.starHeads);

    const ice = own(new THREE.MeshBasicMaterial({ color: 0xeaf8ff }));
    this.globeFlakes = new THREE.InstancedMesh(own(snowflakeGeometry(.11)), ice, SNOW_GLOBE_FLAKES);
    this.globeFlakes.name = 'snow-globe-blizzard'; this.globeFlakes.frustumCulled = false; this.globeFlakes.count = 0; this.group.add(this.globeFlakes);
    const glass = own(new THREE.MeshLambertMaterial({ color: 0xd8f1ff, emissive: 0x335577, transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide }));
    this.dome = new THREE.Mesh(own(new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * .56)), glass);
    this.dome.name = 'snow-globe-dome'; this.dome.visible = false; this.group.add(this.dome);
    this.halo = new THREE.InstancedMesh(own(snowflakeGeometry(.16)), ice, 6);
    this.halo.name = 'snowflake-halo'; this.halo.frustumCulled = false; this.halo.count = 0; this.group.add(this.halo);

    const ribbonMaterial = own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .62, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending }));
    for (let j = 0; j < 2; j++) {
      const geometry = own(new THREE.BufferGeometry());
      const positions = new Float32Array(AURORA_POINTS * 2 * 3), colours = new Float32Array(AURORA_POINTS * 2 * 3), index: number[] = [];
      const c = new THREE.Color(), a = new THREE.Color(j ? 0x7dffc8 : 0x63f0a6), b = new THREE.Color(j ? 0xd38cff : 0x9f7bff), tip = new THREE.Color(0x6fd2ff);
      for (let i = 0; i < AURORA_POINTS; i++) {
        const t = i / (AURORA_POINTS - 1);
        const fade = Math.sin(Math.min(1, t * 4) * Math.PI / 2) * (1 - t);
        c.copy(a).lerp(b, Math.min(1, t * 1.6)).lerp(tip, Math.max(0, t - .6) * 1.5).multiplyScalar(fade);
        c.toArray(colours, i * 6); c.clone().multiplyScalar(.35).toArray(colours, i * 6 + 3);
        if (i) index.push((i - 1) * 2, (i - 1) * 2 + 1, i * 2, i * 2, (i - 1) * 2 + 1, i * 2 + 1);
      }
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      geometry.setIndex(index);
      const mesh = new THREE.Mesh(geometry, ribbonMaterial); mesh.name = 'aurora-ribbon-' + j; mesh.frustumCulled = false; mesh.visible = false;
      this.group.add(mesh); this.ribbons.push(mesh);
    }
  }

  /* Bursts in world space; sizes and speeds are in local metres and scaled here. */
  burst(pool: SparkPool, p: Vec3, count: number, o: { speed: number; up?: number; life: number; size: number; colours: readonly number[];
    gravity?: number; drag?: number; spin?: number; twinkle?: number; spread?: number; grow?: number; ring?: boolean }): void {
    const s = this.scale;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, u = o.ring ? 0 : Math.random() * 2 - 1, r = Math.sqrt(1 - u * u);
      const v = o.speed * (.55 + Math.random() * .45), spread = o.spread ?? 0;
      pool.emit({ x: p.x + (Math.random() - .5) * spread * s, y: p.y + (Math.random() - .5) * spread * s * .5, z: p.z + (Math.random() - .5) * spread * s,
        vx: Math.cos(a) * r * v * s, vy: (u * v + (o.up ?? 0)) * s, vz: Math.sin(a) * r * v * s,
        life: o.life * (.75 + Math.random() * .5), size: o.size * s * (.7 + Math.random() * .6), colour: o.colours[i % o.colours.length]!,
        gravity: (o.gravity ?? 0) * s, drag: o.drag ?? 0, spin: o.spin ?? 0, twinkle: o.twinkle ?? 0, grow: o.grow ?? 0 });
    }
  }
  snowPuff(p: Vec3, count = 8, size = .55): void {
    this.burst(this.puffs, p, count, { speed: 1.6, up: 1.1, life: .9, size, colours: [0xffffff, 0xeef6ff, 0xdfeefb], gravity: 1.2, drag: 2.4, spin: 1.5, grow: .9, spread: .5 });
  }
  sparkle(p: Vec3, colours: readonly number[] = [0xffe08a, 0xffffff, 0xfff1c0], count = 16, speed = 3): void {
    this.burst(this.glints, p, count, { speed, up: 1.2, life: .9, size: .13, colours, gravity: 2.2, drag: 1.2, spin: 6, twinkle: 18 });
  }
  starBurst(p: Vec3, colours: readonly number[] = [0xffd36e, 0xfff2c4, 0xffb347], count = 28, speed = 5.5): void {
    this.burst(this.stars, p, count, { speed, up: 2.2, life: 1.6, size: .3, colours, gravity: 4.5, drag: 1.1, spin: 5 });
  }
  confettiBurst(p: Vec3, count = 46, speed = 6): void {
    this.burst(this.confetti, p, count, { speed, up: 4, life: 2.6, size: .17, colours: [0xe8505b, 0xf2c14e, 0x63c98a, 0x6fb8ff, 0xc9a0ff, 0xffffff],
      gravity: 5.5, drag: 2.2, spin: 9 });
  }
  musicNotes(p: Vec3, colour: number, count = 3): void {
    const s = this.scale;
    for (let i = 0; i < count; i++) {
      this.notes.emit({ x: p.x + (Math.random() - .5) * .5 * s, y: p.y + .2 * s, z: p.z + (Math.random() - .5) * .5 * s,
        vx: (Math.random() - .5) * .8 * s, vy: (1.3 + Math.random() * .7) * s, vz: (Math.random() - .5) * .8 * s,
        life: 1.7, size: .55 * s, colour, drag: .6, spin: .8 });
    }
  }

  /** The goat's position this frame, and everything that follows it around. */
  update(frame: PlayerFrame, effects: readonly TreatEffect[], aura: AuraId | null, enabled: boolean): void {
    const { time, dt, player: p, heading, size } = frame, s = this.scale;
    if (this.last && dt > 0) {
      const moved = Math.hypot(p.x - this.last.x, p.z - this.last.z) / dt;
      this.speed += (Math.min(moved, 30) - this.speed) * Math.min(1, dt * 8);
    }
    this.last = { ...p };
    if (this.speed > .5 * s) this.stillSince = time;
    const fx = Math.sin(heading), fz = -Math.cos(heading), rx = Math.cos(heading), rz = Math.sin(heading);
    const feetY = p.y - .65 * size;
    const anchor = (forward: number, up: number, right = 0): Vec3 => ({
      x: p.x + (fx * forward + rx * right) * size, y: p.y + up * size, z: p.z + (fz * forward + rz * right) * size });
    for (const pool of [this.glints, this.stars, this.flakes, this.confetti, this.puffs, this.notes]) pool.update(dt, time);
    const live = enabled ? effects.filter(e => time >= e.start && time < e.until + 4) : [];
    const has = (id: TreatEffect['treat']) => live.filter(e => e.treat === id);

    this.updateHorde(frame, has('gingerbread-cookie')[0]);
    this.updateCompanion(frame, has('reindeer-whistle')[0]);
    this.updateFireworks(frame, has('fireworks-crate'));
    this.updateLanterns(frame, has('sky-lanterns'));
    this.updateShootingStars(frame, has('wishing-star'));
    this.updateSnowGlobe(frame, has('snow-globe-shaker')[0]);

    // The cracker crown sits between the horns and wobbles as the goat trots.
    const cracker = has('christmas-crackers').find(e => time < e.until);
    const crownIndex = cracker ? Math.abs(cracker.seed) % this.crowns.length : -1;
    this.crowns.forEach((crown, i) => { crown.visible = i === crownIndex; });
    if (cracker) {
      const crown = this.crowns[crownIndex]!, head = anchor(.5, .62);
      crown.position.set(head.x, head.y, head.z); crown.rotation.order = 'YXZ';
      crown.rotation.set(-.18 + Math.sin(time * 9) * Math.min(.08, this.speed * .02), Math.PI - heading, Math.sin(time * 4.5) * .05);
      crown.scale.setScalar(size * 1.05);
    }

    // Auras.
    const wearing = enabled ? aura : null;
    this.collar.visible = wearing === 'jingle-collar';
    if (this.collar.visible) {
      const neck = anchor(.45, .18);
      this.collar.position.set(neck.x, neck.y, neck.z); this.collar.rotation.order = 'YXZ';
      this.collar.rotation.set(.55, Math.PI - heading, Math.sin(time * 11) * Math.min(.1, this.speed * .03));
      this.collar.scale.setScalar(size * 1.05);
      this.stride += frame.grounded && this.speed > .8 * s ? this.speed * dt : 0;
      if (this.stride > 1.2 * size) { this.stride = 0; this.onSound?.('wonder-sleighbells', neck, .15); }
      if (this.speed > .8 * s && Math.random() < dt * 10) {
        const a = Math.random() * Math.PI * 2;
        this.glints.emit({ x: neck.x + Math.cos(a) * .25 * size, y: neck.y - .08 * size, z: neck.z + Math.sin(a) * .25 * size, vy: .5 * s,
          life: .45, size: .09 * s, colour: 0xffe39a, twinkle: 22 });
      }
    }
    this.updateHalo(frame, wearing === 'snowflake-halo');
    this.updateRibbons(frame, wearing === 'aurora-ribbons', anchor(-.3, .3));

    this.emitClock += dt;
    const landing = frame.grounded && !this.wasGrounded && time - this.airborneSince > .35;
    if (!frame.grounded && this.wasGrounded) this.airborneSince = time;
    this.wasGrounded = frame.grounded;
    const feet = (side: number): Vec3 => ({ x: p.x - fx * .2 * size + rx * side * .22 * size, y: feetY + .05 * s, z: p.z - fz * .2 * size + rz * side * .22 * size });
    if (wearing === 'candy-cane-sparks') {
      const rate = this.speed > .8 * s ? 34 : 3;
      while (this.emitClock > 1 / rate) {
        this.emitClock -= 1 / rate;
        const side = Math.random() < .5 ? -1 : 1, at = feet(side), a = Math.random() * Math.PI * 2, red = Math.random() < .5;
        (Math.random() < .35 ? this.stars : this.glints).emit({ x: at.x, y: at.y, z: at.z,
          vx: (Math.cos(a) * 1.4 - fx * this.speed * .15) * s, vy: (1.6 + Math.random() * 1.6) * s, vz: (Math.sin(a) * 1.4 - fz * this.speed * .15) * s,
          life: .75, size: (red ? .15 : .12) * s, colour: red ? 0xe8364a : 0xfff6f6, gravity: 5 * s, drag: 1.5, spin: 9, twinkle: red ? 0 : 20 });
      }
    } else if (wearing === 'starlight-wake') {
      const rate = this.speed > .8 * s ? 22 : 2.5;
      while (this.emitClock > 1 / rate) {
        this.emitClock -= 1 / rate;
        const at = feet(Math.random() * 2 - 1);
        this.stars.emit({ x: at.x, y: at.y + .1 * s, z: at.z, vy: (.25 + Math.random() * .4) * s, vx: (Math.random() - .5) * .3 * s, vz: (Math.random() - .5) * .3 * s,
          life: 1.9, size: (.11 + Math.random() * .08) * s, colour: Math.random() < .7 ? 0xffd36e : 0xfff4d0, drag: .8, spin: 2, twinkle: 9 });
      }
      if (landing) {
        const at = { x: p.x, y: feetY + .12 * s, z: p.z };
        this.burst(this.stars, at, 26, { speed: 4.2, life: 1.1, size: .2, colours: [0xffd36e, 0xfff4d0], drag: 2.6, spin: 4, ring: true, twinkle: 10 });
        this.onSound?.('wonder-sparkle', at, .3, -5);
      }
    } else if (wearing === 'frost-breath') {
      while (this.emitClock > .22) {
        this.emitClock -= .22;
        const a = Math.random() * Math.PI * 2, r = (.7 + Math.random() * .8) * size;
        this.glints.emit({ x: p.x + Math.cos(a) * r, y: p.y + (Math.random() - .3) * size, z: p.z + Math.sin(a) * r, vy: .18 * s,
          vx: -Math.sin(a) * .3 * s, vz: Math.cos(a) * .3 * s, life: 1.6, size: .08 * s, colour: 0xd9f4ff, twinkle: 14, drag: .4 });
      }
      if (time > this.breathAt) { this.breathAt = time + 3.2 + Math.random() * 1.5; this.breath(frame, .35); }
    } else this.emitClock = 0;
  }

  /** A bleat. Frost Breath turns it into a glittering cloud. */
  bleat(frame: PlayerFrame, aura: AuraId | null): void {
    if (aura !== 'frost-breath') return;
    this.breath(frame, 1);
    this.onSound?.('wonder-sparkle', frame.player, .28, 7);
  }
  private breath(frame: PlayerFrame, strength: number): void {
    const { player: p, heading, size } = frame, s = this.scale, fx = Math.sin(heading), fz = -Math.cos(heading);
    const mouth = { x: p.x + fx * .82 * size, y: p.y + .3 * size, z: p.z + fz * .82 * size };
    const count = Math.round(12 * strength) + 2;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - .5) * .7, speed = (2.2 + Math.random() * 1.8) * strength + .5;
      const dx = fx * Math.cos(spread) - fz * Math.sin(spread), dz = fz * Math.cos(spread) + fx * Math.sin(spread);
      this.puffs.emit({ x: mouth.x, y: mouth.y, z: mouth.z, vx: dx * speed * s, vy: (.25 + Math.random() * .4) * s, vz: dz * speed * s,
        life: 1.1 + Math.random() * .4, size: (.22 + Math.random() * .18) * s * (strength < 1 ? .6 : 1), colour: 0xe9f7ff, drag: 2.2, grow: 1.6, spin: 1 });
      if (strength >= 1) this.glints.emit({ x: mouth.x, y: mouth.y, z: mouth.z, vx: dx * speed * 1.1 * s, vy: (Math.random() - .2) * s, vz: dz * speed * 1.1 * s,
        life: 1.2, size: .1 * s, colour: i % 2 ? 0xffffff : 0xaee6ff, drag: 1.8, twinkle: 20 });
    }
  }

  private updateHorde(frame: PlayerFrame, effect: TreatEffect | undefined): void {
    const { time, dt, player: p, heading, size, reducedMotion } = frame, s = this.scale;
    if (!effect) {
      this.horde.count = 0; this.trail = [];
      this.followers.forEach(f => { f.seen = false; f.gone = false; });
      return;
    }
    const feetY = p.y - .65 * size;
    const head = this.trail[0];
    if (!head || Math.hypot(head.x - p.x, head.z - p.z) > .3 * s) {
      this.trail.unshift({ x: p.x, z: p.z });
      if (this.trail.length > 90) this.trail.length = 90;
    }
    // A point `distance` metres back along the goat's path.
    const behind = (distance: number): { x: number; z: number; dx: number; dz: number } => {
      let left = distance, prev = { x: p.x, z: p.z };
      for (const point of this.trail) {
        const step = Math.hypot(point.x - prev.x, point.z - prev.z);
        if (step >= left && step > 1e-4) {
          const t = left / step;
          return { x: prev.x + (point.x - prev.x) * t, z: prev.z + (point.z - prev.z) * t, dx: (prev.x - point.x) / step, dz: (prev.z - point.z) / step };
        }
        left -= step; prev = point;
      }
      return { x: prev.x - Math.sin(heading) * left, z: prev.z + Math.cos(heading) * left, dx: Math.sin(heading), dz: -Math.cos(heading) };
    };
    const gathering = time - this.stillSince > 1.2;
    let n = 0;
    this.followers.forEach((f, i) => {
      const born = effect.start + .3 + i * .07, leave = effect.until - 2 + i * .06;
      if (time < born || f.gone) return;
      if (!f.seen) {
        const a = i / HORDE * Math.PI * 2 + effect.seed, r = (1.2 + (i % 3) * .55) * s;
        f.x = effect.origin.x + Math.cos(a) * r; f.z = effect.origin.z + Math.sin(a) * r; f.yaw = a; f.seen = true;
        f.y = this.ground(f.x, f.z);
        this.burst(this.puffs, { x: f.x, y: f.y + .1 * s, z: f.z }, 4, { speed: 1.4, up: 1.4, life: .6, size: .22, colours: [0xb5652b, 0xd68a47, 0xfff7ee], gravity: 4, drag: 2 });
      }
      if (time >= leave) {
        f.gone = true;
        this.burst(this.puffs, { x: f.x, y: f.y + .35 * s, z: f.z }, 5, { speed: 1.8, up: 1.6, life: .7, size: .22, colours: [0xb5652b, 0xd68a47, 0xfff7ee], gravity: 4, drag: 2 });
        this.sparkle({ x: f.x, y: f.y + .4 * s, z: f.z }, undefined, 5, 2);
        return;
      }
      let tx: number, tz: number, face: number | undefined;
      if (gathering) {
        // Everyone crowds round and bounces when the goat stops.
        const ring = i < 10 ? 0 : i < 19 ? 1 : 2, count = [10, 9, 5][ring]!, k = ring ? i - (ring === 1 ? 10 : 19) : i;
        const a = (k + ring * .5) / count * Math.PI * 2 + heading, r = (1.45 + ring * .75) * s * Math.max(1, size);
        tx = p.x + Math.cos(a) * r; tz = p.z + Math.sin(a) * r; face = Math.atan2(p.x - f.x, p.z - f.z);
      } else {
        const pair = Math.floor(i / 2), b = behind((1.5 + pair * .62) * s * Math.max(1, size * .8));
        const side = (i % 2 ? 1 : -1) * .3 * s;
        tx = b.x + -b.dz * side; tz = b.z + b.dx * side;
      }
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), max = 11 * s * dt;
      const step = d > 18 * s ? d : Math.min(d, Math.max(max * Math.min(1, d / (1.2 * s)), d * Math.min(1, dt * 3)));
      if (d > 1e-4) { f.x += dx / d * step; f.z += dz / d * step; }
      const moving = step / Math.max(dt, 1e-3);
      const want = face ?? (moving > .3 * s ? Math.atan2(dx, dz) : f.yaw);
      f.yaw += Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)) * Math.min(1, dt * 10);
      f.phase += dt * (gathering ? 7 : 4 + moving / s * 2.2);
      f.y = this.ground(f.x, f.z);
      const rise = Math.min(1, (time - born) / .3);
      const hop = reducedMotion ? 0 : gathering ? Math.abs(Math.sin(f.phase + i)) * .28 : Math.abs(Math.sin(f.phase)) * Math.min(.14, moving / s * .03);
      this.pose.position.set(f.x, Math.max(f.y, feetY - 3 * s) + (hop - (1 - rise) * .7) * s, f.z);
      this.pose.rotation.order = 'YXZ';
      this.pose.rotation.set(gathering ? -.1 : Math.min(.22, moving / s * .04), f.yaw, reducedMotion ? 0 : Math.sin(f.phase) * (gathering ? .12 : .22));
      this.pose.scale.setScalar(s * (.92 + (i % 5) * .04));
      this.pose.updateMatrix();
      this.horde.setMatrixAt(n++, this.pose.matrix);
    });
    this.horde.count = n;
    if (n) this.horde.instanceMatrix.needsUpdate = true;
    if (n > 2 && time > this.giggleAt) {
      this.giggleAt = time + 1.6 + Math.random() * 2.6;
      const f = this.followers[Math.floor(Math.random() * HORDE)]!;
      if (f.seen && !f.gone) this.onSound?.('wonder-giggle', { x: f.x, y: f.y + .4 * s, z: f.z }, .5);
    }
  }

  private updateCompanion(frame: PlayerFrame, effect: TreatEffect | undefined): void {
    const { time, dt, player: p, heading, size } = frame, s = this.scale;
    const rig = this.companion;
    if (!effect) { rig.root.visible = false; this.companionState = undefined; return; }
    const fx = Math.sin(heading), fz = -Math.cos(heading), rx = Math.cos(heading), rz = Math.sin(heading);
    if (!this.companionState || this.companionState.seed !== effect.seed) {
      const x = effect.origin.x + rx * 6 * s - fx * 3 * s, z = effect.origin.z + rz * 6 * s - fz * 3 * s;
      this.companionState = { x, z, yaw: heading, speed: 0, seed: effect.seed, left: false };
      this.sparkle({ x, y: this.ground(x, z) + 1 * s, z }, [0xfff1c0, 0xffffff], 24, 3);
      this.onSound?.('wonder-poof', { x, y: this.ground(x, z), z }, .6);
      this.snowPuff({ x, y: this.ground(x, z), z }, 10, .7);
    }
    const c = this.companionState;
    rig.root.visible = true;
    const leaving = time - (effect.until - 3);
    if (leaving > 0) {
      // Up, up and away, with a trail of stars.
      const u = Math.min(1, leaving / 3);
      if (!c.left) { c.left = true; this.onSound?.('wonder-sleighbells', { x: c.x, y: this.ground(c.x, c.z) + 1 * s, z: c.z }, 1); this.onSound?.('wonder-sparkle', { x: c.x, y: this.ground(c.x, c.z) + 1 * s, z: c.z }, .5); }
      const x = c.x + Math.sin(c.yaw) * u * 26 * s, z = c.z + Math.cos(c.yaw) * u * 26 * s;
      const y = this.ground(c.x, c.z) + (u * u * 34 + u * 4) * s;
      rig.pose(x, y, z, c.yaw, s, 6, dt, 'fly', time);
      if (u < 1) this.stars.emit({ x, y: y + .8 * s, z, vy: -.3 * s, life: 1.4, size: .18 * s, colour: Math.random() < .5 ? 0xffd36e : 0xffffff, drag: 1, spin: 4, twinkle: 12 });
      rig.root.visible = u < 1;
      return;
    }
    const tx = p.x + rx * 1.9 * s * Math.max(1, size) - fx * .5 * s, tz = p.z + rz * 1.9 * s * Math.max(1, size) - fz * .5 * s;
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (d > 30 * s) { c.x = tx; c.z = tz; }
    else {
      const want = Math.min(11, d / s * 2.2);
      c.speed += (want - c.speed) * Math.min(1, dt * 4);
      const step = Math.min(d, c.speed * s * dt);
      if (d > 1e-4) { c.x += dx / d * step; c.z += dz / d * step; }
      const yaw = c.speed > .4 ? Math.atan2(dx, dz) : Math.PI - heading;
      c.yaw += Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)) * Math.min(1, dt * (c.speed > .4 ? 6 : 1.5));
    }
    const grazing = c.speed < .3 && time - this.stillSince > 3;
    rig.pose(c.x, this.ground(c.x, c.z), c.z, c.yaw, s, c.speed, dt, grazing ? 'graze' : 'walk', time);
    if (c.speed > 1.5 && time > this.trotAt) { this.trotAt = time + .52; this.onSound?.('wonder-sleighbells', { x: c.x, y: this.ground(c.x, c.z) + 1.1 * s, z: c.z }, .2); }
    if (c.speed > 2 && Math.random() < dt * 9) this.puffs.emit({ x: c.x, y: this.ground(c.x, c.z) + .05 * s, z: c.z, vy: .5 * s, life: .6, size: .2 * s, colour: 0xf4fbff, grow: 1, drag: 2 });
  }

  private updateFireworks(frame: PlayerFrame, effects: readonly TreatEffect[]): void {
    const { time } = frame, s = this.scale;
    let n = 0;
    for (const key of [...this.shows.keys()]) if (!effects.some(e => e.seed === key)) this.shows.delete(key);
    for (const e of effects) {
      let show = this.shows.get(e.seed);
      if (!show) { const shells = fireworksShow(e.seed); show = { shells, fired: shells.map(() => false), launched: shells.map(() => false) }; this.shows.set(e.seed, show); }
      const t = time - e.start;
      const base = { x: e.origin.x, y: this.ground(e.origin.x, e.origin.z), z: e.origin.z };
      if (t < 15 && n < 6) {
        this.pose.position.set(base.x, base.y, base.z); this.pose.rotation.set(0, e.seed % 6, 0); this.pose.scale.setScalar(s * Math.min(1, t * 4)); this.pose.updateMatrix();
        this.crates.setMatrixAt(n++, this.pose.matrix);
      }
      show.shells.forEach((shell, i) => {
        const top = { x: base.x + shell.x * s, y: base.y + shell.height * s, z: base.z + shell.z * s };
        if (t >= shell.launch && !show.launched[i]) { show.launched[i] = true; if (t < shell.burst) this.onSound?.('wonder-rocket', base, .8); }
        if (t >= shell.launch && t < shell.burst) {
          // The rising rocket: a bright head and a sputtering gold tail.
          const u = (t - shell.launch) / (shell.burst - shell.launch), e2 = 1 - (1 - u) * (1 - u);
          const at = { x: base.x + shell.x * s * e2, y: base.y + (.8 + (shell.height - .8) * e2) * s, z: base.z + shell.z * s * e2 };
          this.glints.emit({ x: at.x, y: at.y, z: at.z, vy: -1.5 * s, vx: (Math.random() - .5) * s, vz: (Math.random() - .5) * s, life: .5, size: .16 * s, colour: 0xffd88a, gravity: 3 * s, twinkle: 30 });
          if (u < .2) this.puffs.emit({ x: base.x, y: base.y + .7 * s, z: base.z, vx: (Math.random() - .5) * s, vy: .8 * s, vz: (Math.random() - .5) * s, life: 1.4, size: .3 * s, colour: 0xd8d8e4, drag: 1.5, grow: 2 });
        }
        if (t >= shell.burst && !show.fired[i]) {
          show.fired[i] = true;
          this.shell(shell, top);
          if (t - shell.burst < .5) {
            this.onSound?.('wonder-boom', top, 1);
            if (shell.kind === 'crackle' || shell.kind === 'willow') this.onSound?.('wonder-crackle', top, .75);
          }
        }
      });
    }
    this.crates.count = n;
    if (n) this.crates.instanceMatrix.needsUpdate = true;
  }
  private shell(shell: FireworkShell, at: Vec3): void {
    const [a, b] = shell.colours;
    if (shell.kind === 'peony') {
      this.burst(this.stars, at, 70, { speed: 13, life: 1.9, size: .36, colours: [a, a, b], gravity: 3.2, drag: 1.5, spin: 3, twinkle: 4 });
      this.burst(this.glints, at, 30, { speed: 9, life: 1.3, size: .2, colours: [0xffffff, b], gravity: 2.5, drag: 1.8, twinkle: 25 });
    } else if (shell.kind === 'ring') {
      this.burst(this.stars, at, 56, { speed: 12, life: 1.8, size: .34, colours: [a, b], gravity: 2.4, drag: 1.4, spin: 3, ring: true });
      this.burst(this.glints, at, 24, { speed: 4, life: 1.6, size: .2, colours: [b], gravity: 2, drag: 1.2, twinkle: 18 });
    } else if (shell.kind === 'willow') {
      this.burst(this.glints, at, 90, { speed: 9.5, up: 1.5, life: 3.4, size: .22, colours: [0xffc861, 0xffe7a8, 0xffb347], gravity: 3.6, drag: 1.25, twinkle: 6 });
    } else {
      this.burst(this.stars, at, 34, { speed: 11, life: 1.2, size: .3, colours: [a], gravity: 3, drag: 1.6, spin: 4 });
      this.burst(this.glints, at, 110, { speed: 7, life: 2.1, size: .18, colours: [0xffffff, 0xfff6c8], gravity: 2.8, drag: 1.4, twinkle: 34, spread: 2.5 });
    }
  }

  private updateLanterns(frame: PlayerFrame, effects: readonly TreatEffect[]): void {
    const { time } = frame, s = this.scale;
    let n = 0;
    for (const e of effects) {
      const t = time - e.start, span = e.until - e.start;
      for (let i = 0; i < 12 && n < 48; i++) {
        const delay = i * .32, u = t - delay;
        if (u < 0 || u > span + 2) continue;
        const a = i / 12 * Math.PI * 2 + e.seed, r = (1.3 + rand(e.seed + i) * 1.8) * s;
        const drift = u * (.35 + rand(e.seed * 3 + i) * .4) * s;
        const rise = (u < 2 ? u * u * .45 : 1.8 + (u - 2) * (.75 + rand(e.seed + i * 7) * .35)) * s;
        const x = e.origin.x + Math.cos(a) * (r + drift * .3) + drift + Math.sin(u * .7 + i) * .6 * s;
        const z = e.origin.z + Math.sin(a) * (r + drift * .3) + drift * .4 + Math.cos(u * .6 + i) * .6 * s;
        const fade = Math.max(0, Math.min(1, (span + 2 - u) / 4));
        this.pose.position.set(x, e.origin.y + .4 * s + rise, z);
        this.pose.rotation.set(Math.sin(u * 1.1 + i) * .12, u * .25 + i, Math.cos(u * .9 + i) * .12);
        this.pose.scale.setScalar(s * Math.min(1, u * 2) * fade * (1.1 + (i % 3) * .12));
        this.pose.updateMatrix();
        this.lanterns.setMatrixAt(n++, this.pose.matrix);
        if (Math.random() < frame.dt * 2.2) this.glints.emit({ x, y: e.origin.y + rise, z, vy: -.6 * s, life: .9, size: .07 * s, colour: 0xffc47a, gravity: 1 * s, twinkle: 16 });
      }
    }
    this.lanterns.count = n;
    if (n) this.lanterns.instanceMatrix.needsUpdate = true;
  }

  private updateShootingStars(frame: PlayerFrame, effects: readonly TreatEffect[]): void {
    const { time, player: p } = frame, s = this.scale;
    let n = 0;
    for (const key of [...this.shooting.keys()]) if (!effects.some(e => e.seed === key)) this.shooting.delete(key);
    for (const e of effects) {
      let list = this.shooting.get(e.seed);
      if (!list) { list = []; this.shooting.set(e.seed, list); }
      const t = time - e.start;
      // A new star every couple of seconds, now and then a pair.
      const last = list[list.length - 1];
      if (time < e.until && (!last || time - last.start > 1.6 + rand(e.seed + list.length) * 1.6)) {
        const k = list.length, a = rand(e.seed + k * 3) * Math.PI * 2, height = (34 + rand(e.seed * 5 + k) * 22) * s;
        const from = new THREE.Vector3(p.x + Math.cos(a) * 40 * s, p.y + height, p.z + Math.sin(a) * 40 * s);
        const across = a + Math.PI + (rand(e.seed + k * 11) - .5) * 1.4;
        const to = new THREE.Vector3(from.x + Math.cos(across) * 70 * s, from.y - (14 + rand(k + e.seed) * 10) * s, from.z + Math.sin(across) * 70 * s);
        list.push({ from, to, start: time, length: 1.25 + rand(e.seed + k) * .5 });
        const heard = from.clone().lerp(new THREE.Vector3(p.x, p.y + 10 * s, p.z), .7);
        this.onSound?.('wonder-shooting-star', { x: heard.x, y: heard.y, z: heard.z }, .8);
        if (t > 4 && rand(e.seed * 7 + k) < .3) list.push({ from: from.clone().add(new THREE.Vector3(6 * s, 4 * s, -3 * s)), to: to.clone().add(new THREE.Vector3(6 * s, 3 * s, -3 * s)), start: time + .35, length: 1.3 });
      }
      for (const star of list) {
        const u = (time - star.start) / star.length;
        if (u < 0 || u > 1 || n >= 12) continue;
        const at = star.from.clone().lerp(star.to, u);
        this.pose.position.copy(at); this.pose.rotation.set(0, time * 6, time * 3);
        this.pose.scale.setScalar(s * (1.3 - u * .6) * Math.min(1, u * 8)); this.pose.updateMatrix();
        this.starHeads.setMatrixAt(n++, this.pose.matrix);
        for (let k = 0; k < 3; k++) {
          this.glints.emit({ x: at.x, y: at.y, z: at.z, vx: (Math.random() - .5) * 1.2 * s, vy: (Math.random() - .8) * 1.2 * s, vz: (Math.random() - .5) * 1.2 * s,
            life: .7 + Math.random() * .5, size: (.22 - u * .1) * s, colour: k ? 0xfff3c4 : 0x9fdcff, drag: 1, twinkle: 15 });
        }
      }
      while (list.length && time - list[0]!.start > 3) list.shift();
    }
    this.starHeads.count = n;
    if (n) this.starHeads.instanceMatrix.needsUpdate = true;
  }

  private updateSnowGlobe(frame: PlayerFrame, effect: TreatEffect | undefined): void {
    const { time, player: p, size, reducedMotion } = frame, s = this.scale;
    if (!effect) { this.dome.visible = false; this.globeFlakes.count = 0; return; }
    const t = time - effect.start, left = effect.until - time;
    const grow = Math.min(1, t / 1.4) * Math.max(0, Math.min(1, (left + 1.5) / 1.5));
    if (grow <= 0) { this.dome.visible = false; this.globeFlakes.count = 0; return; }
    const R = 7.5 * s * Math.max(1, size * .8), floor = p.y - .65 * size;
    this.dome.visible = true;
    this.dome.position.set(p.x, floor - R * .2, p.z);
    this.dome.scale.setScalar(R * (.85 + .15 * grow));
    (this.dome.material as THREE.MeshLambertMaterial).opacity = .13 * grow;
    let n = 0;
    for (let i = 0; i < SNOW_GLOBE_FLAKES; i++) {
      // Each flake rides its own spiral: up through the middle, down round the glass.
      const seed = i * 7.31, r0 = .2 + rand(seed) * .78, swirl = (reducedMotion ? .15 : .7) * (1.3 - r0 * .6);
      const a = rand(seed + 1) * Math.PI * 2 + time * swirl;
      const cycle = (time * (.08 + rand(seed + 2) * .07) + rand(seed + 3)) % 1;
      const y = (1 - cycle) * R * .95 * Math.sqrt(Math.max(0, 1 - r0 * r0 * .6)), r = r0 * R * .92;
      this.pose.position.set(p.x + Math.cos(a) * r, floor + y + Math.sin(time * 2 + seed) * .15 * s, p.z + Math.sin(a) * r);
      this.pose.rotation.set(time * (1 + rand(seed + 4) * 2), a, time * .7);
      this.pose.scale.setScalar(s * grow * (.7 + rand(seed + 5) * .8));
      this.pose.updateMatrix();
      this.globeFlakes.setMatrixAt(n++, this.pose.matrix);
    }
    this.globeFlakes.count = n;
    this.globeFlakes.instanceMatrix.needsUpdate = true;
    if (Math.random() < frame.dt * 8) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * R * .8;
      this.glints.emit({ x: p.x + Math.cos(a) * r, y: floor + Math.random() * R * .7, z: p.z + Math.sin(a) * r, life: 1.2, size: .1 * s, colour: 0xffffff, twinkle: 20 });
    }
  }

  private updateHalo(frame: PlayerFrame, on: boolean): void {
    const { time, player: p, size, reducedMotion } = frame;
    if (!on) { this.halo.count = 0; return; }
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + (reducedMotion ? 0 : time * .55);
      const r = .95 * size, bob = Math.sin(time * 1.4 + i * 1.1) * .12 * size;
      this.pose.position.set(p.x + Math.cos(a) * r, p.y + .45 * size + bob, p.z + Math.sin(a) * r);
      this.pose.rotation.set(Math.PI / 2 * .3, -a + Math.PI / 2, time * (i % 2 ? .8 : -.8));
      this.pose.scale.setScalar(size * (.9 + .25 * Math.abs(Math.sin(time * 2.2 + i))));
      this.pose.updateMatrix();
      this.halo.setMatrixAt(i, this.pose.matrix);
      if (Math.random() < frame.dt * 1.5) this.glints.emit({ x: this.pose.position.x, y: this.pose.position.y, z: this.pose.position.z, life: .5, size: .08 * this.scale, colour: 0xffffff, twinkle: 25 });
    }
    this.halo.count = 6; this.halo.instanceMatrix.needsUpdate = true;
  }

  private updateRibbons(frame: PlayerFrame, on: boolean, back: Vec3): void {
    const { time, dt, size, heading } = frame;
    this.ribbons.forEach(r => { r.visible = on; });
    if (!on) { this.ribbonTrail.length = 0; return; }
    this.ribbonClock += dt;
    if (!this.ribbonTrail.length || this.ribbonClock > .035) {
      this.ribbonClock = 0;
      this.ribbonTrail.unshift({ ...back });
      if (this.ribbonTrail.length > AURORA_POINTS) this.ribbonTrail.length = AURORA_POINTS;
    } else this.ribbonTrail[0] = { ...back };
    const fx = Math.sin(heading), fz = -Math.cos(heading), rx = Math.cos(heading), rz = Math.sin(heading);
    this.ribbons.forEach((ribbon, j) => {
      const position = ribbon.geometry.getAttribute('position') as THREE.BufferAttribute;
      const side = j ? 1 : -1;
      for (let i = 0; i < AURORA_POINTS; i++) {
        const t = i / (AURORA_POINTS - 1);
        const at = this.ribbonTrail[Math.min(i, this.ribbonTrail.length - 1)]!;
        // When the goat stands still the ribbons drift up and back in a lazy curl.
        const idle = Math.max(0, 1 - this.speed / (2 * this.scale));
        const wave = Math.sin(time * 2.4 - t * 7 + j * 1.7) * (.12 + t * .35);
        const x = at.x + rx * side * (.16 + t * .5) * size + (-fx * t * 1.6 * idle + rx * wave) * size;
        const z = at.z + rz * side * (.16 + t * .5) * size + (-fz * t * 1.6 * idle + rz * wave) * size;
        const y = at.y + (t * .55 * idle + Math.cos(time * 1.9 - t * 6 + j) * .1 * t) * size;
        const h = (.08 + Math.sin(Math.min(1, t * 3) * Math.PI / 2) * .3 * (1 - t * .5)) * size;
        position.setXYZ(i * 2, x, y + h, z);
        position.setXYZ(i * 2 + 1, x, y - h * .4, z);
      }
      position.needsUpdate = true;
    });
  }

  clear(): void {
    for (const pool of [this.glints, this.stars, this.flakes, this.confetti, this.puffs, this.notes]) pool.clear();
    this.horde.count = 0; this.lanterns.count = 0; this.starHeads.count = 0; this.crates.count = 0; this.globeFlakes.count = 0; this.halo.count = 0;
    this.dome.visible = false; this.collar.visible = false; this.companion.root.visible = false;
    this.crowns.forEach(c => { c.visible = false; }); this.ribbons.forEach(r => { r.visible = false; });
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of [this.horde, this.lanterns, this.starHeads, this.crates, this.globeFlakes, this.halo,
      this.glints.mesh, this.stars.mesh, this.flakes.mesh, this.confetti.mesh, this.puffs.mesh, this.notes.mesh]) mesh.dispose();
    this.owned.forEach(r => r.dispose());
    this.group.clear();
  }
}

/** Whether it is dark enough for the lanterns to really glow (0 by day, 1 at night). */
export function nightAmount(phase: number): number {
  const daylight = Math.sin((phase - .25) * Math.PI * 2);
  return THREE.MathUtils.clamp(1 - (daylight + .12) * 3.2, 0, 1);
}
