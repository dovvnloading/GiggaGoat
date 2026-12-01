import { footprintOverlaps, type Footprint } from './footprints';
import { frontagePlantClearance } from './frontage-layout';
import { makeLocalStreets } from './roads';
import { riverAt, terrainFaceHeight } from './terrain';
import type { IslandData, PropDescriptor, PropKind, Vec2 } from './types';
import { makeHoofingtonPlacements } from './visual-hoofington';
import { makeDowntownPlacements } from './visual-downtown';
import collision from './district-kit-collision.json';

interface Space extends Footprint { bottom:number; top:number }
const plants=new Set<PropKind>(['tree-pine','tree-oak','bush','fern','mushroom','flower','grass-tuft','stump']);
const tree=(p:PropDescriptor)=>p.kind==='tree-pine'||p.kind==='tree-oak';

/** Loose pieces are placed after the fixed architecture, street furniture and
 * walkways are known. Keep their identities, mission anchors and RNG sequence. */
export function spaceLooseScenery(island:IslandData) {
  const scale=island.size/600,cell=16*scale;
  const grid=new Map<string,Space[]>();
  function cells(p:Footprint,visit:(key:string)=>void) {
    const c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw));
    const w=(p.sx*c+p.sz*s)/2,d=(p.sx*s+p.sz*c)/2;
    for(let x=Math.floor((p.x-w)/cell);x<=Math.floor((p.x+w)/cell);x++)
      for(let z=Math.floor((p.z-d)/cell);z<=Math.floor((p.z+d)/cell);z++)visit(x+','+z);
  }
  function reserve(p:Space) {
    cells(p,key=>{const list=grid.get(key);if(list)list.push(p);else grid.set(key,[p]);});
  }
  function occupied(p:Space) {
    let hit=false;
    cells(p,key=>{if(!hit)hit=grid.get(key)?.some(q=>q.top>p.bottom+.02*scale&&p.top>q.bottom+.02*scale&&
      Math.abs(q.x-p.x)+Math.abs(q.z-p.z)<q.sx+q.sz+p.sx+p.sz&&footprintOverlaps(q,p))??false;});
    return hit;
  }
  const bounds=(p:PropDescriptor):Space=>({x:p.transform.position.x,z:p.transform.position.z,
    sx:p.size.x,sz:p.size.z,yaw:p.transform.rotationY,bottom:p.transform.position.y-p.size.y/2,
    top:p.transform.position.y+p.size.y/2});
  // The original haul bales, scripted scenery and planted street addresses retain
  // their assigned sites. Their complete envelopes take precedence over scatter.
  const loose=island.props.filter(p=>!p.streetDistrict&&!p.id.startsWith('roadside-')&&
    (plants.has(p.kind) || p.kind==='gnome' || (p.kind==='hay-bale'&&!p.id.startsWith('hoofington-haul-')) ||
    (p.kind==='planter'&&p.poiId==='hoofington') || (p.kind==='rock'&&p.id.startsWith('detail-old-lighthouse-'))));
  const moving=new Set(loose);
  for (const piece of [...makeHoofingtonPlacements(island),...makeDowntownPlacements(island)]) {
    if (piece.source) continue;
    const {position,size,yaw}=piece;
    reserve({...position,sx:size.x,sz:size.z,yaw,bottom:position.y-size.y/2,top:position.y+size.y/2});
  }
  for(const p of island.props)if(!moving.has(p)){
    const box=bounds(p);
    // Leave the same half-metre working space as the yard interaction volumes.
    if(p.kind==='lamp'||p.kind==='trampoline'){box.sx+=1;box.sz+=1;}
    reserve(box);
  }
  for(const set of [...island.districtSets??[],...island.streets?.flatMap(s=>s.courts)??[]]){
    for(const p of set.pieces){
      const [w,h,d]=collision[p.model].span;
      reserve({...p.bottom,sx:w!*p.length,sz:d!*p.length,yaw:p.yaw,bottom:p.bottom.y,top:p.bottom.y+h!*p.length});
    }
  }
  function corridor(a:Vec2,b:Vec2,width:number,ay:number,by:number) {
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
    if(length<.01)return;
    reserve({x:(a.x+b.x)/2,z:(a.z+b.z)/2,sx:width,sz:length,yaw:Math.atan2(dx,dz),
      bottom:Math.min(ay,by)-.22*scale,top:Math.max(ay,by)+2.4*scale});
  }
  for(const r of [...island.roads,...makeLocalStreets(island)]){
    for(let i=1;i<r.points.length;i++){
      const a=r.points[i-1]!,b=r.points[i]!;
      corridor(a,b,r.width,a.y,b.y);
    }
  }
  const ground=(p:Vec2)=>terrainFaceHeight(island,p.x,p.z);
  for(const set of [...island.districtSets??[],...island.streets?.flatMap(s=>s.courts)??[]]){
    const {from,to}=set.approach;
    corridor(from,to,3.2*scale,ground(from),ground(to));
  }
  for(const street of island.streets??[]){
    for(let i=1;i<street.points.length;i++){
      const a=street.points[i-1]!,b=street.points[i]!;
      corridor(a,b,street.width+2*street.sidewalk,ground(a),ground(b));
    }
    for(const w of street.walks)corridor(w.from,w.to,w.width,ground(w.from),ground(w.to));
  }
  for(const s of island.townSites??[])reserve({...s,sx:4.6*scale,sz:2.5*scale,bottom:s.y-.2*scale,top:s.y+3*scale});
  for(const l of island.vergeLamps??[])reserve({...l.foot,sx:.9*scale,sz:.9*scale,yaw:0,
    bottom:l.foot.y-.1*scale,top:l.foot.y+5*scale});
  const onCourt=frontagePlantClearance(island);
  // Settle mature crowns and larger stock first, then fit understory and small objects.
  loose.sort((a,b)=>Number(tree(b))-Number(tree(a))||b.size.x*b.size.z-a.size.x*a.size.z);
  for(const prop of loose){
    const original=bounds(prop),gap=.09*scale,box={...original,sx:original.sx+gap,sz:original.sz+gap};
    const radius=Math.hypot(box.sx,box.sz)/2;
    if(!occupied(box)&&!onCourt(box.x,box.z,radius)){reserve(original);continue;}
    const originGround=ground(original), lift=original.bottom-originGround;
    const maxGrade=tree(prop) ? .54 : .42,step=Math.max(.42*scale,Math.min(1.5*scale,radius*.56));
    let found=false;
    for(let ring=1;ring*step<=38*scale&&!found;ring++){
      const samples=Math.min(64,Math.max(12,ring*6));
      for(let j=0;j<samples;j++){
        const angle=j*2*Math.PI/samples+ring*.37,reach=ring*step;
        box.x=original.x+reach*Math.cos(angle);box.z=original.z+reach*Math.sin(angle);
        const y=ground(box);
        box.bottom=y+lift;box.top=box.bottom+prop.size.y;
        if(y<island.seaLevel+.35*scale||Math.abs(y-originGround)>Math.max(2*scale,reach*.38)||
          occupied(box)||onCourt(box.x,box.z,radius))continue;
        const river=riverAt(box,island.river);
        if(river.distance<river.width/2+radius && y<river.level+scale)continue;
        if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>
          Math.abs(terrainFaceHeight(island,box.x+dx!*radius,box.z+dz!*radius)-y)>maxGrade*radius+.10*scale))continue;
        const at=prop.transform.position;
        at.x=box.x;at.z=box.z;at.y=box.bottom+prop.size.y/2;
        found=true;break;
      }
    }
    reserve(bounds(prop));
  }
}
