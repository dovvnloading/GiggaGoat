import { PhysicsWorld, RAPIER } from '../physics';
import { biomeAt, segmentProjection, terrainFaceHeight } from '../world/terrain';
import type { IslandData, Vec2, Vec3 } from '../world/types';
import { happeningGround, type HappeningMessage } from './IslandHappenings';

export interface SnowSculpture { x: number; z: number; yaw: number }
export interface Hoofprint extends Vec3 { shoe:boolean; yaw: number; size: number; side: number; serial: number; time: number }

const PACK_DISTANCE = 16;
export const PRINT_LIMIT = 44;
const MAX_SCULPTURES = 8;
// Use the collider centres for both collision and placement. The larger
// horizontal clearance circles also enclose the elongated snow body,
// tail, muzzle and ears, with a little room around the artwork.
const SCULPTURE_PARTS = [
  { offset: .12, height: .62, radius: .52, clearance: .80 },
  { offset: -.42, height: 1.27, radius: .34, clearance: .62 },
] as const;

function sculptureFootprint(sculpture: SnowSculpture) {
  const sn = Math.sin(sculpture.yaw), cs = Math.cos(sculpture.yaw);
  return SCULPTURE_PARTS.map(part => ({
    ...part, x: sculpture.x + part.offset * sn, z: sculpture.z + part.offset * cs,
  }));
}

function sculpturesOverlap(a: SnowSculpture, b: SnowSculpture): boolean {
  const other = sculptureFootprint(b);
  return sculptureFootprint(a).some(part => other.some(existing =>
    Math.hypot(part.x - existing.x, part.z - existing.z) < part.clearance + existing.clearance));
}

const CELL = 16;
type RoadSegment = { a: Vec2; b: Vec2; width: number };

/** The goat packs powder by walking on exposed land. No progress accrues from riding or teleporting. */
export class SnowGoats {
  readonly sculptures: SnowSculpture[] = [];
  readonly prints: Hoofprint[] = [];
  serial = 0;
  packed = 0;
  celebrated = -1;
  celebratedAt = -Infinity;
  private readonly solids: RAPIER.Collider[] = [];
  private solidsEnabled = false;
  private last?: Vec2;
  private note = '';
  private noteUntil = -Infinity;
  private roads?: Map<string, RoadSegment[]>;

  constructor(private readonly island: IslandData, saved?: SnowSculpture[]) {
    if (Array.isArray(saved)) for (const s of saved.slice(0, MAX_SCULPTURES)) {
      if (s && [s.x, s.z, s.yaw].every(Number.isFinite) &&
          Math.max(Math.abs(s.x), Math.abs(s.z)) < island.size / 2) {
        this.sculptures.push({ x: s.x, z: s.z, yaw: s.yaw });
      }
    }
  }

  private paved(x: number, z: number): boolean {
    if (!this.roads) {
      this.roads = new Map();
      for (const road of this.island.roads) {
        if (road.type !== 'road') continue;
        const width = road.width / 2;
        for (let i = 1; i < road.points.length; i++) {
          const a = road.points[i-1]!, b = road.points[i]!, segment = { a, b, width };
          for (let iz = Math.floor((Math.min(a.z,b.z)-width)/CELL); iz <= Math.floor((Math.max(a.z,b.z)+width)/CELL); iz++) {
            for (let ix = Math.floor((Math.min(a.x,b.x)-width)/CELL); ix <= Math.floor((Math.max(a.x,b.x)+width)/CELL); ix++) {
              const key = ix + '/' + iz, list = this.roads.get(key) ?? [];
              list.push(segment);
              this.roads.set(key, list);
            }
          }
        }
      }
    }
    return this.roads.get(Math.floor(x/CELL) + '/' + Math.floor(z/CELL))?.some(s =>
      segmentProjection({ x, z }, s.a, s.b).distance <= s.width) ?? false;
  }

