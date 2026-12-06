import type { RigidBody } from '@dimforge/rapier3d-compat';
import { PhysicsWorld, RAPIER, collisionGroups, type Vec3 } from '../physics';
import type { IslandData } from '../world/types';
import { islandTrafficLanes, type DrivingPose, type TrafficLane } from '../world/traffic-lanes';
import type { HappeningSite } from './IslandHappenings';
import type { TrafficEmitter } from '../audio/TrafficAudio';
import type { RecordPlayback } from './NoniSession';
import { SeededRandom } from '../world/random';
import { MAX_ACTIVE_SPECIALTIES, SPECIALTY_HIDDEN_DISTANCE, SPECIALTY_VEHICLES,
  type SpecialtyVehicleId } from './specialty-vehicles';
import { CompanionOutings, COMPANION_CAR_DIMENSIONS, COMPANION_CAR_HIDDEN_DISTANCE,
  COMPANION_HOME_HIDDEN_DISTANCE, type CompanionOutingState } from './companion-outings';

export type FleetModel =
  | 'delivery'
  | 'van'
  | 'taxi'
  | 'tractor'
  | 'firetruck'
  | 'garbage-truck'
  | 'ambulance'
  | 'sedan-sports'
  | 'hatchback-sports'
  | 'suv'
  | 'truck';
type Stop = 'village' | 'pier' | 'city' | 'pines' | 'dam' | 'bakery' | 'records';
type Livery = 'post' | 'bakery' | 'records' | 'express';
interface Service {
  name: string;
  model: FleetModel;
  origin: Stop;
  offset: number;
  lane: 0 | 1;
  cruise: number;
  stops: Stop[];
  livery?: Livery;
  specialty?: SpecialtyVehicleId;
  /** Beth and Skyler share this car and its schedule; it has no generic driver. */
  companions?: boolean;
}
const SERVICES: readonly Service[] = [
  {
    name: 'Island Post',
    model: 'delivery',
    origin: 'village',
    offset: -24,
    lane: 0,
    cruise: 8.1,
    stops: ['village', 'city', 'pines'],
    livery: 'post',
  },
  {
    name: 'EAP’s Bakery',
    model: 'delivery',
    origin: 'bakery',
    offset: -34,
    lane: 1,
    cruise: 7.9,
    stops: ['bakery', 'pier', 'village'],
    livery: 'bakery',
  },
  {
    name: 'Noni’s Metal Records',
    model: 'delivery',
    origin: 'records',
    offset: 23,
    lane: 0,
    cruise: 8.4,
    stops: ['records', 'pier'],
    livery: 'records',
  },
  {
    name: 'Cape Express',
    model: 'van',
    origin: 'village',
    offset: -35,
    lane: 1,
    cruise: 8.8,
    stops: ['village', 'pier', 'city', 'pines'],
    livery: 'express',
  },
  {
    name: 'Meter cab',
    model: 'taxi',
    origin: 'pier',
    offset: 32,
    lane: 1,
    cruise: 9.8,
    stops: ['city', 'pier'],
  },
  {
    name: 'Orchard tractor',
    model: 'tractor',
    origin: 'village',
    offset: 43,
    lane: 0,
    cruise: 6.3,
    stops: ['village', 'pines'],
  },
  {
    name: 'Island fire brigade',
    model: 'firetruck',
    origin: 'dam',
    offset: -15,
    lane: 1,
    cruise: 8.2,
    stops: ['dam', 'city'],
  },
  {
    name: 'Kerbside recycling',
    model: 'garbage-truck',
    origin: 'city',
    offset: -27,
    lane: 0,
    cruise: 7.2,
    stops: ['village', 'pier', 'city'],
  },
  {
    name: 'Coast ambulance',
    model: 'ambulance',
    origin: 'pines',
    offset: -38,
    lane: 0,
    cruise: 9.1,
    stops: ['city'],
  },
  { name: 'Harbour GT', model: 'sedan-sports', origin: 'pier', offset: -68, lane: 0, cruise: 10.4, stops: [] },
  {
    name: 'Hillclimb hatch',
    model: 'hatchback-sports',
    origin: 'dam',
    offset: 89,
    lane: 0,
    cruise: 10.1,
    stops: [],
  },
  {
    name: 'Pines trail crew',
    model: 'suv',
    origin: 'pines',
    offset: -12,
    lane: 1,
    cruise: 8.5,
    stops: ['pines', 'dam'],
  },
  { name: 'Dock pickup', model: 'truck', origin: 'dam', offset: -143, lane: 0, cruise: 8.7, stops: ['pier'] },
  {
    name: 'Village cab',
    model: 'taxi',
    origin: 'city',
    offset: 112,
    lane: 1,
    cruise: 9.6,
    stops: ['city', 'village'],
  },
  {
    name: 'Coastal sport',
    model: 'sedan-sports',
    origin: 'pines',
    offset: 164,
    lane: 1,
    cruise: 10.2,
    stops: [],
  },
  {
    name: 'Harbour rally',
    model: 'hatchback-sports',
    origin: 'pier',
    offset: 179,
    lane: 1,
    cruise: 9.9,
    stops: [],
  },
];
/** Native chassis lengths and roof heights in the shipped Car Kit's metres. */
const DIMENSIONS: Record<FleetModel, readonly [number, number, number]> = {
  delivery: [1.5, 1.65, 3.25],
  van: [1.5, 1.35, 2.75],
  taxi: [1.5, 1.25, 2.75],
  tractor: [1.34, 1.5, 2.3],
  firetruck: [1.5, 1.65, 3.4],
  'garbage-truck': [1.6, 1.6, 3.5],
  ambulance: [1.5, 1.8, 3.25],
  'sedan-sports': [1.3, 1.08, 2.55],
  'hatchback-sports': [1.3, 1.1, 2.85],
  suv: [1.5, 1.3, 2.55],
  truck: [1.5, 1.3, 2.95],
};
export interface TrafficVehicle {
  readonly service: Service;
  readonly lane: TrafficLane;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  readonly bodyHeight: number;
  readonly length: number;
  readonly stops: readonly number[];
  readonly pose: DrivingPose;
  readonly previous: DrivingPose;
  /** Audio and physics join the simulation once the vehicle can be seen. */
  available: boolean;
  /** Rarity is independent of asset readiness: a loaded custom can still be off duty. */
  active: boolean;
  distance: number;
  odometer: number;
  lastStep: number;
  speed: number;
  braking: boolean;
  stopIndex: number;
  nextStopAt: number;
  dwell: number;
  hailed: number;
  answeredAt: number;
  serviceCount: number;
  body?: RigidBody;
}
export interface TrafficObstacle {
  position: Vec3;
  radius: number;
  height: number;
}
interface Tick {
  enabled: boolean;
  player: TrafficObstacle;
  residents: readonly { position: Vec3; radius: number; height: number }[];
  obstacles: readonly TrafficObstacle[];
  seaLevel: number;
  wet: number;
  /** Optional detached camera position, in addition to the player, protects visible handoffs. */
  observer?: Vec3;
}
const blankPose = (): DrivingPose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, curvature: 0 });

