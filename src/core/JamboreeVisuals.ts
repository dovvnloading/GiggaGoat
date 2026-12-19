import * as THREE from 'three';
import { MERRY_BULBS, PALETTE, candyCane, gift, kit, lantern, lightString, paintedMaterial, signBoard, signLabel, snowBall,
  snowDrift, starGeometry, type Kit } from '../world/winterlight-visuals';
import { bigStarGeometry, gingerbreadGeometry } from './wonder-models';
import { SparkPool, nightAmount, noteGeometry, type WonderSoundHook } from './wonder-effects';
import { CRITTER_CANE_HEIGHT, CRITTER_CANE_TIP, STOCKING_HOOK, SWEET_WRAPS, cookieGeometry, crackerHalfGeometry, critterCaneGeometry,
  doodleDotGeometry, doodleLineGeometry, drum, findCaneGeometry, heartGeometry, horn, jumpArmGeometry, miniTree, partyHatGeometry,
  peppermint, sled, snowFort, stockingGeometry, stockingPostGeometry, stripedCane, sweetGeometry } from './jamboree-models';
import { critterModel, type CritterModel } from './critter-models';
import { CRITTERS, type Critter, type JamboreeGameId } from '../gameplay/jamboree';
import { BOWL, DOODLES, GAME_REST, JUMP, PEEK_BOXES, doodlePath, type CookieBowl, type GreatCracker, type JingleJump,
  type PeekabooPresents, type SkyDoodle } from '../gameplay/jamboree-games';
import { SHOWER, congaSpot, type JamboreeCue, type WinterlightJamboree } from './WinterlightJamboree';
import { terrainFaceHeight } from '../world/terrain';
import type { CaneSite, CookieSceneKind, CookieSceneSite, JamboreeGameSite } from '../world/jamboree-layout';
import type { IslandData, Vec3 } from '../world/types';

export interface JamboreeFrame {
  /** The game clock every Jamboree rule runs on. */
  time: number;
  /** Day phase from the island weather (0.25 sunrise, 0.75 sunset). */
  phase: number;
  view: Vec3;
  player: Vec3;
  heading: number;
  size: number;
  /** The festival is running here and now (not in a party match). */
  active: boolean;
  /** Little friends may follow the goat. */
  companions: boolean;
  reducedMotion: boolean;
}
export interface JamboreeVisuals {
  group: THREE.Group;
  update(frame: JamboreeFrame): void;
  /** Fit the crowd to the frame's scenery allowance (1 = full reach, .5 = the tightest step). */
  updateCulling(view: Vec3, detailScale?: number): void;
  cue(cue: JamboreeCue): void;
  dispose(): void;
}

const TAU = Math.PI * 2;
const COOKIES: Readonly<Record<CookieSceneKind, number>> = { ring: 8, choir: 5, snowfight: 6, sledders: 3, band: 4, waver: 1 };
const FIREWORKS: ReadonlyArray<readonly number[]> = [[0xff5a64, 0xffd166, 0xffffff], [0x63dd8f, 0xdfffe9, 0xffd166],
  [0x74c0ff, 0xffffff, 0xc9a0ff], [0xff9f45, 0xffe6b8, 0xff5a64], [0xc9a0ff, 0xff86c5, 0xffffff]];
const PARTY = [0xe8505b, 0xf2c14e, 0x63c98a, 0x6fb8ff, 0xc9a0ff, 0xffffff] as const;
const JELLY = [0x4fc94a, 0xffe14d, 0xff5a64, 0xff9f45, 0x74c0ff, 0xc9a0ff] as const;
const GIFT_WRAPS: ReadonlyArray<readonly [number, number]> = [[0xc8243a, 0xf4c55c], [0x1f8a55, 0xfff1d8], [0x6a4396, 0xf4c55c],
  [0x2f6fc2, 0xffffff], [0xe5863a, 0x2c4a7a], [0x2fa3a8, 0xff8a73], [0xd94a8c, 0xfff1d8]];
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));
const ease = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
/** Grow in with a little overshoot, like something popping out of the snow. */
const pop = (t: number): number => { const u = clamp01(t) - 1; return 1 + 2.70158 * u * u * u + 1.70158 * u * u; };
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

interface Shell { x: number; y: number; z: number; apex: number; launchAt: number; colours: readonly number[]; launched: boolean; loud: boolean }
interface BurstOptions {
  speed: number; up?: number; life: number; size: number; colours: readonly number[];
  gravity?: number; drag?: number; spin?: number; twinkle?: number; spread?: number; grow?: number; ring?: boolean;
}
interface GameRig { site: JamboreeGameSite; root: THREE.Group; tick(time: number, dt: number, frame: JamboreeFrame, local: THREE.Vector3): void }
interface SceneRig { site: CookieSceneSite; props?: THREE.Mesh; delay: number }
interface CaneRig { site: CaneSite; root: THREE.Group; shaft: THREE.Mesh }

/** Everything the Snowgoat's Jamboree shows: sweets to find, the critters' canes and their
 * sparkles, gingerbread folk, the five game sets, happenings and fireworks. Nothing here is
 * solid, and nothing is built until the festival is first seen. */
