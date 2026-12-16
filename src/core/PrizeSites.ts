import {terrainFaceHeight} from '../world/terrain';
import {footprintOverlaps} from '../world/footprints';
import type {IslandData, Vec3} from '../world/types';
import type {HappeningSite} from './IslandHappenings';

export const PRIZES = [
  {id:'ufo-claw',name:'UFO Claw Machine',slot:'back',clue:'Visit the prize stall on Baa-ardwalk and rescue Nessie from the pier.',note:'Fly with Move. Hold Jump to climb or Sprint to descend. Tap Lick above a loose prop to grab it, then tap again to drop it.'},
  {id:'ghost-sheet',name:'Ghost Sheet',slot:'back',clue:'Sneak past the lantern patrol at the Old Lighthouse.',note:'Tap Lick beside a prop to possess it. Move to scoot around inside, then tap Lick to jump out. The lighthouse has three disguises to borrow.'},
  {id:'wreck-a-rex',name:'Wreck-a-Rex',slot:'back',clue:'Smash three buildings at Crane Yard and bring the tower to the fire truck.',note:'Bleat to sweep nearby props with your tail. Face a prop and tap Lick to grab it in your jaws. Tap again to set it down.'},
  {id:'slime-sling',name:'Slime Slingshot Suit',slot:'back',clue:'Fly through the giant doughnut at EAP’s Bakery.',note:'Look at a wall and hold Lick to stick. Turn and aim away, then release to slingshot. Hold longer for more height and distance.'},
] as const;
export type PrizeId=typeof PRIZES[number]['id'];
export function isPrize(id:unknown):id is PrizeId {return PRIZES.some(p=>p.id===id);}
export type PrizeSite={id:PrizeId;at:Vec3;yaw:number;scale:number};
export function local(site:PrizeSite,x:number,y:number,z:number):Vec3{
  const s=site.scale,c=Math.cos(site.yaw),n=Math.sin(site.yaw);
  return {x:site.at.x+s*(c*x+n*z),y:site.at.y+s*y,z:site.at.z+s*(-n*x+c*z)};
}
export function prizeSites(island:IslandData,happenings:readonly HappeningSite[],boards:readonly {position:Vec3}[]):PrizeSite[]{
  const sites:PrizeSite[]=[],scale=island.size/600;
  const k=island.props.find(p=>p.kind==='kiosk-prizes');
  if(k){const p=k.transform.position;sites.push({id:'ufo-claw',yaw:0,scale,at:{x:p.x+3.7*scale,y:p.y-k.size.y/2,z:p.z+3.6*scale}});}
  for(const [id,district] of [['ghost-sheet','old-lighthouse'],['wreck-a-rex','crane-yard']] as const){
    const poi=island.pois.find(p=>p.id===district);
    if(!poi)continue;
    let best:PrizeSite|undefined,score=Infinity;
    const obstacles=island.props.filter(p=>p.collidable && p.size.y>1.1*scale && Math.hypot(p.transform.position.x-poi.center.x,p.transform.position.z-poi.center.z)<75*scale);
    const nearbyBoards=boards.filter(b=>Math.hypot(b.position.x-poi.center.x,b.position.z-poi.center.z)<75*scale);
    const kit=island.colliders.flatMap(c=>c.shape!=='heightfield' && c.id.startsWith('kit-'+district+'-')
      ? [{...c.transform.position,sx:c.size.x,sz:c.size.z,yaw:c.transform.rotationY}] : []);
    // Find a walkable film set or patrol lane on the generated terrain. Sample its full length.
    for(let i=0;i<180;i++){
      const yaw=i*2.39996,dist=(9+i%10*3.6)*scale, x=poi.center.x+Math.cos(yaw)*dist,z=poi.center.z+Math.sin(yaw)*dist;
      for(let heading=0;heading<6;heading++){
      const site={id,at:{x,y:terrainFaceHeight(island,x,z),z},yaw:-yaw+heading*Math.PI/3,scale};
      // Reserve the disguises, player approach and all three goals as a single lane.
      const lane={...local(site,-.25,0,6),sx:7.5*scale,sz:18*scale,yaw:site.yaw};
      if(kit.some(piece=>footprintOverlaps(lane,piece)))continue;
      let cost=dist*.025/scale;
      lane: for(const side of [-3,0,2.4])for(const forward of [-2,0,4,9,14]){
        if(cost>=score)break lane;
        const a=local(site,side,0,forward),y=terrainFaceHeight(island,a.x,a.z);
        cost+=2*Math.abs(y-site.at.y)/scale+(y<island.seaLevel+1?100:0);
        if(nearbyBoards.some(b=>Math.hypot(a.x-b.position.x,a.z-b.position.z)<10*scale))cost+=22;
        if(Math.abs(terrainFaceHeight(island,a.x+scale,a.z)-y)>.35*scale || Math.abs(terrainFaceHeight(island,a.x,a.z+scale)-y)>.35*scale)cost+=4;
        for(const p of obstacles){
          const dx=a.x-p.transform.position.x,dz=a.z-p.transform.position.z,r=p.transform.rotationY;
          if(Math.abs(dx*Math.cos(r)-dz*Math.sin(r))<p.size.x/2+scale && Math.abs(dx*Math.sin(r)+dz*Math.cos(r))<p.size.z/2+scale)cost+=12;
        }
      }
      if(cost<score){score=cost;best=site;}
      }
    }
    if(best)sites.push(best);
  }
  const bakery=happenings.find(h=>h.definition.id==='honey-rolls');
  if(bakery){
    const shop={id:'slime-sling' as const,at:bakery.position,yaw:bakery.yaw,scale};
    const at=local(shop,3.4,0,.6);at.y=terrainFaceHeight(island,at.x,at.z);
    sites.push({...shop,at});
  }
  return sites;
}
