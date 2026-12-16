import type {RigidBody} from '@dimforge/rapier3d-compat';
import {add,mul,sub,V,forward,type Vec3} from '../physics';
import type {Game} from './Game';
import type {PrizeId} from './PrizeSites';

export interface Cargo { body:RigidBody; radius:number; name:string }
export const planar=(a:Vec3,b:Vec3)=>Math.hypot(a.x-b.x,a.z-b.z);
export class PrizeCargo {
  held?:Cargo;
  target?:Cargo;
  private sensorStates:boolean[]=[];
  private gravity=1;
  private possessing=false;
  constructor(private game:Game){}

  select(id:PrizeId,special:readonly Cargo[],markedOnly=false):Cargo|undefined{
    const g=this.game,p=g.goat.torso.translation(),size=g.goat.size,face=forward(g.goat.locomotion.heading);
    const claw=id==='ufo-claw',ghost=id==='ghost-sheet';
    let best=Infinity,chosen:Cargo|undefined;
    const inspect=(b:RigidBody,r:number,name:string)=>{
      if(!b.isEnabled() || !b.isDynamic() || r>2.7*size+.55 || b.mass()>190*size)return;
      const q=b.translation(),d=sub(q,p),flat=Math.hypot(d.x,d.z);
      const reach=markedOnly ? Math.max(1,size) : size;
      if(flat>(claw?1.65*reach+r*.55:2.5*reach+r) || (claw?(d.y>.3 || d.y < -11*Math.max(size,g.island.size/600)-r):Math.abs(d.y)>2.7*reach+r))return;
      if(!markedOnly && !claw && !ghost && d.x*face.x+d.z*face.z<-.15*size)return;
      const score=claw?flat+Math.abs(d.y)*.09:flat+Math.abs(d.y)*.18;
      if(score>=best)return;
      const length=Math.hypot(d.x,d.y,d.z);
      if(g.physics.raycast(p,d,Math.max(0,length-.2*r),{predicate:c=>!c.parent() || !!c.parent()?.isFixed()}))return;
      best=score;chosen={body:b,radius:r,name};
    };
    for(const item of special)inspect(item.body,item.radius,item.name);
    if(markedOnly)return chosen;
    for(const [handle,prop] of g.propByBody){
      if(prop.body.type!=='dynamic' || !prop.lickable || g.destroyedProps.has(prop.id))continue;
      const body=g.physics.raw.getRigidBody(handle);
      if(body)inspect(body,Math.max(prop.size.x,prop.size.y,prop.size.z)*.5,prop.kind.replaceAll('-',' '));
    }
    return chosen;
  }

  grab(c:Cargo,ghost:boolean):void{
    this.drop(); this.held=c;this.target=undefined;this.possessing=ghost;
    if(ghost){
      this.gravity=c.body.gravityScale();c.body.setGravityScale(0,true);
      for(let i=0;i<c.body.numColliders();i++){
        const collider=c.body.collider(i);this.sensorStates.push(collider.isSensor());collider.setSensor(true);
      }
    }
    c.body.wakeUp();
  }
  drop():Cargo|undefined{
    const held=this.held;
    if(held?.body.isValid() && this.possessing){
      held.body.setGravityScale(this.gravity,true);
      this.sensorStates.forEach((sensor,i)=>held.body.collider(i).setSensor(sensor));
      const goat=this.game.goat,p=goat.torso.translation(),ahead=forward(goat.locomotion.heading);
      // Exit beside the possessed prop so its solid collider cannot enclose the rider.
      const d=held.radius+.8*goat.size;
      for(const sign of [1,-1]){
        const dir=mul(ahead,sign);
        if(this.game.physics.raycast(p,dir,d,{predicate:c=>!c.parent() || !!c.parent()?.isFixed()}))continue;
        held.body.setTranslation(add(p,mul(dir,d)),true);break;
      }
      this.game.physics.resetInterpolation(held.body);
    }
    this.held=this.target=undefined;this.possessing=false;this.sensorStates.length=0;
    return held;
  }
  step(id:PrizeId,dt:number):void{
    const c=this.held;if(!c)return;
    if(!c.body.isValid() || !c.body.isEnabled()){this.drop();return;}
    const g=this.game,goat=g.goat,p=goat.torso.translation(),v=goat.torso.linvel(),size=goat.size;
    if(this.possessing){
      c.body.setTranslation(V(p.x,p.y-.58*size+c.radius*.65,p.z),true);
      c.body.setLinvel(v,true);c.body.setAngvel(V(),true);
      c.body.setRotation({x:0,y:Math.sin(-goat.locomotion.heading/2),z:0,w:Math.cos(goat.locomotion.heading/2)},true);
      return;
    }
    const claw=id==='ufo-claw',ahead=forward(goat.locomotion.heading);
    const dest=claw ? V(p.x,p.y-2.85*size-c.radius*.8,p.z) :
      add(goat.head.translation(),add(mul(ahead,c.radius+1.17*size),V(0,.40*size,0)));
    const delta=sub(dest,c.body.translation()),vel=c.body.linvel(),distance=Math.hypot(delta.x,delta.y,delta.z);
    if(distance>14*Math.max(size,g.island.size/600)+c.radius){this.drop();return;}
    // A damped winch pulls a real rigid body; sideways acceleration leaves it swinging.
    const pull=claw?16:35,damping=claw?5.1:8;
    const acceleration=V(delta.x*pull+(v.x-vel.x)*damping,delta.y*pull+(v.y-vel.y)*damping-g.physics.raw.gravity.y,
      delta.z*pull+(v.z-vel.z)*damping);
    const limit=claw?64:95;
    c.body.applyImpulse(mul(acceleration,c.body.mass()*dt*Math.min(1,limit/(Math.hypot(acceleration.x,acceleration.y,acceleration.z)||1))),true);
  }
}