  syncColliders(physics: PhysicsWorld, winter: boolean): void {
    if (this.solidsEnabled !== winter) {
      this.solidsEnabled = winter;
      for (const solid of this.solids) solid.setEnabled(winter);
    }
    if (!winter) return;
    for (let i = this.solids.length/2; i < this.sculptures.length; i++) {
      const s = this.sculptures[i]!, y = terrainFaceHeight(this.island,s.x,s.z);
      for (const part of sculptureFootprint(s)) {
        this.solids.push(physics.raw.createCollider(RAPIER.ColliderDesc.ball(part.radius)
          .setTranslation(part.x, y + part.height, part.z).setFriction(.64)));
      }
    }
  }

  stopWalking(): void { this.last = undefined; }

  walk(feet: Vec3, yaw: number, size: number, time: number, exposed: (p: Vec3) => boolean, shoe=false): void {
    const last = this.last;
    if (!last) { this.last = { x: feet.x, z: feet.z }; return; }
    const distance = Math.hypot(feet.x-last.x, feet.z-last.z);
    if (distance < (shoe ? .74 : .46) * size) return;
    this.last = { x: feet.x, z: feet.z };
    if (distance > 2.4 * size) return;
    const side = this.serial % 2 ? -1 : 1;
    const offset = side*(shoe ? .117 : .19)*size;
    const x = feet.x + Math.cos(yaw)*offset, z = feet.z + Math.sin(yaw)*offset;
    const y = terrainFaceHeight(this.island, x, z);
    const biome = biomeAt(this.island, x, z);
    if (y < this.island.seaLevel + 1.5 || Math.abs(feet.y-y) > .55 * size ||
        biome === 'freshwater' || biome === 'ocean' || this.paved(x,z) || !exposed({x,y,z})) return;
    this.packed = Math.min(PACK_DISTANCE, this.packed + distance);
    const slot = this.serial % PRINT_LIMIT;
    this.prints[slot] = { x, y, z, yaw, size, side, time, shoe, serial: ++this.serial };
  }

  bleat(feet: Vec3, yaw: number, size: number, time: number, exposed: (p: Vec3) => boolean): number {
    const nearby = this.sculptures.findIndex(s => Math.hypot(s.x-feet.x,s.z-feet.z) < 3.1*size &&
      Math.abs(feet.y-terrainFaceHeight(this.island,s.x,s.z)) < 2*size);
    if (nearby >= 0) {
      this.celebrated = nearby; this.celebratedAt = time;
      this.note = 'Your snow goat answers with a bow'; this.noteUntil = time + 4;
      return 0;
    }
    if (this.packed < PACK_DISTANCE || this.sculptures.length >= MAX_SCULPTURES) return 0;
    const reach = 1.45 + .8*size, x = feet.x + Math.sin(yaw)*reach, z = feet.z - Math.cos(yaw)*reach;
    const candidate = { x, z, yaw: Math.PI-yaw };
    const y = happeningGround(this.island, {x,z});
    this.noteUntil = time + 5;
    if (y === undefined || Math.abs(y-feet.y) > .8 + .2*size ||
        this.sculptures.some(s => sculpturesOverlap(candidate, s)) || !exposed({x,y,z})) {
      this.note = 'Find a clear, level patch of snow';
      return 0;
    }
    this.sculptures.push(candidate);
    this.celebrated = this.sculptures.length-1; this.celebratedAt = time;
    this.packed = 0;
    this.note = this.sculptures.length === 1 ? 'First snow goat · +25 Cud Coins' : 'Snow goat sculpted';
    return this.sculptures.length === 1 ? 25 : 0;
  }

  message(time: number, includeWalkingProgress = true, shoe=false): HappeningMessage | undefined {
    if (time < this.noteUntil) return { title:'SNOW GOATS', task:this.note, detail:'WINTER ON BILLY ISLE' };
    if (this.sculptures.length >= MAX_SCULPTURES) return;
    if (!includeWalkingProgress && this.packed < PACK_DISTANCE) return;
    return { title:'SNOW GOATS', task:this.packed >= PACK_DISTANCE ? (shoe ? 'Whistle on open snow to sculpt' : 'Bleat on open snow to sculpt') : 'Pack powder by walking on snow',
      detail: this.packed >= PACK_DISTANCE ? 'E / PAD X · BUILD A SNOW GOAT' : Math.floor(this.packed) + ' / ' + PACK_DISTANCE + (shoe ? ' m OF SHOEPRINTS' : ' m OF HOOFPRINTS') };
  }
}
