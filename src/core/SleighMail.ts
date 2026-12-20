import type { Vec3 } from '../physics';
import { heightAt } from '../world/island';
import type { IslandData, PoiId } from '../world/types';
import type { PlayerIntent } from './Game';

type Stop = [PoiId, number, number];
const farm = 'hoofington', pier = 'baa-ardwalk', city = 'downtown-bleatsville', yard = 'crane-yard',
  dam = 'the-dam', wood = 'whispering-pines', cape = 'old-lighthouse', peak = 'mt-gigga';

export const FLIGHTS = [
  { title: 'Midnight Mail', prize: 90, how: 'Steer towards each chimney. Fire the Box-O-Blaster when it locks on.',
    stops: [[wood,20,30],[cape,9,0],[farm,-22,-20],[farm,32,22],[pier,-10,0],[city,-20,12],
      [yard,0,15],[dam,0,0],[peak,0,0]] },
  { title: 'Wreath Rally', prize: 120, how: 'Fly through the wreaths. Line up early and boost on the straights.',
    stops: [[peak,65,44],[city,15,-32],[pier,18,-12],[pier,-66,-24],[farm,35,-18],[cape,36,28],
      [wood,-40,33],[dam,-52,0],[dam,41,35],[yard,-26,-44],[city,-33,-75],[farm,63,-65],
      [wood,60,64],[peak,14,-14]] },
  { title: 'The Big Thaw', prize: 160, how: 'Fly through a wreath, blast the ice off the next chimney, then fire a present.',
    stops: [[peak,46,-76],[yard,-9,0],[city,45,-60],[city,0,14],[pier,27,-39],[pier,-41,-15],
      [farm,68,-5],[farm,-9,0],[cape,41,63],[cape,4,0],[wood,-48,21],[wood,0,-14],
      [dam,-55,20],[dam,0,0],[peak,-48,-84],[peak,0,0]] },
] satisfies { title:string; prize:number; how:string; stops:Stop[] }[];

export interface MailSave { route: number; stop: number; medals: number[] }
export type MailSound = 'wonder-whoosh' | 'wonder-fanfare' | 'wonder-ice-crack' | 'wonder-handbell' | 'wonder-sleighbells';

const bearing = (a: Vec3, b: Vec3) => Math.atan2(b.x-a.x, a.z-b.z);
const angle = (n: number) => Math.atan2(Math.sin(n), Math.cos(n));
const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x-b.x, a.z-b.z);
const clamp = (n:number, max:number) => Math.max(-max, Math.min(max,n));

/** All three routes share the same flight deck. Save the next stop, never an airborne rider. */
export class SleighMail {
  readonly dock: Vec3;
  readonly landing: Vec3;
  readonly medals = new Set<number>();
  readonly scale: number;
  readonly routes;
  revision = 0;
  route = 0;
  stop = 0;
  flying = false;
  iced = false;
  position: Vec3;
  heading = -.78;
  speed = 0;
  lift = 0;
  size = 1;
  shot?: { from:Vec3; to:Vec3; hit:boolean; progress:number; duration:number };
  burst?: { position:Vec3; age:number; ice:boolean };
  receipt = '';
  sound?: (cue:MailSound) => void;

  constructor(island: IslandData, saved?: MailSave) {
    const s = this.scale = island.size / 600;
    const top = island.pois.find(p => p.id === peak)!.center;
    const ground = (x:number,z:number) => ({x, z, y:heightAt(island,x,z)+.4});
    this.dock = ground(top.x-4*s,top.z-4*s);
    this.landing = ground(top.x-.6*s,top.z+.6*s);
    this.position = {...this.dock};
    this.routes = FLIGHTS.map(f => f.stops.map(([id,dx,dz]) => {
      const poi = island.pois.find(p => p.id === id)!;
      const x = poi.center.x+dx*s, z = poi.center.z+dz*s;
      return { name:poi.name, position:{x,z,y:this.altitude(x,z)+1.7} };
    }));
    if (saved && Number.isInteger(saved.route) && this.routes[saved.route]) {
      this.route = saved.route;
      if (Number.isInteger(saved.stop) && this.routes[this.route]![saved.stop]) this.stop = saved.stop;
    }
    if (Array.isArray(saved?.medals)) for (const n of saved.medals)
      if (Number.isInteger(n) && this.routes[n]) this.medals.add(n);
  }

