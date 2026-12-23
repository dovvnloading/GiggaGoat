import * as T from 'three';
import type { SoundId } from '../audio/logic';
import type { Game } from '../core/Game';
import { SparkPool } from '../core/wonder-effects';
import { terrainSurfaceHeight } from '../world/terrain';
import type { Vec3 } from '../world/types';
import { CrabRig, coconut, coconutTree, noBonkSign } from './CoveArt';
import { CLAWD, type CoveCue, type CrabCove } from './CrabCove';
import { livingMaterial } from './finish';
import type { MissionCue, Speaker, Thing } from './Missions';
import { arrowArt, gateArt, markArt, thingArt } from './ThingArt';
import { MISSIONS, type ThingModel } from './catalogue';

export interface MissionFrame {
  time: number;
  dt: number;
  camera: Vec3;
  /** The goat's hooves. */
  player: Vec3;
  heading: number;
  size: number;
  head: T.Object3D;
  /** Island life is running: no match, no title screen. */
  active: boolean;
  reducedMotion: boolean;
}
export type MissionSound = (sound: SoundId, position: Vec3, intensity: number, size?: number) => void;

const { clamp, lerp, damp, smoothstep } = T.MathUtils;
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Models look down +Z; a compass heading points along (sin, 0, -cos). */
const facing = (heading: number): number => Math.PI - heading;
const toward = (from: Vec3, to: Vec3): number => Math.atan2(to.x - from.x, to.z - from.z);
const swing = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const PARTY = [0xffc62e, 0xff5d8f, 0x7a4cff, 0x57d8e8, 0x9be23c];
const water = [0xffffff, 0xbdf0ff, 0x7fdcf2], sand = [0xf7db99, 0xe9c47c];

