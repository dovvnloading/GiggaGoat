import type { RigidBody } from '@dimforge/rapier3d-compat';
import { RAPIER, collisionGroups, type Vec3 } from '../physics';
import type { IslandData } from '../world';
import { terrainFaceHeight } from '../world/terrain';
import { happeningGround, type HappeningMessage } from './IslandHappenings';
import type { Game } from './Game';
import type { ToyCue } from './Toybox';

export type PlaygroundId = 'chain' | 'stunt';
type StuntToy = 'pogo' | 'brew';
export interface PlaygroundBests { chain?: number; pogo?: number; brew?: number }
export interface PlaygroundSite {
  id: PlaygroundId;
  position: Vec3;
  scale: number;
  direction: { x: number; z: number };
  targets: Vec3[];
  gates: Vec3[];
}
export interface PlaygroundTarget {
  body: RigidBody;
  id: string;
  kind: 'crate' | 'barrel';
  size: Vec3;
  color: number;
  unregister: (() => void)[];
}

export const CHAIN_TARGETS = 6;
const CHAIN_SECONDS = 7;
const SODA_THRESHOLD = 7;
/** Seconds between the last target moving and the barrel's finale. */
const FIZZ_DELAY = .6;
/** A finished chain trial can be retried from anywhere along its row (site scale units). */
const CHAIN_RETRY_RANGE = 20;
const STUNT_SECONDS = 20;
const groundDistance = (a: Vec3, b: Vec3) => Math.hypot(a.x-b.x,a.z-b.z);

const title = (id: PlaygroundId) => id === 'chain' ? 'Crane Yard Chain Reaction' : 'Boardwalk Toybox Stunts';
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

type ChainRun = { kind:'chain'; site:PlaygroundSite; armedAt:number; started?:number; teleport:number;
  affected:Set<number>; popped:boolean; fizzAt?:number; waiting?:boolean; result?:string };
type StuntRun = { kind:'stunt'; site:PlaygroundSite; armedAt:number; started?:number; teleport:number;
  toy?:StuntToy; previous?:Vec3; gate:number; result?:string };
type Run = ChainRun | StuntRun;

/** Fixed-tick free-roam trial controller; uses existing Rapier and Toybox events.
 * Only trial-owned bodies are reset. The permanent island and economy are untouched. */
export class FreeRoamPlaygrounds {
  readonly sites: PlaygroundSite[];
  readonly targets = new Map<number, PlaygroundTarget>();
  readonly best: PlaygroundBests;
  private readonly debris = new Set<number>();
  private run?: Run;
  private readonly off: (()=>void)[] = [];
  /** Soda and breakable registrations wait for the headbutt, so nothing reacts to a stray bump. */
  private readonly arming: ((struck:number)=>void)[] = [];
  private soda?: RigidBody;

  constructor(private readonly game: Game, saved?: PlaygroundBests) {
    this.best = readPlaygroundBests(saved);
    this.sites = placePlaygrounds(game.island, [
      ...game.gigs.boards.map(b=>b.position), ...game.happenings.sites.map(s=>s.position),
      ...game.island.spawns.map(s=>s.position),
      ...Object.values(game.travel.craft).flatMap(c=>[c.home,c.stop]),
    ]);
    this.off.push(game.chains.events.on(e=>{
      if (this.targets.has(e.bodyHandle)) this.chainEvent(e.bodyHandle,e.type==='sodaPop');
    }));
    this.off.push(game.breakables.events.on(e=>{
      if (!this.targets.has(e.bodyHandle)) return;
      for (const handle of e.debrisHandles) this.debris.add(handle);
      this.chainEvent(e.bodyHandle,false);
    }));
    const toyListener = (cue:ToyCue)=>this.noteToy(cue);
    game.toys.listeners.add(toyListener);
    this.off.push(()=>game.toys.listeners.delete(toyListener));
  }

  get activeId(): PlaygroundId | undefined { return this.run?.site.id; }
  /** An attempt is armed or being scored; other prompts should stay out of the way. */
  get busy(): boolean { return !!this.run && !this.run.result; }
  get gateIndex(): number { return this.run?.kind==='stunt'?this.run.gate:0; }
  owns(handle: number): boolean { return this.targets.has(handle) || this.debris.has(handle); }
  near(feet: Vec3): PlaygroundSite | undefined {
    if (!this.game.ambientLifeEnabled) return;
    return this.sites.find(s=>groundDistance(s.position,feet)<=3*s.scale && Math.abs(s.position.y-feet.y)<=2*s.scale);
  }