interface SpecialtyAppearance {
  car: TrafficVehicle;
  home: number;
  retireAt: number;
}

export interface SpecialtyTrafficState {
  readonly time: number;
  readonly nextAppearanceIn: number;
  readonly appearances: number;
  readonly preview: SpecialtyVehicleId | undefined;
  readonly active: readonly SpecialtyVehicleId[];
}

export class IslandTraffic {
  readonly lanes: TrafficLane[];
  readonly vehicles: TrafficVehicle[] = [];
  readonly scale: number;
  enabled = true;
  bakeryArrivals = 0;
  private bakeryStop?: number;
  private readonly ahead = blankPose();
  private time = 0;
  private readonly specialtyRandom: SeededRandom;
  private readonly specialties: SpecialtyAppearance[] = [];
  private readonly specialtyOrder: SpecialtyVehicleId[];
  private specialtyTime = 0;
  private nextSpecialtyAt: number;
  private specialtyIndex = 0;
  private specialtyAppearances = 0;
  private specialtyPreview?: SpecialtyVehicleId;
  private lastTick?: Tick;
  private readonly companionOutings: CompanionOutings;
  private companion?: TrafficVehicle;
  private companionHomes: Vec3[] = [];
  private companionHome = 0;
  private companionRetryAt = 0;
  /** Set by the crew renderer's actual asset readiness, so an empty car never departs. */
  companionsReady = false;