function boardWords(): T.MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 218;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#3b1d2a'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '700 44px Georgia, serif'; c.fillText('PLEASE DO NOT', 256, 40);
  c.font = '900 84px Georgia, serif'; c.fillText('HEADBUTT', 256, 112);
  c.font = '700 44px Georgia, serif'; c.fillText('THE COCONUT TREE', 256, 182);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  return new T.MeshStandardMaterial({ map, transparent: true, roughness: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}
function release(root: T.Object3D): void {
  root.traverse(node => { if (node instanceof T.Mesh) node.geometry.dispose(); });
}

interface LooseNut { mesh: T.Mesh; grown: T.Mesh; velocity: T.Vector3; spin: number; until: number }

/** King Clawd's beach: the tree, the sign that has never worked, and the king himself. */
class CoveScene {
  readonly root = new T.Group();
  private readonly paint = livingMaterial();
  private readonly shell = livingMaterial();
  private readonly king: CrabRig;
  private readonly tree: ReturnType<typeof coconutTree>;
  private readonly words = boardWords();
  private readonly loose: LooseNut[] = [];
  private before = 0;
  private landedAt = -Infinity;
  private cheerUntil = -Infinity;
  private bubble = 0;
  private turned = false;

  constructor(private readonly game: Game, private readonly cove: CrabCove, private readonly dots: SparkPool) {
    const { tree, heading, scale: k } = cove.site;
    this.root.name = 'King Clawd’s cove';
    this.tree = coconutTree(this.paint);
    this.tree.root.position.set(tree.x, tree.y, tree.z);
    // The bark is dented on the inland side, where a goat would line up, and the crown hangs over the sea.
    this.tree.root.rotation.y = -heading;
    this.tree.root.scale.setScalar(k);
    const sign = noBonkSign(this.paint, this.words), side = 2.3 * k, back = 1.1 * k;
    const x = tree.x + Math.cos(heading) * side - Math.sin(heading) * back, z = tree.z + Math.sin(heading) * side + Math.cos(heading) * back;
    sign.position.set(x, terrainSurfaceHeight(game.island, x, z), z);
    sign.rotation.y = -heading + .18;
    sign.scale.setScalar(k);
    this.king = new CrabRig(this.shell, true);
    this.king.root.scale.setScalar(CLAWD.radius * k);
    this.king.root.visible = false;
    this.root.add(this.tree.root, sign, this.king.root);
  }

  cue(cue: CoveCue): void {
    const { scale: k } = this.cove.site, time = this.game.physics.time;
    if (cue.type === 'bonk') this.shake();
    if (cue.type === 'land') {
      this.landedAt = time;
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4, v = (1.8 + (i % 4) * .7) * k;
        this.dots.emit({ x: cue.position.x + Math.sin(a) * 1.6 * k, y: cue.position.y + .15 * k, z: cue.position.z + Math.cos(a) * 1.6 * k,
          vx: Math.sin(a) * v, vy: (1.2 + i % 3) * k, vz: Math.cos(a) * v, life: .9, size: (.2 + i % 3 * .08) * k, colour: sand[i % 2]!, gravity: 6 * k, drag: 1.6 });
      }
    }
  }
  cheer(): void { this.cheerUntil = this.game.physics.time + 4; }

  private shake(): void {
    const { tree, scale: k } = this.cove.site, time = this.game.physics.time, at = new T.Vector3();
    let dropped = 0;
    for (const grown of this.tree.nuts) {
      if (dropped === 2 || !grown.visible) continue;
      dropped++;
      grown.getWorldPosition(at);
      grown.visible = false;
      const mesh = coconut(this.paint), a = this.loose.length * 2.1 + time;
      mesh.position.copy(at);
      mesh.scale.setScalar(k);
      this.root.add(mesh);
      this.loose.push({ mesh, grown, velocity: new T.Vector3(Math.sin(a) * 1.5 * k, .6 * k, Math.cos(a) * 1.5 * k), spin: 5 + dropped, until: time + 9 });
    }
    this.tree.crown.getWorldPosition(at);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      this.dots.emit({ x: at.x + Math.sin(a) * 1.3 * k, y: at.y - .2 * k, z: at.z + Math.cos(a) * 1.3 * k, vx: Math.sin(a) * k, vy: .4 * k, vz: Math.cos(a) * k,
        life: 1.7, size: .13 * k, colour: i % 2 ? 0x8fd158 : 0x57b04b, gravity: 2.4 * k, drag: 1.4, spin: 6 });
      if (i < 8) this.dots.emit({ x: tree.x, y: tree.y + k, z: tree.z, vx: Math.sin(a) * 2 * k, vy: 1.4 * k, vz: Math.cos(a) * 2 * k, life: .5, size: .1 * k, colour: 0xa9764a, gravity: 7 * k });
    }
  }
  private splash(x: number, z: number, strength: number): void {
    const k = this.cove.site.scale, y = this.game.water.seaLevel;
    for (let i = 0; i < 70; i++) {
      const a = i * 2.4, ring = (.5 + (i % 7) * .28) * k, v = (1.2 + (i % 5) * .55) * k * strength;
      this.dots.emit({ x: x + Math.sin(a) * ring, y, z: z + Math.cos(a) * ring, vx: Math.sin(a) * v, vy: (3.4 + (i % 6) * 1.05) * k * strength, vz: Math.cos(a) * v,
        life: 1.35, size: (.14 + (i % 4) * .07) * k, colour: water[i % 3]!, gravity: 9.2 * k, drag: .3 });
    }
  }

  update(frame: MissionFrame, distance: number): void {
    const { cove, king } = this, { bed, stand, heading, scale: k } = cove.site, { time, dt, player } = frame;
    this.root.visible = distance < 210 * k;
    if (!this.root.visible) { this.before = cove.rise; return; }
    // Bonk: the whole tree shudders, the crown most of all.
    const age = time - cove.shaken, shudder = age < 3 ? Math.exp(-age * 2.3) * Math.sin(age * 24) : 0, breeze = frame.reducedMotion ? 0 : .025;
    this.tree.crown.rotation.set(shudder * .2 + Math.sin(time * 1.1) * breeze, Math.sin(time * .7) * breeze, shudder * .13 + Math.sin(time * .9 + 1) * breeze);
    this.tree.root.rotation.x = shudder * .035;
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const nut = this.loose[i]!, p = nut.mesh.position;
      nut.velocity.y -= 14 * k * dt;
      p.addScaledVector(nut.velocity, dt);
      const floor = terrainSurfaceHeight(this.game.island, p.x, p.z) + .2 * k;
      if (p.y < floor) {
        p.y = floor;
        nut.velocity.set(nut.velocity.x * .6, Math.abs(nut.velocity.y) > 1.2 * k ? -nut.velocity.y * .42 : 0, nut.velocity.z * .6);
        nut.spin *= .6;
      }
      nut.mesh.rotation.x += nut.spin * dt; nut.mesh.rotation.z += nut.spin * .6 * dt;
      nut.mesh.scale.setScalar(k * clamp((nut.until - time) * 2, 0, 1));
      if (time < nut.until) continue;
      nut.grown.visible = true;
      release(nut.mesh); nut.mesh.removeFromParent();
      this.loose.splice(i, 1);
    }
    for (const nut of this.tree.nuts) nut.scale.setScalar(nut.visible ? damp(nut.scale.x, 1, 4, dt) : .01);

    const sea = this.game.water.seaLevel, rise = cove.rise;
    if (!rise) {
      king.root.visible = false;
      // A slow string of bubbles gives away that something is asleep down there.
      this.bubble -= dt;
      if (frame.active && distance < 90 * k && this.bubble <= 0) {
        this.bubble = .32 + (Math.floor(time * 3) % 4) * .16;
        const a = time * 5;
        this.dots.emit({ x: bed.x + Math.sin(a) * .5 * k, y: sea - .05 * k, z: bed.z + Math.cos(a) * .5 * k, vy: .3 * k, life: .9, size: (.12 + .05 * Math.sin(a * 3)) * k, colour: 0xe8fbff, grow: .5 });
      }
      this.before = 0;
      return;
    }
    // He surges straight up out of the sea bed, then scuttles sideways up to the water's edge.
    const surge = smoothstep(rise, 0, .42), stroll = smoothstep(rise, .3, 1), at = king.root.position;
    at.set(lerp(bed.x, stand.x, stroll), lerp(lerp(bed.y - 1.5 * k, bed.y, surge), stand.y, stroll), lerp(bed.z, stand.z, stroll));
    if ((this.before < .16 && rise >= .16) || (this.before > .3 && rise <= .3)) this.splash(at.x, at.z, rise > this.before ? 1.15 : .8);
    if (rise > .16 && rise < .9 && !frame.reducedMotion) for (let i = 0; i < 2; i++) {
      const a = time * 31 + i * 3;
      this.dots.emit({ x: at.x + Math.sin(a) * 1.9 * k, y: at.y + (1.5 + Math.sin(a * 2)) * k, z: at.z + Math.cos(a) * 1.5 * k, vy: -.4 * k, life: .7, size: .1 * k, colour: water[i]!, gravity: 9 * k });
    }
    const near = Math.hypot(player.x - stand.x, player.z - stand.z) / k, inland = facing(heading + Math.PI);
    const want = rise < .78 ? inland + Math.PI / 2 : near < 16 ? toward(at, player) : inland;
    if (!this.turned) { king.root.rotation.y = want; this.turned = true; }
    king.root.rotation.y += swing(king.root.rotation.y, want) * Math.min(1, dt * 4.5);
    king.root.visible = distance < 170 * k;
    const landed = time - this.landedAt, cheer = Math.max(time < this.cheerUntil ? 1 : 0, landed < 1.5 ? Math.sin(landed / 1.5 * Math.PI) : 0);
    const chatting = near < 7 && frame.active ? .35 + .35 * Math.sin(time * 7) : 0;
    king.pose(time, dt, { walk: rise < 1 ? .9 : 0, cheer, open: Math.max(cheer * (.5 + .5 * Math.sin(time * 15)), chatting) });
    // Dripping when he arrives. The sun dries him off, mostly.
    this.shell.wet.value = rise < 1 ? 1 : damp(this.shell.wet.value, .3, .12, dt);
    this.before = rise;
    if (!cove.awake && rise < .05) this.turned = false;
  }
  dispose(): void {
    release(this.root);
    this.words.map?.dispose(); this.words.dispose(); this.paint.dispose(); this.shell.dispose();
    this.root.clear();
  }
}

