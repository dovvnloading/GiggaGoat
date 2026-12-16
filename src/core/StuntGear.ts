import type { AbilityCommands } from '../gameplay';
import { forward, mul, sub, V, type Vec3 } from '../physics';
import type { Game, PlayerIntent } from './Game';

export type StuntSound = 'jet-burst' | 'bubble-blow' | 'bubble-pop' | 'winch-zip' | 'record-scratch' | 'meteor-land' | 'beacon-call';

/** Transient effects of worn gear. All forces run on the fixed physics clock. */
export class StuntGear {
  jetAt = -Infinity;
  sneezeAt = -Infinity;
  blowingAt = -Infinity;
  windmilling = false;
  bubble?: { handle: number; radius: number; position: Vec3; until: number };
  readonly prints: {position:Vec3; normal:Vec3; heading:number; shoe:boolean; side:number; size:number; colour:number; time:number}[] = [];
  private stride = 0;
  private palette = 0;
  diving = false;
  impact?: {position:Vec3; at:number; radius:number};
  beacon?: {from:Vec3; direction:Vec3; at:number; reach:number};
  scratch?: {handle:number; at:number};
  scratchBeat = 0;
  constructor(private game: Game, private sound: (type: StuntSound, position: Vec3) => void) {}

  reset(): void {
    this.bubble = undefined;
    this.windmilling = false;
    this.diving=false;
    this.beacon=this.impact=this.scratch=undefined;
    this.prints.length=0; this.stride=0;
    this.jetAt = this.blowingAt = this.sneezeAt = -Infinity;
  }

  step(input: PlayerIntent, commands: AbilityCommands, dt: number): void {
    const g = this.game, goat = g.goat, worn = g.keepsakes.equipped, now = g.physics.time;
    if (!g.ambientLifeEnabled) { this.reset(); return; }
    if (goat.isRagdoll) {
      // An armed mailbag can hit the ground one tick after impact folds the goat.
      if (worn.back==='meteor-mail' && this.diving) this.meteor(false);
      else this.diving=false;
      this.windmilling=false;this.bubble=undefined;
      return;
    }
    const v = goat.torso.linvel();
    if (worn.back === 'sneeze-tank' && commands.bleat) this.sneezeAt = now;
    this.windmilling = worn.head === 'pinwheel-cap' && !!input.jump && !goat.locomotion.grounded &&
      !goat.locomotion.isClinging && v.y < -.45 && g.water.sample(goat.torso).fraction === 0;
    if (worn.back === 'soda-jumper' && commands.jump?.kind === 'flip') {
      const facing = forward(goat.locomotion.heading);
      const thrust = Math.max(0, 8 - v.x*facing.x - v.z*facing.z);
      this.kick(V(facing.x*thrust, Math.max(0, 8.6-v.y), facing.z*thrust));
      this.jetAt = now;
      this.sound('jet-burst', goat.torso.translation());
    } else if (this.windmilling) {
      // Brake progressively. Never turn the rotor into a source of upward flight.
      this.kick(V(0, Math.min(30*dt, Math.max(0, -1.85-v.y)), 0));
    }
    if (worn.back==='chalk-saddle') this.stampTrail(!!commands.bleat);
    else this.prints.length=0;
    if (worn.back==='crane-winch' && commands.bleat) {
      const target=goat.interactions.tongueBody, anchor=goat.interactions.tongueAnchorPoint;
      if(target?.isFixed() && anchor){
        const d=sub(anchor,goat.interactions.tongueOrigin),distance=Math.hypot(d.x,d.y,d.z);
        if(distance>1.1*goat.size){
          const speed=Math.min(10,distance*2);
          const dir=mul(d,1/distance);
          this.kick(mul(dir,Math.max(0,speed-v.x*dir.x-v.y*dir.y-v.z*dir.z)));
          goat.interactions.reel(-distance*.55);
          this.sound('winch-zip',goat.head.translation());
        }
      }
    }
    if(worn.back==='scratch-deck' && commands.bleat){
      this.scratchBeat=(this.scratchBeat+1)%4;
      this.sound('record-scratch',goat.head.translation());
      const target=this.frontProp();
      if(target){
        const body=g.physics.raw.getRigidBody(target.handle)!;
        body.applyImpulse(V(0,body.mass()*3.6,0),true);
        body.setAngvel(V(0,(this.scratchBeat%2?1:-1)*14,0),true);
        this.scratch={handle:target.handle,at:now};
      }
    }
    if(worn.back==='meteor-mail')this.meteor(!!commands.bleat);
    else this.diving=false;
    if(worn.head==='beacon-crown' && commands.bleat)this.callBeacon();
    if (worn.back !== 'bubble-organ') { this.bubble = undefined; return; }
    if (commands.bleat) {
      this.blowingAt = now;
      this.sound('bubble-blow', goat.head.translation());
      if (!this.bubble) {
        const target=this.frontProp();
        if(target)this.bubble={...target,until:now+2.4};
      }
    }
    const bubble = this.bubble;
    if (!bubble) return;
    const body = g.physics.raw.getRigidBody(bubble.handle);
    if (!body || !body.isDynamic() || !g.propByBody.has(bubble.handle)) { this.bubble = undefined; return; }
    bubble.position = body.translation();
    if (now >= bubble.until) {
      this.sound('bubble-pop', bubble.position);
      this.bubble = undefined;
      return;
    }
    const speed = body.linvel();
    body.applyImpulse(mul(V(-speed.x*.8*dt, Math.min(32*dt, Math.max(0, 2.6-speed.y)),
      -speed.z*.8*dt), body.mass()), true);
  }

