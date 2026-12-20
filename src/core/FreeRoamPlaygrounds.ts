import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { Vec3 } from '../physics';
import type { IslandData } from '../world';
import { terrainFaceHeight } from '../world/terrain';
import { happeningGround, type HappeningMessage } from './IslandHappenings';
import type { Game } from './Game';
import type { ToyCue } from './Toybox';

/** 'chain' is the Crane Yard site. Its saved name predates the Rhino Rescue that now runs there. */
export type PlaygroundId = 'chain' | 'stunt';
type StuntToy = 'pogo' | 'brew';
/** `chain` holds how many Crane Yard crates the goat has busted in one visit, saved under its old name. */
export interface PlaygroundBests { chain?: number; pogo?: number; brew?: number }
export interface PlaygroundSite {
  id: PlaygroundId;
  position: Vec3;
  scale: number;
  direction: { x: number; z: number };
  targets: Vec3[];
  gates: Vec3[];
}
/** A mission-owned prop the view draws from the shared prop library. */
export interface PlaygroundTarget {
  body: RigidBody;
  id: string;
  kind: 'crate' | 'barrel';
  size: Vec3;
  color: number;
  unregister: (() => void)[];
}

/** How many crate slots the Crane Yard site has, and so the best possible saved record there. */
export const CHAIN_TARGETS = 6;
const STUNT_SECONDS = 20;
const groundDistance = (a: Vec3, b: Vec3) => Math.hypot(a.x-b.x,a.z-b.z);

const seconds = (n: number) => n.toFixed(1) + 's';

/** Keep malformed or older saves harmless. No new coin payout is attached to retries. */
export function readPlaygroundBests(saved?: unknown): PlaygroundBests {
  if (!saved || typeof saved !== 'object') return {};
  const v = saved as PlaygroundBests, result: PlaygroundBests = {};
  if (typeof v.chain === 'number' && Number.isInteger(v.chain) && v.chain >= 1 && v.chain <= CHAIN_TARGETS) result.chain = v.chain;
  for (const toy of ['pogo','brew'] as const) {
    const best = v[toy];
    if (typeof best === 'number' && Number.isFinite(best) && best > 0 && best <= STUNT_SECONDS) result[toy] = best;
  }
  return result;
}

/** Search dry, clear, off-road strips beside the existing districts. No terrain changes.
 * A seed with no safe strip omits that station instead of overlapping authored scenery. */
export function placePlaygrounds(island: IslandData, excluded: readonly {x:number;z:number}[]): PlaygroundSite[] {
  const scale = island.size / 600, result: PlaygroundSite[] = [];
  for (const [id, district] of [['chain','crane-yard'],['stunt','baa-ardwalk']] as const) {
    const poi = island.pois.find(p => p.id === district);
    if (!poi) continue;
    const avoid = [...excluded, ...result.map(s => s.position)];
    const offsets = id === 'chain' ? Array.from({length:CHAIN_TARGETS},(_,i)=>4.1+1.45*i) : [2.8,5.9,9.2];
    let placed = false;
    for (const r of [22,30,38,46,54,62,70,78,86,94]) {
      if (placed) break;
      for (let i=0;i<32 && !placed;i++) {
        const angle = i * Math.PI/16, x = poi.center.x + Math.cos(angle)*r*scale, z = poi.center.z + Math.sin(angle)*r*scale;
        if (happeningGround(island,{x,z},avoid) === undefined) continue;
        const y = terrainFaceHeight(island,x,z);
        for (let d=0;d<8 && !placed;d++) {
          const heading = angle + d*Math.PI/4;
          const direction = {x:Math.cos(heading),z:Math.sin(heading)};
          const points: Vec3[] = [];
          let safe = true;
          for (const offset of offsets) {
            const px = x + direction.x*offset*scale, pz = z + direction.z*offset*scale;
            const sample = happeningGround(island,{x:px,z:pz},avoid);
            if (sample === undefined || Math.abs(sample-y) > .65*scale) { safe=false; break; }
            // Leave a shoulder beside the trial, so a reset never blocks a path.
            for (const side of [-1,1]) {
              if (happeningGround(island,{x:px-direction.z*side*1.8*scale,z:pz+direction.x*side*1.8*scale},avoid) === undefined) {
                safe=false; break;
              }
            }
            if (!safe) break;
            points.push({x:px,y:terrainFaceHeight(island,px,pz),z:pz});
          }
          if (!safe) continue;
          result.push({id,position:{x,y,z},scale,direction,
            targets:id==='chain'?points:[],
            gates:id==='stunt'?points.map((p,j)=>({...p,y:p.y+[2.1,3.1,4.2][j]!*scale})):[]});
          placed=true;
        }
      }
    }
  }
  return result;
}

type StuntRun = { site:PlaygroundSite; armedAt:number; started?:number; teleport:number;
  toy?:StuntToy; previous?:Vec3; gate:number; result?:string };

/** Places the two free-roam sites and runs the Boardwalk Toybox Stunts trial.
 * The Crane Yard site is placed here and played by `RhinoRescue`. */
export class FreeRoamPlaygrounds {
  readonly sites: PlaygroundSite[];
  readonly best: PlaygroundBests;
  private run?: StuntRun;
  private readonly off: (()=>void)[] = [];

