import type { IslandData, PoiDescriptor, PoiId, RelicSpot, Vec3 } from '../world';
import type { CudWallet } from '../gameplay';

export const RELIC_REWARD = 5;
export const DISTRICT_REWARD = 20;

export type Waypoint = { kind: 'district'; id: PoiId } | { kind: 'relic'; id: string };
export interface ExplorationSave {
  seed: IslandData['seed'];
  visited: PoiId[];
  collected: string[];
  waypoint: Waypoint | null;
}

export interface ExplorationNotice {
  heading: string;
  title: string;
  detail: string;
  until: number;
}

function distanceSquared(a: Vec3, b: Vec3): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

/** Persistent field-guide progress. Only the human goat's free-roam ticks advance it. */
export class IslandExploration {
  private readonly districts = new Map<string, PoiDescriptor>();
  private readonly spots = new Map<string, RelicSpot>();
  private readonly districtRelics = new Map<PoiId, RelicSpot[]>();
  private readonly finds = new Set<string>();
  private readonly visits = new Set<PoiId>();
  private pinned: Waypoint | null = null;
  notice: ExplorationNotice | null = null;
  revision = 0;

  constructor(private readonly island: IslandData, private readonly wallet: CudWallet, saved?: ExplorationSave) {
    for (const poi of island.pois) {
      this.districts.set(poi.id, poi);
      this.districtRelics.set(poi.id, []);
    }
    for (const relic of island.relics) {
      this.spots.set(relic.id, relic);
      this.districtRelics.get(relic.poiId)!.push(relic);
    }
    if (saved?.seed !== island.seed) return;
    if (Array.isArray(saved.collected)) {
      for (const id of saved.collected) {
        const spot = this.spots.get(id);
        if (spot) { this.finds.add(id); this.visits.add(spot.poiId); }
      }
    }
    if (Array.isArray(saved.visited)) {
      for (const id of saved.visited) if (this.districts.has(id)) this.visits.add(id);
    }
    this.track(saved.waypoint);
  }

  get collected(): ReadonlySet<string> { return this.finds; }
  get visited(): ReadonlySet<PoiId> { return this.visits; }
  get waypoint(): Readonly<Waypoint> | null { return this.pinned; }

  get destination(): { district: PoiDescriptor; position: Vec3 } | null {
    if (!this.pinned) return null;
    if (this.pinned.kind === 'district') {
      const district = this.districts.get(this.pinned.id)!;
      return { district, position: district.center };
    }
    const relic = this.spots.get(this.pinned.id)!;
    return { district: this.districts.get(relic.poiId)!, position: relic.position };
  }

  relicsIn(id: PoiId): readonly RelicSpot[] { return this.districtRelics.get(id)!; }

  nextRelic(id: PoiId, from: Vec3): RelicSpot | null {
    let nearest: RelicSpot | null = null;
    let best = Infinity;
    for (const relic of this.relicsIn(id)) {
      if (this.finds.has(relic.id)) continue;
      if (this.pinned?.kind === 'relic' && this.pinned.id === relic.id) return relic;
      const distance = distanceSquared(from, relic.position);
      if (distance < best) { best = distance; nearest = relic; }
    }
    return nearest;
  }

  track(target: Waypoint | null): void {
    let valid: Waypoint | null = null;
    if (target?.kind === 'district' && this.districts.has(target.id)) valid = { kind: 'district', id: target.id };
    if (target?.kind === 'relic' && this.spots.has(target.id) && !this.finds.has(target.id)) {
      valid = { kind: 'relic', id: target.id };
    }
    if (valid?.kind === this.pinned?.kind && valid?.id === this.pinned?.id) return;
    this.pinned = valid;
    this.notice = null;
    this.revision++;
  }

  step(position: Vec3, size: number, district: PoiDescriptor | undefined, time: number): void {
    if (district) {
      const arriving = this.pinned?.kind === 'district' && district.id === this.pinned.id;
      const firstVisit = !this.visits.has(district.id);
      if (firstVisit || arriving) {
        this.visits.add(district.id);
        if (arriving) this.track(null);
        if (!this.pinned) {
          this.notice = { heading: firstVisit ? 'District discovered' : 'Waypoint reached', title: district.name,
            detail: this.visits.size + ' / ' + this.districts.size + ' districts visited', until: time + 3.5 };
        }
        this.revision++;
      }
    }
    if (this.finds.size === this.spots.size) return;
    const reach = 1.05 + .48 * size;
    for (const relic of this.island.relics) {
      if (this.finds.has(relic.id) || distanceSquared(position, relic.position) > reach * reach) continue;
      this.finds.add(relic.id);
      this.visits.add(relic.poiId);
      if (this.pinned?.kind === 'relic' && this.pinned.id === relic.id) this.track(null);
      const set = this.relicsIn(relic.poiId);
      const complete = set.every(spot => this.finds.has(spot.id));
      const coins = RELIC_REWARD + (complete ? DISTRICT_REWARD : 0);
      this.wallet.credit(coins, 'relic:' + relic.id);
      this.notice = {
        heading: this.finds.size === this.spots.size ? 'Island collection complete' :
          complete ? 'District collection complete' : 'Goat relic found',
        title: this.districts.get(relic.poiId)!.name,
        detail: this.finds.size + ' / ' + this.spots.size + ' relics · +' + coins + ' Cud Coins', until: time + 4.5,
      };
      this.revision++;
    }
  }

  toJSON(): ExplorationSave {
    return { seed: this.island.seed, visited: [...this.visits], collected: [...this.finds],
      waypoint: this.pinned && { ...this.pinned } };
  }
}

/** North is -Z. Positive camera yaw turns right, matching GameInput. */
export function waypointBearing(from: Vec3, target: Vec3, cameraYaw: number): string {
  const dx = target.x - from.x, dz = target.z - from.z, dy = target.y - from.y;
  const horizontal = Math.hypot(dx, dz);
  const vertical = Math.abs(dy) < 3 ? '' : Math.round(Math.abs(dy)) + ' m ' + (dy > 0 ? 'above' : 'below');
  if (horizontal < 2 && vertical) return vertical;
  const angle = Math.atan2(dx, -dz);
  const octant = (radians: number): number => ((Math.round(radians * 4 / Math.PI) % 8) + 8) % 8;
  const turn = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][octant(angle - cameraYaw)];
  const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][octant(angle)];
  return turn + ' ' + Math.round(horizontal) + ' m ' + compass + (vertical ? ' · ' + vertical : '');
}