  toJSON(): MailSave { return { route:this.route, stop:this.stop, medals:[...this.medals] }; }
  get flight() { return FLIGHTS[this.route]!; }
  get target() { return this.routes[this.route]![this.stop]!; }
  get ring() { return this.route === 1 || (this.route === 2 && this.stop % 2 === 0); }
  get range() { return distance(this.position,this.target.position); }
  get turn() { return angle(bearing(this.position,this.target.position)-this.heading); }
  get locked() { return !this.ring && this.range <= 48 && (Math.abs(this.turn)<.62 || this.range<6); }
  get swivel() { return this.locked ? clamp(this.turn,.65) : 0; }
  get seat() { return {...this.position, y:this.position.y+1.08*this.size}; }

  near(p:Vec3) { return distance(p,this.dock)<7 && Math.abs(p.y-this.dock.y)<5; }

  // A smooth altitude envelope clears the satellite dish and the sheer mountain terraces.
  private altitude(x:number,z:number) {
    const t = Math.min(1,Math.hypot(x-this.dock.x,z-this.dock.z)/(164*this.scale));
    return this.dock.y + (21-65*t*t*(3-2*t))*this.scale;
  }

  board(size:number) {
    this.flying = true;
    this.size = size;
    this.position = {...this.dock};
    this.heading = bearing(this.position,this.target.position);
    this.speed = this.lift = 0;
    this.iced = this.route === 2 && !this.ring;
    this.receipt = '';
    this.sound?.('wonder-sleighbells');
  }

  park() {
    this.flying = false;
    this.shot = this.burst = undefined;
    this.size = 1;
    this.position = {...this.dock};
    this.heading = -.78;
  }

  private fire() {
    const p = this.position, yaw = this.heading+this.swivel, s = this.size;
    const from = { x:p.x+s*(1.52*Math.sin(this.heading)+1.52*Math.sin(yaw)), y:p.y+1.83*s,
      z:p.z-s*(1.52*Math.cos(this.heading)+1.52*Math.cos(yaw)) };
    const hit = this.locked;
    const to = hit ? {...this.target.position} :
      {x:from.x+52*Math.sin(yaw), y:from.y-9, z:from.z-52*Math.cos(yaw)};
    this.shot = { from, to, hit, progress:0, duration:.26+distance(from,to)/85 };
    this.sound?.('wonder-whoosh');
  }

  /** A completed flight returns its payout, including zero on a replay. */
  tick(dt:number, input:PlayerIntent): number | undefined {
    if (!this.flying) return;
    if (this.burst && (this.burst.age+=dt)>.65) this.burst = undefined;
    this.lift = Math.min(1,this.lift+dt*.8);
    const p = this.position;
    this.heading += (input.moveX ?? 0)*dt*1.95;
    const throttle = input.moveZ ?? 0;
    const desired = throttle*(throttle<0 ? 10 : input.sprint ? 32 : 20);
    this.speed += clamp(desired-this.speed,dt*30);
    const limit = 291*this.scale;
    p.x = clamp(p.x+Math.sin(this.heading)*this.speed*dt*this.lift,limit);
    p.z = clamp(p.z-Math.cos(this.heading)*this.speed*dt*this.lift,limit);
    p.y = this.dock.y+(this.altitude(p.x,p.z)-this.dock.y)*this.lift*(2-this.lift);
    if (!this.ring && !this.shot && this.lift===1 && (input.chargeHeadbutt || input.jump)) this.fire();
    let cleared = this.ring && this.range<6 && this.lift===1;
    if (this.shot && (this.shot.progress+=dt/this.shot.duration)>=1) {
      const hit = this.shot.hit;
      this.shot = undefined;
      if (hit && this.iced) {
        this.iced = false;
        this.burst = { position:this.target.position, ice:true, age:0 };
        this.sound?.('wonder-ice-crack');
      } else cleared = hit;
    }
    if (!cleared) return;
    this.burst = { position:this.target.position, ice:false, age:0 };
    this.revision++;
    if (++this.stop < this.flight.stops.length) {
      this.iced = this.route === 2 && !this.ring;
      this.sound?.('wonder-handbell');
      return;
    }
    const reward = this.medals.has(this.route) ? 0 : this.flight.prize;
    this.receipt = this.flight.title+' complete!'+(reward ? ' +'+reward+' Cud Coins' : '');
    this.medals.add(this.route);
    this.route = (this.route+1)%FLIGHTS.length;
    this.stop = 0;
    this.sound?.('wonder-fanfare');
    return reward;
  }
}