  constructor(private readonly game: Game, saved?: PlaygroundBests) {
    this.best = readPlaygroundBests(saved);
    this.sites = placePlaygrounds(game.island, [
      ...game.gigs.boards.map(b=>b.position), ...game.happenings.sites.map(s=>s.position),
      ...game.island.spawns.map(s=>s.position),
      ...Object.values(game.travel.craft).flatMap(c=>[c.home,c.stop]),
    ]);
    const toyListener = (cue:ToyCue)=>this.noteToy(cue);
    game.toys.listeners.add(toyListener);
    this.off.push(()=>game.toys.listeners.delete(toyListener));
  }

  get activeId(): PlaygroundId | undefined { return this.run?.site.id; }
  get gateIndex(): number { return this.run?.gate ?? 0; }
  /** The stunt sign the goat is standing at. */
  near(feet: Vec3): PlaygroundSite | undefined {
    if (!this.game.ambientLifeEnabled) return;
    return this.sites.find(s=>s.id==='stunt' && groundDistance(s.position,feet)<=3*s.scale &&
      Math.abs(s.position.y-feet.y)<=2*s.scale);
  }

  /** An accepted bleat at the stunt sign starts or restarts the trial instead of shoving the props. */
  interact(feet: Vec3): boolean {
    const site = this.near(feet);
    if (!site) return false;
    this.run={site,armedAt:this.game.physics.time,teleport:this.game.teleportVersion,gate:0};
    return true;
  }

  private noteToy(cue:ToyCue):void {
    const run=this.run;
    if (!run || run.result) return;
    // An old foam blob popping is not a toy use.
    if (cue.toy==='foam' && cue.strength<1) return;
    if (cue.toy!=='pogo' && cue.toy!=='brew') {
      if (run.started!==undefined) run.result='Use one stunt toy · retry';
      return;
    }
    if (run.toy && run.toy!==cue.toy) {run.result='Use one stunt toy · retry';return;}
    if (!run.toy && groundDistance(run.site.position,cue.position)<=5*run.site.scale) {
      run.toy=cue.toy;run.started=this.game.physics.time;run.previous={...this.game.goat.torso.translation()};
    }
  }

  tick(feet:Vec3):void {
    const run=this.run, g=this.game;
    if (!run) return;
    const now=g.physics.time;
    if (!g.ambientLifeEnabled || groundDistance(feet,run.site.position)>32*run.site.scale ||
      g.teleportVersion!==run.teleport) {this.clear();return;}
    if (run.result) return;
    if (run.started===undefined) {
      if (now-run.armedAt>45) this.clear();
      return;
    }
    const elapsed=now-run.started;
    if (elapsed>STUNT_SECONDS) {run.result='Time up · retry';return;}
    const gate=run.site.gates[run.gate], torso=g.goat.torso.translation();
    const previous = run.previous;
    run.previous = torso;
    if (gate && previous && !g.goat.locomotion.grounded && !g.goat.isRagdoll) {
      const d = run.site.direction;
      const depth = (p: Vec3) => (p.x-gate.x)*d.x + (p.z-gate.z)*d.z;
      const from = depth(previous), to = depth(torso);
      if (from < 0 && to >= 0) {
        const t = -from/(to-from);
        const lateral = (previous.x+(torso.x-previous.x)*t-gate.x)*d.z -
          (previous.z+(torso.z-previous.z)*t-gate.z)*d.x;
        const height = previous.y+(torso.y-previous.y)*t-gate.y;
        if (Math.hypot(lateral,height) <= 1.65*run.site.scale) {
          run.gate++;
          return;
        }
      }
    }
    const last=run.site.gates[run.site.gates.length-1];
    if (!gate && last && g.goat.locomotion.grounded && run.toy) {
      if (g.goat.isRagdoll || groundDistance(feet,last)>3.5*run.site.scale) {
        run.result='Missed landing · retry';
        return;
      }
      const time=Math.max(.01,Math.round(elapsed*100)/100);
      const improved=this.best[run.toy]===undefined || time<this.best[run.toy]!;
      if (improved) this.best[run.toy]=time;
      run.result=(improved?'New best · ':'Finished · ')+seconds(time);
    }
  }

  message(feet:Vec3):HappeningMessage|undefined {
    if (!this.game.ambientLifeEnabled) return;
    const run=this.run, now=this.game.physics.time;
    if (!run && !this.near(feet)) return;
    const record='POGO '+(this.best.pogo?seconds(this.best.pogo):'—')+' · BREW '+(this.best.brew?seconds(this.best.brew):'—');
    let task='Fly through three rings and land.';
    let detail=record+' · E / X TO START';
    if (run) {
      if (run.result) {task=run.result;detail=record+' · BLEAT AT SIGN TO RETRY';}
      else {
        task=run.started===undefined?'Use Pogo Pickle or Toe Jam Brew at the sign':
          run.gate<run.site.gates.length?'Ring '+(run.gate+1)+'/'+run.site.gates.length:'Land at the finish ring';
        detail=run.started===undefined?record:Math.max(0,STUNT_SECONDS-(now-run.started)).toFixed(1)+'s · '+record;
      }
    }
    return {title:'Boardwalk Toybox Stunts',task,detail,source:'playground'};
  }

  snapshot():PlaygroundBests {return {...this.best};}
  clear():void {this.run=undefined;}
  dispose():void {this.clear();for (const off of this.off.splice(0)) off();}
}
