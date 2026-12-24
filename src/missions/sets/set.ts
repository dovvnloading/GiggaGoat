import type * as T from 'three';
import type { Game } from '../../core/Game';
import type { SparkPool } from '../../core/wonder-effects';
import type { Vec2, Vec3 } from '../../world/types';
import type { GiverId } from '../catalogue';
import type { LivingMaterial } from '../finish';
import type { Job, MissionCue, StepState } from '../Missions';
import type { MissionFrame, MissionSound } from '../MissionScene';
import type { Kit } from '../things/kit';
import type { Puppet } from './Puppet';

/* A set is the scenery one job brings along: a stage, a stand, a crowd, a scoreboard. It is only ever drawn. It has no collision and changes no rules,
 * so it can never block the way or break a job. The rules live in Missions.ts; the things to collect live in things/. */

export interface SetFrame extends MissionFrame {
  /** Metres to world units. Set roots are not scaled for you. */
  k: number;
  /** Seconds since the set went up. */
  age: number;
  /** The step in progress, or nothing once everything is done and only the walk back is left. */
  step?: StepState; stepIndex: number;
  /** All steps done, prize not yet collected. */
  ready: boolean;
  /** Seconds since the job was paid, dropped or replaced, or −1 while it is still on. Pack up when this starts to count. */
  over: number;
  /** The job ended with a prize, not by giving up. */
  paid: boolean;
}
export interface MissionSet {
  readonly root: T.Object3D;
  /** Draws one frame. Once `over` counts, return false as soon as nothing is left to see. */
  update(f: SetFrame): boolean;
  cue?(cue: MissionCue): void;
  dispose?(): void;
}
export interface SetTools {
  readonly game: Game; readonly job: Job; readonly k: number;
  /** The shared clay finish, and the shared shapes, puffs, crumbs, glints, feathers and glass. */
  readonly paint: LivingMaterial; readonly kit: Kit;
  readonly glints: SparkPool; readonly paper: SparkPool;
  readonly sound: MissionSound;
  /** Walkable height near a known floor, or undefined over water, walls and drops. */
  floor(x: number, z: number, near: number): number | undefined;
  /** An open, level patch near somebody, for scenery `reach` metres across. Best effort: undefined when there is no room, and the set goes without. */
  room(near: Vec3, reach: number, from?: number, to?: number, avoid?: readonly Vec2[]): Vec3 | undefined;
  /** Where an islander stands now. */
  where(id: GiverId): Vec3 | undefined;
  /** An islander to hop, lean, turn or hold a prop. Undefined until their model has loaded, so ask again each frame. */
  puppet(id: string): Puppet | undefined;
}
export type MakeSet = (tools: SetTools) => MissionSet | undefined;
