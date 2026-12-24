import * as T from 'three';
import type { MissionWearId } from './catalogue';
import type { Point, Section } from '../core/WearableSurfaces';

/** The modelling bench in KeepsakeModels, lent out so these pieces share its fabric and metal swatches. */
export interface WearBench {
  parts: T.BufferGeometry[];
  shape(geometry: T.BufferGeometry, colour: number, p: Point, rotation?: Point, size?: Point): void;
  box(p: Point, size: Point, c: number, r?: Point, bevel?: number): void;
  ball(p: Point, size: Point, c: number, r?: Point): void;
  ring(p: Point, radius: number, tube: number, c: number, r?: Point, size?: Point): void;
  lathe(p: Point, profile: [number, number][], c: number, r?: Point): void;
  rod(a: Point, b: Point, r: number, c: number, r2?: number, sides?: number): void;
  star(p: Point, r: number, c: number, rot?: Point): void;
  vein(points: Point[], radius: number, colour: number, steps?: number): void;
  sweep(sections: Section[], widthAxis: Point, colour: number): void;
  plaque(outline: T.Shape, depth: number, colour: number, p: Point, rot?: Point, bevel?: number): void;
  glass(profile: [number, number][], colour: number): void;
}
/** Parts the bench can be asked for one at a time. */
export type WearPart = 'shell' | 'left' | 'right' | 'cloth';

type Piece = (b: WearBench, part?: WearPart) => void;
/** Prizes made on the bench. Every one so far is now a crafted piece in `crafted.ts` instead. */
const PIECES: Partial<Record<MissionWearId, Piece>> = {};

export const isMissionWear = (id: string): id is MissionWearId => id in PIECES;
/** Neck pieces that hang round the collar instead of pinning to one side of it. */
export const DRAPED: ReadonlySet<string> = new Set<MissionWearId>(['goat-chain', 'flower-lei']);

export function buildMissionWear(bench: WearBench, id: MissionWearId, part?: WearPart): void {
  PIECES[id]?.(bench, part);
}
