import { WinterlightEvent, type WinterlightChange, type WinterlightSnapshot } from '../gameplay/winterlight';
import { placeWinterlightSites, WINTERLIGHT_SNOWGOAT_BALLS, WINTERLIGHT_TREE_TRUNK,
  type WinterlightLayout, type WinterlightStationSite } from '../world/winterlight-layout';
import { RAPIER, type PhysicsWorld, type Vec3 } from '../physics';
import type { Collider } from '@dimforge/rapier3d-compat';
import type { IslandData, Vec2 } from '../world/types';
import type { HappeningMessage } from './IslandHappenings';
import type { ParcelPrize } from '../gameplay/snow-pals';
import { placeSnowParcels, parcelInReach, type ParcelSite } from '../world/snow-parcels';
import type { WonderLayout } from '../world/wonder-layout';

export interface WinterlightCue { change: WinterlightChange; position: Vec3; time: number }
export interface ParcelCue extends ParcelPrize { site: ParcelSite; time: number }
export interface WinterlightDestination {
  id: string;
  label: string;
  district: string;
  position: Vec3;
  distance: number;
  kind: 'collectible' | 'station';
}

/** The free-roam bridge. The catalogue/rules remain pure; every visual, hint,
 * pickup and fixed collider uses the same deterministic placement. */
export class WinterlightFestival {
  readonly event: WinterlightEvent;
  readonly listeners = new Set<(cue: WinterlightCue) => void>();
  readonly parcelListeners = new Set<(cue: ParcelCue) => void>();
  private parcels?: ParcelSite[];
  active = false;
  private placed?: WinterlightLayout;
  private snapshotRevision = -1;
  private cachedSnapshot?: WinterlightSnapshot;
  private nextPickup = 0;
  private receipt?: { message: HappeningMessage; until: number };
  private readonly solids: Array<{ collider: Collider; stage: number }> = [];
  private solidsState = '';

  constructor(private readonly island: IslandData, saved: unknown,
    private readonly credit: (amount: number) => void, private readonly excluded: readonly Vec2[] = [],
    private readonly wonderLayout: () => WonderLayout = () => ({ sites: [] })) {
    this.event = new WinterlightEvent(saved);
  }

  get layout(): WinterlightLayout { return this.placed ??= placeWinterlightSites(this.island, this.excluded); }
  get parcelSites(): ParcelSite[] {
    return this.parcels ??= placeSnowParcels(this.island, this.layout, this.wonderLayout(), this.excluded);
  }

  headbutt(feet: Vec3, facing: Vec2, size: number, reach: number, time: number, clear: (target: Vec3) => boolean): boolean {
    if (!this.active) return false;
    const site = parcelInReach(this.parcelSites, id => this.event.hasOpened(id), feet, facing, size, reach, this.island.size / 600);
    if (!site || !clear(site.position)) return false;
    const prize = this.event.openParcel(site.id);
    if (!prize) return false;
    if (prize.coins) this.credit(prize.coins);
    for (const listener of this.parcelListeners) listener({ ...prize, site, time });
    return true;
  }
  get revision(): number { return this.event.revision; }
  get snapshot(): WinterlightSnapshot {
    if (!this.cachedSnapshot || this.snapshotRevision !== this.revision) {
      this.cachedSnapshot = this.event.snapshot(); this.snapshotRevision = this.revision;
    }
    return this.cachedSnapshot;
  }

  private accept(change: WinterlightChange, position: Vec3, time: number): void {
    this.credit(change.reward);
    this.receipt = { until: time + (change.kind === 'finale' ? 12 : change.kind === 'pickup' ? 4.5 : 7),
      message: { source: 'winterlight', title: change.title, task: change.heading,
        detail: change.detail } };
    const cue = { change, position: { ...position }, time };
    for (const listener of this.listeners) listener(cue);
  }

  tick(feet: Vec3, size: number, time: number, enabled: boolean): void {
    if (!this.active || !enabled || time < this.nextPickup) return;
    this.nextPickup = time + .12;
    const reach = 1.65 + Math.min(1.2, size * .45);
    for (const item of this.layout.items) {
      if (this.event.hasCollected(item.id) || Math.abs(feet.y - item.position.y) > Math.max(1.5, size * 1.3) ||
        Math.hypot(feet.x - item.position.x, feet.z - item.position.z) > reach) continue;
      const change = this.event.collect(item.id);
      if (change) this.accept(change, item.position, time);
    }
  }

