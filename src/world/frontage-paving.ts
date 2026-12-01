import * as T from 'three';
import { visitTerrainFaces } from './route-terrain';
import { terrainSurfaceHeight } from './terrain';
import type { IslandData } from './types';
import type { TownSite } from './town-details';
import { frontagePlan } from './frontage-layout';

export function frontagePaving(island:IslandData,site:TownSite) {
  const plan=frontagePlan(island,site);
  if(!plan)return;
  const {world,local,apron,entrance}=plan, scale=island.size/600;
  const positions:number[]=[],uv:number[]=[],colors:number[]=[],index:number[]=[];
  function pave(corners:number[][],shade:number) {
    visitTerrainFaces(island,corners.map(([x,z])=>world(x!,z!)),polygon=>{
      const first=positions.length/3;
      for(const p of polygon) {
        const q=local(p);
        // Meet the existing .068 m pavement finish. The narrow overlap tucks
        // under the sidewalk so its own edge and expansion joints stay crisp.
        const lift=q.z<1.62?.027:.058;
        positions.push(q.x,(terrainSurfaceHeight(island,p.x,p.z)-site.y)/scale+lift,q.z);
        uv.push(q.x/2.18,q.z/1.42);
        colors.push(shade,shade,shade);
      }
      for(let j=2;j<polygon.length;j++)index.push(first,first+j-1,first+j);
    });
  }
  // A chamfered work court with a contrasting soldier course and a clear throat.
  const inset=apron.map(([x,z])=>[x!*.926,.17+(z!-.17)*.89]);
  pave(inset,site.kind==='nets'?.82:.94);
  for(let i=0;i<apron.length;i++){
    const j=(i+1)%apron.length;
    pave([apron[i]!,apron[j]!,inset[j]!,inset[i]!],.70);
  }
  if(entrance.length)pave(entrance,.93);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(index);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  return geometry;
}