  /** An accepted bleat at a station starts/restarts a trial instead of shoving the props.
   * A finished chain trial also restarts from beside its row, without a walk back to the sign. */
  interact(feet: Vec3): boolean {
    const done = this.run?.kind==='chain' && this.run.result && this.game.ambientLifeEnabled &&
      groundDistance(feet,this.run.site.position)<=CHAIN_RETRY_RANGE*this.run.site.scale ? this.run.site : undefined;
    const site = this.near(feet) ?? done;
    if (!site) return false;
    this.clear();
    if (site.id==='chain') {
      // A goat still standing in the row does not cost the retry: the row returns once it steps clear.
      this.run={kind:'chain',site,armedAt:this.game.physics.time,teleport:this.game.teleportVersion,
        affected:new Set(),popped:false,waiting:!this.spawnTargets(site)};
    } else this.run={kind:'stunt',site,armedAt:this.game.physics.time,teleport:this.game.teleportVersion,gate:0};
    return true;
  }

  private spawnTargets(site: PlaygroundSite): boolean {
    const g=this.game, k=site.scale;
    if (g.budget.available<CHAIN_TARGETS) return false;
    const plans=site.targets.map((p,i)=>{
      const barrel=i===CHAIN_TARGETS-1;
      const size={x:.9*k,y:(barrel?1.2:1.45)*k,z:.9*k};
      return {p:{...p,y:p.y+size.y/2+.035*k},size,barrel};
    });
    for (const {p,size} of plans) {
      const occupied=g.physics.raw.intersectionWithShape(p,{x:0,y:0,z:0,w:1},
        new RAPIER.Cuboid(size.x*.46,size.y*.46,size.z*.46),RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
      if (occupied) return false;
    }
    for (const [i,{p,size,barrel}] of plans.entries()) {
      // The row is held still until the headbutt, so walking up to it cannot spoil the attempt.
      const body=g.physics.raw.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x,p.y,p.z).setCcdEnabled(true).setLinearDamping(.25).setAngularDamping(.35)
        .lockTranslations().lockRotations());
      const collider=barrel?RAPIER.ColliderDesc.cylinder(size.y/2,size.x/2):
        RAPIER.ColliderDesc.cuboid(size.x/2,size.y/2,size.z/2);
      g.physics.raw.createCollider(collider.setMass(barrel?8:6).setFriction(.75)
        .setCollisionGroups(collisionGroups('prop')).setActiveEvents(
          RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS),body);
      const id=barrel?'playground-soda-0':'playground-crate-'+i;
      const unregister=[g.chains.registerDomino(body,{neighbourRadius:1.85*k,minKnockSpeed:1.05,
        neighbourKickSpeed:2.4,toppleAngle:.45})];
      if (barrel) {
        this.soda=body;
        this.arming.push(()=>unregister.push(
          g.chains.registerSoda(body,{impactThreshold:SODA_THRESHOLD,radius:2.8*k,shoveImpulse:20})));
      }
      // Whichever crate takes the headbutt stays intact, so it can still pass the knock along.
      if (i===CHAIN_TARGETS-2) this.arming.push(struck=>{
        if (struck!==body.handle) unregister.push(
          g.breakables.register(body,{impulseThreshold:18,damageThreshold:35,chunks:4,burstImpulse:7}));
      });
      g.physics.registerBody(body,{kind:'prop',owner:id,data:'playground-target'});
      g.budget.admit(body,{cleanupWhenSleeping:false});
      g.water.track(body);
      this.targets.set(body.handle,{body,id,kind:barrel?'barrel':'crate',size,
        color:barrel?0xe89c39:i===0?0xe6b04c:0xae8251,unregister});
    }
    g.physics.raw.propagateModifiedBodyPositionsToColliders();
    return true;
  }

  /** The first headbutt that lands on a target releases the row. A miss costs nothing.
   * `push` is the headbutt's impulse; the held crate absorbed the real one, so it is replayed here. */
  noteHeadbutt(handle?: number, push?: Vec3): void {
    const run=this.run;
    if (!run || run.kind!=='chain' || run.result) return;
    const struck=handle===undefined?undefined:this.targets.get(handle);
    if (!struck) return;
    if (run.started!==undefined) {run.result='Extra headbutt · bleat to retry';return;}
    run.started=this.game.physics.time;
    for (const arm of this.arming.splice(0)) arm(struck.body.handle);
    for (const {body} of this.targets.values()) {
      body.lockTranslations(false,true);body.lockRotations(false,true);
    }
    // Even a light tap sets the row going; a full charge throws the crate harder.
    const along=push?Math.hypot(push.x,push.z):0, mass=struck.body.mass();
    const dir=push && along>1e-6?{x:push.x/along,z:push.z/along}:run.site.direction;
    const impulse=Math.min(mass*8,Math.max(mass*2.6,along));
    const at=struck.body.translation();
    struck.body.applyImpulseAtPoint({x:dir.x*impulse,y:0,z:dir.z*impulse},
      {x:at.x,y:at.y+struck.size.y*.3,z:at.z},true);
  }
  /** Bleats, toys and the tongue only void an attempt while the reaction is being scored. */
  noteInterference(): void {
    const run=this.run;
    if (run?.kind==='chain' && run.started!==undefined && !run.result) run.result='One headbutt only · bleat to retry';
  }
  private chainEvent(handle:number,popped:boolean):void {
    const run=this.run;
    if (!run || run.kind!=='chain' || run.result || run.started===undefined) return;
    run.affected.add(handle);
    if (popped) run.popped=true;
  }
  private noteToy(cue:ToyCue):void {
    const run=this.run;
    if (!run || run.result) return;
    // An old foam blob popping is not a toy use.
    if (cue.toy==='foam' && cue.strength<1) return;
    if (run.kind==='chain') {this.noteInterference();return;}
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
      else if (run.kind==='chain' && run.waiting && this.spawnTargets(run.site)) {run.waiting=false;run.armedAt=now;}
      return;
    }
    const elapsed=now-run.started;
    if (run.kind==='chain') {
      // Once the whole row is moving, the barrel always fizzes over as the finale.
      if (run.affected.size===CHAIN_TARGETS && !run.popped) {
        run.fizzAt??=now+FIZZ_DELAY;
        if (now>=run.fizzAt && this.soda?.isValid()) g.chains.shakeSoda(this.soda,SODA_THRESHOLD);
      }
      if (elapsed>=CHAIN_SECONDS || (run.affected.size===CHAIN_TARGETS && run.popped)) {
        const score=run.affected.size;
        if (score>(this.best.chain??0)) this.best.chain=score;
        run.result=score===CHAIN_TARGETS && run.popped?'Chain complete · '+score+'/'+CHAIN_TARGETS+' · soda pop!':
          score+'/'+CHAIN_TARGETS+' targets'+(run.popped?' · soda pop!':'');
      }
      return;
    }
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
    const run=this.run, near=this.near(feet), now=this.game.physics.time;
    const site=run?.site??near;
    if (!site) return;
    const record=site.id==='chain'?'BEST '+(this.best.chain??0)+'/'+CHAIN_TARGETS:
      'POGO '+(this.best.pogo?seconds(this.best.pogo):'—')+' · BREW '+(this.best.brew?seconds(this.best.brew):'—');
    let task=site.id==='chain'?'One headbutt. Set the row in motion.':'Fly through three rings and land.';
    let detail=record+' · E / X TO START';
    if (run) {
      if (run.result) {task=run.result;detail=record+(run.kind==='chain'?' · E / X TO RETRY':' · BLEAT AT SIGN TO RETRY');}
      else if (run.kind==='chain') {
        task=run.waiting?'Step back · the row is resetting':run.started===undefined?'Headbutt any crate in the row':run.affected.size+'/'+CHAIN_TARGETS+' targets in motion';
        detail=run.waiting?record:run.started===undefined?'HOLD, THEN RELEASE HEADBUTT · '+record:
          Math.max(0,CHAIN_SECONDS-(now-run.started)).toFixed(1)+'s · '+record;
      } else {
        task=run.started===undefined?'Use Pogo Pickle or Toe Jam Brew at the sign':
          run.gate<run.site.gates.length?'Ring '+(run.gate+1)+'/'+run.site.gates.length:'Land at the finish ring';
        detail=run.started===undefined?record:Math.max(0,STUNT_SECONDS-(now-run.started)).toFixed(1)+'s · '+record;
      }
    }
    return {title:title(site.id),task,detail,source:'playground'};
  }

  snapshot():PlaygroundBests {return {...this.best};}
  clear():void {
    const g=this.game;
    this.run=undefined;
    const tether=g.goat.interactions;
    const held=tether.tongueBody;
    if (held && this.owns(held.handle)) tether.detachTongue('replaced',false);
    for (const {body,unregister} of this.targets.values()) {
      for (const off of unregister) off();
      g.water.untrack(body);g.budget.release(body);
      if (body.isValid()) g.physics.removeBody(body);
    }
    this.targets.clear();
    this.arming.length=0;this.soda=undefined;
    for (const handle of this.debris) {
      const body=g.physics.raw.getRigidBody(handle);
      if (body?.isValid()) {g.budget.release(body);g.physics.removeBody(body);}
    }
    this.debris.clear();
  }
  dispose():void {this.clear();for (const off of this.off.splice(0)) off();}
}
