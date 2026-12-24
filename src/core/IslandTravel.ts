import type { IslandData, PropColliderDescriptor, Vec2, Vec3 } from '../world/types';
import { TUNING } from '../gameplay/config';
import { gridSample, segmentProjection, terrainFaceHeight } from '../world/terrain';
import { boardwalkBerths } from '../world/boardwalk';
import { LANTERN_HEIGHT } from '../world/lantern';
import { MIDWAY, midwayIds, isGarage, isMidway, MidwayDrive, midwayFooting, rideRotation, type MidwayId } from './MidwayRides';
import { add, rotate, V, type Quat } from '../physics/math';
import type { StuntSound } from './StuntGear';
import type { PlayerIntent } from './Game';
import { TravelTrials, type TrialBests } from './TravelTrials';
import type { CarId } from '../missions/catalogue';

export const RIDES = {
  boat: {
    name: 'Gullwing Runabout',
    port: 'Baa-ardwalk marina',
    hint: 'Cruise the coast. Pull up to a beach to go ashore.',
  },
  plane: {
    name: 'Saltwind Floatplane',
    port: 'Baa-ardwalk seaplane berth',
    hint: 'Build speed on the water, then climb over the island.',
  },
  balloon: {
    name: 'Honeycomb Balloon',
    port: 'Hoofington meadow',
    hint: 'Fire the burner, drift with the wind and trim your course.',
  },
  tram: {
    name: 'Summit Cable Car',
    port: 'Mt. Gigga foothills',
    hint: 'Ride the cable to the summit and step out at either end.',
  },
  ...MIDWAY,
} as const;
export type Ride = keyof typeof RIDES;
export const rideIds = Object.keys(RIDES) as Ride[];
/** Departures anybody can take from the travel menu. The goat's own cars are kept at home. */
export const stationIds = rideIds.filter((id): id is Exclude<Ride, CarId> => !isGarage(id));
export interface Craft {
  kind: Ride;
  position: Vec3;
  home: Vec3;
  stop: Vec3;
  heading: number;
  homeHeading: number;
  scale?: number;
  /** Hull draft or wheelie offset in model space, retained while parked. */
  lift?: number;
  speed: number;
  vertical: number;
  bank: number;
  pitch: number;
  /** Swell roll and heave of an occupied boat, simulated so the rider moves with the hull. */
  sway?: number;
  bob?: number;
}
/** A craft's drawable state. `pose()` blends the last two fixed ticks, like ragdoll interpolation. */
export interface CraftPose {
  position: Vec3;
  heading: number;
  pitch: number;
  bank: number;
  lift: number;
  scale: number;
  sway: number;
  bob: number;
}
const poseOf = (c: Craft): CraftPose => ({
  position: { ...c.position }, heading: c.heading, pitch: c.pitch, bank: c.bank,
  lift: c.lift ?? 0, scale: c.scale ?? 1, sway: c.sway ?? 0, bob: c.bob ?? 0,
});
/** Hull, chassis or basket orientation, including any boat swell. */
export const craftRotation = (c: Craft | CraftPose): Quat =>
  rideRotation({ heading: c.heading, pitch: c.pitch, bank: c.bank - (c.sway ?? 0) });
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const approach = (n: number, goal: number, step: number) => n + clamp(goal - n, -step, step);
const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
const rideScale = (goatSize: number) => Math.max(1, goatSize / 1.15);
const largestRideScale = rideScale(TUNING.size.GIGGA.scale);
// Include every query footprint in the broad phase, including the four-metre balloon meadow.
const obstacleMargin = Math.max(4, ...midwayIds.map(id => MIDWAY[id].radius * largestRideScale));
/** Where the rider's weight rests above the craft's origin, in model units. */
export const seatOf = (id: Ride): number => isMidway(id) ? MIDWAY[id].seat : seatHeight[id];
const seatHeight = { boat: 0.71, plane: 1.38, balloon: 0.34, tram: 0.29 };

function cableProfile(t: number): number {
  const span = Math.min(3, Math.floor(t * 4)),
    f = t * 4 - span;
  const start = Math.sin((span * Math.PI) / 4),
    end = Math.sin(((span + 1) * Math.PI) / 4);
  return (1 - f) * start + f * end - 0.035 * f * (1 - f);
}

