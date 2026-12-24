import * as T from 'three';
import type { SoundId } from '../audio/logic';
import type { Game } from '../core/Game';
import { SparkPool } from '../core/wonder-effects';
import type { Vec3 } from '../world/types';
import { ClawScene } from './claw/ClawScene';
import { CoveScene } from './cove/CoveScene';
import { PetScene } from './cove/PetScene';
import { HomeScene } from './home/HomeScene';
import { TrailScene } from './trails/TrailScene';
import { ToyScene } from './toys/ToyScene';
import { SetScene } from './sets/SetScene';
import { CrabRig } from './Crab';
import { livingMaterial } from './finish';
import type { CoveCue } from './cove/CrabCove';
import type { Job, MissionCue, Speaker, Thing } from './Missions';
import type { Gate } from './ground';
import { makeCastle, type Castle } from './Sandcastle';
import { arrowArt, makeThing, markArt } from './ThingArt';
import { MISSIONS } from './catalogue';
import { Detail } from './things/Detail';
import { gateStyle, makeGate, type GateView } from './things/gates';
import { Kit, type ThingView } from './things/kit';

export interface MissionFrame {
  time: number;
  dt: number;
  camera: Vec3;
  /** The goat's hooves. */
  player: Vec3;
  heading: number;
  size: number;
  mounts: { readonly head: T.Object3D; readonly back: T.Object3D };
  /** Roman is out, not the goat. */
  isRoman: boolean;
  /** The player's model, for the statues in the garden. */
  goat?: T.Object3D;
  /** Raises Roman's arm for a held toy and says where his hand is. False for the goat. */
  hold?(held: boolean, out: T.Vector3): boolean;
  night: boolean;
  /** What the last picture took of the island's triangle budget, 1 being all of it. */
  load?: number;
  /** Island life is running: no match, no title screen. */
  active: boolean;
  reducedMotion: boolean;
}
export type MissionSound = (sound: SoundId, position: Vec3, intensity: number, size?: number) => void;

const { clamp } = T.MathUtils;
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const PARTY = [0xffc62e, 0xff5d8f, 0x7a4cff, 0x57d8e8, 0x9be23c];

interface Shown { thing: Thing; root: T.Object3D; view?: ThingView; job?: Job; casts?: T.Mesh[]; shaded?: boolean; castle?: Castle; away?: number; crab?: CrabRig; giggleAt?: number; dug?: number; left?: number }
interface ShownGate { view: GateView; index: number; passed: number }

const casting = (root: T.Object3D): T.Mesh[] => { const found: T.Mesh[] = []; root.traverse(o => { if (o instanceof T.Mesh && o.castShadow) found.push(o); }); return found; };
/** A strip of party paper, curled and a little twisted, the way it comes out of a popper. */
function curledStrip(): T.BufferGeometry {
  const strip = new T.PlaneGeometry(.3, 1, 3, 16), at = strip.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const t = at.getY(i), bend = t * 2.7, twist = t * .9, x = at.getX(i);
    at.setXYZ(i, x * Math.cos(twist) + .06 * t, Math.sin(bend) * .37, (1 - Math.cos(bend)) * .37 + x * Math.sin(twist));
  }
  strip.computeVertexNormals();
  return strip;
}

/** Draws whatever the missions have put into the world. The rules decide everything; nothing here can change them. */
export class MissionScene {
  readonly root = new T.Group();
  private readonly paint = livingMaterial();
  private readonly glints: SparkPool;
  private readonly paper: SparkPool;
  private readonly shown = new Map<number, Shown>();
  private readonly gates = new Map<Gate, ShownGate>();
  private readonly kit = new Kit(this.paint); private readonly worn = new Detail();
  private readonly feet = new T.Vector3();
  private readonly turned = new T.Quaternion();
  private heading?: number;
  private turning = 0;
  private readonly marks: Record<'offer' | 'ready' | 'talk', T.BufferGeometry> = { offer: markArt('offer'), ready: markArt('ready'), talk: markArt('talk') };
  private readonly pins: T.Mesh[] = [];
  private readonly arrow: T.Mesh;
  private wanted: Array<{ speaker: Speaker; kind: 'offer' | 'ready' | 'talk' }> = [];
  private lookAt = -Infinity;
  private readonly stop: () => void;
  private readonly cove?: CoveScene;
  private readonly house?: HomeScene;
  private readonly trails: TrailScene;
  private readonly toys: ToyScene;
  private readonly sets: SetScene;
  private readonly claw: ClawScene;
  private readonly pet: PetScene;

