import * as T from 'three';
import type { SoundId } from '../audio/logic';
import type { Game } from '../core/Game';
import { SparkPool } from '../core/wonder-effects';
import type { Vec3 } from '../world/types';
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

const { clamp } = T.MathUtils;
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const PARTY = [0xffc62e, 0xff5d8f, 0x7a4cff, 0x57d8e8, 0x9be23c];

interface Shown { thing: Thing; root: T.Object3D }

/** Draws whatever the missions have put into the world. The rules decide everything; nothing here can change them. */
export class MissionScene {
  readonly root = new T.Group();
  private readonly paint = livingMaterial();
  private readonly glints: SparkPool;
  private readonly shapes = new Map<ThingModel, T.BufferGeometry>();
  private readonly shown = new Map<number, Shown>();
  private readonly gates: T.Mesh[] = [];
  private readonly gateShapes: Partial<Record<'road' | 'path', T.BufferGeometry>> = {};
  private readonly marks: Record<'offer' | 'ready' | 'talk', T.BufferGeometry> = { offer: markArt('offer'), ready: markArt('ready'), talk: markArt('talk') };
  private readonly pins: T.Mesh[] = [];
  private readonly arrow: T.Mesh;
  private wanted: Array<{ speaker: Speaker; kind: 'offer' | 'ready' | 'talk' }> = [];
  private lookAt = -Infinity;
  private readonly stop: () => void;

  constructor(private readonly game: Game, private readonly sound: MissionSound) {
    this.root.name = 'Missions';
    this.glints = new SparkPool('mission glints', new T.OctahedronGeometry(.5).scale(.6, 1, .6), new T.MeshBasicMaterial(), 180);
    this.root.add(this.glints.mesh);
    this.arrow = new T.Mesh(arrowArt(), this.paint);
    this.arrow.visible = false;
    this.root.add(this.arrow);
    const mission = (cue: MissionCue): void => this.cue(cue);
    game.missions.listeners.add(mission);
    this.stop = () => { game.missions.listeners.delete(mission); };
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
    }
    else if (type === 'accept') { this.burst(position, 20, 2.2); this.sound('wonder-gift', position, .8); }
    else if (type === 'step' || type === 'ready') { this.burst(position, 30, 2.6); this.sound('checkpoint', position, .9); }
    else if (type === 'beat') { this.burst(position, 10, 2); this.sound('wonder-catch', position, .8); }
    else if (type === 'timeout' || type === 'miss' || type === 'drop') this.sound('wonder-wrong', position, .7);
  }

  private shape(model: ThingModel): T.BufferGeometry {
    let g = this.shapes.get(model);
    if (!g) this.shapes.set(model, g = thingArt(model));
    return g;
  }
  private show(thing: Thing): Shown {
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
    for (const [id, { thing, root }] of this.shown) {
      const age = time - thing.at, popping = thing.state === 'done' && age < .32;
      if (!popping && (!live.has(id) || thing.state === 'done')) {
        root.removeFromParent();
        this.shown.delete(id);
        continue;
      }
      const p = thing.position, running = thing.speed / k, hop = kind === 'chase' ? Math.abs(Math.sin(time * 11 + id)) * Math.min(.22, running * .05) : 0;
      const floating = kind === 'gather' && !frame.reducedMotion ? .16 + .08 * Math.sin(time * 2.4 + id) : 0;
      root.visible = apart(p, frame.camera) < 130 * k;
      const pop = popping ? (1 + 1.3 * age) * (1 - (age / .32) ** 3) : Math.min(1, .3 + age * 3);
      if (thing.state === 'held') {
        // The parcel rides on the goat's back, swaying a little.
        root.position.set(p.x, p.y + 1.62 * frame.size * k, p.z);
        root.rotation.set(Math.sin(time * 6) * .05, -frame.heading, Math.sin(time * 5) * .06);
      } else {
        root.position.set(p.x, p.y + (floating + hop) * k, p.z);
        root.rotation.y = -thing.yaw + (kind === 'gather' ? time * .8 : 0);
      }
      root.scale.setScalar(k * Math.max(.01, pop));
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

  update(frame: MissionFrame): void {
    this.updateThings(frame);
    this.updateGates(frame);
    this.updatePins(frame);
    this.glints.update(frame.dt, frame.time);
  }
  dispose(): void {
    this.stop();
    for (const g of [...this.shapes.values(), ...Object.values(this.gateShapes), ...Object.values(this.marks), this.arrow.geometry]) g.dispose();
    this.glints.mesh.geometry.dispose(); (this.glints.mesh.material as T.Material).dispose(); this.glints.mesh.dispose();
    this.paint.dispose();
    this.root.clear();
  }
}
