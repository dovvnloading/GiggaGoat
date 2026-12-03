import type { IslandData, Vec3 } from '../world/types';
import type { HappeningMessage } from './IslandHappenings';

export interface BreachRing extends Vec3 { radius: number }

/** Score the centre of the goat crossing the open disc from below on a breach.
 * Sweeping the segment also catches fast crossings between two physics ticks. */
export function clearsBreachRing(start: Vec3, end: Vec3, ring: BreachRing): boolean {
  if (start.y >= ring.y || end.y < ring.y) return false;
  const t = (ring.y - start.y) / (end.y - start.y);
  return Math.hypot(start.x + (end.x-start.x)*t - ring.x,
    start.z + (end.z-start.z)*t - ring.z) < ring.radius;
}

export class LandShark {
  readonly scale: number;
  readonly station?: Vec3;
  readonly rings: BreachRing[] = [];
  loan = false;
  trial = false;
  cleared = 0;
  deadline?: number;
  lastClearAt=-Infinity;
  diving = false;
  surfaceY = 0;
  splash?: { at: number; position: Vec3 };
  private launchedFrom?: Vec3;
  private lastSupport = -Infinity;
  private status?: { text: string; until: number };

  constructor(island: IslandData) {
    this.scale = island.size / 600;
    const kiosk = island.props.find(p => p.kind === 'kiosk-icecream' && p.poiId === 'baa-ardwalk');
    if (!kiosk) return;
    const s = this.scale, p = kiosk.transform.position;
    const y = p.y - kiosk.size.y/2;
    this.station = { x:p.x - 4.8*s, y, z:p.z - 5*s };
    for (const [dx,dz] of [[-8.55,3],[-10.35,16],[-7.35,30]] as const)
      this.rings.push({ x:p.x+dx*s, y:y+2.1*s, z:p.z+dz*s, radius:2.45*s });
  }

  near(at: Vec3): boolean {
    const p = this.station, s=this.scale;
    return !!p && Math.abs(at.y-p.y) < 3*s && Math.hypot(at.x-p.x, at.z-p.z) < 3.6*s;
  }

  start(owned: boolean): void {
    this.reset();
    this.loan = !owned;
    this.trial = true;
  }

  reset(): void {
    this.loan=this.trial=this.diving=false;
    this.cleared=0;
    this.lastClearAt=this.lastSupport=-Infinity;
    this.launchedFrom=this.deadline=this.status=this.splash=undefined;
  }

  /** Called on the simulation clock, before resolving this tick's jump input. */
  update(at: Vec3, time: number, enabled: boolean, worn: boolean, jumpHeld: boolean,
    supportY: number | undefined, onBreach: () => void, onWin: () => void): void {
    if (!enabled) { this.reset(); return; }
    const base=this.station, s=this.scale;
    if (base && this.trial && (Math.abs(at.x-base.x)>20*s || at.z<base.z-12*s ||
        at.z>base.z+101*s || at.y<base.y-3*s || at.y>base.y+22*s)) this.reset();
    if (!this.loan && !worn) {
      if (this.trial || this.diving || this.launchedFrom) this.reset();
      return;
    }
    if (this.deadline !== undefined && time >= this.deadline) {
      this.cleared=0; this.deadline=undefined; this.launchedFrom=undefined;
      this.status={text:'Time up! Breach ring 1 to try again.',until:time+4};
    }
    if (this.launchedFrom) {
      const ring=this.rings[this.cleared];
      if (this.trial && ring && clearsBreachRing(this.launchedFrom,at,ring)) {
        this.cleared++;
        this.lastClearAt=time;
        if (this.cleared===this.rings.length) {
          this.trial=this.loan=false; this.deadline=undefined;
          this.status={text:'Three clean breaches! The Land Shark Suit is yours.',until:time+6};
          onWin();
        } else if (this.cleared===1) {
          this.status=undefined; this.deadline=time+30;
        }
      }
      this.launchedFrom=at.y>this.launchedFrom.y ? {...at} : undefined;
    }
    if (supportY!==undefined) {
      this.lastSupport=time; this.surfaceY=supportY;
    }
    // A seam between planks should not throw the player out of a dive.
    if (time-this.lastSupport>.12) this.diving=false;
    if (jumpHeld && supportY!==undefined) this.diving=true;
    if (this.diving && !jumpHeld) {
      this.diving=false; this.lastSupport=-Infinity;
      this.launchedFrom={...at};
      this.splash={at:time,position:{x:at.x,y:this.surfaceY,z:at.z}};
      onBreach();
    }
  }

  message(at: Vec3, time: number, owned: boolean): HappeningMessage | undefined {
    const title='Land Shark Suit', source='keepsakes';
    if (this.status && time<this.status.until)
      return {title,source,task:this.status.text,detail:this.trial?'RETURN TO THE GOLD RING':'EQUIPPED · FREE ROAM'};
    const ring=this.rings[this.cleared];
    const aligned=ring && this.diving && Math.hypot(at.x-ring.x,at.z-ring.z) < ring.radius*.88;
    if (this.trial) return {title,source,task:aligned?'Release Jump now!':'Hold Jump to swim. Release beneath the gold ring to breach.',
      detail:this.deadline===undefined?'RING 1 OF 3 · FIRST BREACH STARTS THE CLOCK':
        'RING '+(this.cleared+1)+' OF 3 · '+Math.ceil(this.deadline-time)+' S'};
    if (this.near(at)) return {title,source,task:owned?'Try the three-ring run again.':'Borrow the suit here. Breach all three rings to keep it.',
      detail:'INTERACT · '+(owned?'REPLAY':'TRY ON')};
  }
}