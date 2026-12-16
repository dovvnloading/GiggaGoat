import {forward,V,add,sub,mul,RAPIER,type Vec3} from '../physics';
import {terrainFaceHeight} from '../world/terrain';
import type {Game,PlayerIntent} from './Game';
import type {HappeningMessage} from './IslandHappenings';
import {PrizeCargo,planar,type Cargo} from './PrizeCargo';
import {PRIZES,isPrize,local,prizeSites,type PrizeId,type PrizeSite} from './PrizeSites';

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export class PrizeArcade {
  readonly sites:PrizeSite[];
  readonly cargo:PrizeCargo;
  readonly shells:Cargo[]=[];
  trial?:PrizeSite;
  active?:PrizeId;
  prize?:Cargo;
  lastDrop?:Cargo;
  stage=0;
  flattened=new Set<number>();
  sweepAt=-Infinity;
  watched=false;
  retreat=false;
  private seen=0;
  latch?:{at:Vec3;anchor:Vec3;normal:Vec3;since:number;bakery:boolean};
  launchAt=-Infinity;
  private shot?:Vec3;
  private altitude?:number;
  private lick=false;
  private baa=false;
  lowering?:{cargo:Cargo;start:number;end:number};
  private scanAt=0;
  private note?:{text:string;until:number};
  constructor(private g:Game,private sound:(type:'prize-grab'|'prize-drop'|'prize-win'|'prize-sling'|'prize-stomp',p:Vec3)=>void){
    this.sites=prizeSites(g.island,g.happenings.sites,g.gigs.boards);
    this.cargo=new PrizeCargo(g);
  }
  ground(site:PrizeSite,x:number,z:number):Vec3{
    const p=local(site,x,0,z);
    if(site.id!=='ufo-claw')p.y=terrainFaceHeight(this.g.island,p.x,p.z);
    return p;
  }
  get booth():PrizeSite|undefined{
    if(!this.g.ambientLifeEnabled)return;
    const p=this.g.goat.torso.translation();
    return this.sites.find(s=>planar(s.at,p)<3.1*s.scale && Math.abs(p.y-s.at.y)<3.6*s.scale);
  }
  get goal():Vec3|undefined{
    const t=this.trial;if(!t)return;
    switch(t.id){
      case 'ufo-claw':return local(t,1.15,0,3.6);
      case 'wreck-a-rex':return this.ground(t,-2.5,12.8);
      case 'ghost-sheet':return this.ground(t,0,[4,8.5,13.5][this.stage]??13.5);
      case 'slime-sling':return local(t,-3.4,2.65,6.6);
    }
  }
  get awning():Vec3|undefined{
    const s=this.sites.find(s=>s.id==='slime-sling');return s && local(s,-3.4,1.65,-1.3);
  }
  private body(name:string,p:Vec3,r:number,mass:number,box=false):Cargo{
    const w=this.g.physics,body=w.raw.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z)
      .setLinearDamping(.32).setAngularDamping(1.8).setCcdEnabled(true));
    const shape=box?RAPIER.ColliderDesc.cuboid(r*.71,r,r*.71):RAPIER.ColliderDesc.ball(r);
    w.raw.createCollider(shape.setMass(mass).setFriction(.87).setRestitution(.04),body);
    w.registerBody(body,{kind:'arcade-prop'});return {body,name,radius:r};
  }
  private clearTrial():void{
    if(this.prize?.body.isValid())this.g.physics.removeBody(this.prize.body);
    this.prize=this.lastDrop=undefined;this.trial=undefined;this.stage=0;this.retreat=false;
    this.seen=0;this.watched=false;this.flattened.clear();this.shot=undefined;
  }
  reset():void{
    this.cargo.drop();this.clearTrial();this.active=undefined;this.altitude=undefined;
    this.lick=this.baa=false;this.lowering=undefined;this.latch=undefined;this.note=undefined;
  }
  start(site:PrizeSite):void{
    this.reset();this.g.landShark.reset();
    this.g.goat.interactions.detachTongue('replaced',false);
    this.trial=site;this.active=site.id;
    this.note=undefined;
    if(site.id==='ufo-claw'){
      const p=local(site,-11.2,0,-1);p.y=this.g.water.seaLevel+.75*site.scale;
      this.prize=this.body('plush sea monster',p,.68*site.scale,4);
    }else if(site.id==='ghost-sheet')this.placeShells(site,true);
  }
  private placeShells(site:PrizeSite,reset=false):void{
    for(const [i,name] of ['traffic cone','wheelie bin','mailbox'].entries()){
      const p=this.ground(site,2.1,(i-1)*2);const r=[.62,.85,.8][i]!*site.scale;p.y+=r;
      const old=this.shells[i];
      if(!old)this.shells.push(this.body(name,p,r,9,true));
      else if(reset){
        old.body.setTranslation(p,true);old.body.setRotation({x:0,y:0,z:0,w:1},true);
        old.body.setLinvel(V(),true);old.body.setAngvel(V(),true);this.g.physics.resetInterpolation(old.body);
      }
      const shell=this.shells[i]!.body;
      shell.lockTranslations(true,true);shell.lockRotations(true,true);
    }
  }
  private finish():void{
    const t=this.trial;if(!t)return;
    this.cargo.drop();this.g.keepsakes.winPrize(t.id,this.g.physics.time);
    this.sound('prize-win',this.g.goat.torso.translation());this.clearTrial();
    this.note=undefined;
  }
  private kick(delta:Vec3):void{
    this.g.goat.applyVelocityChange(delta);
  }
  private fly(input:PlayerIntent,wish:Vec3,dt:number):void{
    const g=this.g,p=g.goat.torso.translation(),v=g.goat.torso.linvel(),size=g.goat.size;
    const below=g.physics.raycast(p,V(0,-1,0),100,{predicate:c=>!c.parent() || !!c.parent()?.isFixed()});
    const floor=Math.max(g.water.seaLevel,below?.point.y??terrainFaceHeight(g.island,p.x,p.z));
    const min=floor+(this.cargo.held ? 2.85*size+1.9*this.cargo.held.radius+.45 : 2.65*size);
    this.altitude=clamp((this.altitude??(floor+4.4*size))+((input.jump?1:0)-(input.sprint?1:0))*6.2*dt,min,floor+34*size);
    const speed=this.cargo.held?8.2:11.5,gain=Math.min(1,dt*4.8);
    this.kick(V((wish.x*speed-v.x)*gain,(clamp((this.altitude-p.y)*4,-7,8)-v.y)*gain-g.physics.raw.gravity.y*dt,(wish.z*speed-v.z)*gain));
  }
  private pickup(id:PrizeId):void{
    if(this.lowering){this.lowering=undefined;return;}
    if(this.cargo.held){
      const deliver = this.readyToDrop;
      this.lastDrop=this.cargo.drop();this.sound('prize-drop',this.g.goat.torso.translation());
      if (deliver) this.finish();
      return;
    }
    const item=this.findTarget(id);
    if(!item){
      this.note={text:id==='ufo-claw'?'Fly closer and try again.':'Move closer and try again.',until:this.g.physics.time+1.8};return;
    }
    if(id==='ufo-claw'){
      const now=this.g.physics.time,reach=Math.max(0,this.g.goat.torso.translation().y-item.body.translation().y);
      this.lowering={cargo:item,start:now,end:now+.16+reach*.052};
      this.note=undefined;return;
    }
    this.grip(item,id);
  }
  private grip(item:Cargo,id:PrizeId):void{
    this.note=undefined;this.lastDrop=undefined;
    if(this.shells.some(s=>s.body.handle===item.body.handle)){
      item.body.lockTranslations(false,true);item.body.lockRotations(false,true);
    }
    this.cargo.grab(item,id==='ghost-sheet');
    this.sound('prize-grab',item.body.translation());
  }
  private findTarget(id:PrizeId):Cargo|undefined{
    // Never snatch a nearby crate in place of the marked toy.
    if (this.trial && id !== 'ghost-sheet') {
      return this.prize && this.cargo.select(id,[this.prize],true);
    }
    return this.cargo.select(id,this.shells);
  }
  private get carryingPrize(): boolean {
    return !!this.prize && this.cargo.held?.body.handle === this.prize.body.handle;
  }
  private get readyToDrop(): boolean {
    const site = this.trial, goal = this.goal;
    if (!site || !goal || !this.carryingPrize) return false;
    // The jaws stick out far beyond the player on a grown goat. Accept a
    // deliberate release with either the player or the toy over the mark.
    const radius = (site.id==='ufo-claw'?1.55:2.1)*site.scale;
    const p = this.prize!.body.translation();
    return p.y >= goal.y - site.scale && (planar(p,goal)<radius ||
      planar(this.g.goat.torso.translation(),goal)<radius);
  }
  private stomp():void{
    const g=this.g,at=g.goat.torso.translation(),time=g.physics.time;
    if(time-this.sweepAt<.6)return;
    this.sweepAt=time;this.sound('prize-stomp',at);
    const reach=4*g.goat.size;
    for(const [handle] of g.propByBody){
      const body=g.physics.raw.getRigidBody(handle);if(!body?.isDynamic() || !body.isEnabled() || this.cargo.held?.body.handle===handle)continue;
      const p=body.translation(),d=planar(p,at);
      if(d>reach || Math.abs(p.y-at.y)>reach*.7)continue;
      body.applyImpulse(mul(V((p.x-at.x)/Math.max(.25,d)*6,3.6,(p.z-at.z)/Math.max(.25,d)*6),body.mass()),true);
    }
    if(this.trial?.id==='wreck-a-rex'){
      for(let i=0;i<3;i++)if(planar(at,this.block(this.trial,i))<reach)this.flattened.add(i);
      if(this.flattened.size===3 && !this.prize)this.dropTower(this.trial);
    }
  }
  block(s:PrizeSite,i:number):Vec3{return this.ground(s,[-1.8,1.65,-1.3][i]!,3.4+i*2.8);}
  private dropTower(s:PrizeSite):void{
    const p=this.ground(s,.6,10);
    p.y+=4.25*s.scale;
    if(!this.prize)this.prize=this.body('water tower',p,.68*s.scale,6,true);
    else {this.prize.body.setTranslation(p,true);this.prize.body.setLinvel(V(),true);this.prize.body.setAngvel(V(),true);}
    this.prize.body.setGravityScale(.20,true);this.lastDrop=undefined;
  }
  private cargoTrial(dt:number):void{
    const t=this.trial,item=this.prize,goal=this.goal;if(!t || !item || !goal)return;
    const p=item.body.translation(),s=t.scale,held=this.cargo.held?.body.handle===item.body.handle;
    if(this.lastDrop?.body.handle===item.body.handle && !held && planar(p,goal)<(t.id==='ufo-claw'?1.55:2.1)*s &&
        p.y>=goal.y-.08*s && p.y<=goal.y+1.5*s){this.finish();return;}
    if(t.id==='ufo-claw' && !held && p.y<this.g.water.seaLevel+item.radius*.8){
      const v=item.body.linvel(),dy=this.g.water.seaLevel+item.radius*.8-p.y;
      item.body.applyImpulse(mul(V(-v.x*1.5,clamp(dy*18-v.y*5-this.g.physics.raw.gravity.y,0,48),-v.z*1.5),item.body.mass()*dt),true);
    }else if(t.id==='wreck-a-rex' && !held && (planar(p,t.at)>25*s || p.y<t.at.y-3*s)){
      this.dropTower(t);
    }
  }
  get beamAngle():number{return Math.sin(this.g.physics.time*1.12)*1.55;}
  private patrol(wish:Vec3,dt:number):void{
    const t=this.trial;if(!t)return;
    const p=this.g.goat.torso.translation(),keeper=this.ground(t,-3.6,7.5);
    const bearing=Math.atan2(p.z-keeper.z,p.x-keeper.x);
    const facing=-t.yaw+this.beamAngle;
    this.watched=planar(p,keeper)<=10.3*t.scale && Math.cos(bearing-facing)>Math.cos(.47);
    const moving=Math.hypot(wish.x,wish.z)>.12;
    if(this.watched && (moving || !this.cargo.held))this.seen+=dt;
    else this.seen=0;
    if(this.seen>.36){this.retreat=true;this.seen=0;}
    if(this.retreat){
      if(!moving && this.cargo.held)this.retreat=false;
      return;
    }
    if(this.cargo.held && !this.watched && planar(p,this.goal!)<1.9*t.scale && ++this.stage===3)this.finish();
  }
  private slime(input:PlayerIntent,down:boolean,up:boolean,wish:Vec3):void{
    const g=this.g,goat=g.goat,p=goat.torso.translation(),time=g.physics.time,size=goat.size;
    const face=forward(input.cameraYaw??goat.locomotion.heading),bakery=this.sites.find(s=>s.id==='slime-sling'),awning=this.awning;
    if(down && !this.shot){
      const hit=g.physics.raycast(p,face,3.15*size,{predicate:c=>!c.parent() || !!c.parent()?.isFixed()});
      const challenge=this.trial?.id==='slime-sling';
      if(bakery && awning && planar(p,awning)<3.1*bakery.scale && Math.abs(p.y-awning.y)<2.2*Math.max(1,size) &&
          (challenge || (awning.x-p.x)*face.x+(awning.z-p.z)*face.z>-.25)){
        this.latch={at:{...p},anchor:awning,normal:V(Math.sin(bakery.yaw),0,Math.cos(bakery.yaw)),since:time,bakery:true};
        this.note=undefined;
      }else if(challenge){
        this.note={text:'Move closer to the gold arrow.',until:time+2};
      }else if(hit && Math.abs(hit.normal.y)<.70){
        this.latch={at:{...p},anchor:hit.point,normal:hit.normal,since:time,bakery:false};
      }else this.note={text:'Face a wall within tongue range, then hold Lick.',until:time+2};
    }
    if(this.latch){
      const l=this.latch,v=goat.torso.linvel(),d=sub(add(l.at,mul(l.normal,clamp((time-l.since)/.72,0,1)*.68*size)),p);
      if(up){
        if(l.bakery && this.trial?.id==='slime-sling') this.shot={...p};
        else {
          const aim=Math.hypot(wish.x,wish.z)>.20?wish:face;
          const dot=aim.x*l.normal.x+aim.z*l.normal.z;
          const dir=dot>.25?aim:V(aim.x-2*Math.min(0,dot)*l.normal.x+.45*l.normal.x,0,aim.z-2*Math.min(0,dot)*l.normal.z+.45*l.normal.z);
          const strength=clamp((time-l.since)/.72,0,1);
          const speed=9+6*strength,len=Math.hypot(dir.x,dir.z)||1;
          this.kick(sub(V(dir.x/len*speed,6.7+2.8*strength,dir.z/len*speed),v));
        }
        this.launchAt=time;this.latch=undefined;this.sound('prize-sling',p);
      }else this.kick(sub(mul(d,12),v));
    }
    if(this.trial?.id==='slime-sling' && this.shot && time-this.launchAt<2){
      const s=this.trial,h=this.goal!,n=V(Math.sin(s.yaw),0,Math.cos(s.yaw));
      const plane=(a:Vec3)=>(a.x-h.x)*n.x+(a.z-h.z)*n.z;
      const a=plane(this.shot),b=plane(p);
      if(a<0 && b>=0){
        const cross=add(this.shot,mul(sub(p,this.shot),-a/(b-a)));
        if(Math.hypot(cross.x-h.x,cross.y-h.y,cross.z-h.z)<1.8*s.scale)this.finish();
        else this.note={text:'Try again at the bakery awning!',until:time+2};
        this.shot=undefined;
      }else{
        // The crowded pavement can deflect the initial jump. Guide the
        // launch over it, correcting from the actual torso on every tick.
        // Only the physical crossing above can award the suit.
        const delta=sub(h,p), flight=Math.max(.08,planar(p,h)/15);
        const lift=clamp(delta.y/flight - .5*g.physics.raw.gravity.y*flight + 5,-9,14);
        const velocity=V(delta.x/flight,lift,delta.z/flight);
        // Maintain forward speed through the plane, even very near the rim.
        const toward=velocity.x*n.x+velocity.z*n.z;
        this.kick(sub(add(velocity,mul(n,Math.max(0,10-toward))),goat.torso.linvel()));
        this.shot={...p};
      }
    } else if (this.shot) this.shot=undefined;
  }
  step(input:PlayerIntent,dt:number):PlayerIntent{
    const g=this.g,at=g.goat.torso.translation(),time=g.physics.time;
    if(!g.ambientLifeEnabled || g.landShark.trial){if(this.active || this.trial)this.reset();return input;}
    if(this.trial && (planar(this.trial.at,at)>52*this.trial.scale || at.y<this.trial.at.y-16*this.trial.scale))this.reset();
    const equipped=g.keepsakes.equipped.back;
    const id=this.trial?.id??(isPrize(equipped)?equipped:undefined);
    if(id!==this.active){this.reset();this.active=id;g.goat.interactions.detachTongue('replaced',false);}
    if(!id)return input;
    if(id==='ghost-sheet' && !this.shells.length){
      const s=this.sites.find(s=>s.id===id);if(s && planar(s.at,at)<30*s.scale)this.placeShells(s);
    }
    const yaw=input.cameraYaw??g.goat.locomotion.heading,mx=input.moveX??0,mz=input.moveZ??0;
    const wish=V(Math.sin(yaw)*mz+Math.cos(yaw)*mx,0,-Math.cos(yaw)*mz+Math.sin(yaw)*mx);
    const down=!!input.tongue && !this.lick,up=!input.tongue && this.lick;
    if(id==='ufo-claw')this.fly(input,wish,dt);
    if(id==='slime-sling')this.slime(input,down,up,wish);
    else{
      if(down)this.pickup(id);
      if(this.lowering && time>=this.lowering.end){
        const target=this.findTarget(id);
        if(target?.body.handle===this.lowering.cargo.body.handle)this.grip(target,id);
        else this.note={text:'The claw missed. Line up above the prop and try again.',until:time+2};
        this.lowering=undefined;
      }
      if(!this.cargo.held && !this.lowering && time>=this.scanAt){this.cargo.target=this.findTarget(id);this.scanAt=time+.14;}
      this.cargo.step(id,dt);
      if(id==='wreck-a-rex' && input.bleat && !this.baa)this.stomp();
      if(this.trial?.id==='ghost-sheet')this.patrol(wish,dt);
      else if(this.prize)this.cargoTrial(dt);
    }
    this.lick=!!input.tongue;this.baa=!!input.bleat;
    return {...input,tongue:false,flingTongue:false,reelTongue:false,bleat:id==='wreck-a-rex'?false:input.bleat,
      ...(id==='ufo-claw'||this.latch?{jump:false,glide:false,sprint:false,climb:false}:{}),
      ...(this.latch?{moveX:0,moveZ:0}:{})};
  }
  /** The gold marker, compass and instructions always follow the same step. */
  get target(): Vec3 | undefined {
    const t = this.trial;
    if (!t) return;
    switch (t.id) {
      case 'ufo-claw': return this.carryingPrize ? this.goal : this.prize?.body.translation();
      case 'wreck-a-rex': {
        const i = [0,1,2].find(index=>!this.flattened.has(index));
        return i !== undefined ? this.block(t,i) : this.carryingPrize ? this.goal : this.prize?.body.translation();
      }
      case 'ghost-sheet': return this.cargo.held ? this.goal : this.shells[1]?.body.translation();
      case 'slime-sling': return this.latch?.bakery || this.shot ? this.goal : this.awning;
    }
  }

  private challenge(id: PrizeId, title: string): HappeningMessage {
    const target = this.target, held = this.cargo.held, ready = this.cargo.target;
    let task: string, detail: string;
    if (id==='ghost-sheet') {
      detail = this.stage+' / 3 lanterns';
      task = !held ? 'Tap Lick by a cone, bin or mailbox to hide.' :
        this.watched || this.retreat ? 'Freeze! Stop moving.' : 'Go to the gold lantern. Stop in the light!';
    } else if (id==='slime-sling') {
      detail = this.latch?.bakery || this.shot ? '1 / 2 · Fly through the doughnut' : '0 / 2 · Stick to the awning';
      task = this.shot ? 'Through the doughnut!' : this.latch?.bakery ? 'Let go of Lick to fly!' :
        target && planar(this.g.goat.torso.translation(),target)<3.1*this.trial!.scale ?
          'Hold Lick, then let go to fly!' : 'Walk to the gold arrow by the bakery.';
    } else if (id==='wreck-a-rex' && this.flattened.size<3) {
      detail = this.flattened.size+' / 5 · Smash 3 buildings';
      task = 'Press Bleat by the marked building.';
    } else {
      const claw = id==='ufo-claw', toy = claw?'Nessie':'the tower';
      const count = claw ? (this.carryingPrize?'1 / 2':'0 / 2') : (this.carryingPrize?'4 / 5':'3 / 5');
      detail = count + (this.carryingPrize?' · Deliver ':' · Pick up ')+toy;
      task = this.carryingPrize ? (this.readyToDrop ? 'Tap Lick now to drop!' :
        claw?'Fly to the striped basket.':'Walk to the little fire truck.') :
        this.lowering ? 'Hold still while the claw drops!' :
        ready ? 'Tap Lick to grab '+toy+'!' :
        claw ? 'Fly over the green toy. Sprint to go down.' : 'Walk up to the water tower.';
    }
    if (this.note && this.g.physics.time<this.note.until && !ready && !held && !this.latch) task=this.note.text;
    return {source:'costume',title,task,detail,target};
  }

  get message():HappeningMessage|undefined{
    const id=this.active??this.booth?.id;
    if(!id)return;
    const def=PRIZES.find(p=>p.id===id)!,held=this.cargo.held?.name,near=this.cargo.target?.name;
    if (this.trial) return this.challenge(id,def.name);
    let task:string,detail:string;
    if(!this.active){
      const owned=this.g.keepsakes.earned.has(id);
      task=owned?'You own this costume. Wear it in the Wardrobe.':def.clue;
      detail=owned?'OWNED · PLAY AGAIN':'INTERACT · TRY THE PRIZE';
    }else if(id==='ufo-claw'){
      task='Jump rises · Sprint descends · Tap Lick to grab or drop.';
      detail=this.lowering?'LOWERING CLAW':held?'CLAW · '+held.toUpperCase():near?'IN REACH · '+near.toUpperCase():'MOVE TO FLY · JUMP ↑ · SPRINT ↓';
    }else if(id==='ghost-sheet'){
      task='Tap Lick to enter a prop or leave your disguise.';
      detail=held?'POSSESSING · '+held.toUpperCase():'SEEK A LOOSE PROP';
    }else if(id==='wreck-a-rex'){
      task='Bleat for a tail sweep. Tap Lick to grab or release a prop.';
      detail=held?'JAWS · '+held.toUpperCase():'WRECK-A-REX';
    }else{
      task=this.latch?'Aim away and release Lick to slingshot.':'Face a wall and hold Lick to stick. Turn and release to launch.';
      detail=this.latch?'STRETCH '+Math.min(100,Math.round((this.g.physics.time-this.latch.since)/.72*100))+'%':'SLIME SLINGSHOT';
    }
    if(this.note && this.g.physics.time<this.note.until)task=this.note.text;
    if(this.active && !held && !near && !this.latch && !(this.note && this.g.physics.time<this.note.until))return;
    return {source:'keepsakes',title:def.name,task,detail};
  }
}
