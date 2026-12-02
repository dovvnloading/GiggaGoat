import { describe, expect, it } from 'vitest';
import { Group, Mesh, Vector3 } from 'three';
import { makeKeepsakeGeometry, RESERVE_OUTLET } from './KeepsakeModels';
import { GhostSheetTrail } from './GhostSheetTrail';
import { SneezeReserveSpray } from './SneezeReserveSpray';
import type { Glob } from './Toybox';
import { WearableParticleBatch } from '../vfx/WearableParticleBatch';
import { COSTUME_MARKS, type CostumeMark } from '../vfx/CostumeParticleAtlas';
import { RIBBON_POINTS } from '../vfx/CostumeRibbons';

const camera=new Vector3(5,3,6);
function fitted(){
  const world=new Group(),mount=new Mesh(),carrier=new Vector3();
  const batch=new WearableParticleBatch('costumes');world.add(batch.mesh,mount);
  return {world,mount,batch,carrier};
}
function marks(batch:WearableParticleBatch,mark:CostumeMark) {
  const {mesh}=batch, uv=mesh.geometry.getAttribute('uv'),pos=mesh.geometry.getAttribute('position');
  const points:Vector3[]=[];
  if(!mesh.visible)return points;
  for(let i=0;i<pos.count;i+=4){
    const tile=Math.round((1-uv.getY(i+2))*8+uv.getX(i)*4);
    if(COSTUME_MARKS[tile]!==mark)continue;
    const a=new Vector3().fromBufferAttribute(pos,i),b=new Vector3().fromBufferAttribute(pos,i+2);
    if(a.distanceToSquared(b)>1e-6)points.push(a.lerp(b,.5).add(mesh.position));
  }
  return points;
}
function row(mesh:Mesh,lane:number,index:number):Vector3{
  const pos=mesh.geometry.getAttribute('position'), first=(lane*RIBBON_POINTS+index)*5;
  return new Vector3().fromBufferAttribute(pos,first).lerp(new Vector3().fromBufferAttribute(pos,first+4),.5).add(mesh.position);
}

describe('Sneeze Reserve',()=>{
  it('has two open outlets and fires a pressure pulse from each fitted lip on a bleat',()=>{
    const {mount,world,batch,carrier}=fitted(), fx=new SneezeReserveSpray(world,batch);
    const pack=makeKeepsakeGeometry('sneeze-tank');
    try{
      const pos=pack.getAttribute('position');
      expect(pos.count/3).toBeLessThan(14000);
      for(const s of [-1,1]){
        const lip=new Vector3(s*RESERVE_OUTLET.x,RESERVE_OUTLET.y,RESERVE_OUTLET.z);
        let rim=0;
        for(let k=0;k<pos.count;k++){const d=new Vector3().fromBufferAttribute(pos,k).distanceTo(lip);if(d>.032&&d<.056)rim++;}
        expect(rim).toBeGreaterThan(30);
      }
      mount.position.copy(carrier.set(6,1,-2));mount.rotation.y=.8;mount.scale.setScalar(1.2);
      const jets=world.getObjectByName('sneeze-reserve-liquid-jets') as Mesh;
      fx.reset(2);fx.update(2,camera,mount,carrier,1.2,false,-Infinity,null);expect(jets.visible).toBe(false);
      fx.update(2.13,camera,mount,carrier,1.2,false,2.04,null);expect(jets.visible).toBe(true);
      for(let i=0;i<2;i++){
        const lip=mount.localToWorld(new Vector3((i*2-1)*RESERVE_OUTLET.x,RESERVE_OUTLET.y,RESERVE_OUTLET.z));
        expect(row(jets,i,0).distanceTo(lip)).toBeLessThan(.001);
        expect(row(jets,i,RIBBON_POINTS-1).distanceTo(lip)).toBeGreaterThan(1.5);
      }
      fx.update(2.65,camera,mount,carrier,1.2,false,2.04,null);expect(jets.visible).toBe(false);
      fx.reset(3);fx.update(3,camera,mount,carrier,1,false,2.98,null);expect(jets.visible).toBe(false);
    }finally{pack.dispose();fx.dispose();batch.dispose();}
  });

  it('sheds drops from a real reserve shot, fixes the splat to the struck surface and bursts on release',()=>{
    const {mount,world,batch,carrier}=fitted(),fx=new SneezeReserveSpray(world,batch);
    const shot:Glob={reserveAt:1,position:{x:0,y:1,z:-1},direction:{x:0,y:0,z:-1},life:1.9,stuck:false};
    const step=(now:number,s:Glob|null)=>{fx.update(now,camera,mount,carrier,1,false,-Infinity,s);if(batch.active)batch.draw(now,camera,carrier);};
    try{
      fx.reset(0);step(.5,{...shot,reserveAt:undefined});expect(batch.active).toBe(0);
      step(1,shot);shot.position.z=-3.3;step(1.1,shot);
      expect([...marks(batch,'gel'),...marks(batch,'strand')].some(p=>p.z < -1.3)).toBe(true);
      shot.stuck=true;shot.target=4;shot.contactNormal={x:0,y:0,z:1};step(1.14,shot);
      expect(marks(batch,'splat')[0]!.z).toBeCloseTo(-3.52);
      shot.position.x=1;step(1.3,shot);expect(marks(batch,'splat')[0]!.x).toBeCloseTo(1);
      shot.life=0;step(1.63,null);expect(marks(batch,'splat')).toHaveLength(0);
      expect([...marks(batch,'gel'),...marks(batch,'strand')].filter(p=>p.z < -3.4).length).toBeGreaterThan(4);
    }finally{fx.dispose();batch.dispose();}
  });
});

