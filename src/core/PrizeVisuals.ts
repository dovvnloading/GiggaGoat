import * as T from 'three';
import {placeSaucer} from '../character/saucer-pose';
import {terrainFaceHeight} from '../world/terrain';
import {PrizeArcade} from './PrizeArcade';
import type {Game} from './Game';
import {local,PRIZES,type PrizeSite} from './PrizeSites';
import {makeKeepsakeGeometry} from './KeepsakeModels';
import {ToyPaint,cargoArt,trialArt,ink,cream,gold} from './PrizeArt';
import type {Cargo} from './PrizeCargo';
import type {Vec3} from '../world/types';

function put(o:T.Object3D,p:Vec3){o.position.set(p.x,p.y,p.z);}
export class PrizeVisuals{
  readonly root=new T.Group();
  private painted=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.09});
  private glow=new T.MeshBasicMaterial({color:0x98ffe2});
  private cableMat=new T.MeshStandardMaterial({color:ink,metalness:.4,roughness:.42});
  private sites=new Map<PrizeSite,T.Group>();
  private sets=new Map<PrizeSite,T.Group>();
  private props=new Map<number,T.Mesh>();
  private art=new Map<string,T.Mesh>();
  private ship:T.Mesh;
  private controls?:T.Mesh;
  private head=new T.Group();
  private wire:T.Mesh;
  private jaws:T.Group[]=[];
  private crosshair:T.Mesh;
  private beacon:T.Group;
  private sweep:T.Mesh;
  private elastic:T.Mesh;
  private beam?:T.Mesh;
  private textures:T.Texture[]=[];
  private a=new T.Vector3();private b=new T.Vector3();private up=new T.Vector3(0,1,0);
  constructor(private g:Game,private prizes:PrizeArcade,private wardrobeMaterial:T.Material){
    this.root.name='island-prize-activities';
    this.ship=new T.Mesh(makeKeepsakeGeometry('ufo-claw','coat'),wardrobeMaterial);this.ship.castShadow=true;
    this.wire=new T.Mesh(new T.CylinderGeometry(.027,.027,1,8),this.cableMat);
    this.elastic=new T.Mesh(new T.CylinderGeometry(.075,.12,1,10),new T.MeshStandardMaterial({color:0xa9e65b,roughness:.23}));
    this.head.add(new T.Mesh(makeKeepsakeGeometry('ufo-claw','hub'),wardrobeMaterial));
    const jaw=makeKeepsakeGeometry('ufo-claw','jaw');
    for(let i=0;i<3;i++){
      const pivot=new T.Group();pivot.add(new T.Mesh(jaw,wardrobeMaterial));
      const socket=new T.Group();socket.rotation.y=i*Math.PI*2/3;socket.add(pivot);this.head.add(socket);this.jaws.push(pivot);
    }
    this.crosshair=new T.Mesh(new T.TorusGeometry(1,.039,7,36),this.glow);this.crosshair.rotation.x=Math.PI/2;
    this.beacon=new T.Group();const flag=new ToyPaint();
    flag.add(new T.ConeGeometry(.23,.37,4),gold,[0,0,0],[1,1,1],[0,0,Math.PI]);flag.ring(cream,[0,.21,0],.22,.031);
    this.beacon.add(flag.mesh(this.painted));
    this.sweep=new T.Mesh(new T.TorusGeometry(1,.042,7,36,Math.PI*1.5),new T.MeshBasicMaterial({color:gold}));
    this.sweep.rotation.x=Math.PI/2;
    this.root.add(this.ship,this.head,this.wire,this.crosshair,this.beacon,this.sweep,this.elastic);
    for(const s of prizes.sites){
      const stand=new T.Group();put(stand,s.id==='slime-sling'?prizes.ground(s,.45,2.55):prizes.ground(s,-1.6,0));stand.scale.setScalar(s.scale);stand.rotation.y=s.yaw;
      stand.add(this.model('stand'));const display=new T.Mesh(makeKeepsakeGeometry(s.id),wardrobeMaterial);
      display.position.y=s.id==='ufo-claw'?1.55:1.11;
      display.scale.setScalar(s.id==='ufo-claw' ? .54 : 1.0);stand.add(display);
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=160;
      const ctx=canvas.getContext('2d')!;ctx.fillStyle='#203d50';ctx.fillRect(0,0,640,160);ctx.strokeStyle='#f6bc66';ctx.lineWidth=6;ctx.strokeRect(6,6,628,148);
      ctx.fillStyle='#ffdf96';ctx.font='900 53px system-ui';ctx.textAlign='center';
      ctx.fillText(PRIZES.find(x=>x.id===s.id)!.name.toUpperCase(),320,83,595);
      ctx.fillStyle='#beeddf';ctx.font='700 27px system-ui';ctx.fillText('PLAY TO WIN',320,130);
      const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;this.textures.push(tex);
      const placard=new T.MeshBasicMaterial({map:tex});
      for(const face of [-1,1]){
        const label=new T.Mesh(new T.PlaneGeometry(2.04,.51),placard);
        label.position.set(0,.56,.18*face);label.rotation.y=face<0?Math.PI:0;stand.add(label);
      }
      this.sites.set(s,stand);this.root.add(stand);
    }
  }
  private model(name:string):T.Mesh{
    let m=this.art.get(name);
    if(!m){
      m=['plush sea monster','water tower','traffic cone','wheelie bin','mailbox'].includes(name)?
        cargoArt(name,this.painted):trialArt(name.split(':')[0]!,this.painted,Number(name.split(':')[1])||0);
      this.art.set(name,m);
    }return m.clone();
  }
  private set(s:PrizeSite):T.Group{
    const old=this.sets.get(s);if(old)return old;
    const group=new T.Group(),q=this.prizes;
    const place=(key:string,p:Vec3)=>{
      const m=this.model(key);put(m,p);m.scale.setScalar(s.scale);m.rotation.y=s.yaw;group.add(m);return m;
    };
    if(s.id==='ufo-claw')place('chute',q.goal!);
    if(s.id==='wreck-a-rex'){
      for(let i=0;i<3;i++)place('block:'+i,q.block(s,i));
      place('truck',q.ground(s,-3.9,12.8));
    }
    if(s.id==='slime-sling')place('doughnut',q.goal!);
    if(s.id==='ghost-sheet'){
      for(const z of [4,8.5,13.5])place('lantern',q.ground(s,-.75,z));
      place('keeper',q.ground(s,-3.6,7.5));
      // Project the patrol beam onto the actual hillside so the lit lane agrees with detection.
      const geo=new T.PlaneGeometry(1,1,16,5);
      this.beam=new T.Mesh(geo,new T.MeshBasicMaterial({color:0xffd27c,transparent:true,opacity:.29,depthWrite:false,side:T.DoubleSide}));
      this.beam.frustumCulled=false;group.add(this.beam);
    }
    this.root.add(group);this.sets.set(s,group);return group;
  }
  private cord(mesh:T.Mesh,from:Vec3,to:Vec3,width=1):void{
    this.a.set(from.x,from.y,from.z);this.b.set(to.x,to.y,to.z).sub(this.a);
    mesh.position.copy(this.a).addScaledVector(this.b,.5);mesh.scale.set(width,this.b.length(),width);
    mesh.quaternion.setFromUnitVectors(this.up,this.b.normalize());
  }
  update(camera:T.Vector3,roam:boolean,alpha:number):void{
    const q=this.prizes,g=this.g,goat=g.goat,size=goat.size,time=g.physics.time;
    const pos=g.physics.getInterpolatedTransform(goat.torso,alpha).translation;
    for(const [s,stand] of this.sites)stand.visible=camera.distanceToSquared(stand.position)<(70*s.scale)**2;
    const trial=roam?q.trial:undefined;
    for(const [s,group] of this.sets)group.visible=s===trial;
    if(trial){
      const set=this.set(trial);set.visible=true;
      if(trial.id==='wreck-a-rex')for(let i=0;i<3;i++)set.children[i]!.scale.y=trial.scale*(q.flattened.has(i) ? .10 : 1);
      if(trial.id==='ghost-sheet' && this.beam){
        const origin=set.children[3]!.position, heading=q.beamAngle-trial.yaw;
        set.children[3]!.rotation.y=Math.PI/2-heading;
        const points=this.beam.geometry.getAttribute('position');
        for(let row=0;row<=5;row++)for(let col=0;col<=16;col++){
          const angle=heading-.47+.94*col/16,radius=(.45+row*1.97)*trial.scale;
          const x=origin.x+Math.cos(angle)*radius,z=origin.z+Math.sin(angle)*radius;
          points.setXYZ(row*17+col,x,terrainFaceHeight(g.island,x,z)+.045*trial.scale,z);
        }
        points.needsUpdate=true;
      }
    }
    const items=q.prize?[q.prize,...q.shells]:q.shells;
    for(const [id,m] of this.props)if(!items.some(c=>c.body.handle===id)){m.removeFromParent();this.props.delete(id);}
    for(const c of items){
      let mesh=this.props.get(c.body.handle);if(!mesh){mesh=this.model(c.name);this.props.set(c.body.handle,mesh);this.root.add(mesh);}
      const t=g.physics.getInterpolatedTransform(c.body,alpha);put(mesh,t.translation);mesh.quaternion.copy(t.rotation);
      mesh.scale.setScalar(c.radius/(c.name==='plush sea monster'||c.name==='water tower' ? .68 : c.name==='traffic cone' ? .62 : .82));
      mesh.visible=roam && camera.distanceToSquared(mesh.position)<80**2;
    }
    const ufo=roam && q.active==='ufo-claw';
    const held=q.cargo.held?.body.isValid()?q.cargo.held:undefined,target=q.cargo.target?.body.isValid()?q.cargo.target:undefined;
    this.ship.visible=this.wire.visible=this.head.visible=ufo;this.crosshair.visible=ufo && !!target && !held;
    if(ufo){
      placeSaucer(this.ship,goat,pos);
      if(g.form==='roman' && !this.controls){
        this.controls=new T.Mesh(makeKeepsakeGeometry('flight-deck'),this.wardrobeMaterial);
        this.controls.name='Roman • twin flight controls';
        this.controls.castShadow=true;
        this.ship.add(this.controls);
      }
      if(this.controls)this.controls.visible=g.form==='roman';
      const v=goat.torso.linvel();
      const objectPos=(c:Cargo)=>g.physics.getInterpolatedTransform(c.body,alpha).translation;
      const end=held?{...objectPos(held)}:{x:pos.x-v.x*.055,y:pos.y-1.40*size,z:pos.z-v.z*.055};
      if(held)end.y+=(held.radius+.26*size)*.84;
      const lowering=q.lowering;
      if(lowering?.cargo.body.isValid()){
        const dest=objectPos(lowering.cargo),u=T.MathUtils.clamp((time-lowering.start)/(lowering.end-lowering.start),0,1);
        const ease=u*u*(3-2*u);
        end.x+=(dest.x-end.x)*ease;end.z+=(dest.z-end.z)*ease;
        end.y+=(dest.y+lowering.cargo.radius*.84+.22*size-end.y)*ease;
      }
      this.cord(this.wire,this.ship.position,end,size);put(this.head,end);
      this.head.scale.setScalar(held?Math.max(.72*size,held.radius*1.55):size);
      this.jaws.forEach(j=>j.rotation.x=held ? .12 : -.58);
      if(target && !held){put(this.crosshair,objectPos(target));this.crosshair.position.y+=target.radius*.8;this.crosshair.scale.setScalar(target.radius+.18);}
    }
    this.beacon.visible=!!trial;if(trial){
      const item=q.prize,goal=q.goal;
      let p=goal;
      if(trial.id==='ufo-claw' && item && held?.body.handle!==item.body.handle && !q.lastDrop)p=item.body.translation();
      if(trial.id==='wreck-a-rex')p=q.flattened.size<3?q.block(trial,[0,1,2].find(i=>!q.flattened.has(i))!):held?goal:item?.body.translation();
      if(trial.id==='ghost-sheet' && q.retreat)p=q.stage?q.ground(trial,0,[4,8.5][q.stage-1]!):trial.at;
      if(p){put(this.beacon,p);this.beacon.position.y+=(1.85+.17*Math.sin(time*3))*trial.scale;}
    }
    this.sweep.visible=roam && q.active==='wreck-a-rex' && time-q.sweepAt<.31;
    if(this.sweep.visible){
      put(this.sweep,pos);this.sweep.rotation.z=(time-q.sweepAt)*14;this.sweep.scale.setScalar(size*(1.4+(time-q.sweepAt)*6));
    }
    this.elastic.visible=roam && !!q.latch;if(q.latch)this.cord(this.elastic,pos,q.latch.anchor,size);
  }
  dispose():void{
    const geom=new Set<T.BufferGeometry>(),mat=new Set<T.Material>([this.painted,this.cableMat,this.glow]);
    const collect=(o:T.Object3D)=>{if(o instanceof T.Mesh){geom.add(o.geometry);mat.add(o.material);}};
    this.root.traverse(collect);this.art.forEach(collect);this.root.removeFromParent();
    mat.delete(this.wardrobeMaterial);
    geom.forEach(g=>g.dispose());mat.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());
  }
}