  private kick(delta: Vec3): void {
    this.game.goat.applyVelocityChange(delta);
  }

  private stampTrail(bleat:boolean):void {
    const {goat,physics}=this.game, ground=goat.locomotion.groundHit;
    if(bleat)this.palette=(this.palette+1)%3;
    while(this.prints.length && physics.time-this.prints[0]!.time>18)this.prints.shift();
    if(!goat.locomotion.grounded || !ground || ground.body?.isDynamic())return;
    const p=ground.point, last=this.prints.at(-1);
    if(last && Math.hypot(p.x-last.position.x,p.z-last.position.z)<.64*goat.size)return;
    if(this.prints.length===64)this.prints.shift();
    this.prints.push({position:{...p},normal:{...ground.normal},heading:goat.locomotion.heading,
      shoe:this.game.form==='roman',side:this.stride%2?1:-1,size:goat.size,
      colour:this.palette*3+(this.stride++%3),time:physics.time});
  }

  private callBeacon():void {
    const g=this.game, from=g.goat.head.translation(), book=g.keepsakes;
    let target=book.sites.find(s=>s.id===book.tracked)?.position;
    if(!target){
      let best=Infinity;
      for(const s of book.sites){
        if(book.found.has(s.id))continue;
        const d=Math.hypot(s.position.x-from.x,s.position.z-from.z);
        if(d<best){best=d;target=s.position;}
      }
    }
    target??=g.island.pois.find(p=>p.id==='old-lighthouse')?.center;
    if(!target)return;
    const delta=sub(target,from),distance=Math.hypot(delta.x,delta.z);
    this.beacon={from:{...from},direction:V(delta.x/(distance||1),0,delta.z/(distance||1)),
      reach:Math.min(9,distance),at:g.physics.time};
    this.sound('beacon-call',from);
  }

  private meteor(bleat:boolean):void {
    const g=this.game,goat=g.goat;
    if(!this.diving && bleat && goat.locomotion.airborneSeconds>.14 && !goat.locomotion.grounded){
      this.kick(V(0,Math.min(0,-10-goat.torso.linvel().y),0));this.diving=true;
    }
    if(!this.diving || !goat.locomotion.grounded)return;
    this.diving=false;
    const center=goat.locomotion.groundHit?.point ?? goat.torso.translation(),radius=6.5*Math.sqrt(goat.size);
    this.impact={position:{...center},radius,at:g.physics.time};
    this.sound('meteor-land',center);
    const from=V(center.x,center.y+.25,center.z);
    for(const [handle] of g.propByBody){
      const body=g.physics.raw.getRigidBody(handle);
      if(!body?.isDynamic() || !body.isEnabled())continue;
      const d=sub(body.translation(),from),distance=Math.hypot(d.x,d.y,d.z);
      if(distance>=radius || g.physics.raycast(from,d,distance,{predicate:c=>c.parent()?.isFixed()===true}))continue;
      const power=8*(1-distance/radius);
      body.applyImpulse(mul(V(d.x/(distance||1)*power,2+power*.6,d.z/(distance||1)*power),body.mass()),true);
    }
  }

  private frontProp() {
    let selected: {handle:number;radius:number;position:Vec3}|undefined;
    const g = this.game, from = g.goat.head.translation(), face = forward(g.goat.locomotion.heading);
    let nearest = 8;
    for (const [handle, prop] of g.propByBody) {
      const body = g.physics.raw.getRigidBody(handle);
      if (!body?.isEnabled() || !body.isDynamic() || handle === g.goat.interactions.tongueBody?.handle) continue;
      const radius = Math.hypot(prop.size.x,prop.size.y,prop.size.z)*.53;
      if (radius > 2.6) continue;
      const position = body.translation(), d = sub(position,from), distance = Math.hypot(d.x,d.y,d.z);
      if (distance >= nearest || distance < .01 || face.x*d.x+face.z*d.z < .35*Math.hypot(d.x,d.z)) continue;
      if (g.physics.raycast(from,d,distance,{predicate:c=>c.parent()?.isFixed()===true})) continue;
      nearest = distance;
      selected = {handle, radius:Math.max(.55,radius), position};
    }
    return selected;
  }
}