describe('Ghost Sheet',()=>{
  it('ignores idle bone motion, follows the traveled corner and releases the trail on stopping',()=>{
    const {mount,world,batch,carrier}=fitted(),fx=new GhostSheetTrail(world,batch);
    const silk=world.getObjectByName('ghost-sheet-silk-trail') as Mesh;
    const step=(t:number,x:number,z:number)=>{
      carrier.set(x,1+.035*Math.sin(t*8),z);mount.position.copy(carrier);mount.rotation.z=.035*Math.cos(t*7);
      fx.update(t,camera,mount,carrier,1,true,false);if(batch.active)batch.draw(t,camera,carrier);
    };
    try{
      for(let i=0;i<24;i++)step(i/30,0,0);
      expect(silk.visible).toBe(false);expect(batch.active).toBe(0);
      for(let i=0;i<=14;i++)step(1+i/30,i*.17,0);
      for(let i=1;i<=9;i++)step(1+(14+i)/30,14*.17,-i*.17);
      expect(silk.visible).toBe(true);expect(batch.active).toBeGreaterThan(0);
      const tip=row(silk,0,0), history=Array.from({length:10},(_,i)=>row(silk,0,i));
      expect(history.some(p=>p.z>tip.z+.65)).toBe(true);
      expect(history.some(p=>p.x<tip.x-.48)).toBe(true);
      const before=batch.active;step(1.8,2.38,-1.53);expect(batch.active).toBeLessThanOrEqual(before);
      for(let i=1;i<=40;i++)step(1.8+i/30,2.38,-1.53);
      expect(silk.visible).toBe(false);expect(batch.active).toBe(0);
    }finally{fx.dispose();batch.dispose();}
  });

  it('trails a moving possession from its shell and clears the stroke across a teleport',()=>{
    const {mount,world,batch,carrier}=fitted(),fx=new GhostSheetTrail(world,batch);
    const silk=world.getObjectByName('ghost-sheet-silk-trail') as Mesh;
    mount.position.set(50,3,50);
    try{
      for(let i=0;i<=20;i++){carrier.set(i*.15,2,-1);fx.update(i/30,camera,mount,carrier,1,true,true,.8);}
      expect(silk.visible).toBe(true);expect(row(silk,0,0).distanceTo(carrier)).toBeLessThan(1.3);
      carrier.x+=80;fx.update(.72,camera,mount,carrier,1,true,true,.8);expect(silk.visible).toBe(false);
      fx.reset();expect(silk.visible).toBe(false);
    }finally{fx.dispose();batch.dispose();}
  });
});