  constructor(private readonly game: Game, private readonly sound: MissionSound) {
    this.root.name = 'Missions';
    this.glints = new SparkPool('mission glints', new T.SphereGeometry(.5, 14, 10).scale(.5, 1, .5), new T.MeshBasicMaterial(), 180);
    this.paper = new SparkPool('mission confetti', curledStrip(), new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .38 }), 260);
    this.root.add(this.glints.mesh, this.paper.mesh, this.kit.root);
    this.arrow = new T.Mesh(arrowArt(), this.paint);
    this.arrow.visible = false;
    this.root.add(this.arrow);
    this.pet = new PetScene(game, this.paint, sound); this.root.add(this.pet.root);
    this.trails = new TrailScene(game, this.paint, sound); this.root.add(this.trails.root);
    this.toys = new ToyScene(game, this.paint, this.paper, this.glints); this.root.add(this.toys.root);
    this.claw = new ClawScene(game, this.kit, sound); this.root.add(this.claw.root);
    this.sets = new SetScene(game, this.kit, this.glints, this.paper, sound); this.root.add(this.sets.root);
    if (game.cove) { this.cove = new CoveScene(game, game.cove, sound); this.root.add(this.cove.root); }
    if (game.home) { this.house = new HomeScene(game, game.home, sound); this.root.add(this.house.root, ...this.house.loose); }
    const mission = (cue: MissionCue): void => this.cue(cue), cove = (cue: CoveCue): void => this.cove?.cue(cue);
    game.missions.listeners.add(mission); game.cove?.listeners.add(cove);
    this.stop = () => { game.missions.listeners.delete(mission); game.cove?.listeners.delete(cove); };
  }

  private burst(at: Vec3, count: number, power: number, colours = PARTY): void {
    const k = this.game.missions.scale;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, push = power * (.35 + .65 * Math.random());
      this.glints.emit({ x: at.x, y: at.y + .7 * k, z: at.z, vx: Math.sin(a) * push * k, vy: (1.2 + Math.random() * 1.9) * power * .8 * k, vz: Math.cos(a) * push * k,
        life: .5 + Math.random() * .45, size: (.045 + Math.random() * .055) * k, colour: colours[Math.floor(Math.random() * colours.length)]!, gravity: 6 * k, drag: 1.3, spin: 5, twinkle: 9 });
    }
  }
  /** Curled paper that bursts up, runs out of puff and flutters down. */
  private confetti(at: Vec3, count: number, power: number): void {
    const k = this.game.missions.scale;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, push = power * Math.sqrt(Math.random());
      this.paper.emit({ x: at.x, y: at.y + .8 * k, z: at.z, vx: Math.sin(a) * push * k, vy: (1.5 + Math.random() * 1.7) * power * k, vz: Math.cos(a) * push * k,
        life: 1.5 + Math.random() * 1.3, size: (.09 + Math.random() * .08) * k, colour: PARTY[Math.floor(Math.random() * PARTY.length)]!, gravity: 4.2 * k, drag: 1.7, spin: (Math.random() < .5 ? -1 : 1) * (2.5 + Math.random() * 4) });
    }
  }
  private cue(cue: MissionCue): void {
    const { type, position } = cue;
    this.sets.cue(cue);
    if (this.cove && this.game.missions.active?.giver === 'king-clawd') {
      if (type === 'item' || type === 'ready') this.cove.cheer(); else if (type === 'accept') this.cove.talk();
    }
    if (type === 'item') { this.burst(position, 14, 1.9); this.sound('wonder-catch', position, .8); }
    else if (type === 'reward') {
      this.confetti(position, 150, 3.6); this.burst(position, 40, 3);
      this.sound('wonder-fanfare', position, 1);
    }
    else if (type === 'accept') { this.confetti(position, 24, 2.3); this.burst(position, 12, 2); this.sound('wonder-gift', position, .8); }
    else if (type === 'step' || type === 'ready') { this.confetti(position, 60, 2.9); this.burst(position, 20, 2.4); this.sound('checkpoint', position, .9); }
    else if (type === 'beat') { this.burst(position, 10, 2); this.sound('wonder-catch', position, .8); }
    else if (type === 'timeout' || type === 'miss' || type === 'drop') this.sound('wonder-wrong', position, .7);
  }

  /** How hard the ground is shaking under the camera, 0–1. */
  get tremor(): number { return this.cove?.tremor ?? 0; }

  private show(thing: Thing): Shown {
    const { step, active, scale } = this.game.missions, { model } = thing, index = Math.max(0, step?.things.indexOf(thing) ?? 0);
    if (model === 'sandcastle') { const castle = makeCastle(this.paint, thing.id); return { thing, root: castle.root, castle }; }
    if (model === 'baby-crab') { const crab = new CrabRig(this.paint, false); return { thing, root: crab.root, crab }; }
    // One of Noni's records is the one worth more than the building.
    const view = makeThing(this.kit, model, { index: model === 'parcel' ? step?.done ?? 0 : index, giver: active?.giver, carried: step?.objective.kind === 'deliver', rare: model === 'record' && index === 2 }), root = new T.Group();
    root.add(view.root); root.scale.setScalar(scale);
    return { thing, root, view, job: active };
  }
  /** Puts each thing where the rules say it is. How it looks, moves and reacts is up to its own file in things/. */
  private updateThings(frame: MissionFrame): void {
    const { step, active, scale: k } = this.game.missions, { time, dt, player, heading } = frame, live = new Set<number>();
    const swing = Math.atan2(Math.sin(heading - (this.heading ?? heading)), Math.cos(heading - (this.heading ?? heading))); this.heading = heading;
    if (dt > 0) this.turning = T.MathUtils.damp(this.turning, clamp(swing / dt / 3, -1, 1), 6, dt);
    if (frame.active) for (const thing of step?.things ?? []) {
      live.add(thing.id);
      if (this.shown.has(thing.id) || thing.state === 'done') continue;
      const made = this.show(thing);
      this.shown.set(thing.id, made);
      this.root.add(made.root);
    }
    for (const [id, item] of this.shown) {
      const { thing, root, view } = item, age = Math.max(0, time - thing.at);
      if (item.castle) { this.updateCastle(id, item, item.castle, frame); continue; }
      if (item.crab) { this.updateRunaway(id, item, item.crab, frame); continue; }
      if (!view) continue;
      const p = thing.position, done = thing.state === 'done';
      // Left behind when a job is dropped or moves on: it slips away. Finished things say goodbye in their own time.
      if (frame.active && !live.has(id) && !done) item.left = (item.left ?? 0) + dt; else item.left = undefined;
      const away = apart(p, frame.camera), shaded = away < 28 * k; root.visible = frame.active && away < 90 * k;
      // Far off, a small thing's shadow is a few pixels and costs as much as the thing.
      if (shaded !== item.shaded) { item.shaded = shaded; item.casts ??= casting(root); for (const m of item.casts) m.castShadow = shaded; }
      const size = k * (item.left === undefined ? 1 : Math.max(.01, 1 - item.left / .3));
      root.scale.setScalar(thing.state === 'idle' ? size * Math.min(1, .3 + age * 3) : size);
      if (thing.state === 'held') {
        // Along the goat's back, or out in front in Roman's two hands.
        const out = (frame.isRoman ? .46 : -.4) * frame.size * k, up = (frame.isRoman ? 1.02 : .92) * frame.size * k;
        root.position.set(p.x + Math.sin(heading) * out, p.y + up, p.z - Math.cos(heading) * out); root.rotation.y = -heading;
      } else {
        root.position.set(p.x, p.y + (view.floats && !done && !frame.reducedMotion ? .16 + .08 * Math.sin(time * 2.4 + id) : 0) * k, p.z);
        root.rotation.y = -thing.yaw + (view.floats ? time * .8 : 0);
      }
      this.feet.set(player.x, player.y, player.z).sub(root.position).applyQuaternion(this.turned.copy(root.quaternion).invert()).divideScalar(k);
      const stays = view.update({ time, dt, age, state: thing.state, speed: thing.speed / k, energy: thing.energy, player: this.feet, over: active !== item.job, calm: frame.reducedMotion,
        done: step?.done ?? 0, goal: step?.goal ?? 1, clock: step?.left === undefined ? 1 : clamp(step.left / (step.limit || 1), 0, 1), roman: frame.isRoman, turn: this.turning });
      if (stays && (item.left ?? 0) < .3) continue;
      view.dispose?.(); root.removeFromParent(); this.shown.delete(id);
    }
  }
  /** Whole, then crumbling away from the blow, then a heap that the sea takes back once the job has moved on. */
  private updateCastle(id: number, item: Shown, castle: Castle, frame: MissionFrame): void {
    const { thing, root } = item, k = this.game.missions.scale, { time, player } = frame, age = time - thing.at, p = thing.position, hit = thing.state === 'done', gone = hit ? clamp((age - 14) / 2, 0, 1) : 0;
    if (gone === 1 || (!hit && !this.game.missions.step?.things.includes(thing))) { root.removeFromParent(); this.shown.delete(id); return; }
    root.visible = frame.active && apart(p, frame.camera) < 130 * k; root.position.set(p.x, p.y - .02 * k - gone * .4 * k, p.z); root.rotation.y = -thing.yaw; root.scale.setScalar(k * (hit ? 1 : Math.min(1, .3 + age * 3)));
    if (!hit) return;
    if (item.away === undefined) {
      item.away = Math.atan2(p.x - player.x, p.z - player.z) - root.rotation.y; this.sound('build-collapse', p, .5);
      for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, v = (.6 + 1.9 * Math.random()) * k; this.glints.emit({ x: p.x + Math.sin(a) * .5 * k, y: p.y + (.2 + .7 * Math.random()) * k, z: p.z + Math.cos(a) * .5 * k, vx: Math.sin(a) * v, vy: (1 + 2 * Math.random()) * k, vz: Math.cos(a) * v, life: .8, size: (.05 + .07 * Math.random()) * k, colour: i % 2 ? 0xe0bd80 : 0xb98e55, gravity: 8 * k, drag: .8 }); }
    }
    castle.crumble(clamp(age / 1.15, 0, 1), item.away);
  }
  /** Pinchy on the loose: flat out sideways, looking back over his shell and giggling bubbles. Once caught he hangs on to a leg. */
  private updateRunaway(id: number, item: Shown, crab: CrabRig, frame: MissionFrame): void {
    const { thing, root } = item, k = this.game.missions.scale, { time, dt, player, heading } = frame, p = thing.position, age = time - thing.at, caught = thing.state === 'done', running = thing.speed / k;
    if (caught ? age > 1.5 : !this.game.missions.step?.things.includes(thing)) { crab.dispose(); this.shown.delete(id); return; }
    root.visible = frame.active && apart(p, frame.camera) < 130 * k; root.scale.setScalar(.34 * k);
    if (caught) {
      const x = player.x + Math.sin(heading) * .62 * k * frame.size, z = player.z - Math.cos(heading) * .62 * k * frame.size; root.position.set(x, player.y + .12 * k * Math.abs(Math.sin(age * 9)) * Math.exp(-age * 2), z); root.rotation.y = Math.atan2(player.x - x, player.z - z);
      crab.pose(time, dt, { walk: 0, cheer: .8, open: .2, blink: age > .5 && age < 1.2 ? .8 : 0, lookUp: 1 }); return;
    }
    // Out of breath, he digs in up to his eyes and hopes nobody noticed.
    const dug = item.dug = T.MathUtils.damp(item.dug ?? 0, running < 1 ? 1 : 0, running < 1 ? 3 : 14, dt);
    root.position.set(p.x, p.y - .075 * k * dug, p.z); const side = Math.PI / 2 - thing.yaw; root.rotation.y += Math.atan2(Math.sin(side - root.rotation.y), Math.cos(side - root.rotation.y)) * Math.min(1, dt * 9);
    crab.pose(time, dt, { walk: clamp(running / 4.5, 0, 1), open: running > 2 ? .5 + .5 * Math.sin(time * 14) : 0, look: running > 1 ? -1 : .6 * Math.sin(time * 1.2), crouch: dug });
    if (running > 1.5 && time > (item.giggleAt ?? 0)) {
      item.giggleAt = time + 1.1 + Math.random(); this.sound('crab-giggle', p, .7);
      for (let i = 0; i < 6; i++) this.glints.emit({ x: p.x + (Math.random() - .5) * .3 * k, y: p.y + .35 * k, z: p.z + (Math.random() - .5) * .3 * k, vx: 0, vy: (.6 + Math.random()) * k, vz: 0, life: 1, size: (.05 + .07 * Math.random()) * k, colour: 0xdff6ff, gravity: -.6 * k, drag: 1.2 });
    }
  }
  /** The next three gates of a course, and the ones just gone through while they are still celebrating. */
  private updateGates(frame: MissionFrame): void {
    const { step, active, scale: k } = this.game.missions, gates = step?.gates ?? [], done = step?.done ?? 0, road = step?.objective.kind === 'drive', { time, dt } = frame;
    if (frame.active) for (let i = done; i < Math.min(gates.length, done + 3); i++) {
      const gate = gates[i]!, had = this.gates.get(gate); if (had && had.passed < 0) continue;
      // Sent back to an earlier gate: put up a fresh one.
      had?.view.root.removeFromParent();
      const view = makeGate(this.kit, gateStyle(active?.giver, road), road, i === gates.length - 1, i); view.root.scale.setScalar(k * (gate.size ?? 1)); this.root.add(view.root); this.gates.set(gate, { view, index: i, passed: -1 });
    }
    for (const [gate, shown] of this.gates) {
      const { view, index } = shown, p = gate.position, ours = gates[index] === gate, after = ours ? gates[index + 1] : undefined; let turn = 0;
      if (shown.passed >= 0) shown.passed += dt; else if (!ours || index < done) shown.passed = 0;
      if (after) { const x = after.position.x - p.x, z = after.position.z - p.z; turn = (x * Math.cos(gate.yaw) + z * Math.sin(gate.yaw)) / (Math.hypot(x, z) || 1); }
      view.root.visible = frame.active; view.root.position.set(p.x, p.y, p.z); view.root.rotation.y = -gate.yaw;
      if (!view.update({ time, dt, next: index === done, passed: shown.passed, turn, calm: frame.reducedMotion })) { view.root.removeFromParent(); this.gates.delete(gate); }
    }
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
      const { height, giver } = pin.speaker, p = giver && missions.whereabouts(giver) || pin.speaker.position, bob = frame.reducedMotion ? 0 : Math.sin(time * 2.6 + i) * .08;
      mesh.geometry = this.marks[pin.kind];
      mesh.position.set(p.x, p.y + height + (.35 + bob) * k, p.z);
      // They turn to the camera, so an exclamation mark is never a thin gold line.
      mesh.rotation.y = Math.atan2(camera.x - p.x, camera.z - p.z) + Math.PI + Math.sin(time * 1.3 + i) * .25;
      // The dots only help to find somebody again. Close by they would cover what he is holding up.
      const near = pin.kind === 'talk' ? clamp((apart(p, frame.player) / k - 6) / 3, 0, 1) : 1; mesh.visible = near > 0;
      mesh.scale.setScalar(near * k * clamp(apart(p, camera) / (16 * k), .75, 2.4));
    });
    const at = frame.active && missions.active && !missions.ready && !missions.step?.gates.length ? missions.target(frame.player) : undefined;
    this.arrow.visible = !!at && apart(at, camera) < 160 * k;
    if (!at || !this.arrow.visible) return;
    this.arrow.position.set(at.x, at.y + (2 + .22 * Math.sin(time * 4)) * k, at.z);
    this.arrow.rotation.y = time * 1.6;
    this.arrow.scale.setScalar(k * clamp(apart(at, camera) / (20 * k), .8, 2.6));
  }

  update(frame: MissionFrame): void {
    this.updateThings(frame);
    this.updateGates(frame);
    this.updatePins(frame);
    const site = this.game.cove?.site; if (site) this.cove?.update(frame, apart(site.tree, frame.camera));
    this.pet.update(frame, [...this.shown.values()].some(s => s.crab));
    this.house?.update(frame); this.trails.update(frame); this.toys.update(frame); this.sets.update(frame); this.claw.update(frame);
    this.kit.night = frame.night; this.kit.update(frame.dt, frame.time); this.kit.detail.update(this.root, frame.camera, frame.load);
    // Prizes being worn are sculpted the same way.
    if (frame.goat) this.worn.update(frame.goat, frame.camera, frame.load);
    this.glints.update(frame.dt, frame.time);
    this.paper.update(frame.dt, frame.time);
  }
  dispose(): void {
    this.stop(); this.sets.dispose(); this.cove?.dispose(); this.house?.dispose(); this.trails.dispose(); this.toys.dispose(); this.claw.dispose(); this.pet.dispose();
    for (const { crab, view } of this.shown.values()) { crab?.dispose(); view?.dispose?.(); }
    this.kit.dispose();
    for (const g of [...Object.values(this.marks), this.arrow.geometry]) g.dispose();
    for (const { mesh } of [this.glints, this.paper]) { mesh.geometry.dispose(); (mesh.material as T.Material).dispose(); mesh.dispose(); }
    this.paint.dispose();
    this.root.clear();
  }
}