  constructor(
    island: IslandData,
    sites: readonly HappeningSite[],
    private readonly physics?: PhysicsWorld
  ) {
    this.scale = island.size / 600;
    this.companionOutings = new CompanionOutings(island.seed);
    this.specialtyRandom = new SeededRandom(String(island.seed) + ':specialty-traffic');
    this.specialtyOrder = SPECIALTY_VEHICLES.map(definition => definition.id);
    for (let i = this.specialtyOrder.length - 1; i > 0; i--) {
      const swap = this.specialtyRandom.int(0, i + 1);
      [this.specialtyOrder[i], this.specialtyOrder[swap]] = [this.specialtyOrder[swap]!, this.specialtyOrder[i]!];
    }
    this.nextSpecialtyAt = this.specialtyRandom.range(45, 75);
    this.lanes = islandTrafficLanes(island);
    if (this.lanes.length !== 2) return;
    const poi = (id: string) => island.pois.find((p) => p.id === id)!.center;
    const town = poi('downtown-bleatsville');
    const village = poi('hoofington');
    const stops = {
      village,
      pier: poi('baa-ardwalk'),
      city: town,
      dam: poi('the-dam'),
      pines: poi('whispering-pines'),
      bakery: sites.find((s) => s.definition.id === 'honey-rolls')?.position ?? village,
      records: sites.find((s) => s.definition.id === 'needle-drop')?.position ?? town,
    };
    const services: Service[] = [...SERVICES, ...SPECIALTY_VEHICLES.map(definition => ({
      name: definition.name, model: definition.model, origin: definition.origin,
      offset: definition.offset, lane: definition.lane, cruise: definition.cruise,
      stops: [], specialty: definition.id,
    })), { name: 'Beth & Skyler’s Pearl GT', model: 'sedan-sports', origin: 'records',
      offset: 0, lane: 1, cruise: 8.8, stops: [], companions: true }];
    for (const service of services) {
      const lane = this.lanes[service.lane]!,
        scale = 1.22 * this.scale;
      let distance = lane.ahead(0, lane.nearest(stops[service.origin]) + service.offset * this.scale);
      // Seed variants can put two stops closer together. Keep a clear initial headway.
      while (
        this.vehicles.some(
          (car) =>
            car.active && car.lane === lane &&
            Math.min(lane.ahead(car.distance, distance), lane.ahead(distance, car.distance)) < 12 * this.scale
        )
      )
        distance = lane.ahead(0, distance + 13 * this.scale);
      const pose = lane.sample(distance, blankPose());
      const schedule = [...new Set(service.stops.map((stop) => lane.nearest(stops[stop])))].sort(
        (a, b) => a - b
      );
      if (service.livery === 'bakery') this.bakeryStop = lane.nearest(stops.bakery);
      const specialty = SPECIALTY_VEHICLES.find(definition => definition.id === service.specialty);
      const [width, height, length] = service.companions ? COMPANION_CAR_DIMENSIONS :
        specialty?.dimensions ?? DIMENSIONS[service.model];
      const stopIndex = Math.max(
        0,
        schedule.findIndex((s) => s > distance)
      );
      const car: TrafficVehicle = {
        service,
        lane,
        scale,
        width: width * scale,
        height: height * scale,
        bodyHeight: (specialty?.bodyHeight ?? height) * scale,
        length: length * scale,
        stops: schedule,
        pose,
        previous: { ...pose },
        available: true,
        active: !specialty && !service.companions,
        distance,
        odometer: 0,
        lastStep: 0,
        speed: service.cruise * this.scale,
        braking: false,
        stopIndex,
        nextStopAt: schedule.length ? lane.ahead(distance, schedule[stopIndex]!) : Infinity,
        dwell: 0,
        hailed: 0,
        answeredAt: -Infinity,
        serviceCount: 0,
      };
      this.vehicles.push(car);
      if (specialty) this.specialties.push({ car, home: distance, retireAt: Infinity });
      if (service.companions) this.companion = car;
    }
  }

  get companionCar(): TrafficVehicle | undefined { return this.companion; }

  get companionState(): CompanionOutingState { return this.companionOutings.state; }