interface Shown { thing: Thing; root: T.Object3D; rig?: CrabRig }

/** Draws whatever the missions have put into the world. The rules decide everything; nothing here can change them. */
export class MissionScene {
  readonly root = new T.Group();
  private readonly paint = livingMaterial();
  private readonly dots: SparkPool;
  private readonly glints: SparkPool;
  private readonly cove?: CoveScene;
  private readonly shapes = new Map<ThingModel, T.BufferGeometry>();
  private readonly shown = new Map<number, Shown>();
  private readonly gates: T.Mesh[] = [];
  private readonly gateShapes: Partial<Record<'road' | 'path', T.BufferGeometry>> = {};
  private readonly marks: Record<'offer' | 'ready' | 'talk', T.BufferGeometry> = { offer: markArt('offer'), ready: markArt('ready'), talk: markArt('talk') };
  private readonly pins: T.Mesh[] = [];
  private readonly arrow: T.Mesh;
  private wanted: Array<{ speaker: Speaker; kind: 'offer' | 'ready' | 'talk' }> = [];
  private lookAt = -Infinity;
  private pet?: CrabRig;
  private readonly spot = new T.Vector3();
  private readonly stop: () => void;

  constructor(private readonly game: Game, private readonly sound: MissionSound) {
    this.root.name = 'Missions';
    this.dots = new SparkPool('mission drops', new T.IcosahedronGeometry(.5, 1), new T.MeshStandardMaterial({ roughness: .3 }), 300);
    this.glints = new SparkPool('mission glints', new T.OctahedronGeometry(.5).scale(.6, 1, .6), new T.MeshBasicMaterial(), 180);
    this.root.add(this.dots.mesh, this.glints.mesh);
    if (game.cove) { this.cove = new CoveScene(game, game.cove, this.dots); this.root.add(this.cove.root); }
    this.arrow = new T.Mesh(arrowArt(), this.paint);
    this.arrow.visible = false;
    this.root.add(this.arrow);
    const mission = (cue: MissionCue): void => this.cue(cue);
    const cove = (cue: CoveCue): void => {
      this.cove?.cue(cue);
      if (cue.type === 'bonk') this.sound('trampoline', cue.position, .7);
      if (cue.type === 'rise') this.sound('wonder-boom', cue.position, .9, 2);
      if (cue.type === 'land') this.sound('wonder-fanfare', cue.position, .8, 1.6);
    };
    game.missions.listeners.add(mission);
    game.cove?.listeners.add(cove);
    this.stop = () => { game.missions.listeners.delete(mission); game.cove?.listeners.delete(cove); };
  }