  near(feet: Vec3): WinterlightStationSite | undefined {
    if (!this.active) return;
    let closest: WinterlightStationSite | undefined, distance = Infinity;
    const scale = this.island.size / 600;
    for (const site of this.layout.stations) {
      const d = Math.hypot(site.position.x - feet.x, site.position.z - feet.z) - site.radius;
      if (d < 2.7 * scale && d < distance && Math.abs(site.position.y - feet.y) < 3.2 * scale) {
        closest = site; distance = d;
      }
    }
    return closest;
  }

  interact(feet: Vec3, time: number, enabled: boolean): boolean {
    if (!this.active || !enabled) return false;
    const site = this.near(feet);
    if (!site) return false;
    const change = this.event.interact(site.id);
    if (change) this.accept(change, site.position, time);
    else this.receipt = { until: time + 5,
      message: { source: 'winterlight', title: site.title,
        task: this.event.hasCompletedStation(site.id) ? 'Christmas cheer restored!' : 'A little more Christmas magic…',
        detail: this.event.stationHint(site.id) } };
    return true;
  }

  message(feet: Vec3, time: number, includeStation = true): HappeningMessage | undefined {
    if (!this.active) return;
    if (this.receipt && time < this.receipt.until) return this.receipt.message;
    if (this.parcelSites.some(p => Math.abs(p.position.y - feet.y) < 2 &&
        Math.hypot(p.position.x - feet.x, p.position.z - feet.z) < 4.5 && !this.event.hasOpened(p.id))) {
      return { source: 'winterlight', title: 'A surprise!', task: 'Headbutt the present!',
        detail: 'Face it and tap left click or RT.' };
    }
    if (!includeStation) return;
    const site = this.near(feet);
    if (site) return { source: 'winterlight', title: site.title, task: 'E / gamepad X · Give a festive baa',
      detail: this.event.stationHint(site.id) };
  }

  destination(feet: Vec3): WinterlightDestination | undefined {
    if (!this.active) return;
    let destination: WinterlightDestination | undefined;
    for (const target of this.event.targets()) {
      const site = target.kind === 'collectible' ? this.layout.items.find(item => item.id === target.id) :
        this.layout.stations.find(station => station.id === target.id);
      if (!site) continue;
      const distance = Math.hypot(feet.x - site.position.x, feet.z - site.position.z);
      if (!destination || distance < destination.distance) destination = { id: site.id, label: site.title,
        position: site.position, distance, kind: target.kind,
        district: this.island.pois.find(p => p.id === site.district)?.name ?? 'Billy Isle' };
    }
    return destination;
  }

  /** Seasonal solids are disabled with the festival/party mode and never alter
   * the base island's saved colliders. The snowman becomes solid as it is built. */
  syncColliders(physics: PhysicsWorld, enabled: boolean): void {
    const state = `${enabled}:${this.event.snowmanStage}`;
    if (state === this.solidsState) return;
    this.solidsState = state;
    const scale = this.island.size / 600;
    if (enabled && !this.solids.length) {
      for (const site of this.layout.stations) {
        if (site.kind === 'snowman') {
          WINTERLIGHT_SNOWGOAT_BALLS.forEach((ball, i) => {
            const vertices: number[] = [];
            for (let row = 0; row <= 12; row++) for (let column = 0; column < 20; column++) {
              const polar = row / 12 * Math.PI, angle = column / 20 * Math.PI * 2;
              vertices.push(Math.sin(polar) * Math.cos(angle) * ball.radius * scale,
                Math.cos(polar) * ball.radius * ball.scaleY * scale,
                Math.sin(polar) * Math.sin(angle) * ball.radius * scale);
            }
            const shape = RAPIER.ColliderDesc.convexHull(new Float32Array(vertices));
            if (shape) this.solids.push({ stage: i + 1, collider: physics.raw.createCollider(shape
              .setTranslation(site.position.x, site.position.y + ball.y * scale, site.position.z).setFriction(.62)) });
          });
        } else if (site.kind === 'finale' || site.kind === 'delivery') {
          this.solids.push({ stage: 0, collider: physics.raw.createCollider(
            RAPIER.ColliderDesc.cylinder(WINTERLIGHT_TREE_TRUNK.height * scale / 2, WINTERLIGHT_TREE_TRUNK.radius * scale)
              .setTranslation(site.position.x, site.position.y + WINTERLIGHT_TREE_TRUNK.height * scale / 2, site.position.z).setFriction(.7)) });
        }
      }
    }
    for (const solid of this.solids) solid.collider.setEnabled(enabled && solid.stage <= this.event.snowmanStage);
  }

  dispose(physics: PhysicsWorld): void {
    this.listeners.clear();
    this.parcelListeners.clear();
    for (const { collider } of this.solids) if (physics.raw.getCollider(collider.handle)) physics.raw.removeCollider(collider, false);
    this.solids.length = 0;
  }
}
