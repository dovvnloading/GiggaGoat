import * as T from 'three';
import type { Game } from '../../core/Game';
import type { SparkPool } from '../../core/wonder-effects';
import { CREW } from '../../core/IslandCrew';
import { MissionGround } from '../ground';
import type { Job, MissionCue } from '../Missions';
import type { MissionFrame, MissionSound } from '../MissionScene';
import type { Kit } from '../things/kit';
import type { Vec2, Vec3 } from '../../world/types';
import { SETS } from './index';
import { Puppet } from './Puppet';
import type { MissionSet, SetTools } from './set';

interface Up { set: MissionSet; job: Job; age: number; over: number; paid: boolean; puppets: Map<string, Puppet> }

/** Puts up the scenery for the job in progress, and leaves the last one standing until it has packed itself away. */
export class SetScene {
  readonly root = new T.Group();
  private readonly up: Up[] = []; private readonly ground: MissionGround; private readonly tried = new WeakSet<Job>();
  constructor(private readonly game: Game, private readonly kit: Kit, private readonly glints: SparkPool, private readonly paper: SparkPool, private readonly sound: MissionSound) {
    this.root.name = 'mission sets'; this.ground = new MissionGround(game);
  }
  cue(cue: MissionCue): void {
    const { active } = this.game.missions;
    if (cue.type === 'reward' || cue.type === 'giveup') for (const u of this.up) if (u.over < 0) { u.over = 0; u.paid = cue.type === 'reward'; }
    for (const u of this.up) if (u.job === active || u.over === 0) u.set.cue?.(cue);
  }
  update(frame: MissionFrame): void {
    const { active, step, stepIndex, ready, scale: k } = this.game.missions;
    if (frame.active && active && !this.tried.has(active)) this.build(active, k);
    for (let i = this.up.length - 1; i >= 0; i--) {
      const u = this.up[i]!; u.age += frame.dt; if (u.job !== active && u.over < 0) u.over = 0; else if (u.over >= 0) u.over += frame.dt;
      u.set.root.visible = frame.active;
      const mine = u.job === active, stays = u.set.update({ ...frame, k, age: u.age, step: mine && !ready ? step : undefined, stepIndex: mine ? stepIndex : 0, ready: mine && ready, over: u.over, paid: u.paid });
      // Nothing may outstay its welcome, whatever its own file says.
      if (stays && u.over < 40) continue;
      this.strike(u); this.up.splice(i, 1);
    }
  }
  private build(job: Job, k: number): void {
    this.tried.add(job); const make = job.giver && SETS[job.giver]; if (!make) return;
    // Starting the same job again clears whatever was left of the last try.
    for (let i = this.up.length - 1; i >= 0; i--) if (this.up[i]!.job.giver === job.giver) this.strike(this.up.splice(i, 1)[0]!);
    const puppets = new Map<string, Puppet>(), tools: SetTools = { game: this.game, job, k, paint: this.kit.paint, kit: this.kit, glints: this.glints, paper: this.paper, sound: this.sound,
      floor: (x, z, near) => this.ground.surface(x, z, near), where: id => this.game.missions.where(id), room: (near, reach, from = 3, to = 12, avoid = []) => this.room(near, reach, from, to, avoid),
      puppet: id => { let p = puppets.get(id); if (!p) { const body = this.body(id); if (body?.children.length) puppets.set(id, p = new Puppet(body)); } return p; } };
    // Scenery is a bonus. A job must never fail because its bunting did.
    let set: MissionSet | undefined; try { set = make(tools); } catch (error) { console.error('mission set', job.giver, error); }
    if (!set) { for (const p of puppets.values()) p.release(); return; }
    this.root.add(set.root); this.up.push({ set, job, age: 0, over: -1, paid: false, puppets });
  }
  private room(near: Vec3, reach: number, from: number, to: number, avoid: readonly Vec2[]): Vec3 | undefined {
    const { k } = this.ground;
    for (let far = from; far <= to; far += 1) for (let i = 0; i < 16; i++) {
      const a = i * 2.399963 + far, x = near.x + Math.cos(a) * far * k, z = near.z + Math.sin(a) * far * k, y = this.ground.surface(x, z, near.y);
      if (y === undefined || avoid.some(p => Math.hypot(p.x - x, p.z - z) < (reach + 1) * k)) continue;
      const edge = [0, 1, 2, 3, 4, 5, 6, 7].every(j => { const h = this.ground.surface(x + Math.cos(j * .785) * reach * k, z + Math.sin(j * .785) * reach * k, y); return h !== undefined && Math.abs(h - y) < .3 * k; });
      if (edge && this.ground.open({ x, y, z }, reach)) return { x, y, z };
    }
    return undefined;
  }
  private body(id: string): T.Object3D | undefined {
    let top: T.Object3D = this.root; while (top.parent) top = top.parent;
    return top.getObjectByName(id in CREW ? CREW[id as keyof typeof CREW].name : id);
  }
  private strike(u: Up): void { u.set.dispose?.(); u.set.root.removeFromParent(); for (const p of u.puppets.values()) p.release(); }
  dispose(): void { for (const u of this.up.splice(0)) this.strike(u); }
}