  /** Save the two clear sidewalk homes once; their live positions move into the car during a drive. */
  setCompanionHome(homes: readonly Vec3[]): void {
    if (!this.companion || homes.length !== 2 ||
      homes.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z))) return;
    this.companionHomes = homes.map(p => ({ ...p }));
    const [a, b] = this.companionHomes as [Vec3, Vec3];
    this.companionHome = this.companion.lane.nearest({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  }

  private hiddenCompanionPoint(point: Vec3, range: number, tick: Tick): boolean {
    const distant = (observer: Vec3) => Math.hypot(point.x - observer.x, point.z - observer.z) >= range * this.scale;
    return distant(tick.player.position) && (!tick.observer || distant(tick.observer));
  }

  private companionHomesClear(tick: Tick): boolean {
    const unit = this.scale;
    return this.companionHomes.every(home => {
      const occupied = (position: Vec3, radius: number, bottom: number, top: number) =>
        Math.hypot(position.x - home.x, position.z - home.z) < radius + .38 * unit &&
        bottom < home.y + 1.9 * unit && top > home.y + .1 * unit;
      if (tick.obstacles.some(p => occupied(p.position, p.radius, p.position.y - p.height * .5,
        p.position.y + p.height * .5)) ||
        tick.residents.some(p => occupied(p.position, p.radius, p.position.y, p.position.y + p.height))) return false;
      let blocked = false;
      this.physics?.raw.intersectionsWithShape({ x: home.x, y: home.y + .9 * unit, z: home.z },
        { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(.5 * unit, .3 * unit), collider => {
          if (!collider.isSensor()) blocked = true;
          return !blocked;
        });
      return !blocked;
    });
  }

  private companionSpawn(tick: Tick): number | undefined {
    const car = this.companion!, unit = this.scale, pose = blankPose();
    // Stay within the home's high street. A busy curb postpones the outing instead of moving it districts.
    for (let candidate = 0; candidate < 13; candidate++) {
      const offset = Math.ceil(candidate / 2) * 8 * unit * (candidate % 2 ? 1 : -1);
      const distance = car.lane.ahead(0, this.companionHome + offset);
      car.lane.sample(distance, pose);
      if (!this.hiddenCompanionPoint(pose, COMPANION_CAR_HIDDEN_DISTANCE, tick)) continue;
      if ([-.5, 0, .5].some(axle => car.lane.sample(distance + axle * car.length, this.ahead).y <=
        tick.seaLevel + .2 * unit)) continue;
      const occupied = (position: Vec3, radius: number, bottom: number, top: number) => {
        const dx = position.x - pose.x, dz = position.z - pose.z;
        return bottom < pose.y + car.height && top > pose.y + .1 * unit &&
          Math.abs(dx * Math.cos(pose.yaw) - dz * Math.sin(pose.yaw)) < car.width / 2 + radius + .6 * unit &&
          Math.abs(dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw)) < car.length / 2 + radius + 2 * unit;
      };
      const player = tick.player;
      if (occupied(player.position, player.radius, player.position.y - player.height * .5,
        player.position.y + player.height * .5) ||
        tick.obstacles.some(p => occupied(p.position, p.radius, p.position.y - p.height * .5,
          p.position.y + p.height * .5)) ||
        tick.residents.some(p => occupied(p.position, p.radius, p.position.y, p.position.y + p.height))) continue;
      if (this.vehicles.some(other => other !== car && other.active && other.available &&
        (other.lane === car.lane
          ? Math.min(car.lane.ahead(distance, other.distance), car.lane.ahead(other.distance, distance)) <
            (car.length + other.length) / 2 + 24 * unit
          : Math.hypot(pose.x - other.pose.x, pose.z - other.pose.z) < (car.length + other.length) / 2))) continue;
      if (this.physics) {
        let blocked = false;
        const rotation = { x: 0, y: Math.sin(pose.yaw / 2), z: 0, w: Math.cos(pose.yaw / 2) };
        this.physics.raw.intersectionsWithShape({ x: pose.x, y: pose.y + car.height * .55, z: pose.z },
          rotation, new RAPIER.Cuboid(car.width * .5, car.height * .4, car.length * .5), collider => {
            if (!collider.isSensor()) blocked = true;
            return !blocked;
          });
        if (blocked) continue;
      }
      return distance;
    }
    return;
  }

  private updateCompanions(dt: number, tick: Tick): void {
    const car = this.companion;
    if (!tick.enabled || !car || this.companionHomes.length !== 2) return;
    this.companionOutings.tick(dt);
    const homesHidden = this.companionHomes.every(home =>
      this.hiddenCompanionPoint(home, COMPANION_HOME_HIDDEN_DISTANCE, tick));
    const homesDry = this.companionHomes.every(home => home.y > tick.seaLevel + .055 * this.scale);
    if (car.active) {
      const nearHome = Math.min(car.lane.ahead(this.companionHome, car.distance),
        car.lane.ahead(car.distance, this.companionHome)) < 56 * this.scale;
      const completed = car.odometer >= car.lane.length && nearHome;
      const flooded = Math.min(car.pose.y,
        car.lane.sample(car.distance + car.length * 1.5, this.ahead).y) < tick.seaLevel + .12 * this.scale;
      if ((completed || flooded) && homesHidden && homesDry &&
        this.hiddenCompanionPoint(car.pose, COMPANION_CAR_HIDDEN_DISTANCE, tick) && this.companionHomesClear(tick)) {
        car.active = false;
        car.speed = car.lastStep = car.hailed = car.dwell = 0;
        car.braking = false;
        if (car.body?.isEnabled()) car.body.setEnabled(false);
        this.companionOutings.arrive();
      }
      return;
    }
    if (!this.companionOutings.due || !this.companionsReady || !car.available ||
      !homesHidden || !homesDry || this.companionOutings.state.time < this.companionRetryAt) return;
    const distance = this.companionSpawn(tick);
    if (distance === undefined) {
      this.companionRetryAt = this.companionOutings.state.time + 3;
      return;
    }
    car.distance = distance;
    car.lane.sample(distance, car.pose);
    Object.assign(car.previous, car.pose);
    car.odometer = car.lastStep = car.speed = car.hailed = car.dwell = 0;
    car.braking = false;
    car.answeredAt = -Infinity;
    car.active = true;
    this.companionOutings.depart();
  }

  get specialtyState(): SpecialtyTrafficState {
    return {
      time: this.specialtyTime,
      nextAppearanceIn: Math.max(0, this.nextSpecialtyAt - this.specialtyTime),
      appearances: this.specialtyAppearances,
      preview: this.specialtyPreview,
      active: this.specialties.filter(({ car }) => car.active).map(({ car }) => car.service.specialty!),
    };
  }

  /** Explicit authoring control used by the visible vehicle review. Natural play never calls this. */
  previewSpecialty(id: SpecialtyVehicleId | undefined): TrafficVehicle | undefined {
    const appearance = this.specialties.find(({ car }) => car.service.specialty === id);
    if (id && (!appearance || !appearance.car.available)) return;
    for (const specialty of this.specialties) this.retireSpecialty(specialty);
    this.specialtyPreview = id;
    if (!appearance) return;
    const distance = this.specialtySpawn(appearance, this.lastTick, false);
    if (distance === undefined) {
      this.specialtyPreview = undefined;
      return;
    }
    this.activateSpecialty(appearance, distance, Infinity);
    return appearance.car;
  }

  private retireSpecialty(appearance: SpecialtyAppearance): void {
    const car = appearance.car;
    car.active = false;
    car.speed = 0;
    car.lastStep = 0;
    car.hailed = 0;
    car.dwell = 0;
    if (car.body?.isEnabled()) car.body.setEnabled(false);
  }

  private activateSpecialty(appearance: SpecialtyAppearance, distance: number, duration: number): void {
    const car = appearance.car;
    car.distance = distance;
    car.lane.sample(distance, car.pose);
    Object.assign(car.previous, car.pose);
    car.odometer = 0;
    car.lastStep = 0;
    car.speed = 0;
    car.braking = false;
    car.hailed = 0;
    car.answeredAt = -Infinity;
    car.dwell = 0;
    car.active = true;
    appearance.retireAt = this.specialtyTime + duration;
  }

  private specialtySpawn(appearance: SpecialtyAppearance, tick: Tick | undefined,
    hidden: boolean): number | undefined {
    const { car, home } = appearance;
    const unit = this.scale;
    const pose = blankPose();
    // Search only the home district's road neighbourhood, not arbitrary roads or pedestrian paths.
    for (let candidate = 0; candidate < 25; candidate++) {
      const offset = Math.ceil(candidate / 2) * 16 * unit * (candidate % 2 ? 1 : -1);
      const distance = car.lane.ahead(0, home + offset);
      car.lane.sample(distance, pose);
      if (tick) {
        if (hidden && Math.hypot(pose.x - tick.player.position.x, pose.z - tick.player.position.z) <
          SPECIALTY_HIDDEN_DISTANCE * unit) continue;
        if (pose.y < tick.seaLevel + .2 * unit ||
          car.lane.sample(distance + car.length, this.ahead).y < tick.seaLevel + .2 * unit) continue;
        const occupied = (position: Vec3, radius: number, height: number) => {
          const dx = position.x - pose.x, dz = position.z - pose.z;
          return Math.abs(dx * Math.cos(pose.yaw) - dz * Math.sin(pose.yaw)) < car.width / 2 + radius + unit &&
            Math.abs(dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw)) < car.length / 2 + radius + 2 * unit &&
            position.y - height / 2 < pose.y + car.height && position.y + height > pose.y;
        };
        if (occupied(tick.player.position, tick.player.radius, tick.player.height) ||
          tick.obstacles.some(obstacle => occupied(obstacle.position, obstacle.radius, obstacle.height)) ||
          tick.residents.some(resident => occupied(resident.position, resident.radius, resident.height))) continue;
      }
      if (this.vehicles.some(other => other !== car && other.active && other.available && other.lane === car.lane &&
        Math.min(car.lane.ahead(distance, other.distance), car.lane.ahead(other.distance, distance)) <
          (car.length + other.length) / 2 + 24 * unit)) continue;
      return distance;
    }
    return;
  }

  private updateSpecialties(dt: number, tick: Tick): void {
    if (!tick.enabled || this.specialtyPreview || !this.specialties.length) return;
    this.specialtyTime += dt;
    const hidden = SPECIALTY_HIDDEN_DISTANCE * this.scale;
    for (const appearance of this.specialties) {
      const car = appearance.car;
      if (car.active && this.specialtyTime >= appearance.retireAt &&
        Math.hypot(car.pose.x - tick.player.position.x, car.pose.z - tick.player.position.z) >= hidden)
        this.retireSpecialty(appearance);
    }
    if (this.specialtyTime < this.nextSpecialtyAt) return;
    if (this.specialties.filter(({ car }) => car.active).length >= MAX_ACTIVE_SPECIALTIES) {
      this.nextSpecialtyAt = this.specialtyTime + 8;
      return;
    }
    for (let attempt = 0; attempt < this.specialtyOrder.length; attempt++) {
      const index = (this.specialtyIndex + attempt) % this.specialtyOrder.length;
      const id = this.specialtyOrder[index];
      const appearance = this.specialties.find(({ car }) => car.service.specialty === id)!;
      if (appearance.car.active || !appearance.car.available) continue;
      const distance = this.specialtySpawn(appearance, tick, true);
      if (distance === undefined) continue;
      this.activateSpecialty(appearance, distance, this.specialtyRandom.range(150, 205));
      this.specialtyAppearances++;
      this.specialtyIndex = (index + 1) % this.specialtyOrder.length;
      this.nextSpecialtyAt = this.specialtyTime + this.specialtyRandom.range(180, 255);
      return;
    }
    // Busy or observed home streets are retried; no car appears beneath the goat or in a queue.
    this.nextSpecialtyAt = this.specialtyTime + 8;
  }

  /** A close bleat gets one driver's acknowledgement. Dispatches and cabs pause for the caller. */
  driverNear(p: Vec3, range = 13 * this.scale): TrafficVehicle | undefined {
    if (!this.enabled) return;
    let nearest: TrafficVehicle | undefined;
    for (const car of this.vehicles) {
      if (!car.available || !car.active) continue;
      const d = Math.hypot(car.pose.x - p.x, car.pose.z - p.z, car.pose.y + car.height * 0.5 - p.y);
      if (d < range) {
        nearest = car;
        range = d;
      }
    }
    return nearest;
  }
  hail(p: Vec3): boolean {
    const nearest = this.driverNear(p);
    if (!nearest || this.time - nearest.answeredAt <= 9) return false;
    nearest.answeredAt = this.time;
    nearest.hailed = nearest.service.livery || nearest.service.model === 'taxi' || nearest.service.specialty === 'bass' ? 4 : 1.1;
    return true;
  }

  roofAt(x:number,z:number,r:number,ceiling:number):number {
    if (!this.enabled) return -Infinity;
    let top=-Infinity;
    for(const car of this.vehicles){
      const p=car.pose,dx=x-p.x,dz=z-p.z;
      if(!car.available||!car.active||p.y>=ceiling||Math.abs(dx)+Math.abs(dz)>car.length+car.width+2*r)continue;
      const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw);
      if(Math.abs(dx*cos-dz*sin)<car.width/2+r && Math.abs(dx*sin+dz*cos)<car.length/2+r)
        top=Math.max(top,p.y+car.bodyHeight);
    }
    return top;
  }
  sounds(listener: Vec3): { emitters: TrafficEmitter[]; radio?: RecordPlayback } {
    const emitters: TrafficEmitter[] = [];
    let radio: RecordPlayback | undefined;
    if (this.enabled)
      for (const car of this.vehicles) {
        if (!car.available || !car.active) continue;
        const p = car.pose,
          dx = listener.x - p.x,
          dz = listener.z - p.z,
          dy = listener.y - p.y - car.height * 0.45;
        const d = Math.hypot(dx, dz, dy) / this.scale;
        if (d >= 35) continue;
        const gain = (1 - d / 35) ** 2,
          age = this.time - car.answeredAt;
        const heavy = ['delivery', 'garbage-truck', 'tractor', 'firetruck', 'truck'].includes(
          car.service.model
        );
        const speed = car.speed / this.scale,
          approach = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / Math.max(1, d * this.scale);
        emitters.push({
          id: car.service.name,
          position: p,
          engine: heavy ? 'diesel' : 'motor',
          gain,
          rate: (heavy ? 0.77 : 0.89) + speed * 0.041 + 0.067 * approach,
          acknowledgement: age < 0.7 ? car.answeredAt : undefined,
        });
        if ((car.service.livery === 'records' || car.service.specialty === 'bass') && age < 9 && d < 17)
          radio = { side: 1, age, gain: 0.56 * (1 - d / 17) ** 2 };
      }
    emitters.sort((a, b) => b.gain - a.gain);
    emitters.length = Math.min(2, emitters.length);
    return { emitters, radio };
  }

  step(dt: number, tick: Tick): void {
    this.time += dt;
    this.enabled = tick.enabled;
    this.lastTick = tick;
    this.updateSpecialties(dt, tick);
    this.updateCompanions(dt, tick);
    const unit = this.scale;
    for (const car of this.vehicles) {
      const p = car.pose;
      Object.assign(car.previous, p);
      car.lastStep = 0;
      if (!tick.enabled || !car.available || !car.active) {
        if (car.body?.isEnabled()) car.body.setEnabled(false);
        continue;
      }
      const player = tick.player,
        dx = player.position.x - p.x,
        dz = player.position.z - p.z,
        near = dx * dx + dz * dz < 55 ** 2 * unit ** 2;
      const lane = car.lane;
      let gap = lane.length,
        leaderLength = 0;
      for (const other of this.vehicles) {
        if (other === car || !other.available || !other.active || other.lane !== lane) continue;
        const lead = lane.ahead(car.distance, other.distance);
        if (lead < gap) {
          gap = lead;
          leaderLength = other.length;
        }
      }
      const look = lane.sample(car.distance + Math.max(3 * unit, car.speed * 0.75), this.ahead);
      const curve = Math.max(Math.abs(p.curvature), Math.abs(look.curvature));
      const spacing = Math.min(1.16, 0.64 + gap / (310 * unit));
      let target = Math.min(
        car.service.cruise * unit * spacing * (1 - 0.21 * tick.wet),
        Math.sqrt((3.8 * unit) / Math.max(0.001, curve))
      );
      let clearance = gap - (car.length + leaderLength) * 0.5 - 2.8 * unit;
      // Look down the vehicle's own swept lane. Tall flyovers and the goat on a roof stay clear.
      const check = (pos: Vec3, radius: number, bottom: number, top: number) => {
        if (bottom > p.y + car.bodyHeight - 0.18 * unit || top < p.y + 0.19 * unit) return;
        const dx = pos.x - p.x,
          dz = pos.z - p.z;
        const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
        if (along < -0.15 * car.length || along > car.length + 22 * unit) return;
        const across = Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw));
        if (across > car.width * 0.5 + radius + 0.23 * unit) return;
        clearance = Math.min(clearance, along - car.length * 0.5 - radius - 0.85 * unit);
      };
      if (near) {
        check(
          player.position,
          player.radius,
          player.position.y - player.height * 0.4,
          player.position.y + player.height * 0.5
        );
        for (const actor of tick.residents)
          check(actor.position, actor.radius, actor.position.y, actor.position.y + actor.height);
        for (const obj of tick.obstacles)
          check(obj.position, obj.radius, obj.position.y - obj.height * 0.5, obj.position.y + obj.height * 0.5);
      }
      const stop = car.stops[car.stopIndex];
      if (car.dwell > 0) {
        car.dwell = Math.max(0, car.dwell - dt);
        target = 0;
      } else if (stop !== undefined) {
        const remaining = Math.max(0, car.nextStopAt - car.odometer);
        if (remaining < 0.14 * unit && car.speed < 0.55 * unit) {
          car.dwell = car.service.model === 'garbage-truck' ? 5 : 3.5;
          car.stopIndex = (car.stopIndex + 1) % car.stops.length;
          car.serviceCount++;
          if (car.service.livery === 'bakery' && stop === this.bakeryStop) this.bakeryArrivals++;
          target = 0;
          car.nextStopAt += lane.ahead(stop, car.stops[car.stopIndex]!) || lane.length;
        } else clearance = Math.min(clearance, remaining);
      }
      if (car.hailed > 0) {
        car.hailed = Math.max(0, car.hailed - dt);
        target = 0;
      }
      if (look.y < tick.seaLevel + 0.12 * unit) target = 0;
      const brake = 5.8 * unit;
      target = Math.min(target, Math.sqrt(2 * brake * Math.max(0, clearance - 0.035 * unit)));
      car.braking =
        car.speed > target + 0.22 * unit || car.dwell > 0 || car.hailed > 0 || clearance < 0.35 * unit;
      const previousSpeed = car.speed;
      car.speed += Math.min(2.1 * unit * dt, Math.max(-brake * dt, target - car.speed));
      car.lastStep = Math.min(Math.max(0, clearance), 0.5 * (car.speed + previousSpeed) * dt);
      if (car.lastStep + 0.00001 < car.speed * dt && clearance < 0.15 * unit) car.speed = car.lastStep / dt;
      car.distance = lane.ahead(0, car.distance + car.lastStep);
      car.odometer += car.lastStep;
      lane.sample(car.distance, p);
      this.moveBody(car, near, player);
    }
  }

  private moveBody(car: TrafficVehicle, near: boolean, player: TrafficObstacle): void {
    if (!this.physics) return;
    if (!near) {
      if (car.body?.isEnabled()) car.body.setEnabled(false);
      return;
    }
    const p = car.pose;
    const h = car.bodyHeight,
      base = { x: p.x, y: p.y, z: p.z };
    const sy = Math.sin(p.yaw * 0.5),
      cy = Math.cos(p.yaw * 0.5),
      sp = Math.sin(p.pitch * 0.5),
      cp = Math.cos(p.pitch * 0.5);
    const sr = Math.sin(p.roll / 2), cr = Math.cos(p.roll / 2);
    const rotation = { x: cy * sp * cr + sy * cp * sr, y: sy * cp * cr - cy * sp * sr,
      z: cy * cp * sr - sy * sp * cr, w: cy * cp * cr + sy * sp * sr };
    // A re-enabled car must not sweep in from its previous location or materialize around the player.
    if (!car.body?.isEnabled()) {
      const dx = p.x - player.position.x,
        dz = p.z - player.position.z;
      if (
        Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) < car.width * 0.5 + player.radius &&
        Math.abs(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) < car.length * 0.5 + player.radius &&
        Math.abs(p.y + h * 0.5 - player.position.y) < h * 0.5 + player.radius
      )
        return;
      if (!car.body) {
        car.body = this.physics.raw.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
        this.physics.raw.createCollider(
          RAPIER.ColliderDesc.roundCuboid(car.width * 0.46, h * 0.42, car.length * 0.46, 0.065 * car.scale)
            .setTranslation(0, h * 0.52, 0)
            .setFriction(0.95)
            .setCollisionGroups(collisionGroups('terrain', 'goat')),
          car.body
        );
      }
      car.body.setTranslation(base, false);
      car.body.setRotation(rotation, false);
      car.body.setEnabled(true);
    }
    car.body.setNextKinematicTranslation(base);
    car.body.setNextKinematicRotation(rotation);
  }
  dispose(): void {
    for (const car of this.vehicles) if (car.body?.isValid()) this.physics?.removeBody(car.body);
    this.vehicles.length = 0;
    this.specialties.length = 0;
    this.lastTick = undefined;
    this.specialtyPreview = undefined;
    this.companion = undefined;
    this.companionHomes.length = 0;
    this.companionsReady = false;
  }
}
