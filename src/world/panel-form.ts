import * as T from 'three';
import type { TrafficVehicle } from '../core/IslandTraffic';

export type Form = (point:T.Vector3)=>void;

/** Map an assembly through a forming profile. Bisect a span only where a
 * straight chord would miss the profile. Testing the edge independently of
 * the face keeps matching seams closed across material and UV boundaries. */
export function formPanels(source:T.BufferGeometry, form:Form, tolerance:number, matrix?:T.Matrix4) {
  const result=new T.BufferGeometry(), index=source.index;
  const attrs=Object.entries(source.attributes).filter(([name])=>name!=='normal');
  const p=source.getAttribute('position');
  const inverse=matrix?.clone().invert();
  const out=attrs.map(()=>[] as number[]);
  const pIndex=attrs.findIndex(([name])=>name==='position');
  const count=index?.count??p.count;
  const vertices:number[]=[], triangles:number[]=[];
  const at=(id:number)=>index?index.getX(id):id;
  const orig:T.Vector3[]=[], mapped:T.Vector3[]=[];
  function vertex(q:T.Vector3) {
    const i=orig.length;
    orig.push(q);
    const point=q.clone();
    form(point);
    mapped.push(point);
    return i;
  }
  for(let i=0;i<count;i++) {
    const id=at(i);
    if(vertices[id]!==undefined)continue;
    const q=new T.Vector3().fromBufferAttribute(p,id);
    if(matrix)q.applyMatrix4(matrix);
    vertices[id]=vertex(q);
    for(const [k,[,attr]] of attrs.entries()){
      if(k===pIndex)continue;
      for(let j=0;j<attr.itemSize;j++)out[k]!.push(attr.getComponent(id,j));
    }
  }
  const mid=new Map<number,number>();
  const sample=new T.Vector3(),chord=new T.Vector3();
  function split(a:number,b:number) {
    const key=Math.min(a,b)*16777216+Math.max(a,b);
    const saved=mid.get(key);
    if(saved!==undefined)return saved;
    const i=vertex(orig[a]!.clone().lerp(orig[b]!,.5));
    for(const [k,[,attr]] of attrs.entries()){
      if(k===pIndex)continue;
      const array=out[k]!, size=attr.itemSize;
      for(let j=0;j<size;j++)array.push((array[a*size+j]!+array[b*size+j]!)*.5);
    }
    mid.set(key,i);
    return i;
  }
  function error(a:number,b:number){
    if(orig[a]!.distanceToSquared(orig[b]!)<tolerance*tolerance*36)return 0;
    sample.copy(orig[a]!).lerp(orig[b]!,.5);
    form(sample);
    return sample.distanceToSquared(chord.copy(mapped[a]!).lerp(mapped[b]!,.5));
  }
  function triangle(a:number,b:number,c:number,depth:number){
    const ab=error(a,b), bc=error(b,c), ca=error(c,a);
    const worst=Math.max(ab,bc,ca);
    if(depth>=10 || worst<=tolerance*tolerance){triangles.push(a,b,c);return;}
    if(worst===bc)[a,b,c]=[b,c,a];
    else if(worst===ca)[a,b,c]=[c,a,b];
    const m=split(a,b);
    triangle(a,m,c,depth+1);
    triangle(m,b,c,depth+1);
  }
  const groups=source.groups.length?source.groups:[{start:0,count,materialIndex:0}];
  for(const group of groups){
    const start=triangles.length;
    for(let j=group.start;j<group.start+group.count;j+=3)
      triangle(vertices[at(j)]!,vertices[at(j+1)]!,vertices[at(j+2)]!,0);
    if(source.groups.length)result.addGroup(start,triangles.length-start,group.materialIndex);
  }
  for(const q of mapped){
    if(inverse)q.applyMatrix4(inverse);
    out[pIndex]!.push(q.x,q.y,q.z);
  }
  for(const [k,[name,attr]] of attrs.entries())
    result.setAttribute(name,new T.Float32BufferAttribute(out[k]!,attr.itemSize));
  result.setIndex(triangles);
  result.computeVertexNormals();
  result.computeBoundingBox();
  return result;
}

const ease=T.MathUtils.smoothstep;
const front:Record<string,number>={delivery:1.5,ambulance:1.5,truck:1.35,van:1.25,
  firetruck:1.422,'garbage-truck':1.6,tractor:1.014};

export function commercialProfile(service:TrafficVehicle['service']):Form {
  const m=service.model, tip=front[m]!;
  const farm=m==='tractor', pickup=m==='truck', fire=m==='firetruck', van=m==='van';
  const cabEnd=fire?.43:farm?-.552:van?-1.32:pickup?-.198:tip-1.091;
  const peak=fire?1.53:farm?1.543:1.279;
  const half=fire?.638:farm?.256:.555;
  const speed=pickup?.194:van?.12:farm?.147:fire?.075:.154;
  const top=m==='ambulance'?1.673:fire?1.612:1.592;
  const hood=service.livery==='bakery'?.119:service.livery==='records'?.075:pickup?.147:.099;
  return p=>{
    const x=Math.abs(p.x), y=p.y, z=p.z;
    const cab=farm?1:ease(z,cabEnd-.116,cabEnd+.102);
    const shoulder=Math.min(1,x/(farm&&y>1?.444:half))**3;
    const bow=ease(z,tip-(fire?.29:.517),tip);
    const windshield=ease(y,.772,peak);
    const cabin=cab*(1-ease(y,peak+.084,peak+.31));
    const cowl=ease(y,.34,.81)*cabin;
    // Raked screen, swept corners, arched cab top and falling bonnet.
    p.z-=cabin*(speed*bow*shoulder+.092*windshield*ease(z,tip-.78,tip-.406));
    p.y-=cowl*((fire?.031:hood)*bow*(1-windshield)+shoulder*(.033+.048*windshield));
    p.x*=1-cabin*(.101*bow**2+.086*windshield)+.032*cowl;
    if(farm){
      p.y+=.036*ease(z,.126,.419)*(1-bow)*cowl;
      p.x*=1-.131*ease(y,.574,.907)*ease(z,.2,.64);
    }else if(van){
      const rear=1-ease(z,-1.4,-.91);
      p.z+=.062*rear*shoulder;
      p.y-=.048*rear*windshield;
    }else if(pickup){
      p.x*=1-.091*(1-ease(z,-1.44,-1.129));
      p.y+=.048*ease(y,.41,.798)*(1-ease(z,-1.29,-.624));
    }else{
      // Roll the corners of the refrigerated box, ladder locker or hopper.
      const corner=(1-cab)*ease(y,top-.092,top+.038);
      p.x*=1-.058*corner;
      p.y-=.068*corner*Math.min(1,x/.65)**4;
      p.z+=.071*(1-ease(z,-1.6,-1.417))*Math.min(1,x/.643)**4;
    }
  };
}

export const courierProfile:Form=p=>{
  const {x,y,z}=p;
  const edge=Math.min(1,Math.abs(x)/.876)**3;
  const cab=ease(z,.653,1.002),hood=ease(z,1.57,2.311),glass=ease(y,1.25,2.031);
  p.z-=cab*(hood*.162*edge+.086*glass);
  p.y-=cab*(.085*edge*glass+.102*hood*ease(y,.49,1.219));
  p.x*=1-cab*(.092*hood+.082*glass)-.074*ease(y,2.161,2.48);
};
