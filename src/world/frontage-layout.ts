import type { IslandData, Vec2 } from './types';
import type { TownSite } from './town-details';

export type Trade = 'books'|'seedlings'|'nets';
export function isTrade(kind:TownSite['kind']):kind is Trade {
  return kind==='books'||kind==='seedlings'||kind==='nets';
}

// Intersect the two sides of the entrance with the same offset polyline that
// builds the sidewalk. On a bend the two ends can be at different depths.
export function frontagePlan(island:IslandData,site:TownSite) {
  const street=island.streets?.find(s=>s.id===site.street);
  if (!street) return;
  const scale=island.size/600, c=Math.cos(site.yaw), s=Math.sin(site.yaw);
  const world=(x:number,z:number):Vec2=>({x:site.x+(x*c+z*s)*scale,z:site.z+(-x*s+z*c)*scale});
  const local=(p:Vec2):Vec2=>({x:((p.x-site.x)*c-(p.z-site.z)*s)/scale,
    z:((p.x-site.x)*s+(p.z-site.z)*c)/scale});
  const edges=[-1,1].map(side=>street.points.map((p,i,points)=>{
    const a=points[Math.max(0,i-1)]!, b=points[Math.min(points.length-1,i+1)]!;
    const dx=b.x-a.x,dz=b.z-a.z, length=Math.hypot(dx,dz)||1;
    const offset=side*(street.width/2+street.sidewalk);
    return local({x:p.x+dz*offset/length,z:p.z-dx*offset/length});
  }));
  function sidewalk(x:number) {
    let nearest=Infinity;
    for(const edge of edges) for(let i=1;i<edge.length;i++){
      const a=edge[i-1]!,b=edge[i]!;
      if((x-a.x)*(x-b.x)>0 || Math.abs(b.x-a.x)<1e-6)continue;
      const z=a.z+(x-a.x)/(b.x-a.x)*(b.z-a.z);
      if(z>1.2) nearest=Math.min(nearest,z);
    }
    return nearest;
  }
  const half=site.kind==='nets'?2.26:2.15;
  const apron=[[-half,-.86],[-half,1.14],[-half+.43,1.59],[half-.43,1.59],
    [half,1.14],[half,-.86],[half-.28,-1.12],[-half+.28,-1.12]];
  const span=site.kind==='nets'?1.12:.86;
  const left=sidewalk(-span),right=sidewalk(span);
  const entrance=Math.max(left,right)<8
    ? [[-span-.22,1.59],[-span,left+.12],[span,right+.12],[span+.22,1.59]] : [];
  return {world,local,apron,entrance};
}

/** Test a plant's radius against the same convex outlines the paving uses. */
export function frontagePlantClearance(island:IslandData) {
  const polygons=(island.townSites??[]).filter(s=>isTrade(s.kind)).flatMap(site=>{
    const plan=frontagePlan(island,site);
    if(!plan)return [];
    return [plan.apron,plan.entrance].filter(poly=>poly.length).map(poly=>{
      const vertices=poly.map(([x,z])=>plan.world(x!,z!));
      const edges=vertices.map((p,i)=>{
        const q=vertices[(i+1)%vertices.length]!, dx=q.x-p.x,dz=q.z-p.z,length=Math.hypot(dx,dz);
        return {x:p.x,z:p.z,nx:-dz/length,nz:dx/length};
      });
      return {site,edges};
    });
  });
  return (x:number,z:number,radius:number)=>polygons.some(({site,edges})=>
    Math.abs(x-site.x)<9*island.size/600+radius && Math.abs(z-site.z)<9*island.size/600+radius &&
    edges.every(e=>(x-e.x)*e.nx+(z-e.z)*e.nz<=radius));
}
