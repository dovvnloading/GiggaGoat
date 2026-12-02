import * as T from 'three';
import { CostumeRibbons, RIBBON_POINTS } from '../vfx/CostumeRibbons';
import type { WearableParticleBatch } from '../vfx/WearableParticleBatch';
import { RESERVE_OUTLET } from './KeepsakeModels';
import type { Glob } from './Toybox';

const saturate=(n:number)=>Math.max(0,Math.min(1,n));
type Drop = ReturnType<WearableParticleBatch['emit']>;

export class SneezeReserveSpray {
  private readonly jets=new CostumeRibbons('snot');
  private readonly lips=[new T.Vector3(),new T.Vector3()] as const;
  private readonly origins=[new T.Vector3(),new T.Vector3()] as const;
  private readonly aim=[new T.Vector3(),new T.Vector3()] as const;
  private readonly across=new T.Vector3();
  private readonly tmp=new T.Vector3();
  private readonly lastShot=new T.Vector3();
  private readonly hitPoint=new T.Vector3();
  private readonly normal=new T.Vector3();
  private readonly planeX=new T.Vector3();
  private readonly planeY=new T.Vector3();
  private since=Infinity; private fired=-Infinity; private nextDrop=-Infinity;
  private shot?:Glob; private stain?:Drop; private stuck=false; private aimed=false;
  private seed=0x6ed1c407;

  constructor(root:T.Group,private readonly particles:WearableParticleBatch){ root.add(this.jets.mesh); }
  reset(since:number):void {
    this.since=since;this.fired=-Infinity;this.shot=undefined;this.stain=undefined;
    this.stuck=false;this.jets.mesh.visible=false;
  }
  private random():number {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/0x100000000;
  }

  private outlets(mesh:T.Mesh):void {
    mesh.updateWorldMatrix(true,false);
    for(let i=0;i<2;i++)this.lips[i]!.set((i*2-1)*RESERVE_OUTLET.x,RESERVE_OUTLET.y,RESERVE_OUTLET.z).applyMatrix4(mesh.matrixWorld);
    this.across.subVectors(this.lips[1],this.lips[0]).normalize();
  }

  private sample(i:number,u:number,age:number,scale:number,reach:number,thread:boolean,out:T.Vector3):T.Vector3 {
    const side=i*2-1, bend=Math.sin(Math.PI*u), wave=Math.sin(16*u-23*age+i);
    out.lerpVectors(this.lips[i]!,this.origins[i]!,u*u).addScaledVector(this.aim[i]!,u*reach);
    out.addScaledVector(this.across,side*scale*(.23*bend+.052*u*wave+(thread?.18*bend:0)));
    out.y+=scale*((this.aimed?.10:.47)*bend-(this.aimed?.12:.48)*u*u
      +.051*u*Math.cos(u*13-age*27)+(thread?.13*bend:0));
    return out;
  }

  update(time:number,camera:T.Vector3,mesh:T.Mesh,carrier:T.Vector3,scale:number,sparse:boolean,bleatAt:number,glob:Glob|null):void {
    const shot=glob?.reserveAt!==undefined && glob.reserveAt>=this.since?glob:undefined;
    const cue=Math.max(bleatAt,shot?.reserveAt??-Infinity);
    const start=cue>=this.since && cue<=time && cue>this.fired && time-cue<.3;
    if(start){
      this.outlets(mesh);this.fired=cue;this.nextDrop=time;
      this.aimed=!!shot && shot.reserveAt===cue;
      for(let i=0;i<2;i++){
        this.origins[i]!.copy(this.lips[i]!);
        this.aim[i]!.set((i*2-1)*.19,.12,-1).transformDirection(mesh.matrixWorld);
        if(this.aimed)this.aim[i]!.lerp(this.tmp.copy(shot!.direction),.90).normalize();
      }
    }
    const age=time-this.fired;
    if(age>=0 && age<.51){
      if(!start)this.outlets(mesh);
      // Leading jet, full-pressure hose, then a free tail as the valves snap shut.
      const leading=saturate(age/.135+.035), trailing=saturate((age-.285)/.225);
      let reach=(this.aimed?3.3:2.85)*scale;
      if(this.aimed && shot?.stuck)reach=Math.min(reach,Math.max(.18*scale,this.lips[0].distanceTo(shot.position)));
      for(let j=0;j<this.jets.lanes.length;j++){
        const lane=this.jets.lanes[j]!, i=j%2, thread=j>1;
        lane.count=RIBBON_POINTS;
        for(let k=0;k<lane.count;k++){
          const t=k/(lane.count-1), first=thread?Math.max(trailing,.16):trailing;
          const u=first+(leading-first)*t;
          this.sample(i,u,age,scale,reach,thread,lane.points[k]!);
          const neck=.55+.45*Math.sin(16*u-26*age+i)**2;
          const tip=.14+.86*Math.sin(Math.PI*t)**.48;
          lane.widths[k]=scale*(thread?.035:.108)*neck*tip*(1-.48*trailing);
          lane.alpha[k]=(thread?.66:.98)*saturate((leading-first)*10)*(1-trailing*.55);
        }
      }
      this.jets.draw(camera,carrier);
      if(age<.34 && time>=this.nextDrop){
        this.nextDrop=time+(sparse?.079:.047);
        for(let i=0;i<2;i++){
          const sign=i*2-1, u=leading*(.36+.62*this.random());
          this.sample(i,u,age,scale,reach,false,this.tmp);
          const p=this.particles.emit(this.random()<.36?'strand':'gel','back',time,
            (.17+.19*this.random())*scale,.43+.24*this.random());
          p.origin.copy(this.tmp);p.velocity.copy(this.aim[i]!).multiplyScalar((2.5+3*this.random())*scale);
          p.velocity.addScaledVector(this.across,sign*(.45+1.1*this.random())*scale);
          p.velocity.y+=(.55+1.25*this.random())*scale;p.gravity=-7.3*scale;p.growth=-.38;p.aspect=.7+.22*this.random();
          if(!sparse || i===0){
            const mist=this.particles.emit('spritz','back',time,(.42+.22*this.random())*scale,.32);
            mist.origin.copy(this.tmp);mist.velocity.copy(p.velocity).multiplyScalar(.61);
            mist.growth=.8;mist.opacity=.66;mist.angle=this.random()*6;
          }
        }
      }
    }else this.jets.mesh.visible=false;
    this.projectile(shot,time,scale,sparse);
  }