export function buildJamboreeVisuals(island: IslandData, jamboree: WinterlightJamboree, onSound?: WonderSoundHook): JamboreeVisuals {
  const group = new THREE.Group(); group.name = 'winterlight-jamboree'; group.visible = false;
  /** Festival scenery; the goat's critter friend lives outside it and may outlast the event. */
  const festive = new THREE.Group(); festive.name = 'jamboree-festival';
  /** The party proper: only once the Snowgoat is finished. */
  const party = new THREE.Group(); party.name = 'jamboree-party'; party.visible = false;
  festive.add(party); group.add(festive);
  const S = island.size / 600;
  const clock = { value: 0 }, glow = { value: .5 };
  const paint = paintedMaterial(clock, glow);
  const resources = new Set<THREE.Texture | THREE.Material>([paint]);
  const geometries = new Set<THREE.BufferGeometry>();
  const own = <T extends THREE.BufferGeometry>(g: T): T => { geometries.add(g); return g; };
  const material = <T extends THREE.Material>(m: T): T => { resources.add(m); return m; };
  const ground = (x: number, z: number): number => terrainFaceHeight(island, x, z);
  const pose = new THREE.Object3D(); pose.rotation.order = 'YXZ';
  const tint = new THREE.Color(), spot = { x: 0, z: 0 }, vec = new THREE.Vector3();
  const sound = (id: Parameters<WonderSoundHook>[0], position: Vec3, intensity: number): void => onSound?.(id, position, intensity);

  const mesh = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, name: string): THREE.Mesh => {
    const out = new THREE.Mesh(own(g), m); out.name = name; out.receiveShadow = true; parent.add(out); return out;
  };
  const instanced = (g: THREE.BufferGeometry, m: THREE.Material, capacity: number, name: string, parent: THREE.Object3D): THREE.InstancedMesh => {
    const out = new THREE.InstancedMesh(own(g), m, Math.max(1, capacity));
    out.name = name; out.count = 0; out.frustumCulled = false; out.receiveShadow = true;
    out.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(out);
    return out;
  };
  const put = (target: THREE.InstancedMesh, x: number, y: number, z: number, yaw: number, size: number, roll = 0, pitch = 0, colour?: number): void => {
    if (target.count >= target.instanceMatrix.count || !(size > 0)) return;
    pose.position.set(x, y, z); pose.rotation.set(pitch, yaw, roll); pose.scale.setScalar(size); pose.updateMatrix();
    target.setMatrixAt(target.count, pose.matrix);
    if (colour !== undefined) target.setColorAt(target.count, tint.setHex(colour));
    target.count++;
  };
  const flush = (target: THREE.InstancedMesh): void => {
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
  };

  /* Pooled sparkles: every burst below draws from these fixed rings. */
  const basic = material(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const basicDouble = material(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  const bubbleGlass = material(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false }));
  const snow = material(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
  const pools: SparkPool[] = [];
  const pool = (name: string, g: THREE.BufferGeometry, m: THREE.Material, capacity: number): SparkPool => {
    const out = new SparkPool(name, own(g), m, capacity); group.add(out.mesh); pools.push(out); return out;
  };
  const glints = pool('jamboree-glints', new THREE.OctahedronGeometry(.5, 0), basic, 460);
  const stars = pool('jamboree-stars', starGeometry(.5, .16), basic, 260);
  // A particle-weight snowflake: three crossed slivers, not the journal's sculpted one.
  const flakeShape = kit();
  for (const turn of [0, 1, 2]) flakeShape.add(new THREE.BoxGeometry(1, .1, .04).rotateZ(turn * Math.PI / 3), 0xffffff);
  const flakes = pool('jamboree-flakes', flakeShape.merged('jamboree-flake'), basic, 130);
  const confetti = pool('jamboree-confetti', new THREE.PlaneGeometry(1, .55), basicDouble, 280);
  const bubbles = pool('jamboree-bubbles', new THREE.SphereGeometry(.5, 10, 7), bubbleGlass, 80);
  const jellies = pool('jamboree-jellies', new THREE.SphereGeometry(.5, 8, 5, 0, TAU, 0, Math.PI / 2), basic, 70);
  const puffs = pool('jamboree-puffs', new THREE.IcosahedronGeometry(.5, 0), snow, 70);
  const notes = pool('jamboree-notes', noteGeometry(), basicDouble, 40);
  const burst = (target: SparkPool, p: Vec3, count: number, o: BurstOptions): void => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, u = o.ring ? 0 : Math.random() * 2 - 1, r = Math.sqrt(1 - u * u);
      const v = o.speed * (.55 + Math.random() * .45), spread = o.spread ?? 0;
      target.emit({ x: p.x + (Math.random() - .5) * spread * S, y: p.y + (Math.random() - .5) * spread * S * .5, z: p.z + (Math.random() - .5) * spread * S,
        vx: Math.cos(a) * r * v * S, vy: (u * v + (o.up ?? 0)) * S, vz: Math.sin(a) * r * v * S,
        life: o.life * (.75 + Math.random() * .5), size: o.size * S * (.7 + Math.random() * .6), colour: o.colours[i % o.colours.length]!,
        gravity: (o.gravity ?? 0) * S, drag: o.drag ?? 0, spin: o.spin ?? 0, twinkle: o.twinkle ?? 0, grow: o.grow ?? 0 });
    }
  };
  const sparkle = (p: Vec3, colours: readonly number[], count = 12, speed = 3): void =>
    burst(glints, p, count, { speed, up: 1.2, life: .9, size: .13, colours, gravity: 2.2, drag: 1.2, spin: 6, twinkle: 18 });
  const starBurst = (p: Vec3, colours: readonly number[], count = 24, speed = 5.5): void =>
    burst(stars, p, count, { speed, up: 2.2, life: 1.5, size: .3, colours, gravity: 4.5, drag: 1.1, spin: 5 });
  const confettiBurst = (p: Vec3, count = 46, speed = 6, colours: readonly number[] = PARTY): void =>
    burst(confetti, p, count, { speed, up: 4, life: 2.6, size: .17, colours, gravity: 5, drag: 1.5, spin: 9 });
  const snowPuff = (p: Vec3, count = 6, size = .45): void =>
    burst(puffs, p, count, { speed: 1.6, up: 1.1, life: .9, size, colours: [0xffffff, 0xeef6ff, 0xdfeefb], gravity: 1.2, drag: 2.4, spin: 1.5, grow: .9, spread: .5 });

  /* Fireworks: a rising spark, then a round burst. */
  const shells: Shell[] = [];
  const launch = (at: Vec3, time: number, count: number, spread: number, height: number, colours?: readonly number[], loud = true): void => {
    for (let i = 0; i < count && shells.length < 28; i++) {
      const a = Math.random() * TAU, r = Math.random() * spread * S;
      shells.push({ x: at.x + Math.sin(a) * r, y: at.y, z: at.z + Math.cos(a) * r, apex: at.y + (height + Math.random() * 6) * S,
        launchAt: time + i * .5 + Math.random() * .25, colours: colours ?? FIREWORKS[Math.floor(Math.random() * FIREWORKS.length)]!,
        launched: false, loud });
    }
  };
  const updateShells = (time: number): void => {
    for (let i = shells.length - 1; i >= 0; i--) {
      const shell = shells[i]!, age = time - shell.launchAt;
      if (age < 0) continue;
      if (!shell.launched) { shell.launched = true; if (shell.loud) sound('wonder-rocket', shell, .3); }
      if (age < .9) {
        glints.emit({ x: shell.x, y: shell.y + (shell.apex - shell.y) * ease(age / .9), z: shell.z, life: .45, size: .16 * S, colour: 0xfff1c0, twinkle: 30 });
        continue;
      }
      const at = { x: shell.x, y: shell.apex, z: shell.z };
      burst(glints, at, 46, { speed: 8.5, life: 1.7, size: .24, colours: shell.colours, gravity: 3.6, drag: 1.5, twinkle: 12 });
      burst(stars, at, 8, { speed: 5, life: 1.4, size: .34, colours: shell.colours, gravity: 3, drag: 1.2, spin: 4 });
      if (shell.loud) sound('wonder-boom', at, .34);
      shells.splice(i, 1);
    }
  };

  /* Site frames: sets are built in their own local metres and lifted onto the real ground. */
  const local = (site: { position: Vec3; yaw: number }, sc: number, lx: number, lz: number): { x: number; z: number } => {
    const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
    spot.x = site.position.x + (lx * c + lz * s) * sc; spot.z = site.position.z + (-lx * s + lz * c) * sc;
    return spot;
  };
  const lift = (site: { position: Vec3; yaw: number }, sc: number, lx: number, lz: number): number => {
    const at = local(site, sc, lx, lz), y = (ground(at.x, at.z) - site.position.y) / sc;
    return Number.isFinite(y) ? y : 0;
  };
  const toLocal = (site: JamboreeGameSite, p: Vec3, out: THREE.Vector3): THREE.Vector3 => {
    const dx = (p.x - site.position.x) / site.scale, dz = (p.z - site.position.z) / site.scale, c = Math.cos(site.yaw), s = Math.sin(site.yaw);
    return out.set(dx * c - dz * s, (p.y - site.position.y) / site.scale, dx * s + dz * c);
  };
  const toWorld = (root: THREE.Object3D, x: number, y: number, z: number): Vec3 => {
    const v = root.localToWorld(vec.set(x, y, z));
    return { x: v.x, y: v.y, z: v.z };
  };
  const sign = (k: Kit, root: THREE.Group, site: JamboreeGameSite, text: string, x: number, z: number, yaw: number, width = 2.5): void => {
    const board = kit(), y = lift(site, site.scale, x, z);
    signBoard(board, width, 1.05, 0);
    k.adopt(board.merged('jamboree-sign').rotateY(yaw).translate(x, y, z));
    const label = signLabel(text, width, 1.05, 0, resources, geometries);
    if (!label) return;
    const holder = new THREE.Group(); holder.position.set(x, y, z); holder.rotation.y = yaw; holder.add(label); root.add(holder);
  };

  let allowance = 1, lastTime = -1, darkness = 0;
  /** When the Jamboree opened in this session; long ago for a save that already had it. */
  let openAt = -Infinity;
  let nextShow = 0;

  /* ───────────────────────── The critter at the goat's side ───────────────────────── */

  let pet: CritterModel | undefined, petId: Critter | undefined;
  let reveal: { from: THREE.Vector3; time: number } | undefined;
  const anchor = new THREE.Vector3();
  function updateFollower(frame: JamboreeFrame, time: number, step: number): void {
    const id = frame.companions ? jamboree.ledger.equipped : undefined;
    let dt = step;
    if (id !== petId) {
      if (pet) { group.remove(pet.root); pet.dispose(); pet = undefined; }
      petId = id;
      if (id) { pet = critterModel(id, paint); group.add(pet.root); dt = Infinity; }
    }
    if (!pet || !id) return;
    const root = pet.root, heading = frame.heading, size = frame.size, reduced = frame.reducedMotion;
    const side = .76 * S + .68 * size, back = .63 * size, age = reveal ? time - reveal.time : Infinity;
    anchor.set(frame.player.x + side * Math.cos(heading) - back * Math.sin(heading), frame.player.y + .58 * S + size * .21,
      frame.player.z + side * Math.sin(heading) + back * Math.cos(heading));
    if (reveal && age < 1.65 && !reduced) {
      // Fresh out of the cane: a loop up over the crook, then down to the goat.
      const u = THREE.MathUtils.smoothstep(age, .64, 1.65);
      anchor.lerp(reveal.from, 1 - u);
      anchor.y += (1 - u) * S * (.64 + 1.05 * THREE.MathUtils.smootherstep(age, .04, .64));
    } else reveal = undefined;
    const snap = reduced || dt > .4 || root.position.distanceToSquared(anchor) > 64 * S * S;
    root.position.lerp(anchor, snap ? 1 : 1 - Math.exp(-dt * 9));
    if (!reduced) root.position.y += Math.sin(time * 3.4) * .072 * S * (1 - Math.exp(-dt * 9));
    const turn = Math.atan2(frame.player.x - root.position.x, frame.player.z - root.position.z);
    root.rotation.y += wrap(turn - root.rotation.y) * (snap ? 1 : 1 - Math.exp(-dt * 6));
    const born = pop(age / .5);
    root.scale.setScalar(.82 * S * (Number.isFinite(age) ? Math.max(.05, born) : 1));
    pet.flap(reduced ? 0 : time * (id === 'bubbles' ? 5 : 7));
    if (reduced || !Number.isFinite(dt)) return;
    // Each critter leaves a little of its cane's magic behind it.
    const at = { x: root.position.x + (Math.random() - .5) * .4 * S, y: root.position.y + (.1 + Math.random() * .6) * S, z: root.position.z + (Math.random() - .5) * .4 * S };
    const chance = (perSecond: number): boolean => Math.random() < dt * perSecond;
    if (id === 'plum' && chance(7)) stars.emit({ ...at, vy: .3 * S, life: .9, size: .14 * S, colour: Math.random() < .5 ? 0xffd45a : 0xcfa8ff, twinkle: 14, spin: 3 });
    else if (id === 'gumdrop' && chance(3)) jellies.emit({ ...at, vy: 1.6 * S, life: .7, size: .1 * S, colour: JELLY[Math.floor(Math.random() * JELLY.length)]!, gravity: 7 * S, spin: 4 });
    else if (id === 'flurry' && chance(6)) flakes.emit({ ...at, vy: -.3 * S, life: 1.1, size: .12 * S, colour: 0xffffff, spin: 3, drag: .5 });
    else if (id === 'toffee' && chance(8)) glints.emit({ ...at, vy: .9 * S, life: .9, size: .07 * S, colour: Math.random() < .5 ? 0xffb347 : 0xffe2a0, twinkle: 22 });
    else if (id === 'bubbles' && chance(3)) bubbles.emit({ ...at, vy: .7 * S, life: 1.6, size: (.08 + Math.random() * .1) * S, colour: Math.random() < .5 ? 0xffb3dc : 0x9af0ea, grow: .5 });
    else if (id === 'comet' && chance(22)) {
      const a = time * 4;
      glints.emit({ x: root.position.x + Math.cos(a) * .45 * S, y: root.position.y + (.45 + .15 * Math.sin(time * 3)) * S, z: root.position.z + Math.sin(a) * .45 * S,
        life: .45, size: .11 * S, colour: Math.random() < .5 ? 0xffc93f : 0xf2f6ff, twinkle: 10 });
    }
  }

  /** Everything that stands on the island. It is placed and built the first time the festival is
   * seen, so a critter can follow the goat in summer without planning a single sweet. */
  function buildFestival(): (frame: JamboreeFrame, time: number, dt: number) => void {
    const layout = jamboree.layout;

    /* ───────────────────────── Sweets to find ───────────────────────── */

    const candyCount = [0, 0, 0, 0, 0, 0];
    for (const sweet of layout.sweets) if (sweet.kind === 'candy') candyCount[sweet.style % 6]!++;
    const sweetMeshes = SWEET_WRAPS.map((_, style) => instanced(sweetGeometry(style), paint, (candyCount[style] ?? 0) + 46, 'jamboree-sweets-' + style, festive));
    const caneCount = layout.sweets.filter(sweet => sweet.kind === 'cane').length;
    const stockingCount = layout.sweets.filter(sweet => sweet.kind === 'stocking').length;
    const caneMeshes = [0, 1, 2].map(style => instanced(findCaneGeometry(style), paint, caneCount, 'jamboree-canes-' + style, festive));
    const posts = instanced(stockingPostGeometry(), paint, stockingCount, 'jamboree-stocking-posts', festive);
    const socks = [0, 1, 2, 3].map(style => instanced(stockingGeometry(style), paint, stockingCount, 'jamboree-stockings-' + style, festive));

    function updateSweets(frame: JamboreeFrame, time: number, dt: number): void {
      for (const target of sweetMeshes) target.count = 0;
      for (const target of caneMeshes) target.count = 0;
      for (const target of socks) target.count = 0;
      posts.count = 0;
      const reach = (allowance >= .8 ? 80 : 60) * S, t = frame.reducedMotion ? 0 : time;
      for (const [i, sweet] of layout.sweets.entries()) {
        if (jamboree.ledger.hasSweet(sweet.id)) continue;
        const { x, y, z } = sweet.position, dx = frame.view.x - x, dz = frame.view.z - z;
        if (dx * dx + dz * dz > reach * reach) continue;
        if (sweet.kind === 'candy') {
          put(sweetMeshes[sweet.style % 6]!, x, y + (.62 + .09 * Math.sin(t * 2.4 + i)) * S, z, t * 1.4 + i, 1.15 * S, .35);
          if (!frame.reducedMotion && Math.random() < dt * .7) {
            glints.emit({ x: x + (Math.random() - .5) * .5 * S, y: y + (.5 + Math.random() * .5) * S, z: z + (Math.random() - .5) * .5 * S,
              vy: .4 * S, life: .8, size: .09 * S, colour: 0xffffff, twinkle: 20 });
          }
        } else if (sweet.kind === 'cane') {
          put(caneMeshes[sweet.style % 3]!, x, y, z, sweet.yaw, S, Math.sin(t * 1.8 + i) * .04);
        } else {
          put(posts, x, y, z, sweet.yaw, S);
          // The stocking wriggles when the goat is close enough to bump it.
          const near = Math.hypot(frame.player.x - x, frame.player.z - z) < 5.5 * S;
          const sway = Math.sin(t * (near ? 7 : 1.6) + i) * (near ? .2 : .07);
          put(socks[sweet.style % 4]!, x + STOCKING_HOOK.x * Math.cos(sweet.yaw) * S, y + STOCKING_HOOK.y * S,
            z - STOCKING_HOOK.x * Math.sin(sweet.yaw) * S, sweet.yaw, S, sway);
        }
      }
      // A Sweet Shower's sweets tumble out of the sky, then wait where they land.
      const shower = jamboree.shower;
      if (shower) {
        for (const [i, drop] of shower.drops.entries()) {
          if (drop.taken !== undefined) continue;
          const wait = drop.landAt - time;
          if (wait > SHOWER.fall) continue;
          const height = wait > 0 ? wait * 9 : .5 + .08 * Math.sin(t * 3 + i);
          put(sweetMeshes[drop.style % 6]!, drop.x, drop.y + height * S, drop.z, t * (wait > 0 ? 7 : 1.6) + i, 1.15 * S, wait > 0 ? t * 5 : .35);
          if (wait > 0 && !frame.reducedMotion && Math.random() < dt * 30) {
            glints.emit({ x: drop.x, y: drop.y + height * S, z: drop.z, life: .5, size: .12 * S, colour: SWEET_WRAPS[drop.style % 6]![0], twinkle: 16 });
          }
        }
      }
      for (const target of [...sweetMeshes, ...caneMeshes, ...socks, posts]) flush(target);
    }

    /* ───────────────────────── The Cane Critters' canes ───────────────────────── */

    const caneRigs = new Map<Critter, CaneRig>();
    const shaftMaterial = material(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    const SHAFT = { width: 2.6, height: 15 };
    function caneRig(site: CaneSite): CaneRig {
      const root = new THREE.Group(); root.name = 'critter-cane-' + site.critter;
      root.position.set(site.position.x, site.position.y, site.position.z); root.rotation.order = 'YXZ';
      mesh(root, critterCaneGeometry(site.critter), paint, 'critter-cane');
      // A soft glow in the critter's colour, so the cane can be spotted from across town. It is a ribbon that
      // turns to face the camera: bright down the middle, fading to nothing at its edges and at its top,
      // so it never hides the cane or the street behind it.
      const beam = new THREE.PlaneGeometry(SHAFT.width, SHAFT.height, 10, 12).translate(0, SHAFT.height / 2, 0), p = beam.getAttribute('position');
      const colours = new Float32Array(p.count * 3), base = new THREE.Color(CRITTERS[site.critter].color);
      for (let i = 0; i < p.count; i++) {
        const across = Math.cos(Math.min(1, Math.abs(p.getX(i)) / (SHAFT.width / 2)) * Math.PI / 2) ** 3;
        const up = p.getY(i) / SHAFT.height, rise = Math.min(1, up * 14) * Math.pow(1 - up, 1.7);
        const fade = across * rise * .3;
        colours[i * 3] = base.r * fade; colours[i * 3 + 1] = base.g * fade; colours[i * 3 + 2] = base.b * fade;
      }
      beam.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      const shaft = mesh(root, beam, shaftMaterial, 'critter-cane-beam'); shaft.renderOrder = 3; shaft.receiveShadow = false;
      festive.add(root);
      const rig = { site, root, shaft };
      caneRigs.set(site.critter, rig);
      return rig;
    }
    /** A point in a cane's own metres, in the world. */
    const caneSpot = (site: CaneSite, lx: number, ly: number, lz: number): Vec3 => {
      const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
      return { x: site.position.x + (lx * c + lz * s) * S, y: site.position.y + ly * S, z: site.position.z + (-lx * s + lz * c) * S };
    };
    /** Each critter's cane has its own kind of magic. `busy` is the cane that is out to be found. */
    function caneSparkles(site: CaneSite, busy: boolean, time: number, dt: number): void {
      const rate = busy ? 1 : .45, H = CRITTER_CANE_HEIGHT, chance = (perSecond: number): boolean => Math.random() < dt * perSecond * rate;
      switch (site.critter) {
        case 'plum':
          for (let strand = 0; strand < 2; strand++) {
            if (!chance(24)) continue;
            const a = time * 2.4 + strand * Math.PI, h = ((time * .55 + strand * .5) % 1) * (H + .6);
            stars.emit({ ...caneSpot(site, Math.cos(a) * .75, h, Math.sin(a) * .75), vy: .35 * S, life: 1.1, size: .22 * S,
              colour: strand ? 0xcfa8ff : 0xffd45a, twinkle: 14, spin: 3 });
          }
          break;
        case 'gumdrop':
          if (chance(7)) {
            const a = Math.random() * TAU, r = .5 + Math.random() * .6;
            jellies.emit({ ...caneSpot(site, Math.cos(a) * r, .4, Math.sin(a) * r), vx: Math.cos(a) * 1.1 * S, vy: (3.2 + Math.random() * 1.6) * S, vz: Math.sin(a) * 1.1 * S,
              life: 1.05, size: (.2 + Math.random() * .1) * S, colour: JELLY[Math.floor(Math.random() * JELLY.length)]!, gravity: 9 * S, spin: 5 });
          }
          break;
        case 'flurry':
          if (chance(22)) {
            const a = Math.random() * TAU, r = 1 + Math.random() * .7, speed = 2.3 * S;
            const at = caneSpot(site, Math.cos(a) * r, .3 + Math.random() * 3, Math.sin(a) * r);
            flakes.emit({ ...at, vx: -(at.z - site.position.z) / (r * S) * speed, vy: .25 * S, vz: (at.x - site.position.x) / (r * S) * speed,
              life: 1.6, size: (.16 + Math.random() * .12) * S, colour: Math.random() < .5 ? 0xffffff : 0xcdeeff, drag: .3, spin: 3 });
          }
          if (chance(9)) glints.emit({ ...caneSpot(site, (Math.random() - .5) * 2.4, Math.random() * 3.4, (Math.random() - .5) * 2.4), life: .8, size: .1 * S, colour: 0xffffff, twinkle: 22 });
          break;
        case 'toffee':
          if (chance(20)) {
            const a = Math.random() * TAU, r = Math.random() * .9;
            glints.emit({ ...caneSpot(site, Math.cos(a) * r, .3, Math.sin(a) * r), vx: -Math.sin(a) * .5 * S, vy: (1.4 + Math.random()) * S, vz: Math.cos(a) * .5 * S,
              life: 1.5, size: .1 * S, colour: [0xffb347, 0xff8a2c, 0xffe2a0][Math.floor(Math.random() * 3)]!, twinkle: 22, drag: .4 });
          }
          break;
        case 'bubbles':
          if (chance(6)) {
            const a = Math.random() * TAU, r = Math.random();
            bubbles.emit({ ...caneSpot(site, Math.cos(a) * r, .4, Math.sin(a) * r), vx: (Math.random() - .5) * .6 * S, vy: (.9 + Math.random() * .6) * S, vz: (Math.random() - .5) * .6 * S,
              life: 2.6, size: (.18 + Math.random() * .22) * S, colour: [0xffb3dc, 0x9af0ea, 0xffffff][Math.floor(Math.random() * 3)]!, grow: .5, spin: .3 });
          }
          break;
        default:
          for (let orbit = 0; orbit < 2; orbit++) {
            const a = time * 1.9 + orbit * Math.PI, at = caneSpot(site, Math.cos(a) * 1.25, 2.4 + .7 * Math.sin(time * 1.3 + orbit * 2), Math.sin(a) * 1.25);
            if (chance(44)) glints.emit({ ...at, life: .55, size: .2 * S, colour: orbit ? 0xf2f6ff : 0xffc93f, twinkle: 10 });
            if (chance(7)) stars.emit({ ...at, life: .5, size: .28 * S, colour: 0xffc93f, spin: 6 });
          }
      }
      if (busy && chance(14)) {
        const a = Math.random() * TAU, r = Math.random() * .8;
        glints.emit({ ...caneSpot(site, Math.cos(a) * r, Math.random() * 3, Math.sin(a) * r), vy: (4 + Math.random() * 3) * S, life: 2.2, size: .14 * S,
          colour: Math.random() < .5 ? CRITTERS[site.critter].color : 0xffffff, twinkle: 16 });
      }
    }
    function updateCanes(frame: JamboreeFrame, time: number, dt: number): void {
      const sprouted = jamboree.cane;
      for (const site of layout.canes) {
        const busy = sprouted?.site.critter === site.critter, owned = jamboree.ledger.hasCritter(site.critter);
        const distance = Math.hypot(frame.view.x - site.position.x, frame.view.z - site.position.z);
        const existing = caneRigs.get(site.critter);
        if ((!busy && !owned) || (!busy && distance > 160 * S)) { if (existing) existing.root.visible = false; continue; }
        const rig = existing ?? caneRig(site);
        rig.root.visible = true;
        let size = 1, wobble = 0;
        if (busy && sprouted) {
          size = pop((time - sprouted.sproutedAt) / 1.1);
          const since = time - sprouted.shookAt;
          if (since < 1.4 && !frame.reducedMotion) wobble = Math.sin(since * 19) * .2 * Math.exp(-since * 3.2);
        }
        rig.shaft.visible = busy;
        rig.root.scale.setScalar(S * Math.max(.001, size));
        rig.root.rotation.set(0, site.yaw, wobble);
        if (busy) rig.shaft.rotation.y = Math.atan2(frame.view.x - site.position.x, frame.view.z - site.position.z) - site.yaw;
        if (distance < 85 * S && !frame.reducedMotion) caneSparkles(site, busy, time, dt);
      }
    }

    /* ───────────────────────── Gingerbread folk ───────────────────────── */

    const plazaAt = layout.plaza?.position;
    const scenes: SceneRig[] = [];
    let dancers = 8;
    for (const site of layout.scenes) dancers += COOKIES[site.kind];
    const crowd = [0, 1, 2].map(variant => instanced(cookieGeometry(variant), paint, dancers, 'jamboree-cookies-' + variant, party));
    const golden = instanced(cookieGeometry(3), paint, 4, 'jamboree-golden-cookies', party);
    const sledGeometry = (() => { const k = kit(); sled(k, 0, 0, 0, 0, 0xc8243a); return k.merged('jamboree-sled'); })();
    const sleds = instanced(sledGeometry, paint, Math.max(1, layout.scenes.filter(site => site.kind === 'sledders').length * 3), 'jamboree-sleds', party);
    const hats = instanced(partyHatGeometry(.27), paint, layout.scenes.length + 24, 'jamboree-party-hats', party);
    /** Sit a party hat on a cookie's head, wherever its dance has tipped it. */
    const hat = (x: number, y: number, z: number, yaw: number, size: number, roll: number): void =>
      put(hats, x - Math.sin(roll) * Math.cos(yaw) * .6 * size, y + Math.cos(roll) * .6 * size, z + Math.sin(roll) * Math.sin(yaw) * .6 * size, yaw, size, roll);
    function sceneProps(site: CookieSceneSite): THREE.Mesh | undefined {
      if (site.kind === 'waver') return;
      const k = kit(), y = (lx: number, lz: number): number => lift(site, S, lx, lz);
      if (site.kind === 'ring') {
        const drift = kit(); snowDrift(drift, 0, .75, .16, site.seed % 9, 14);
        k.adopt(drift.merged('ring-drift').translate(0, y(0, 0), 0));
        miniTree(k, 0, y(0, 0), 0, 1.5);
      } else if (site.kind === 'choir') {
        lantern(k, 0, y(0, 1.3), 1.3, 1.1);
        for (const side of [-1, 1]) candyCane(k, side * 1.55, y(side * 1.55, .95), .95, 1.1, side > 0 ? Math.PI : 0);
      } else if (site.kind === 'snowfight') {
        for (const team of [-1, 1]) snowFort(k, team * 1.9, y(team * 1.9, 0), 0, team > 0 ? -Math.PI / 2 : Math.PI / 2);
      } else if (site.kind === 'band') {
        const stage = y(0, 0);
        peppermint(k, 0, stage - .22, 0, 1.75, .34);
        drum(k, 0, stage + .12, .2, .8);
        horn(k, -1, stage + .12, .3, .7);
      } else {
        for (const side of [-1, 1]) candyCane(k, side * 2.9, y(side * 2.9, 0), 0, 1.2, side > 0 ? Math.PI : 0);
      }
      const out = mesh(party, k.merged('cookie-scene-' + site.kind), paint, 'cookie-scene-' + site.kind);
      out.position.set(site.position.x, site.position.y, site.position.z); out.rotation.y = site.yaw; out.scale.setScalar(S);
      return out;
    }
    for (const site of layout.scenes) {
      // Folk pop up in a wave that rolls outwards from the Snowgoat.
      const delay = plazaAt ? Math.min(7, Math.hypot(site.position.x - plazaAt.x, site.position.z - plazaAt.z) / (45 * S)) : 0;
      scenes.push({ site, props: sceneProps(site), delay });
    }

    function updateCrowd(frame: JamboreeFrame, time: number, dt: number): void {
      for (const target of crowd) target.count = 0;
      golden.count = 0; sleds.count = 0; hats.count = 0;
      const reach = (allowance >= .8 ? 95 : 68) * S, still = frame.reducedMotion;
      for (const rig of scenes) {
        const site = rig.site, dx = frame.view.x - site.position.x, dz = frame.view.z - site.position.z;
        const appear = pop((time - openAt - rig.delay) / .55), visible = appear > 0 && dx * dx + dz * dz < reach * reach;
        if (rig.props) { rig.props.visible = visible; if (visible) rig.props.scale.setScalar(S * appear); }
        if (!visible) continue;
        const count = COOKIES[site.kind], t = still ? 0 : time + site.seed % 97;
        const near = Math.hypot(frame.player.x - site.position.x, frame.player.z - site.position.z) < 9 * S;
        for (let i = 0; i < count; i++) {
          let lx = 0, lz = 0, yaw = 0, hop = 0, roll = 0;
          if (site.kind === 'ring') {
            const a = i / count * TAU + t * .45;
            lx = Math.sin(a) * 1.55; lz = Math.cos(a) * 1.55; yaw = a + Math.PI / 2;
            hop = Math.abs(Math.sin(t * 3.2 + i * .8)) * .14; roll = Math.sin(t * 3.2 + i * .8) * .12;
          } else if (site.kind === 'choir') {
            const a = (i - (count - 1) / 2) * .44;
            lx = Math.sin(a) * 1.55; lz = 1.3 - Math.cos(a) * 1.55; yaw = -a;
            roll = Math.sin(t * 1.8) * .16; hop = Math.max(0, Math.sin(t * 3.6 + i)) * .03;
          } else if (site.kind === 'snowfight') {
            const team = i % 2 ? 1 : -1, rank = Math.floor(i / 2);
            lx = team * (1.9 + .12 * (rank % 2)); lz = (rank - 1) * .62; yaw = team > 0 ? -Math.PI / 2 : Math.PI / 2;
            hop = Math.max(-.16, Math.sin(t * 1.7 + i * 2.1) * .26 - .04);
          } else if (site.kind === 'sledders') {
            const phase = t * .8 + i * 2.1;
            lx = Math.sin(phase) * 2.2; lz = (i - 1) * .85; yaw = Math.cos(phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
            hop = .2; roll = Math.sin(phase * 2) * .05;
          } else if (site.kind === 'band') {
            if (i === 0) { lz = -.5; hop = .14 + Math.abs(Math.sin(t * 6)) * .05; }
            else if (i === 1) { lx = -1; lz = -.25; hop = .14; roll = Math.sin(t * 2) * .12; }
            else { lx = i === 2 ? .95 : .2; lz = i === 2 ? .2 : 1.1; yaw = t * 2.4 * (i === 2 ? 1 : -1); hop = .14 + Math.abs(Math.sin(t * 4 + i)) * .16; }
          } else {
            roll = Math.sin(t * 3.3 + site.seed) * .26;
            hop = near ? Math.abs(Math.sin(t * 5)) * .2 : Math.abs(Math.sin(t * 1.6 + site.seed)) * .03;
          }
          const at = local(site, S, lx, lz), x = at.x, z = at.z, y = ground(x, z);
          let facing = site.yaw + yaw;
          if (site.kind === 'waver' && near) facing = Math.atan2(frame.player.x - x, frame.player.z - z);
          const size = S * appear * (site.kind === 'waver' ? 1.25 : 1.1);
          put(crowd[(site.seed + i) % 3]!, x, y + hop * S, z, facing, size, roll);
          if (site.kind === 'band' || (site.kind === 'waver' ? site.seed % 2 === 0 : site.kind === 'ring' && i % 2 === 1)) hat(x, y + hop * S, z, facing, size, roll);
          if (site.kind === 'sledders') put(sleds, x, y, z, facing, S * appear);
        }
        if (still || !near) continue;
        // Close up, each tableau has a little life of its own.
        if (site.kind === 'band' && Math.random() < dt * 2.2) {
          notes.emit({ x: site.position.x + (Math.random() - .5) * 1.6 * S, y: site.position.y + 1.1 * S, z: site.position.z + (Math.random() - .5) * 1.6 * S,
            vy: 1.1 * S, life: 1.7, size: .34 * S, colour: PARTY[Math.floor(Math.random() * PARTY.length)]!, spin: .6 });
        } else if (site.kind === 'choir' && Math.random() < dt * 1.3) {
          const at = local(site, S, (Math.random() - .5) * 2, .2);
          notes.emit({ x: at.x, y: site.position.y + 1 * S, z: at.z, vy: .9 * S, life: 1.8, size: .3 * S, colour: 0xfff1b0, spin: .5 });
        } else if (site.kind === 'snowfight' && Math.random() < dt * 1.1) {
          const team = Math.random() < .5 ? 1 : -1, from = local(site, S, team * 1.7, (Math.random() - .5) * 1.2), fx = from.x, fz = from.z;
          const to = local(site, S, -team * 1.7, (Math.random() - .5) * 1.2);
          puffs.emit({ x: fx, y: site.position.y + .75 * S, z: fz, vx: (to.x - fx) / .72, vy: 2.3 * S, vz: (to.z - fz) / .72,
            life: .74, size: .17 * S, colour: 0xffffff, gravity: 5 * S });
        }
      }
      // The Cookie Conga: a golden leader and its line, hopping in step.
      const conga = jamboree.conga;
      if (conga) {
        const t = still ? 0 : time;
        conga.tagged.forEach((taggedAt, dancer) => {
          const at = congaSpot(conga, dancer, time), gone = taggedAt > -Infinity ? clamp01((time - taggedAt) / .45) : 0;
          if (gone >= 1) return;
          const appear = pop((time - conga.start - dancer * .08) / .4) * (1 - gone);
          const y = ground(at.x, at.z) + (Math.abs(Math.sin(t * 6 + dancer * .7)) * .2 + gone * .8) * S, roll = Math.sin(t * 6 + dancer * .7) * .16;
          put(dancer ? crowd[dancer % 3]! : golden, at.x, y, at.z, at.yaw + gone * 9, 1.2 * S * appear, roll);
          if (!dancer) hat(at.x, y, at.z, at.yaw + gone * 9, 1.2 * S * appear, roll);
        });
        if (!still && Math.random() < dt * 3) {
          notes.emit({ x: conga.centre.x + (Math.random() - .5) * conga.radius, y: conga.centre.y + 1.2 * S, z: conga.centre.z + (Math.random() - .5) * conga.radius,
            vy: 1.2 * S, life: 1.6, size: .34 * S, colour: PARTY[Math.floor(Math.random() * PARTY.length)]!, spin: .6 });
        }
      }
      for (const target of [...crowd, golden, sleds, hats]) flush(target);
    }

    /* ───────────────────────── The Snowgoat's party ground ───────────────────────── */

    const plaza = layout.plaza;
    /** Above the bent tip of the Snowgoat's own cap, whichever way the Snowgoat faces. */
    const STAR_HEIGHT = 10.5;
    let star: THREE.Mesh | undefined;
    if (plaza) {
      const k = kit(), top = new THREE.Vector3(0, STAR_HEIGHT - .8, 0), tips: THREE.Vector3[] = [];
      const swag = (a: THREE.Vector3, b: THREE.Vector3, drop: number): THREE.Vector3[] => Array.from({ length: 11 }, (_, i) => {
        const t = i / 10, point = a.clone().lerp(b, t);
        point.y -= drop * 4 * t * (1 - t);
        return point;
      });
      for (const post of plaza.poles) {
        const x = (post.x - plaza.position.x) / S, y = (post.y - plaza.position.y) / S, z = (post.z - plaza.position.z) / S;
        const inward = Math.atan2(z, -x);
        stripedCane(k, x, y, z, 3.7, inward, [PALETTE.redLight, PALETTE.red, PALETTE.ivory], 1.35, .2);
        const tip = new THREE.Vector3(x + .32 * 3.7 * Math.cos(inward), y + .82 * 3.7, z - .32 * 3.7 * Math.sin(inward));
        tips.push(tip);
        // A string of lights climbs from every candy pole to the Jamboree Star: a tent of lights over the party.
        lightString(k, swag(tip, top, 1.1), { palette: MERRY_BULBS, spacing: .8, sag: .12, bulb: .13, seed: tips.length });
      }
      for (let i = 0; i < tips.length; i++) {
        const a = tips[i]!, b = tips[(i + 1) % tips.length]!;
        if ((tips.length > 2 || i === 0) && tips.length > 1 && a.distanceTo(b) < 14) {
          lightString(k, swag(a, b, .7), { palette: MERRY_BULBS, spacing: .75, sag: .12, bulb: .12, seed: i * 3 });
        }
      }
      // A slim golden mast rises out of the cap to carry the star.
      k.cylinder(0, STAR_HEIGHT - 1.4, 0, .045, .06, 1.3, PALETTE.gold, 8, .4);
      k.add(new THREE.SphereGeometry(.15, 10, 7), PALETTE.gold, 0, top.y, 0, .8);
      const dressing = mesh(party, k.merged('jamboree-plaza'), paint, 'jamboree-plaza');
      dressing.position.set(plaza.position.x, plaza.position.y, plaza.position.z); dressing.scale.setScalar(S);
      star = mesh(party, bigStarGeometry(.8), paint, 'jamboree-star');
      star.position.set(plaza.position.x, plaza.position.y + STAR_HEIGHT * S, plaza.position.z); star.scale.setScalar(S);
    }

    /* ───────────────────────── The five games ───────────────────────── */

    const rigs: GameRig[] = [];
    const newRoot = (site: JamboreeGameSite): THREE.Group => {
      const root = new THREE.Group(); root.name = 'jamboree-' + site.id;
      root.position.set(site.position.x, site.position.y, site.position.z); root.rotation.y = site.yaw; root.scale.setScalar(site.scale);
      party.add(root);
      return root;
    };
    const gameSite = (id: JamboreeGameId): JamboreeGameSite | undefined => layout.games.find(entry => entry.id === id);
    const aimGeometry = (() => { const k = kit(); k.add(starGeometry(.2, .04).rotateX(-Math.PI / 2), 0xfff1b0, 0, .06, 0, 1); return k.merged('jamboree-aim'); })();

    const bowlSite = gameSite('cookie-bowl');
    if (bowlSite) {
      const at = bowlSite, root = newRoot(at), game = jamboree.games['cookie-bowl'] as CookieBowl, k = kit();
      const y = (lx: number, lz: number): number => lift(at, at.scale, lx, lz);
      for (let i = -3; i <= 3; i++) peppermint(k, i * .7, y(i * .7, BOWL.foul) - .03, BOWL.foul, .31, .09);
      for (const side of [-1, 1]) {
        const x = side * (BOWL.half + .6);
        for (let z = BOWL.foul + .7, n = 0; z <= BOWL.end; z += 1.05, n++) {
          k.oval(x, y(x, z) + .1, z, .75, .4, 1.25, PALETTE.snow);
          if (n % 3 === 1) candyCane(k, x, y(x, z) + .16, z, .95, side > 0 ? Math.PI : 0);
        }
        for (const z of [BOWL.foul - .55, BOWL.back]) {
          const cx = side * (BOWL.half + .35);
          k.add(starGeometry(.24, .05).rotateX(-Math.PI / 2), PALETTE.gold, cx, y(cx, z) + .05, z, .7);
        }
      }
      for (let i = -3; i <= 3; i++) {
        const x = i * .8, z = BOWL.end + .55 - Math.abs(i) * .14;
        k.oval(x, y(x, z) + .24, z, 1, .85, .85, PALETTE.snowShade);
      }
      sign(k, root, at, 'Cookie Bowl', -(BOWL.half + 2), BOWL.foul + 1.4, Math.PI * .86);
      mesh(root, k.merged('cookie-bowl-set'), paint, 'cookie-bowl-set');
      const pins = instanced(cookieGeometry(0), paint, 10, 'cookie-bowl-pins', root);
      const ballShape = kit(); snowBall(ballShape, 0, 0, 0, BOWL.ball, 1, 3, 14, 10);
      const balls = instanced(ballShape.merged('cookie-bowl-ball'), paint, 4, 'cookie-bowl-balls', root);
      const aim = instanced(aimGeometry, paint, 6, 'cookie-bowl-aim', root);
      const pinGround = game.pins.map(pin => y(pin.x, pin.z));
      let rolled = 0;
      rigs.push({ site: at, root, tick(time, dt, frame, player) {
        pins.count = 0; balls.count = 0; aim.count = 0;
        for (const [i, pin] of game.pins.entries()) {
          const fall = pin.down ? ease((time - pin.downAt) / .35) : 0, base = pinGround[i] ?? 0;
          // A struck cookie tips onto its back, icing to the sky.
          put(pins, pin.x + pin.dx * fall * .3, base + fall * .08, pin.z + pin.dz * fall * .3,
            pin.down ? Math.atan2(-pin.dx, -pin.dz) : Math.PI, 1.6, 0, -fall * Math.PI / 2 * .96);
        }
        const ball = game.ball;
        if (ball) {
          rolled += dt * BOWL.speed / BOWL.ball;
          put(balls, ball.x, y(ball.x, ball.z) + BOWL.ball, ball.z, Math.atan2(ball.vx, ball.vz), 1, 0, rolled);
          if (!frame.reducedMotion && Math.random() < dt * 26) puffs.emit({ ...toWorld(root, ball.x, y(ball.x, ball.z) + .15, ball.z), vy: .8 * S, life: .5, size: .22 * S, colour: 0xffffff, grow: .8 });
        }
        // The snowballs still to bowl wait in a row beside the candy line.
        const waiting = game.status === 'playing' ? game.ballsLeft : game.status === 'idle' ? BOWL.balls : 0;
        for (let i = 0; i < waiting; i++) {
          const x = -(BOWL.half + 1.2), z = BOWL.foul - 1 - i * 1.05;
          put(balls, x, y(x, z) + BOWL.ball * .7, z, i, .7);
        }
        if (game.ready && player.z <= BOWL.foul + .6 && player.z >= BOWL.back - 1 && Math.abs(player.x) <= BOWL.half + .8) {
          // A dotted line shows where the snowball will roll.
          const c = Math.cos(at.yaw), s = Math.sin(at.yaw), hx = Math.sin(frame.heading), hz = -Math.cos(frame.heading);
          const fx = hx * c - hz * s, fz = hx * s + hz * c, lean = THREE.MathUtils.clamp(fz > .15 ? fx / fz : 0, -BOWL.aim, BOWL.aim);
          const from = THREE.MathUtils.clamp(player.x, -BOWL.half, BOWL.half), pulse = frame.reducedMotion ? 0 : time * 3;
          for (let i = 0; i < 6; i++) {
            const z = player.z + 1.5 + i * 1.05, x = from + lean * (z - player.z - .9);
            if (z > BOWL.pinZ - .3) break;
            put(aim, x, y(x, z), z, pulse + i, .8 + .25 * Math.sin(pulse * 2 - i));
          }
        }
        flush(pins); flush(balls); flush(aim);
      } });
    }

    const peekSite = gameSite('peekaboo-presents');
    if (peekSite) {
      const at = peekSite, root = newRoot(at), game = jamboree.games['peekaboo-presents'] as PeekabooPresents, k = kit();
      const W = .98, H = .86, goldShape = own(cookieGeometry(3));
      const boxes = PEEK_BOXES.map((box, i) => {
        const base = kit(), top = kit(), by = lift(at, at.scale, box.x, box.z), yaw = i * .5, [paper, ribbon] = GIFT_WRAPS[i % GIFT_WRAPS.length]!;
        gift(base, 0, 0, 0, W, H, W, paper, ribbon, 0, top);
        // The dark inside of the box shows once the lid flips back.
        base.box(0, H * .835, 0, W * .84, .012, W * .84, 0x2a1338);
        k.adopt(base.merged('peekaboo-box').rotateY(yaw).translate(box.x, by, box.z));
        const frame = new THREE.Group(); frame.position.set(box.x, by, box.z); frame.rotation.y = yaw; root.add(frame);
        const hinge = new THREE.Group(); hinge.position.set(0, H * .8, -W / 2); frame.add(hinge);
        const lid = mesh(hinge, top.merged('peekaboo-lid'), paint, 'peekaboo-lid'); lid.position.set(0, -H * .8, W / 2);
        const cookie = mesh(frame, gingerbreadGeometry(i % 7), paint, 'peekaboo-cookie'); cookie.visible = false;
        const gold = new THREE.Mesh(goldShape, paint); gold.name = 'peekaboo-golden-cookie'; gold.visible = false; frame.add(gold);
        return { hinge, cookie, gold, yaw, level: 0, golden: false, booped: -Infinity, x: box.x, z: box.z };
      });
      sign(k, root, at, 'Peekaboo Presents', 0, -4.9, Math.PI);
      mesh(root, k.merged('peekaboo-set'), paint, 'peekaboo-set');
      rigs.push({ site: at, root, tick(time, dt, frame, player) {
        for (const [i, box] of boxes.entries()) {
          const up = game.ups.find(entry => entry.box === i);
          if (up) { box.golden = up.golden; if (up.booped !== undefined) box.booped = up.booped; }
          const showing = !!up && up.booped === undefined;
          box.level += ((showing ? 1 : 0) - box.level) * Math.min(1, dt * (showing ? 16 : 11));
          const level = box.level, figure = box.golden ? box.gold : box.cookie, other = box.golden ? box.cookie : box.gold;
          other.visible = false; figure.visible = level > .03;
          box.hinge.rotation.x = -1.95 * ease(level);
          if (!figure.visible) continue;
          const spin = clamp01((time - box.booped) / .4), dizzy = spin < 1 ? spin * 11 : 0;
          figure.position.set(0, H * (-.42 + .98 * ease(level)), 0);
          figure.rotation.set(0, Math.atan2(player.x - box.x, player.z - box.z) - box.yaw + dizzy,
            frame.reducedMotion ? 0 : Math.sin(time * 9 + i) * .13 * level);
          figure.scale.setScalar((box.golden ? 1.5 : 1.3) * Math.max(.05, Math.sqrt(level)));
        }
      } });
    }

    const jumpSite = gameSite('jingle-jump');
    if (jumpSite) {
      const at = jumpSite, root = newRoot(at), game = jamboree.games['jingle-jump'] as JingleJump, k = kit();
      const y = (lx: number, lz: number): number => lift(at, at.scale, lx, lz), hub = y(0, 0);
      peppermint(k, 0, hub - .12, 0, 1.02, .5);
      peppermint(k, 0, hub + .38, 0, .62, .22, 0x2f9a5c);
      k.cylinder(0, hub + 1.05, 0, .08, .11, .95, PALETTE.gold, 8);
      k.add(starGeometry(.32, .11), PALETTE.gold, 0, hub + 1.78, 0, 1);
      for (let i = 0; i < 10; i++) {
        const a = i * TAU / 10, mid = (JUMP.inner + JUMP.arm) / 2 + .2, rim = JUMP.arm + .75;
        const tx = Math.sin(a) * mid, tz = Math.cos(a) * mid, cx = Math.sin(a + .31) * rim, cz = Math.cos(a + .31) * rim;
        peppermint(k, tx, y(tx, tz) - .05, tz, .36, .09, i % 2 ? PALETTE.redLight : 0x2f9a5c);
        if (i % 2 === 0) candyCane(k, cx, y(cx, cz), cz, .85, -(a + .31) + Math.PI / 2);
      }
      sign(k, root, at, 'Jingle Jump', 0, -(JUMP.arm + 1.7), Math.PI);
      mesh(root, k.merged('jingle-jump-set'), paint, 'jingle-jump-set');
      const arm = mesh(root, jumpArmGeometry(JUMP.arm, .13), paint, 'jingle-jump-arm');
      arm.rotation.order = 'YXZ';
      const heart = own(heartGeometry(.2));
      const hearts = [0, 1, 2].map(i => { const out = new THREE.Mesh(heart, paint); out.name = 'jingle-jump-heart'; root.add(out); out.position.set((i - 1) * .5, hub + 2.5, 0); return out; });
      let shown = 0;
      rigs.push({ site: at, root, tick(time, dt, frame, player) {
        const playing = game.status === 'playing';
        if (!playing) shown = wrap(shown + (frame.reducedMotion ? 0 : dt * .7));
        else if (time < game.pauseUntil && game.score === 0 && game.bonks === 0) shown = wrap(shown + wrap(game.angle - shown) * Math.min(1, dt * 7));
        else shown = game.angle;
        // The arm follows the lie of the land, so its bells skim the snow all the way round.
        const tip = y(Math.sin(shown) * JUMP.arm, Math.cos(shown) * JUMP.arm);
        arm.position.set(0, hub + .34, 0);
        arm.rotation.set(-Math.atan2(tip - hub, JUMP.arm), shown, 0);
        const facing = Math.atan2(player.x, player.z);
        hearts.forEach((out, i) => {
          out.visible = playing && i < game.heartsLeft;
          out.rotation.y = facing; out.position.y = hub + 2.5 + (frame.reducedMotion ? 0 : Math.sin(time * 3 + i) * .08);
        });
        if (playing && !frame.reducedMotion && Math.random() < dt * 22) {
          glints.emit({ ...toWorld(root, Math.sin(shown) * JUMP.arm, tip + .34, Math.cos(shown) * JUMP.arm), life: .5, size: .13 * S, colour: 0xffe08a, twinkle: 14 });
        }
      } });
    }

    const crackerSite = gameSite('great-cracker');
    if (crackerSite) {
      const at = crackerSite, root = newRoot(at), game = jamboree.games['great-cracker'] as GreatCracker, k = kit();
      const base = lift(at, at.scale, 0, 0), rest = base + 1.05;
      for (const side of [-1, 1]) {
        // Candy trestles cradle the cracker.
        k.rod([side * .85, base, -.7], [side * .85, base + .95, .7], .055, PALETTE.redLight, 6);
        k.rod([side * .85, base, .7], [side * .85, base + .95, -.7], .055, PALETTE.ivory, 6);
        peppermint(k, side * .85, base - .04, 0, .5, .08);
      }
      sign(k, root, at, 'The Great Cracker', 0, -3.6, Math.PI);
      mesh(root, k.merged('great-cracker-set'), paint, 'great-cracker-set');
      const halves = ([1, -1] as const).map(side => ({ side, part: mesh(root, crackerHalfGeometry(side), paint, 'great-cracker-half') }));
      const scattered = SWEET_WRAPS.map((_, style) => instanced(sweetGeometry(style), paint, 30, 'great-cracker-sweets-' + style, root));
      let groundFor = -Infinity, sweetGround: number[] = [], wasBurst = false, regrowAt = -Infinity;
      rigs.push({ site: at, root, tick(time, _dt, frame) {
        const burstAge = game.burst ? time - game.burstAt : -1, still = frame.reducedMotion;
        if (game.burst !== wasBurst) { if (wasBurst) regrowAt = time; wasBurst = game.burst; }
        const sinceBop = time - game.lastBop;
        const jig = !still && sinceBop < .5 && !game.burst ? Math.sin(sinceBop * 40) * .12 * Math.exp(-sinceBop * 7) : 0;
        const swell = (1 + game.bops * .045 + (sinceBop < .25 && !game.burst ? .12 * (1 - sinceBop / .25) : 0)) * pop((time - regrowAt) / .5);
        for (const { side, part } of halves) {
          const apart = burstAge >= 0 ? ease(burstAge / .6) : 0;
          part.position.set(side * apart * 2.1, rest - apart * .55, side * apart * .3);
          part.rotation.set(0, side * apart * .6, jig - side * apart * .5);
          part.scale.setScalar(Math.max(.01, swell));
        }
        for (const target of scattered) target.count = 0;
        if (game.burst) {
          if (groundFor !== game.burstAt) { groundFor = game.burstAt; sweetGround = game.sweets.map(sweet => lift(at, at.scale, sweet.x, sweet.z)); }
          const t = still ? 0 : time;
          for (const [i, sweet] of game.sweets.entries()) {
            if (sweet.taken !== undefined) continue;
            const landed = sweetGround[i] ?? 0, flight = clamp01((time - game.burstAt) / Math.max(.05, sweet.landAt - game.burstAt));
            const x = sweet.x * flight, z = sweet.z * flight;
            const height = flight < 1 ? rest + (landed + .25 - rest) * flight + Math.sin(flight * Math.PI) * 2.3 : landed + .28 + .06 * Math.sin(t * 3 + i);
            put(scattered[sweet.style % 6]!, x, height, z, t * (flight < 1 ? 9 : 1.5) + i, 1.05, flight < 1 ? t * 6 : .35);
          }
        }
        for (const target of scattered) flush(target);
      } });
    }

    const doodleSite = gameSite('sky-doodle');
    if (doodleSite) {
      const at = doodleSite, root = newRoot(at), game = jamboree.games['sky-doodle'] as SkyDoodle, k = kit();
      const y = (lx: number, lz: number): number => lift(at, at.scale, lx, lz);
      peppermint(k, 0, y(0, 0) - .05, 0, .55, .1, 0x3d9be0);
      sign(k, root, at, 'Sky Doodle', 0, -5.9, Math.PI);
      mesh(root, k.merged('sky-doodle-set'), paint, 'sky-doodle-set');
      const dots = instanced(doodleDotGeometry(), paint, 18, 'sky-doodle-dots', root);
      const lines = instanced(doodleLineGeometry(), paint, 20, 'sky-doodle-lines', root);
      let shownPath: ReturnType<typeof doodlePath> = [], heights: number[] = [], idle = -1;
      const line = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, colour: number): void => {
        if (lines.count >= lines.instanceMatrix.count) return;
        const length = Math.hypot(bx - ax, by - ay, bz - az);
        if (length < .05) return;
        pose.position.set(ax, ay, az); pose.lookAt(bx, by, bz); pose.scale.set(1, 1, length); pose.updateMatrix();
        lines.setMatrixAt(lines.count, pose.matrix); lines.setColorAt(lines.count, tint.setHex(colour)); lines.count++;
      };
      rigs.push({ site: at, root, tick(time, dt, frame, player) {
        dots.count = 0; lines.count = 0;
        const resting = game.status === 'idle', upcoming = game.plays % DOODLES.length;
        if (resting && idle !== upcoming) { idle = upcoming; shownPath = doodlePath(upcoming); heights = shownPath.map(dot => y(dot.x, dot.z)); }
        else if (!resting && shownPath !== game.path) { idle = -1; shownPath = game.path; heights = shownPath.map(dot => y(dot.x, dot.z)); }
        const path = shownPath, count = path.length - 1, done = game.status === 'done', since = done ? time - game.finishedAt : 0;
        // A finished doodle lifts off the snow and drifts up towards the stars.
        const rise = done ? since * since * .9 : 0, fade = done ? Math.max(0, 1 - since / GAME_REST) : 1, pulse = frame.reducedMotion ? 0 : time;
        const next = game.status === 'playing' ? game.next % Math.max(1, count) : resting ? 0 : -1;
        for (let i = 0; i < count; i++) {
          const dot = path[i]!, visited = !resting && (i < game.next || done);
          const size = i === next ? 1.3 + .25 * Math.sin(pulse * 6) : visited ? 1.05 * fade : .62;
          put(dots, dot.x, (heights[i] ?? 0) + rise, dot.z, pulse * (visited ? 1.5 : .4) + i, size, 0, 0, visited ? 0xffffff : resting ? 0x8fa6cf : 0xbfd5f2);
        }
        if (!resting) {
          const drawn = Math.min(path.length - 1, done ? path.length - 1 : game.next - 1);
          for (let i = 1; i <= drawn; i++) {
            const a = path[i - 1]!, b = path[i]!;
            line(a.x, (heights[i - 1] ?? 0) + .04 + rise, a.z, b.x, (heights[i] ?? 0) + .04 + rise, b.z, done ? 0xffffff : 0xfff1b0);
          }
          const last = game.next > 0 && !done ? path[game.next - 1] : undefined;
          if (last) line(last.x, (heights[game.next - 1] ?? 0) + .04, last.z, player.x, Math.max(0, player.y) + .12, player.z, 0xbfe8ff);
        }
        flush(dots); flush(lines);
        if (frame.reducedMotion) return;
        const target = next >= 0 ? path[next] : undefined;
        if (target && Math.random() < dt * 12) {
          glints.emit({ ...toWorld(root, target.x + (Math.random() - .5) * .5, (heights[next] ?? 0) + .1, target.z + (Math.random() - .5) * .5), vy: (1.5 + Math.random() * 1.5) * S,
            life: 1.1, size: .12 * S, colour: resting ? 0xbfe8ff : 0xffe27a, twinkle: 16 });
        }
        if (done && Math.random() < dt * 40 && count > 0) {
          const dot = path[Math.floor(Math.random() * count)]!;
          stars.emit({ ...toWorld(root, dot.x, rise + .3, dot.z), vy: .8 * S, life: .9, size: .2 * S * fade, colour: Math.random() < .5 ? 0xffe27a : 0xffffff, twinkle: 12, spin: 4 });
        }
      } });
    }

    const playerLocal = new THREE.Vector3();
    return (frame, time, dt) => {
      updateSweets(frame, time, dt);
      updateCanes(frame, time, dt);
      const open = jamboree.open;
      party.visible = open;
      if (open) {
        updateCrowd(frame, time, dt);
        const reach = (allowance >= .8 ? 110 : 80) * S;
        for (const rig of rigs) {
          const distance = Math.hypot(frame.view.x - rig.site.position.x, frame.view.z - rig.site.position.z);
          const playing = jamboree.games[rig.site.id].status !== 'idle';
          rig.root.visible = playing || distance < rig.site.radius + reach;
          if (!rig.root.visible) continue;
          rig.root.scale.setScalar(rig.site.scale * Math.max(.001, pop((time - openAt - 1) / .7)));
          rig.tick(time, dt, frame, toLocal(rig.site, frame.player, playerLocal));
        }
        if (star && plaza) {
          star.rotation.y = frame.reducedMotion ? 0 : time * .7;
          const near = Math.hypot(frame.view.x - plaza.position.x, frame.view.z - plaza.position.z) < 90 * S;
          if (near && !frame.reducedMotion && Math.random() < dt * 9) {
            glints.emit({ x: plaza.position.x + (Math.random() - .5) * 1.4 * S, y: plaza.position.y + (STAR_HEIGHT + (Math.random() - .5) * 1.2) * S,
              z: plaza.position.z + (Math.random() - .5) * 1.4 * S, vy: -.9 * S, life: 1.8, size: .13 * S, colour: Math.random() < .6 ? 0xffe08a : 0xffffff, twinkle: 18 });
          }
        }
        // After dark the Snowgoat sends up a few fireworks of its own for anyone close enough to see.
        if (plaza && !frame.reducedMotion && darkness > .6 && time >= nextShow) {
          const distance = Math.hypot(frame.player.x - plaza.position.x, frame.player.z - plaza.position.z);
          nextShow = time + 12 + Math.random() * 10;
          if (distance < 170 * S) launch({ x: plaza.position.x, y: plaza.position.y + 11 * S, z: plaza.position.z }, time, 1 + Math.floor(Math.random() * 2), 9, 13, undefined, distance < 40 * S);
        }
      }
    };
  }
  let festival: ReturnType<typeof buildFestival> | undefined;

  /* ───────────────────────── The frame ───────────────────────── */

  function update(frame: JamboreeFrame): void {
    const time = frame.time, dt = lastTime < 0 ? 0 : THREE.MathUtils.clamp(time - lastTime, 0, .1);
    lastTime = time;
    const companion = frame.companions && !!jamboree.ledger.equipped;
    group.visible = frame.active || companion || !!pet;
    if (!group.visible) return;
    festive.visible = frame.active;
    clock.value = frame.reducedMotion ? 0 : time;
    darkness = nightAmount(frame.phase);
    glow.value = .3 + .85 * darkness;
    updateFollower(frame, time, dt);
    if (frame.active) {
      (festival ??= buildFestival())(frame, time, dt);
      updateShells(time);
    }
    for (const sparks of pools) sparks.update(dt, time);
  }

  function cue(c: JamboreeCue): void {
    if (!group.visible) return;
    const p = c.position, up = (metres: number): Vec3 => ({ x: p.x, y: p.y + metres * S, z: p.z });
    switch (c.type) {
      case 'open':
        openAt = c.time;
        launch(up(11), c.time + .6, 9, 10, 14);
        confettiBurst(up(10), 140, 9);
        starBurst(up(10), [0xffd36e, 0xffffff, 0xc9a0ff], 60, 8);
        break;
      case 'sweet': {
        const colours = c.kind === 'cane' ? [0xe8505b, 0xffffff, 0x63c98a] : [SWEET_WRAPS[(c.note ?? 0) % 6]![0], 0xffffff, 0xffe08a];
        sparkle(up(.6), colours, c.kind === 'cane' ? 18 : 12, 3.4);
        starBurst(up(.7), colours, c.kind === 'cane' ? 8 : 4, 3.5);
        break;
      }
      case 'stocking':
        confettiBurst(up(1.1), 46, 5.5);
        starBurst(up(1.1), [0xffd36e, 0xffffff, 0xe8505b], 18, 5);
        burst(jellies, up(1), 14, { speed: 3.4, up: 3, life: 1.1, size: .2, colours: JELLY, gravity: 9, spin: 5 });
        break;
      case 'set':
        starBurst(up(1.2), [0xffd36e, 0xffffff, 0xffb347], 50, 7);
        launch(up(2), c.time, 3, 5, 12);
        break;
      case 'shower':
        burst(glints, up(7), 40, { speed: 5, life: 1.6, size: .16, colours: PARTY, gravity: 2, drag: 1, twinkle: 16, spread: 6 });
        break;
      case 'shower-catch': sparkle(up(.5), [0xffffff, 0xffe08a, 0xff86c5], 9, 3); break;
      case 'conga':
        starBurst(up(1), PARTY, 26, 5);
        burst(notes, up(1.2), 8, { speed: 1.6, up: 1.4, life: 1.6, size: .34, colours: PARTY, spin: .6 });
        break;
      case 'conga-boop': starBurst(up(.6), [0xffd36e, 0xffffff, 0xff86c5], 10, 4.5); snowPuff(up(.3), 4, .35); break;
      case 'conga-clear': confettiBurst(up(1.4), 90, 7); launch(up(2), c.time, 3, 4, 11); break;
      case 'cane-sprout': {
        const colours = c.critter ? CRITTERS[c.critter].stripes : PARTY;
        snowPuff(up(.3), 16, .7);
        starBurst(up(1.4), colours, 34, 6.5);
        break;
      }
      case 'cane-shake': {
        const colours = c.critter ? CRITTERS[c.critter].stripes : PARTY;
        sparkle(up(2), colours, 22, 4.5);
        snowPuff(up(.2), 5, .4);
        if (c.critter === 'bubbles') burst(bubbles, up(1.6), 12, { speed: 1.6, up: 1.2, life: 2, size: .3, colours: [0xffb3dc, 0x9af0ea, 0xffffff], grow: .5 });
        else if (c.critter === 'gumdrop') burst(jellies, up(1), 14, { speed: 3, up: 3.4, life: 1.1, size: .22, colours: JELLY, gravity: 9, spin: 5 });
        else if (c.critter === 'flurry') burst(flakes, up(2), 18, { speed: 3.4, up: 1, life: 1.5, size: .24, colours: [0xffffff, 0xcdeeff], drag: 1.2, spin: 3 });
        else starBurst(up(2), colours, 12, 4.5);
        break;
      }
      case 'critter': {
        const colours = c.critter ? CRITTERS[c.critter].stripes : PARTY;
        confettiBurst(up(2.4), 100, 8, colours);
        starBurst(up(2.4), colours, 54, 8);
        launch(up(3), c.time + .3, 4, 4, 11, colours);
        reveal = { from: new THREE.Vector3(p.x + CRITTER_CANE_TIP.x * .5 * S, p.y + CRITTER_CANE_TIP.y * S, p.z), time: c.time };
        break;
      }
      case 'game':
        switch (c.cue) {
          case 'start': burst(flakes, up(1), 16, { speed: 3, up: 1.2, life: 1.2, size: .2, colours: [0xffffff, 0xdff4ff], drag: 1.8, spin: 3 }); break;
          case 'roll': snowPuff(up(.3), 6, .4); break;
          case 'pin': snowPuff(up(.3), 3, .35); starBurst(up(.8), [0xffd36e, 0xffffff], 5, 4); break;
          case 'strike': confettiBurst(up(1.4), 90, 7.5); starBurst(up(1.4), [0xffd36e, 0xffffff, 0xe8505b], 36, 7); break;
          case 'gutter': snowPuff(up(.3), 5, .4); break;
          case 'pop': sparkle(up(1.3), c.note ? [0xffd45a, 0xffffff] : [0xffffff, 0xffe08a], c.note ? 16 : 7, 3); break;
          case 'boop': starBurst(up(1.3), [0xffd36e, 0xffffff, 0xff86c5], 12, 5); snowPuff(up(1), 3, .3); break;
          case 'hop': starBurst(up(.4), [0xffe08a, 0xffffff, 0x63c98a], 7, 4); break;
          case 'bonk': snowPuff(up(.4), 8, .45); break;
          case 'turn': burst(glints, up(1.2), 22, { speed: 5, life: .8, size: .14, colours: [0xffd36e, 0xffffff], drag: 2, ring: true, twinkle: 14 }); break;
          case 'bop': confettiBurst(up(1.2), 6 + (c.note ?? 0) * 4, 4); break;
          case 'burst':
            confettiBurst(up(1.2), 130, 9);
            starBurst(up(1.2), [0xffd36e, 0xffffff, 0xe8505b, 0x63c98a], 44, 8);
            snowPuff(up(.8), 10, .6);
            break;
          case 'gobble': sparkle(up(.4), [0xffffff, 0xffe08a, 0xff86c5], 7, 3); break;
          case 'dot': starBurst(up(.3), [0xffe27a, 0xffffff], 7, 3.6); break;
          case 'doodle': starBurst(up(2), [0xffe27a, 0xffffff, 0xbfe8ff], 70, 9); launch(up(3), c.time, 3, 5, 12, [0xffe27a, 0xffffff, 0xbfe8ff]); break;
          default: break;
        }
        break;
      case 'stamp': confettiBurst(up(1.6), 90, 7.5); launch(up(2), c.time + .2, 2, 4, 11); break;
      case 'gold': starBurst(up(1.6), [0xffd45a, 0xfff1b0, 0xffffff], 70, 8.5); launch(up(2), c.time + .2, 3, 4, 12, [0xffd45a, 0xfff1b0, 0xffffff]); break;
      case 'champion': confettiBurst(up(2), 170, 10); launch(up(3), c.time + .4, 9, 7, 13); break;
      case 'host': sparkle(up(7.2), [0xffffff, 0xffe08a, 0xbfe8ff], 20, 3.5); break;
      default: break;
    }
  }

  function updateCulling(_view: Vec3, detailScale = 1): void {
    allowance = Number.isFinite(detailScale) ? THREE.MathUtils.clamp(detailScale, .5, 1) : 1;
  }

  function dispose(): void {
    group.removeFromParent();
    if (pet) { pet.dispose(); pet = undefined; }
    geometries.forEach(g => g.dispose());
    resources.forEach(r => r.dispose());
    group.clear();
  }

  return { group, update, updateCulling, cue, dispose };
}
