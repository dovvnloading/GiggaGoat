import * as T from 'three';
import { CostumeRibbons, RIBBON_POINTS } from '../vfx/CostumeRibbons';
import type { WearableParticleBatch } from '../vfx/WearableParticleBatch';

class HemSample {
  readonly left=new T.Vector3();
  readonly right=new T.Vector3();
  at=0; phase=0; strength=0;
  copy(other:HemSample): void {
    this.left.copy(other.left);this.right.copy(other.right);
    this.at=other.at;this.phase=other.phase;this.strength=other.strength;
  }
}

/** World-space cloth history. Emission uses the carrier's travel, independently of idle fleece animation. */
export class GhostSheetTrail {
  private readonly silk=new CostumeRibbons('ghost');
  private readonly history=Array.from({length:RIBBON_POINTS-1},()=>new HemSample());
  private readonly tip=new HemSample();
  private readonly lastPos=new T.Vector3();
  private readonly direction=new T.Vector3();
  private readonly cross=new T.Vector3();
  private count=0; private next=0; private lastTime=-Infinity;
  private lastKnot=-Infinity; private nextWisp=0; private traveled=0; private sequence=0;

  constructor(root:T.Group,private readonly particles:WearableParticleBatch) { root.add(this.silk.mesh); }

  reset(): void {
    this.count=this.next=this.sequence=0;this.lastKnot=this.lastTime=-Infinity;
    this.nextWisp=this.traveled=0;this.silk.mesh.visible=false;
  }

  update(time:number,camera:T.Vector3,coat:T.Mesh,carrier:T.Vector3,scale:number,grounded:boolean,
    sparse:boolean,shellRadius?:number,roman=false): void {
    const dt=time-this.lastTime;
    if(!Number.isFinite(dt)){this.lastPos.copy(carrier);this.lastTime=time;return;}
    this.direction.subVectors(carrier,this.lastPos);
    if(grounded)this.direction.y=0;
    const distance=this.direction.length(), speed=dt>0?distance/dt/scale:0;
    if(distance>6*scale){this.reset();this.lastPos.copy(carrier);this.lastTime=time;return;}
    this.lastPos.copy(carrier);this.lastTime=time;
    const moving=speed>.24;
    const strength=T.MathUtils.clamp(speed/6.3,.14,1);
    const tip=this.tip;
    if(moving){
      if(time-this.lastKnot>.32)this.count=0;
      this.direction.multiplyScalar(1/distance);
      this.traveled+=distance/scale;
      tip.at=time;tip.phase=this.traveled;tip.strength=strength;
      if(shellRadius===undefined){
        coat.updateWorldMatrix(true,false);
        // Roman wears a vertical sheet. The goat's hem trails over its rump.
        if(roman)tip.left.set(-.14,-.375,-.015);
        else tip.left.set(-.225,-.235,.675);
        tip.right.set(-tip.left.x,tip.left.y,tip.left.z).applyMatrix4(coat.matrixWorld);
        tip.left.applyMatrix4(coat.matrixWorld);
      }else{
        this.cross.set(-this.direction.z,0,this.direction.x).normalize();
        if(this.cross.lengthSq()<.01)this.cross.set(1,0,0);
        tip.left.copy(carrier).addScaledVector(this.direction,-.54*shellRadius);
        tip.left.y=carrier.y-.24*shellRadius;
        tip.right.copy(tip.left).addScaledVector(this.cross,.44*shellRadius);
        tip.left.addScaledVector(this.cross,-.44*shellRadius);
      }
      if(time-this.lastKnot>=(sparse?.078:.051)){
        this.history[this.next]!.copy(tip);this.next=(this.next+1)%this.history.length;
        this.count=Math.min(this.count+1,this.history.length);this.lastKnot=time;
      }
      if(time>=this.nextWisp){
        const n=this.sequence++, s=n%2?1:-1;
        this.nextWisp=time+(sparse?.21:.135)/(1+.30*strength);
        const mote=this.particles.emit(n%3===2?'spirit':'wisp','back',time,(n%3===2?.28:.56)*scale,
          .67+strength*.24);
        mote.origin.copy(s<0?tip.left:tip.right);
        this.cross.subVectors(tip.right,tip.left).normalize();
        mote.velocity.copy(this.direction).multiplyScalar(-.25*scale)
          .addScaledVector(this.cross,s*.24*scale);
        mote.velocity.y+=(.43+.15*Math.sin(n*2.4))*scale;
        mote.sway=.095*scale;mote.angle=s*(.36+.48*Math.sin(n*1.7));mote.spin=-s*.63;
        mote.growth=.65;mote.opacity=shellRadius===undefined?.86:.58;
      }
    }
    if(!this.count || time-this.lastKnot>1.1){this.silk.mesh.visible=false;return;}
    const extra=moving && time!==this.lastKnot?1:0;
    let used=0;
    for(let i=0;i<this.count+extra;i++){
      const node=i<extra?tip:this.history[(this.next-1-i+extra+this.history.length)%this.history.length]!;
      const age=Math.max(0,time-node.at), life=.67+.40*node.strength, t=age/life;
      if(t>=1)break;
      const fade=1-t, wave=node.phase*2.05+age*3.25;
      this.cross.subVectors(node.right,node.left).normalize();
      for(let k=0;k<this.silk.lanes.length;k++){
        const lane=this.silk.lanes[k]!, thread=k===2,side=k===0?-1:1;
        const pos=lane.points[i]!;
        if(thread)pos.lerpVectors(node.left,node.right,.48+.35*Math.sin(wave+age));
        else pos.copy(side<0?node.left:node.right);
        const curl=(thread?.28:.17)*Math.sin(wave+(thread?1.8:k*2.3))+side*.09;
        pos.addScaledVector(this.cross,curl*scale*t);
        pos.y+=scale*(.65*t*t+.18*t*Math.sin(wave+(thread?2.6:k*2)));
        const tail=i===this.count+extra-1?.27:1;
        lane.widths[i]=scale*(thread?.045:(.109+.07*node.strength))*(.29+.71*fade)*tail
          *(1+.17*Math.sin(wave))*(shellRadius===undefined?1:.76);
        lane.alpha[i]=fade*fade*(thread?.72:.91)*(shellRadius===undefined?1:.66);
      }
      used++;
    }
    for(const lane of this.silk.lanes)lane.count=used;
    if(used>1)this.silk.draw(camera,carrier);else this.silk.mesh.visible=false;
  }
  dispose():void { this.silk.dispose(); }
}
