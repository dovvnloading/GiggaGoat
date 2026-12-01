import { terrainFaceHeight } from './terrain';
import type { IslandData, PropColliderDescriptor, Vec3 } from './types';

export type TownUse = 'wash' | 'seedlings' | 'books' | 'cycles' | 'nets' | 'boards' | 'wood' | 'lunch';
export interface TownSite extends Vec3 { id:string; street:string; yaw:number; kind:TownUse; variant:number }
export const TOWN_SCENES: Readonly<Record<string,readonly TownUse[]>> = {
  orchard:['seedlings','wash','books','wash'], mill:['wood','wash','seedlings'],
  green:['books'], clover:['wash','books','seedlings'], mews:['cycles','wash'],
  market:['cycles','seedlings','books','cycles'], arcade:['books','cycles','seedlings'],
  parade:['boards','nets','cycles'], landing:['nets','boards','nets'],
  freight:['lunch','cycles','lunch'], foresters:['wood','books','wood'], reservoir:['wood','lunch'],
};

export function siteGround(island:IslandData, site:TownSite, x:number, z:number):number {
  const k=island.size/600, c=Math.cos(site.yaw),s=Math.sin(site.yaw);
  return (terrainFaceHeight(island,site.x+(c*x+s*z)*k,site.z+(-s*x+c*z)*k)-site.y)/k;
}

// Coordinates are metres in the street-facing frame. A support reaches its
// own piece of terrain while shelves and seats stay level across the span.
export interface Fixture { x:number; y:number; z:number; w:number; h:number; d:number; color:number }
export const timber=0x885735, honey=0xc99860, ivory=0xf6e1bc, iron=0x40555c, teal=0x38897f;
export function townFixtures(island:IslandData, site:TownSite):Fixture[] {
  const parts:Fixture[]=[];
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>parts.push({x,y,z,w,h,d,color});
  const post=(x:number,z:number,top:number,w:number,color:number,d=w)=>{
    const bottom=siteGround(island,site,x,z)-.035;
    box(x,(top+bottom)/2,z,w,top-bottom,d,color);
  };
  const table=(x:number,z:number,width:number,depth:number,top:number)=>{
    for(const side of [-1,1]) for(const end of [-1,1]) post(x+side*(width/2-.12),z+end*(depth/2-.1),top-.08,.11,timber);
    box(x,top-.06,z,width,.12,depth,honey);
  };
  switch(site.kind) {
    case 'wash': case 'nets':
      for(const x of [-1.98,1.98]) post(x,-.22,site.kind==='wash'?2.02:2.28,.14,timber);
      if(site.kind==='nets') box(0,2.20,-.22,4.16,.14,.16,honey);
      break;
    case 'seedlings':
      table(0,-.12,2.65,.99,.92);
      for(const x of [-1.2,1.2]) post(x,-.55,1.95,.10,teal);
      box(0,1.95,-.48,2.8,.12,.6,teal);
      break;
    case 'books':
      post(-.65,-.3,1.16,.21,timber);
      box(-.65,1.56,-.31,1.24,1.03,.42,teal);
      table(1.03,.18,1.25,.48,.51);
      break;
    case 'cycles':
      for(const x of [-1.6,1.6]) post(x,-.1,.86,.085,iron);
      box(0,.81,-.1,3.25,.085,.085,iron);
      break;
    case 'boards': case 'wood':
      for(const x of [-1.44,1.44]) for(const z of [-.56,.50]) post(x,z,site.kind==='wood'?1.78:1.24,.13,timber);
      box(0,.25,0,3.02,.16,1.18,timber);
      box(0,site.kind==='wood'?1.70:1.16,-.54,3.02,.13,.13,honey);
      if(site.kind==='boards') box(0,.84,.48,3.02,.11,.12,honey);
      else box(0,.86,-.48,2.83,1.12,.82,0x75543e);
      break;
    case 'lunch':
      table(0,-.20,2.5,.9,.90);
      table(0,.77,2.18,.39,.49);
      break;
  }
  return parts;
}

export function townColliders(island:IslandData):PropColliderDescriptor[] {
  const k=island.size/600;
  return (island.townSites??[]).flatMap(site=>townFixtures(island,site).map((p,i)=>{
    const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
    return {id:site.id+'-'+i,shape:'cuboid',body:{type:'static'},
      transform:{position:{x:site.x+(p.x*c+p.z*s)*k,y:site.y+p.y*k,z:site.z+(-p.x*s+p.z*c)*k},rotationY:site.yaw},
      size:{x:p.w*k,y:p.h*k,z:p.d*k}};
  }));
}