/** Deterministic vehicle motion, boarding and landings, in metres and seconds. */
export class IslandTravel {
  readonly trials: TravelTrials;
  readonly midway = new MidwayDrive();
  private readonly obstacle = (x:number,z:number,r:number,ceiling:number) => Math.max(this.top(x,z,r,ceiling),this.trafficRoof(x,z,r,ceiling));
  readonly craft: Record<Ride, Craft>;
  readonly summit: Vec3;
  readonly cableLift: number;
  active: Ride | null = null;
  /** Cars still under their dust sheets. They cannot be boarded, and stations ignore them. */
  readonly locked = new Set<Ride>(rideIds.filter(isGarage));
  cableT = 0;
  /** Counts warps of the occupied craft (a splashdown return), so the rider can snap with it. */
  warps = 0;
  private cableGoal = 1;
  readonly moored: Partial<Record<Ride, Vec3>> = {};
  private readonly previous = {} as Record<Ride, CraftPose>;
  private note = '';
  private noteUntil = 0;
  private readonly cell = 12;
  private readonly obstacles = new Map<
    string,
    Array<{ x: number; z: number; hx: number; hz: number; top: number; base: number; breakableId?: string }>
  >();
  constructor(private readonly island: IslandData, best?: TrialBests, private readonly destroyed?: ReadonlySet<string>, private readonly sound:(s:StuntSound,p:Vec3)=>void = ()=>{}, readonly terrain=(x:number,z:number)=>gridSample(island,x,z),private readonly trafficRoof:(x:number,z:number,r:number,y:number)=>number=()=>-Infinity,garage?:Readonly<Record<CarId,{x:number;z:number;heading:number}>>) {
    this.trials = new TravelTrials(best);
    for (const p of island.props) {
      if (!p.collidable || p.body.type === 'dynamic') continue;
      const { position, rotationY } = p.transform;
      const c = Math.abs(Math.cos(rotationY)),
        s = Math.abs(Math.sin(rotationY));
      const hx = (p.size.x * c + p.size.z * s) / 2,
        hz = (p.size.z * c + p.size.x * s) / 2;
      const base = position.y - p.size.y / 2;
      const box = {
        x: position.x,
        z: position.z,
        hx,
        hz,
        top: base + (p.kind === 'lamp' ? LANTERN_HEIGHT : p.size.y),
        base,
        breakableId: p.breakable ? p.id : undefined,
      };
      this.block(box);
    }
    const poi = (id: string) => island.pois.find((p) => p.id === id)!.center;
    const openGround = (x: number, z: number, radius: number, canDepart?: (x: number, z: number) => boolean) => {
      let best = { x, y: gridSample(island, x, z), z },
        score = Infinity;
      let fallback = best, fallbackCost = Infinity;
      for (let r = 0; r <= 32; r += 2)
        for (let a = 0; a < (r ? 16 : 1); a++) {
          const px = x + r * Math.cos((a * Math.PI) / 8),
            pz = z + r * Math.sin((a * Math.PI) / 8),
            y = gridSample(island, px, pz);
          if (y < island.seaLevel + 1 || this.top(px, pz, radius) > y + 0.35) continue;
          const slope = Math.max(
            ...[
              [radius, 0],
              [-radius, 0],
              [0, radius],
              [0, -radius],
            ].map(([dx, dz]) => Math.abs(gridSample(island, px + dx!, pz + dz!) - y)),
          );
          const cost = r + slope * 12;
          if (cost < fallbackCost) { fallback = { x: px, y, z: pz }; fallbackCost = cost; }
          if (cost < score && (!canDepart || canDepart(px, pz))) {
            best = { x: px, y, z: pz };
            score = cost;
          }
        }
      return Number.isFinite(score) ? best : fallback;
    };
    const k = island.size / 600, farm = poi('hoofington'), mountain = poi('mt-gigga');
    const berths = boardwalkBerths(island);
    const west = berths[0]!, east = berths[1]!;
    const meadow = openGround(farm.x - 15 * k, farm.z + 40 * k, 4);
    const lower = openGround(mountain.x - 45 * k, mountain.z + 65 * k, 3,
      (x, z) => this.mountainTrailClearance({ x, z }, 2.45 * k) && this.trailAccess({ x, z }, k));
    this.summit = openGround(mountain.x + 6 * k, mountain.z + 4 * k, 2.2);
    for (const station of [meadow, lower, this.summit]) station.y = this.terrain(station.x, station.z);
    const craft = (kind: Ride, home: Vec3, stop: Vec3, heading: number): Craft => ({
      kind,
      home,
      stop,
      position: { ...home },
      heading,
      homeHeading: heading,
      speed: 0,
      vertical: 0,
      bank: 0,
      pitch: 0,
    });
    const upper = this.summit;
    const midway = {} as Record<MidwayId,Craft>;
    for(const id of midwayIds){
      const bay=isGarage(id)?garage?.[id]:undefined;
      if(bay){
        const {x,z,heading}=bay,home={x,y:this.terrain(x,z),z};
        // Step out behind the car, clear of its neighbours in the next bays.
        const off={x:x-Math.sin(heading)*3.4*k,y:0,z:z+Math.cos(heading)*3.4*k};
        off.y=this.terrain(off.x,off.z);
        midway[id]=craft(id,home,off,heading);
        this.parkWheels(midway[id]);
        home.y=midway[id].position.y;
        continue;
      }
      const spec=MIDWAY[id],site=poi(spec.poi);
      const near={x:site.x+spec.dx*k,z:site.z+spec.dz*k};
      const road=id==='tub'?island.roads.find(r=>r.id==='downtown-bleatsville--the-dam'):undefined;
      let departureYaw:number|undefined;
      if(road && road.points.length>2){
        const points=road.points;
        let j=1;
        for(let i=2;i<points.length-1;i++)if(distance(points[i]!,{...near,y:0})<distance(points[j]!,{...near,y:0}))j=i;
        const a=points[j]!,b=points[j-1]!;
        departureYaw=Math.atan2(b.x-a.x,a.z-b.z);
        near.x=a.x+Math.cos(departureYaw)*(road.width/2+1.45);near.z=a.z+Math.sin(departureYaw)*(road.width/2+1.45);
      }
      const departureRadius = spec.radius * largestRideScale;
      // Hunt for a parking spot with a usable approach even when the largest goat boards.
      const runway = (x: number, z: number, yaw: number, length: number) => {
        let score = 0;
        for (let d = 1; d <= length; d++) {
          const px = x + Math.sin(yaw) * d, pz = z - Math.cos(yaw) * d;
          const y = this.terrain(px, pz);
          if (this.top(px, pz, departureRadius, y + 1.5 * largestRideScale) > y + .35 ||
              (id !== 'duck' && y < island.seaLevel)) return { distance: d - 1, score };
          score += id === 'duck' && y < island.seaLevel ? 1.5 : 1;
        }
        return { distance: length, score };
      };
      const headings = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8);
      const runUp = 12;
      const home = openGround(near.x, near.z, Math.max(2.7, departureRadius),
        (x, z) => headings.some(yaw => runway(x, z, yaw, runUp).distance === runUp));
      let heading = 0, bestScore = -Infinity;
      for (const yaw of headings) {
        const path = runway(home.x, home.z, yaw, 22);
        const alignment = departureYaw === undefined ? 0 : 4 * Math.cos(yaw - departureYaw);
        const score = path.score + alignment + (path.distance >= runUp ? runUp : 0);
        if (score > bestScore) { bestScore = score; heading = yaw; }
      }
      home.y=this.terrain(home.x,home.z);
      const off=openGround(home.x+Math.cos(heading)*2.8,home.z+Math.sin(heading)*2.8,.8);
      off.y=this.terrain(off.x,off.z);
      midway[id]=craft(id,home,off,heading);
      this.parkWheels(midway[id]);
      home.y = midway[id].position.y;
    }
    this.craft = {
      ...midway,
      boat: craft('boat', west.home, west.stop, -Math.PI / 2),
      plane: craft('plane', east.home, east.stop, Math.PI / 2),
      balloon: craft('balloon', meadow, meadow, 0.3),
      tram: craft('tram', lower, lower, Math.atan2(upper.x - lower.x, lower.z - upper.z)),
    };
    let lift = 6 * k;
    for (let i = 1; i < 64; i++) {
      const t = i / 64,
        x = lower.x + (upper.x - lower.x) * t,
        z = lower.z + (upper.z - lower.z) * t;
      const floor = Math.max(this.terrain(x, z), this.top(x, z, 1.2));
      // Level access at both platforms, with clearance under the middle of the span.
      lift = Math.max(
        lift,
        (floor + Math.min(3, Math.min(t, 1 - t) * 32) - (lower.y + (upper.y - lower.y) * t)) /
          cableProfile(t),
      );
    }
    this.cableLift = lift;
    for (const id of rideIds) this.settle(this.craft[id]);
  }

  /** Register something solid that rides must steer round. */
  block(box: { x: number; z: number; hx: number; hz: number; top: number; base: number; breakableId?: string }): void {
    const { x, z, hx, hz } = box, margin = obstacleMargin;
    for (let i = Math.floor((x - hx - margin) / this.cell); i <= Math.floor((x + hx + margin) / this.cell); i++)
      for (let j = Math.floor((z - hz - margin) / this.cell); j <= Math.floor((z + hz + margin) / this.cell); j++) {
        const key = i + ',' + j, list = this.obstacles.get(key);
        if (list) list.push(box);
        else this.obstacles.set(key, [box]);
      }
  }

  /** The closest road-going ride the goat can take from where it was left. */
  nearestDrivable(from: Vec3): Craft | undefined {
    let best: Craft | undefined, near = Infinity;
    for (const id of midwayIds) {
      if (this.locked.has(id) || id === 'frog') continue;
      const d = distance(from, this.craft[id].position);
      if (d < near) { near = d; best = this.craft[id]; }
    }
    return best;
  }

  /** Forget a craft's motion history after a warp, so it is not drawn sliding from its old spot. */
  private settle(c: Craft): void {
    this.previous[c.kind] = poseOf(c);
  }

  /**
   * Drawable pose between the previous and latest fixed ticks. The rider's ragdoll bodies are
   * interpolated with the same alpha, so vehicle, rider and ride camera move as one.
   */
  pose(id: Ride, alpha: number): CraftPose {
    const c = this.craft[id], from = this.previous[id], to = poseOf(c);
    const t = clamp(alpha, 0, 1);
    if (t >= 1) return to;
    const mix = (a: number, b: number) => a + (b - a) * t;
    // Keep the latest heading's winding so callers can difference headings between frames.
    const turn = Math.atan2(Math.sin(c.heading - from.heading), Math.cos(c.heading - from.heading));
    return {
      position: {
        x: mix(from.position.x, to.position.x),
        y: mix(from.position.y, to.position.y),
        z: mix(from.position.z, to.position.z),
      },
      heading: c.heading - turn * (1 - t),
      pitch: mix(from.pitch, to.pitch),
      bank: mix(from.bank, to.bank),
      lift: mix(from.lift, to.lift),
      scale: mix(from.scale, to.scale),
      sway: mix(from.sway, to.sway),
      bob: mix(from.bob, to.bob),
    };
  }

  /** Orientation of the occupied craft. The rider's ragdoll is carried in this frame. */
  riderRotation(): Quat {
    return craftRotation(this.craft[this.active!]);
  }

  /** What a light or a wheel would land on near this height: ground, road or bridge deck. */
  surface(x: number, z: number, near: number): number {
    const ground = this.terrain(x, z), roof = this.top(x, z, 0, near + 1.2);
    return Math.max(ground, roof <= near + 1.2 ? roof : -Infinity);
  }

  private top(x: number, z: number, r: number, ceiling = Infinity): number {
    let y = -Infinity;
    for (const b of this.obstacles.get(Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell)) ?? []) {
      if (b.breakableId && this.destroyed?.has(b.breakableId)) continue;
      if (Math.abs(x - b.x) < b.hx + r && Math.abs(z - b.z) < b.hz + r && b.base < ceiling)
        y = Math.max(y, b.top);
    }
    return y;
  }

  cablePoint(t: number): Vec3 {
    const a = this.craft.tram.home,
      b = this.summit;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t + cableProfile(t) * this.cableLift,
      z: a.z + (b.z - a.z) * t,
    };
  }

  private mountainTrailClearance(at: Vec2, margin: number): boolean {
    return this.island.roads.every(route => {
      if (route.from !== 'mt-gigga' && route.to !== 'mt-gigga') return true;
      return route.points.every((point, index) => index === 0 ||
        segmentProjection(at, route.points[index - 1]!, point).distance > route.width / 2 + margin);
    });
  }

  private trailAccess(at: Vec2, scale: number): boolean {
    const height = this.terrain(at.x, at.z);
    return this.island.roads.some(route => {
      if (route.from !== 'mt-gigga' && route.to !== 'mt-gigga') return false;
      return route.points.some((b, i) => {
        if (!i || b.bridge) return false;
        const a = route.points[i - 1]!;
        const { t, distance } = segmentProjection(at, a, b);
        if (distance > 15 * scale || a.bridge) return false;
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        return Math.abs(this.terrain(x, z) - height) < Math.max(1.3 * scale, .27 * distance);
      });
    });
  }

  /** Set towers on the mountain shoulders, with the crossbeam spanning the cable. */
  cableSupports(t: number): PropColliderDescriptor[] {
    const scale = this.island.size / 600;
    const point = this.cablePoint(t), yaw = this.craft.tram.homeHeading;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const top = point.y + 4.07;
    return [-1, 1].flatMap(side => {
      for (const reach of [2.15, 3.4, 4.65, 5.9, 7.15, 8.4, 9.65]) {
        const x = point.x + c * side * reach * scale, z = point.z + s * side * reach * scale;
        if (!this.mountainTrailClearance({ x, z }, .58 * scale)) continue;
        const ground = this.terrain(x, z);
        if (ground > top - .6 * scale || this.top(x, z, .42 * scale, ground + 2 * scale) > ground + .35 * scale) continue;
        const floor = ground - .45 * scale;
        return [{ id: 'summit-line-support-' + t + '-' + side, shape: 'cylinder' as const,
          body: { type: 'static' as const }, transform: { position: { x, y: (floor + top) / 2, z }, rotationY: 0 },
          size: { x: .35 * scale, y: top - floor, z: .35 * scale } }];
      }
      return [];
    });
  }

  /**
   * Where a station's name board stands. With the line's heading, offsets are in the cabin's frame
   * (+X its open exit side) and clear the 4.6 m platform, so the parked cabin never hides the board.
   */
  stationSignPoint(point: Vec3, heading?: number): Vec3 {
    const scale = this.island.size / 600;
    const offsets = heading === undefined ?
      [[2.5, 1.15], [-2.5, 1.15], [1.15, 2.8], [-1.15, -2.8], [0, 3.9]] as const :
      [[-3.5, 0], [-3.5, 1.6], [-3.5, -1.6], [3.6, 1.9], [3.6, -1.9]] as const;
    const c = Math.cos(heading ?? 0), s = Math.sin(heading ?? 0);
    for (const [lx, lz] of offsets) {
      const dx = lx * c - lz * s, dz = lx * s + lz * c;
      const x = point.x + dx * scale, z = point.z + dz * scale;
      const y = terrainFaceHeight(this.island, x, z);
      if (Math.abs(y - point.y) < 1.5 * scale && this.mountainTrailClearance({ x, z }, .45 * scale) &&
        this.top(x, z, .45 * scale, y + scale) <= y + .3 * scale) return { x, y, z };
    }
    const [fx, fz] = heading === undefined ? [0, 2.8] : [-3.5 * c, -3.5 * s];
    const x = point.x + fx * scale, z = point.z + fz * scale;
    return { x, y: terrainFaceHeight(this.island, x, z), z };
  }

  station(p: Vec3): Ride | null {
    let nearest: Ride | null = null;
    let nearDistance = 4.6;
    for (const id of rideIds) {
      if (this.locked.has(id)) continue;
      const c = this.craft[id];
      const stops = id === 'tram' ? [c.stop, this.summit] : isMidway(id) ? [c.position, this.moored[id] ?? c.position] : [c.stop, this.moored[id] ?? c.stop];
      for (const stop of stops) {
        const d = distance(p, stop);
        if (d < nearDistance && Math.abs(p.y - stop.y) < 4) {
          nearest = id;
          nearDistance = d;
        }
      }
    }
    return nearest;
  }
  board(id: Ride, from?: Vec3, goatSize=1): void {
    this.trials.clear();
    const c = this.craft[id];
    const parked=this.moored[id];
    const reboard=!!(from && parked && (distance(from,parked)<=4.6 || (isMidway(id)&&distance(from,c.position)<=4.6)));
    if (id === 'tram') {
      this.cableT = from && distance(from, this.summit) < distance(from, c.stop) ? 1 : 0;
      this.cableGoal = 1 - this.cableT;
      Object.assign(c.position, this.cablePoint(this.cableT));
    } else if (!reboard)
      Object.assign(c.position, c.home);
    if (!reboard) { c.heading = c.homeHeading; c.lift = 0; }
    if(isMidway(id)){this.midway.reset(id);c.scale=rideScale(goatSize);}
    delete this.moored[id];
    this.active = id;
    c.speed = c.vertical = c.pitch = c.bank = 0;
    c.sway = c.bob = 0;
    this.parkWheels(c);
    this.settle(c);
    this.note = '';
  }
  seat(): Vec3 {
    const c = this.craft[this.active!];
    if(isMidway(c.kind)){
      const scale=c.scale??1;
      const seat=add(c.position,rotate(rideRotation(c),V(0,MIDWAY[c.kind].seat*scale,0)));
      seat.y+=(c.lift ?? 0)*scale;return seat;
    }
    // The footplate turns with the hull: a banking plane carries its pilot through the turn.
    const seat = add(c.position, rotate(craftRotation(c), V(0, seatHeight[c.kind], 0)));
    seat.y += c.bob ?? 0;
    return seat;
  }
  instruments(): string {
    if (!this.active) return '';
    const c = this.craft[this.active];
    if (c.kind === 'tram') {
      const destination = this.cableGoal ? 'Summit' : 'Foothills';
      const remaining = Math.ceil(
        (Math.abs(this.cableGoal - this.cableT) * distance(c.home, this.summit)) / 10,
      );
      return (
        destination +
        ' · ' +
        (remaining ? remaining + ' s' : 'At platform') +
        ' · ' +
        Math.round(c.position.y - this.island.seaLevel) +
        ' m'
      );
    }
    const speed = Math.round(Math.abs(c.speed) * 3.6) + ' km/h';
    if(isMidway(c.kind)){
      const d=this.midway;
      const status=c.kind==='frog'?'Spring '+Math.round(d.charge*100)+'%':c.kind==='pizza'?'Drift '+Math.round(d.charge*100)+'%':
        c.kind==='duck'?(d.submerged?'Afloat':'On land'):c.kind==='roller'?['Coral','Marigold','Mint','Sky','Orchid'][d.color]:
        c.kind==='tub'||c.kind==='bumper'||c.kind==='icecream'?(d.cooldown>0?'Ready in '+d.cooldown.toFixed(1)+' s':'Ready'):
        c.kind==='hotrod'?'Nitro '+Math.round(d.charge*100)+'%':c.kind==='banana'?'Peel '+Math.round(d.charge*100)+'%':
        c.kind==='saucer'?Math.max(0,Math.round(c.position.y-Math.max(this.terrain(c.position.x,c.position.z),this.island.seaLevel)))+' m up':'';
      return [speed,status].filter(Boolean).join(' · ');
    }
    const altitude = Math.round(c.position.y - this.island.seaLevel) + ' m';
    const target =
      c.kind === 'boat'
        ? { name: 'Marina', center: c.home }
        : this.island.pois.reduce((nearest, poi) =>
            distance(c.position, poi.center) < distance(c.position, nearest.center) ? poi : nearest,
          );
    const bearing = Math.atan2(target.center.x - c.position.x, c.position.z - target.center.z);
    const direction = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
      (Math.round(bearing / (Math.PI / 4)) + 8) % 8
    ];
    const range = Math.round(distance(c.position, target.center));
    const beacon =
      target.name +
      (range < 8
        ? c.kind === 'boat'
          ? ' · at berth'
          : ' · overhead'
        : ' ' + direction + ' ' + range + ' m');
    return [speed, ...(c.kind === 'boat' ? [] : [altitude]), beacon].join(' · ');
  }
  controls(pad: boolean, time: number, ride = this.active): string {
    if (ride === this.active && this.note && time < this.noteUntil) return this.note;
    if(isMidway(ride))return (pad?'Stick drive · A ':'WASD drive · Space ')+MIDWAY[ride].action+(pad?' · RB brake':' · Shift brake');
    switch (ride) {
      case 'boat':
        return pad ? 'Stick to throttle and steer' : 'W/S throttle · A/D steer';
      case 'plane':
        return pad
          ? 'Stick throttle/turn · A climb · RB descend'
          : 'W/S throttle · A/D turn · Space climb · Shift descend';
      case 'balloon':
        return pad
          ? 'Stick trim · A burn · RB vent'
          : 'WASD trim · Space burn · Shift vent';
      default:
        return this.cableT === this.cableGoal
          ? 'Arrived · ' + (pad ? 'X' : 'E') + ' to step out'
          : 'Riding to the ' + (this.cableGoal ? 'summit' : 'foothills');
    }
  }
  private say(text: string, time: number) {
    this.note = text;
    this.noteUntil = time + 2;
  }
  tick(dt: number, input: PlayerIntent, sea: number, time: number): number {
    if (!this.active) return 0;
    const c = this.craft[this.active],
      p = c.position;
    this.settle(c);
    if(isMidway(c.kind)){
      this.midway.tick(c.kind,c,dt,input,sea,time,this.island.size*.71,this.terrain,this.obstacle,this.sound);
      if(c.kind!=='duck' && c.kind!=='saucer' && c.position.y<=sea+.04 && this.terrain(c.position.x,c.position.z)<sea-.18){
        Object.assign(c.position,c.home);c.heading=c.homeHeading;c.lift=c.speed=c.bank=c.pitch=c.vertical=0;
        this.parkWheels(c);
        this.settle(c);
        this.warps++;
        this.midway.reset(c.kind);this.say('Splashdown! Back at '+MIDWAY[c.kind].port,time);
      }
      return 0;
    }
    if (c.kind === 'tram') {
      const span = distance(c.home, this.summit);
      this.cableT = approach(this.cableT, this.cableGoal, (dt * 10) / Math.max(1, span));
      c.speed = this.cableT === this.cableGoal ? 0 : 10;
      Object.assign(p, this.cablePoint(this.cableT));
      return 0;
    }
    const turn = clamp(input.moveX ?? 0, -1, 1),
      drive = clamp(input.moveZ ?? 0, -1, 1);
    const vertical = Number(!!(input.glide || input.jump)) - Number(!!input.sprint);
    const ground = gridSample(this.island, p.x, p.z),
      floor = Math.max(ground, sea);
    const airborne = p.y - floor > 0.7;
    let dx: number, dz: number;
    if (c.kind === 'balloon') {
      c.vertical = approach(c.vertical, vertical * 6, dt * 2.8);
      const aloft = p.y > ground + 0.55 || c.vertical > 0.3;
      const yaw = input.cameraYaw ?? c.heading;
      dx = aloft ? Math.sin(yaw) * drive * 7 + Math.cos(yaw) * turn * 7 + 1.9 + Math.sin(time * 0.06) : 0;
      dz = aloft ? -Math.cos(yaw) * drive * 7 + Math.sin(yaw) * turn * 7 - 0.9 : 0;
      c.speed = Math.hypot(dx, dz);
      c.bank = approach(c.bank, turn * 0.065, dt * 0.3);
    } else {
      const boat = c.kind === 'boat',
        max = boat ? 19 : 38;
      c.speed = approach(
        c.speed,
        drive > 0 ? max * drive : drive < 0 ? (boat ? -6 : 0) : boat ? 0 : c.speed,
        dt * (drive < 0 ? 10 : drive > 0 ? 7 : 2.8),
      );
      c.heading +=
        turn *
        dt *
        (boat ? 1.55 : airborne ? 0.95 : 0.72) *
        clamp(Math.abs(c.speed) / 5, 0.18, 1) *
        (c.speed < 0 ? -1 : 1);
      c.bank = approach(c.bank, turn * (boat ? 0.1 : airborne ? 0.43 : 0), dt * 0.9);
      c.vertical = boat ? 0 : approach(c.vertical, c.speed < 13 ? -4 : vertical * 10, dt * 5.5);
      c.pitch = approach(c.pitch, boat ? 0 : c.vertical * 0.025, dt * 0.55);
      dx = Math.sin(c.heading) * c.speed;
      dz = -Math.cos(c.heading) * c.speed;
    }
    const limit = this.island.size * 0.72,
      nx = clamp(p.x + dx * dt, -limit, limit),
      nz = clamp(p.z + dz * dt, -limit, limit);
    if (Math.abs(p.x + dx * dt) > limit || Math.abs(p.z + dz * dt) > limit) {
      this.say('Edge of island chart · turn back toward shore', time);
    }
    const terrain = gridSample(this.island, nx, nz);
    const blocked =
      c.kind === 'boat'
        ? terrain > sea - 0.35 || this.top(nx, nz, 1.15, sea + 1.3) > sea + 0.1
        : this.top(nx, nz, c.kind === 'plane' ? 2.5 : 1, p.y + 1.8) > p.y + 0.45 || terrain > p.y + 0.8;
    if (blocked) {
      c.speed = 0;
      this.say(
        c.kind === 'boat'
          ? 'Shallows or pier ahead · reverse to turn'
          : 'Obstacle ahead · climb or turn away',
        time,
      );
    } else {
      p.x = nx;
      p.z = nz;
    }
    const roof = this.top(p.x, p.z, c.kind === 'plane' ? 2.5 : 1, p.y + 1);
    const groundBelow = blocked ? ground : terrain;
    const below = Math.max(sea, groundBelow, c.kind === 'boat' ? -Infinity : roof);
    p.y = c.kind === 'boat' ? sea : clamp(p.y + c.vertical * dt, below, (165 * this.island.size) / 600);
    if (c.kind === 'boat') {
      // Swell is part of the simulated hull pose, so the seated rider rolls and heaves with it.
      c.sway = Math.sin(time * 1.7) * 0.025;
      c.bob = Math.sin(time * 1.7) * 0.06;
    }
    if (p.y <= below + 0.01 && c.vertical < 0) {
      c.vertical = 0;
      c.pitch = 0;
    }
    return this.trials.tick(c, dt, groundBelow, sea);
  }

  private parkWheels(c: Craft) {
    if (c.kind === 'saucer') c.lift = 0;
    if ((c.lift ?? 0) < 0) return;
    const floor = c.position.y;
    const fit = midwayFooting(c, (x,z) => {
      const surface = this.terrain(x,z), roof = this.top(x,z,0,floor + .38);
      return Math.max(surface, roof <= floor + .38 ? roof : -Infinity);
    });
    if (fit && Math.abs(fit.y - floor) < .38) {
      c.position.y = fit.y;
      c.pitch = fit.pitch;
      c.bank = -fit.roll;
    }
  }

  private landing(c: Craft, sea: number): Vec3 | string {
    const p = c.position;
    if (c.kind === 'tram') {
      if (this.cableT === 0) return c.stop;
      if (this.cableT === 1) return this.summit;
      return 'Step out when the cabin reaches a platform';
    }
    const midway = isMidway(c.kind);
    const landingSurface = (x: number, z: number) => {
      if (!midway) return gridSample(this.island, x, z);
      const roof = this.top(x, z, .7, p.y + 1.5);
      return Math.max(this.terrain(x, z), roof <= p.y + .38 ? roof : -Infinity);
    };
    const floor = landingSurface(p.x, p.z);
    if (Math.abs(c.speed) > 8 || (midway && Math.abs(c.vertical) > 0.6) || p.y > Math.max(floor, sea) + 2.4)
      return 'Slow down and land to get out · Pause for station return';
    if (!isMidway(c.kind) && distance(p, c.home) < 11 && Math.abs(p.y - c.home.y) < 3) return c.stop;
    for (const r of [2.8, 4.5, 7, 10]) {
      for (let i = 0; i < 16; i++) {
        const a = c.heading + (i * Math.PI) / 8;
        const reach=r*(isMidway(c.kind)?c.scale??1:1);
        const x = p.x + Math.cos(a) * reach, z = p.z + Math.sin(a) * reach;
        const y = landingSurface(x, z);
        if (y > sea + .22 && Math.abs(y - p.y) < 2.8 && this.top(x, z, .7) < y + .25) return {x,y,z};
      }
    }
    return isMidway(c.kind)?'Find clear ground to step off · Pause for station return':'Bring the craft closer to a dry shore';
  }

  canDisembark(sea: number): boolean {
    return this.active !== null && typeof this.landing(this.craft[this.active], sea) !== 'string';
  }

  exit(sea: number, time: number, returnHome = false): Vec3 | null {
    if (!this.active) return null;
    const c = this.craft[this.active];
    const exit = returnHome ? c.stop : this.landing(c, sea);
    if (typeof exit === 'string') {
      this.say(exit, time);
      return null;
    }
    this.trials.clear();
    this.active = null;
    this.note = '';
    if (returnHome || c.kind !== 'duck') c.lift = 0;
    if(returnHome){delete this.moored[c.kind];c.scale=1;}
    if (c.kind !== 'tram' && !returnHome && exit !== c.stop) this.moored[c.kind] = { ...exit };
    else if (c.kind !== 'tram' || returnHome) {
      Object.assign(c.position, c.home);
      c.heading = c.homeHeading;
      c.speed = c.bank = c.pitch = 0;
      if (c.kind === 'tram') this.cableT = 0;
    }
    // Cabin and basket riders step out beside the car, not inside it (the camera followed them in).
    const step = c.kind === 'tram' || (c.kind === 'balloon' && exit === c.stop) ? this.beside(c, exit) : exit;
    c.speed = c.vertical = c.bank = c.pitch = 0;
    c.sway = c.bob = 0;
    this.parkWheels(c);
    this.settle(c);
    return { ...step };
  }

  /** Clear, dry ground a few metres to either side of a parked car; the car's own spot otherwise. */
  private beside(c: Craft, at: Vec3): Vec3 {
    for (const reach of [3.2, 4.4, 5.8]) for (const side of [1, -1]) {
      // Right of the heading is (cos h, sin h) in this ride frame.
      const x = at.x + Math.cos(c.heading) * reach * side, z = at.z + Math.sin(c.heading) * reach * side;
      const y = gridSample(this.island, x, z);
      if (y > this.island.seaLevel + .22 && Math.abs(y - at.y) < 2.2 && this.top(x, z, .7) < y + .25) return { x, y, z };
    }
    return { ...at };
  }
}