  private splatter(time:number,scale:number,sparse:boolean,pop:boolean):void {
    const count=sparse?5:pop?11:8;
    for(let i=0;i<count;i++){
      const angle=(i+this.random()*.5)*Math.PI*2/count;
      const p=this.particles.emit(i%3===0?'strand':'gel','back',time,(.18+this.random()*.22)*scale,.42+this.random()*.31);
      p.origin.copy(this.hitPoint).addScaledVector(this.normal,.036*scale);
      const kick=(pop?2.6:1.8)*scale;
      p.velocity.copy(this.planeX).multiplyScalar(Math.cos(angle)*kick)
        .addScaledVector(this.planeY,Math.sin(angle)*kick).addScaledVector(this.normal,(1.1+2.2*this.random())*scale);
      p.gravity=-6.7*scale;p.growth=-.28;
    }
  }

  private projectile(shot:Glob|undefined,time:number,scale:number,sparse:boolean):void {
    if(shot!==this.shot){
      if(this.stuck){
        if(this.stain && this.shot?.target!==undefined)this.stain.life=0;
        if(this.shot && this.shot.life<=0)this.splatter(time,scale,sparse,true);
      }
      this.shot=shot;this.stain=undefined;this.stuck=false;
      if(shot)this.lastShot.copy(shot.position);
    }
    if(!shot)return;
    if(shot.stuck){
      this.normal.copy(shot.contactNormal??shot.direction).normalize();
      if(this.normal.dot(shot.direction)>0)this.normal.negate();
      this.hitPoint.copy(shot.position).addScaledVector(this.normal,-.22);
      if(!this.stuck){
        this.stuck=true;
        this.planeX.set(0,1,0);
        if(Math.abs(this.normal.y)>.90)this.planeX.set(1,0,0);
        this.planeX.cross(this.normal).normalize();this.planeY.crossVectors(this.normal,this.planeX);
        this.stain=this.particles.emit('splat','back',time,1.08*scale,1.32);
        this.stain.right.copy(this.planeX);this.stain.up.copy(this.planeY);this.stain.growth=.24;
        this.stain.angle=this.random()*6.28;this.splatter(time,scale,sparse,false);
      }
      this.stain?.origin.copy(this.hitPoint);
      return;
    }
    this.tmp.copy(shot.position).sub(this.lastShot);
    const len=this.tmp.length(), spacing=(sparse?.78:.46)*scale;
    if(len<spacing)return;
    const count=Math.min(sparse?2:4,Math.floor(len/spacing));
    for(let i=0;i<count;i++){
      const p=this.particles.emit(i%2?'gel':'strand','back',time,(.20+.12*this.random())*scale,.39);
      p.origin.copy(this.lastShot).addScaledVector(this.tmp,(i+.5)/count);
      p.velocity.copy(shot.direction).multiplyScalar(2.6*scale);p.velocity.y+=this.random()*.62*scale;
      p.velocity.addScaledVector(this.across,(this.random()-.5)*1.35*scale);
      p.gravity=-4.3*scale;p.growth=-.36;p.aspect=.70;
    }
    this.lastShot.copy(shot.position);
  }
  dispose():void {this.jets.dispose();}
}
