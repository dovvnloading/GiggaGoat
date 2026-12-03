import * as T from 'three';
import { sharkFinGeometry } from './KeepsakeModels';
import type { LandShark } from './LandShark';
import type { Vec3 } from '../world/types';

/** Prize counter, inflatable hoops and the swimming silhouette share the same enamel palette. */
export class LandSharkVisuals {
  readonly root=new T.Group();
  private readonly stand=new T.Group();
  private readonly gates:T.Group[]=[];
  private readonly target=new T.Group();
  private readonly swimmer=new T.Group();
  private readonly spray=new T.Group();
  private readonly gold=new T.MeshStandardMaterial({color:0xffb238,emissive:0xd37b16,emissiveIntensity:.24});
  private readonly sea=new T.MeshStandardMaterial({color:0x3597a8});
  private readonly foam=new T.MeshStandardMaterial({color:0xffedc6});
  private readonly orange=new T.MeshStandardMaterial({color:0xf96949});
  private readonly ink=new T.MeshStandardMaterial({color:0x183e50});
  private readonly wake=new T.MeshBasicMaterial({color:0xa5e2df});
  private signTexture?:T.CanvasTexture;

  constructor(private readonly shark:LandShark){
    const base=shark.station;
    this.root.name='boardwalk-land-shark';
    this.root.add(this.stand,this.swimmer,this.spray,this.target);
    const make=(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0)=>{
      const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
    };
    const fin=sharkFinGeometry();
    const dorsal=make(this.swimmer,fin,this.sea);
    dorsal.scale.set(2,2.05,2.3);dorsal.castShadow=true;
    const wakeGeometry=new T.TorusGeometry(1,.04,5,42,Math.PI*1.28);
    for(let i=0;i<2;i++){
      const ripple=make(this.swimmer,wakeGeometry,this.wake,0,.035+i*.008,.26+i*.37);
      ripple.rotation.set(Math.PI/2,0,Math.PI*.86);
      ripple.scale.set(.37+i*.18,.63+i*.24,.55);
    }
    const drop=new T.SphereGeometry(1,7,5);
    for(let i=0;i<14;i++)make(this.spray,drop,i%3===0?this.foam:this.sea);
    if(!base)return;
    this.stand.position.set(base.x,base.y,base.z);this.stand.scale.setScalar(shark.scale);
    // A freestanding surf-shop sandwich board. Faces point down and up the promenade.
    for(const side of [-1,1]){
      make(this.stand,new T.BoxGeometry(.15,1.8,.18),this.ink,side*.76,.91);
      make(this.stand,new T.BoxGeometry(.28,.13,.83),this.sea,side*.76,.08);
    }
    make(this.stand,new T.BoxGeometry(1.92,1.03,.18),this.orange,0,1.48);
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#154958';ctx.fillRect(0,0,512,256);
    ctx.strokeStyle='#78d4c9';ctx.lineWidth=5;ctx.strokeRect(10,10,492,236);
    ctx.fillStyle='#ffdb78';ctx.textAlign='center';ctx.font='900 54px system-ui';ctx.fillText('LAND SHARK',256,112,465);
    ctx.fillStyle='#fff0cc';ctx.font='800 30px system-ui';ctx.fillText('TRY THE SUIT',256,179);
    this.signTexture=new T.CanvasTexture(canvas);this.signTexture.colorSpace=T.SRGBColorSpace;
    const signMat=new T.MeshBasicMaterial({map:this.signTexture});
    for(const face of [-1,1]){
      const panel=make(this.stand,new T.PlaneGeometry(1.82,.91),signMat,0,1.48,face*.093);
      panel.rotation.y=face<0?Math.PI:0;
    }
    const topper=make(this.stand,fin,this.sea,0,1.97,0);
    topper.rotation.y=Math.PI/2;topper.scale.setScalar(1.55);
    // Four broken arcs on the planks show the opening even when the hoop is edge-on.
    const arc=new T.RingGeometry(.84,1,18,1,0,Math.PI*.32);
    for(let i=0;i<4;i++){
      const segment=make(this.target,arc,this.gold);segment.rotation.z=i*Math.PI/2;
    }
    this.target.rotation.x=-Math.PI/2;
    const tube=new T.TorusGeometry(1,.064,8,64);
    const band=new T.TorusGeometry(1,.068,8,5,.21);
    for(const gate of shark.rings){
      const group=new T.Group();
      group.position.set(gate.x,gate.y,gate.z);group.scale.setScalar(gate.radius);
      group.rotation.x=-Math.PI/2;
      make(group,tube,this.sea);
      for(let k=0;k<6;k++)make(group,band,this.foam).rotation.z=k*Math.PI/3;
      this.root.add(group);this.gates.push(group);
    }
  }

  update(active:boolean,at:Vec3,heading:number,size:number,time:number,camera:T.Vector3):void{
    const state=this.shark, base=state.station;
    this.stand.visible=!!base && Math.hypot(camera.x-base.x,camera.z-base.z)<70*state.scale;
    this.gates.forEach((g,i)=>{
      const t=time-state.lastClearAt;
      const popped=i===state.cleared-1 && t>=0 && t<.30;
      g.visible=active && ((state.trial && i>=state.cleared) || popped);
      if(!g.visible)return;
      const ring=state.rings[i]!;
      g.scale.setScalar(ring.radius*(popped ? 1+t : 1));
      g.position.y=ring.y+(popped ? t*state.scale : 0);
      (g.children[0] as T.Mesh).material=popped ? this.foam : i===state.cleared ? this.gold : this.sea;
    });
    const next=state.rings[state.cleared];
    this.target.visible=active && state.trial && !!next;
    if(next && this.target.visible && base){
      this.target.position.set(next.x,base.y+.032*state.scale,next.z);
      this.target.scale.setScalar(next.radius*.87);
    }
    this.swimmer.visible=active && state.diving;
    if(state.diving){
      this.swimmer.position.set(at.x,state.surfaceY-.025*size,at.z);
      this.swimmer.rotation.set(0,-heading,Math.sin(time*6)*.045);
      this.swimmer.scale.setScalar(size);
    }
    const burst=state.splash, t=burst ? time-burst.at : 1;
    this.spray.visible=active && !!burst && t>=0 && t<.54;
    if(burst && this.spray.visible){
      this.spray.position.set(burst.position.x,burst.position.y+.05,burst.position.z);
      this.spray.scale.setScalar(size);
      this.spray.children.forEach((drop,i)=>{
        const a=i*2.4,r=.18+t*(1.6+(i%4)*.41);
        drop.position.set(Math.sin(a)*r,Math.max(.015,(3+i%3)*t-8*t*t),Math.cos(a)*r);
        const radius=(.055+i%3*.017)*(1-t/.54);
        drop.scale.set(radius,radius*1.8,radius);
      });
    }
  }

  dispose():void{
    const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>([this.gold,this.ink,this.sea,this.orange,this.wake,this.foam]);
    this.root.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);materials.add(o.material);}});
    this.root.removeFromParent();
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.signTexture?.dispose();
  }
}