  private burst(at: Vec3, count: number, power: number, colours = PARTY): void {
    const k = this.game.missions.scale;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4, up = 1.6 + (i % 5) * .7;
      this.glints.emit({ x: at.x, y: at.y + .7 * k, z: at.z, vx: Math.sin(a) * power * k, vy: up * power * .8 * k, vz: Math.cos(a) * power * k,
        life: .7 + (i % 4) * .18, size: (.12 + (i % 3) * .06) * k, colour: colours[i % colours.length]!, gravity: 6 * k, drag: 1.1, spin: 7, twinkle: 9 });
    }
  }
  private cue(cue: MissionCue): void {
    const { type, position } = cue;
    if (type === 'item') { this.burst(position, 14, 1.9); this.sound('wonder-catch', position, .8); }
    else if (type === 'reward') {
      this.burst(position, 90, 3.6);
      this.sound('wonder-fanfare', position, 1);
      const { cove } = this.game;
      if (cove && Math.hypot(position.x - cove.position.x, position.z - cove.position.z) < 14 * this.game.missions.scale) this.cove?.cheer();
    }
    else if (type === 'accept') { this.burst(position, 20, 2.2); this.sound('wonder-gift', position, .8); }
    else if (type === 'step' || type === 'ready') { this.burst(position, 30, 2.6); this.sound('checkpoint', position, .9); }
    else if (type === 'beat') { this.burst(position, 10, 2); this.sound('wonder-catch', position, .8); }
    else if (type === 'timeout' || type === 'miss' || type === 'drop') this.sound('wonder-wrong', position, .7);
  }

  private shape(model: Exclude<ThingModel, 'baby-crab'>): T.BufferGeometry {
    let g = this.shapes.get(model);
    if (!g) this.shapes.set(model, g = thingArt(model));
    return g;
  }
  private show(thing: Thing): Shown {
    if (thing.model === 'baby-crab') { const rig = new CrabRig(this.paint, false); return { thing, rig, root: rig.root }; }
    const mesh = new T.Mesh(this.shape(thing.model), this.paint);
    mesh.castShadow = mesh.receiveShadow = true;
    return { thing, root: mesh };
  }
  private updateThings(frame: MissionFrame): void {
    const { step, scale: k } = this.game.missions, { time, dt } = frame, live = new Set<number>();
    const kind = step?.objective.kind;
    if (frame.active) for (const thing of step?.things ?? []) {
      live.add(thing.id);
      if (this.shown.has(thing.id) || thing.state === 'done') continue;
      const made = this.show(thing);
      this.shown.set(thing.id, made);
      this.root.add(made.root);
    }
    for (const [id, { thing, root, rig }] of this.shown) {
      const age = time - thing.at, popping = thing.state === 'done' && age < .32;
      if (!popping && (!live.has(id) || thing.state === 'done')) {
        root.removeFromParent();
        if (rig) release(root);
        this.shown.delete(id);
        continue;
      }
      const p = thing.position, running = thing.speed / k, hop = kind === 'chase' && !rig ? Math.abs(Math.sin(time * 11 + id)) * Math.min(.22, running * .05) : 0;
      const floating = kind === 'gather' && !frame.reducedMotion ? .16 + .08 * Math.sin(time * 2.4 + id) : 0;
      root.visible = apart(p, frame.camera) < 130 * k;
      const pop = popping ? (1 + 1.3 * age) * (1 - (age / .32) ** 3) : Math.min(1, .3 + age * 3);
      if (thing.state === 'held') {
        // The parcel rides on the goat's back, swaying a little.
        root.position.set(p.x, p.y + 1.62 * frame.size * k, p.z);
        root.rotation.set(Math.sin(time * 6) * .05, -frame.heading, Math.sin(time * 5) * .06);
      } else {
        root.position.set(p.x, p.y + (floating + hop) * k, p.z);
        root.rotation.y = rig ? facing(thing.yaw) : -thing.yaw + (kind === 'gather' ? time * .8 : 0);
      }
      root.scale.setScalar((rig ? .34 : 1) * k * Math.max(.01, pop));
      rig?.pose(time + id, dt, { walk: Math.min(1, running / 4), open: running > 2 ? .5 + .5 * Math.sin(time * 14 + id) : 0 });
    }
  }
  private updateGates(frame: MissionFrame): void {
    const { step, scale: k } = this.game.missions, gates = frame.active ? step?.gates.slice(step.done, step.done + 3) ?? [] : [];
    const road = step?.objective.kind === 'drive' ? 'road' : 'path';
    while (this.gates.length < gates.length) {
      const mesh = new T.Mesh(undefined, this.paint);
      mesh.castShadow = true;
      this.gates.push(mesh); this.root.add(mesh);
    }
    this.gates.forEach((mesh, i) => {
      const gate = gates[i];
      mesh.visible = !!gate;
      if (!gate) return;
      mesh.geometry = this.gateShapes[road] ??= gateArt(road === 'road');
      mesh.position.set(gate.position.x, gate.position.y, gate.position.z);
      mesh.rotation.y = -gate.yaw;
      mesh.scale.setScalar(k * (i ? .82 : 1 + .03 * Math.sin(frame.time * 5)));
    });
  }
  /** Everyone with work going: the named islanders first, then the locals with odd jobs. */
  private looking(): Speaker[] {
    const { missions } = this.game;
    return [...MISSIONS.flatMap(m => missions.done.has(m.giver) ? [] : missions.speaker(m.giver) ?? []), ...missions.helpWanted];
  }
  private updatePins(frame: MissionFrame): void {
    const { missions } = this.game, k = missions.scale, { time, camera } = frame;
    if (time - this.lookAt > .3 || time < this.lookAt) {
      this.lookAt = time;
      const { active, ready } = missions, giver = active?.giver && missions.speaker(active.giver);
      this.wanted = !frame.active ? [] : active ? (giver ? [{ speaker: giver, kind: ready ? 'ready' : 'talk' }] : []) :
        this.looking().map(speaker => ({ speaker, kind: 'offer' as const, d: apart(speaker.position, camera) }))
          .filter(w => w.d < 75 * k).sort((a, b) => a.d - b.d).slice(0, 8);
    }
    while (this.pins.length < this.wanted.length) { const mesh = new T.Mesh(this.marks.offer, this.paint); this.pins.push(mesh); this.root.add(mesh); }
    this.pins.forEach((mesh, i) => {
      const pin = frame.active ? this.wanted[i] : undefined;
      mesh.visible = !!pin;
      if (!pin) return;
      const { position: p, height } = pin.speaker, bob = frame.reducedMotion ? 0 : Math.sin(time * 2.6 + i) * .08;
      mesh.geometry = this.marks[pin.kind];
      mesh.position.set(p.x, p.y + height + (.35 + bob) * k, p.z);
      // They turn to the camera, so an exclamation mark is never a thin gold line.
      mesh.rotation.y = Math.atan2(camera.x - p.x, camera.z - p.z) + Math.PI + Math.sin(time * 1.3 + i) * .25;
      mesh.scale.setScalar(k * clamp(apart(p, camera) / (16 * k), .75, 2.4));
    });
    const at = frame.active && missions.active && !missions.ready && !missions.step?.gates.length ? missions.target(frame.player) : undefined;
    this.arrow.visible = !!at && apart(at, camera) < 160 * k;
    if (!at || !this.arrow.visible) return;
    this.arrow.position.set(at.x, at.y + (2 + .22 * Math.sin(time * 4)) * k, at.z);
    this.arrow.rotation.y = time * 1.6;
    this.arrow.scale.setScalar(k * clamp(apart(at, camera) / (20 * k), .8, 2.6));
  }
  private updatePet(frame: MissionFrame): void {
    const pet = this.game.missions.pet, k = this.game.missions.scale, { time, dt } = frame;
    if (!pet || !frame.active) { if (this.pet) this.pet.root.visible = false; return; }
    if (!this.pet) { this.pet = new CrabRig(this.paint, false); this.root.add(this.pet.root); }
    const { root } = this.pet, age = time - pet.snapAt, hop = age < .4 ? Math.sin(age / .4 * Math.PI) : 0;
    root.visible = true;
    if (pet.carried) {
      frame.head.getWorldPosition(this.spot);
      root.position.set(this.spot.x, this.spot.y + (.2 * frame.size + .3 * hop) * k, this.spot.z);
      root.rotation.y = facing(frame.heading);
      root.scale.setScalar(.25 * k * frame.size);
    } else {
      const p = pet.position;
      root.position.set(p.x, p.y + .45 * hop * k, p.z);
      root.rotation.y = facing(pet.yaw);
      root.scale.setScalar(.34 * k);
    }
    this.pet.pose(time, dt, { walk: pet.carried ? 0 : Math.min(1, pet.speed / (6 * k)), open: hop, cheer: hop * .7 });
  }

  update(frame: MissionFrame): void {
    const site = this.game.cove?.site;
    if (site) this.cove?.update(frame, apart(site.tree, frame.camera));
    this.updateThings(frame);
    this.updateGates(frame);
    this.updatePins(frame);
    this.updatePet(frame);
    this.dots.update(frame.dt, frame.time);
    this.glints.update(frame.dt, frame.time);
  }
  dispose(): void {
    this.stop();
    this.cove?.dispose();
    for (const g of [...this.shapes.values(), ...Object.values(this.gateShapes), ...Object.values(this.marks), this.arrow.geometry]) g.dispose();
    for (const pool of [this.dots, this.glints]) { pool.mesh.geometry.dispose(); (pool.mesh.material as T.Material).dispose(); pool.mesh.dispose(); }
    if (this.pet) release(this.pet.root);
    for (const { rig, root } of this.shown.values()) if (rig) release(root);
    this.paint.dispose();
    this.root.clear();
  }
}
