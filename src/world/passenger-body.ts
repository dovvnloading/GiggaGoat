import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TrafficVehicle } from '../core/IslandTraffic';

type Service = TrafficVehicle['service'];
type P = [number,number,number];
type Surface = (u:number,v:number)=>P;
const mix = T.MathUtils.lerp;
const ease = T.MathUtils.smoothstep;
const ink=0x172335, chrome=0xc9d7d6, cream=0xffe5ac, rubber=0x19202b;
const finishes: Record<string, [number, number]> = {
  'Harbour GT':[0xd33830,0xffd48e], 'Coastal sport':[0x178496,0xffac44],
  'Hillclimb hatch':[0xe86225,cream], 'Harbour rally':[0x57439b,0x52ebde],
  'Meter cab':[0xf9ad25,ink], 'Village cab':[0xffc948,0x126358],
  'Pines trail crew':[0x297956,0xdbc5a2], 'Starfall GT':[0x6634aa,0x5ae9ff],
  'The Royal Baa':[0x163744,0xf4c36a],
};

export function isPassengerCar(s:Service) {
  return !s.companions && ['taxi','sedan-sports','hatchback-sports','suv'].includes(s.model);
}

// Surfaces are sampled on shared stations. Keep hard material boundaries but
// interpolate the normals within each rolled panel, including the wheel lips.
function surface(n:number, m:number, at:Surface, flip=false) {
  const xyz:number[]=[], tri:number[]=[];
  for(let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
    xyz.push(...at(i/n,j/m));
    if(i && j) {
      const d=j*(n+1)+i,b=d-n-1,c=d-1,a=b-1;
      if(flip) tri.push(a,c,b,b,c,d);
      else tri.push(a,b,c,b,d,c);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

function buildShell(s:Service, far:boolean, paints:Map<string,T.MeshStandardMaterial>) {
  const body=new T.Group();
  body.name='formed-'+s.name;
  body.userData.part='body';
  const pieces=new Map<string,T.BufferGeometry[]>();
  const [enamel,accent]=finishes[s.name] ?? finishes['Harbour GT']!;
  const cab=s.model==='taxi', suv=s.model==='suv', hatch=s.model==='hatchback-sports';
  const royal=s.specialty==='royal', jet=s.specialty==='starfall';
  const village=s.name==='Village cab', coast=s.name==='Coastal sport', rally=s.name==='Harbour rally';
  const coupe=s.model==='sedan-sports', sport=coupe||hatch;
  const end=cab?1.295:hatch?1.346:suv?1.285:jet?1.302:1.194;
  const tail=cab?-1.342:hatch?-1.402:suv?-1.179:-1.237;
  const front=suv||cab?.76:hatch?.81:.66, rear=suv?-.56:-front;
  const width=royal?.713:jet?.682:suv?.632:cab?.602:coast?.573:rally?.611:.596;
  const belt=royal?.846:suv?.829:cab?.771:hatch?.714:jet?.678:.695;
  const roof=royal?1.303:cab?1.292:suv?1.277:hatch?1.102:coast?1.057:1.074;
  const rake=coupe?(coast?.49:.435):hatch?(rally?.371:.43):suv?.308:village?.303:.361;
  const screen=coupe?.584:hatch?.621:suv?.717:.65;
  const back=royal?-.527:suv?-1.079:hatch?-1.15:cab?(village?-1.031:-.949):coast?-1.02:-.952;
  const slope=royal?.091:hatch?(rally?.182:.255):suv?.127:cab?(village?.234:.291):coast?.512:.414;
  const lower=suv?.241:sport?.166:.192;
  const half=suv?.536:cab?.526:hatch?.512:.496;
  const steps=far?6:18;
  function part(g:T.BufferGeometry, name:string|number) {
    const key=typeof name==='number'?'inlay':name;
    const mesh=g.index?g.toNonIndexed():g;
    if(mesh!==g)g.dispose();
    if(key!=='registration')mesh.deleteAttribute('uv');
    if(typeof name==='number'){
      const c=new T.Color(name), rgb=new Float32Array(mesh.getAttribute('position').count*3);
      for(let j=0;j<rgb.length;j+=3)c.toArray(rgb,j);
      mesh.setAttribute('color',new T.BufferAttribute(rgb,3));
    }
    const batch=pieces.get(key)??[];
    batch.push(mesh);
    pieces.set(key,batch);
  }
  function block(c:number|string,p:P,size:P,r=.02) {
    const g=far?new T.BoxGeometry(...size):new RoundedBoxGeometry(...size,1,r);
    part(g.translate(...p),c);
  }
  function sweep(c:number|string,path:P[],r:number) {
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    part(new T.TubeGeometry(curve,far?5:Math.max(10,path.length),r,far?4:7),c);
  }
  function trace(c:number|string,f:(t:number)=>P,r:number) {
    sweep(c,Array.from({length:steps+1},(_,i)=>f(i/steps)),r);
  }

  // Wheel wells are cut directly into the sides. The rear haunch rolls
  // outwards above each tyre and draws back in towards the waist and tail.
  const arch=royal?.305:.339;
  const flare=(z:number)=> Math.exp(-(((z-front)/.345)**2))+Math.exp(-(((z-rear)/.4)**2));
  const nose=(z:number)=>ease(z,screen,end);
  const stern=(z:number)=>1-ease(z,tail,back);
  const hip=(z:number)=>width+.038*flare(z)-.086*nose(z)**3-.073*stern(z)**3;
  const height=(z:number)=>belt+(sport?.074:.017)*flare(z)-
    (hatch?.113:jet?.202:coast?.191:coupe?.157:suv?.048:.09)*nose(z)**2-.053*stern(z);
  const deck=(u:number,z:number):P=>[u*hip(z), height(z)-.024*u*u-.066*u**10+
    (sport?.024:.011)*flare(z)*Math.exp(-(((Math.abs(u)-.77)/.17)**2)) -
    .217*ease(z,back,back+.135)*(1-ease(z,screen-.145,screen))*(1-ease(Math.abs(u)*hip(z),half-.101,half)),z];
  const lip=(z:number)=> {
    const d=Math.min(Math.abs(z-front),Math.abs(z-rear));
    return d>=arch?lower:.30+Math.sqrt(arch*arch-d*d);
  };
  const stations:number[]=[];
  const run=(a:number,b:number,n:number)=>{for(let i=0;i<n;i++)stations.push(mix(a,b,i/n))};
  let start=tail;
  for(const axle of [rear,front]){
    run(start,axle-arch,far?3:9);
    stations.push(axle-arch-.0001);
    const arcs=far?8:24;
    for(let i=0;i<=arcs;i++)stations.push(axle-(arch-.0001)*Math.cos(Math.PI*i/arcs));
    stations.push(axle+arch+.0001);
    start=axle+arch+.004;
  }
  run(start,end,far?4:10);
  stations.push(end);
  const station=(t:number)=>stations[Math.round(t*(stations.length-1))]!;
  for(const side of [-1,1]){
    const flank=(z:number,v:number):P=>{
      const top=deck(1,z)[1],bottom=lip(z);
      return [side*(hip(z)-.028*(1-v)**4+.011*Math.sin(v*Math.PI*2)*(1-nose(z))*(1-stern(z))),mix(bottom,top,v),z];
    };
    part(surface(stations.length-1,far?3:8,(t,v)=>flank(station(t),v),side>0),'coachwork');
    part(surface(stations.length-1,far?4:12,(t,u)=>deck(side*u,station(t)),side<0),'coachwork');
    part(surface(stations.length-1,1,(t,v)=>{
      const z=station(t);return [side*mix(hip(z)-.028,.224,v),lip(z),z];
    },side<0),rubber);
    for(const z0 of [rear,front]){
      const rim:Surface=(t,v)=>{
        const angle=mix(-.26,Math.PI+.26,t),r=arch+v*(suv?.046:.022);
        const z=z0+r*Math.cos(angle);
        return [side*(hip(z)+.004+.012*Math.sin(v*Math.PI)),.3+r*Math.sin(angle),z];
      };
      part(surface(far?9:30,far?1:4,rim,side>0),suv?ink:'coachwork');
      if(!far)trace(cab?chrome:ink,t=>rim(t,0),.006);
      part(surface(far?9:30,1,(t,v)=>{
        const [x,y,z]=rim(t,0);
        return [mix(x,side*(hip(z)-.028),v),y,z];
      },side<0),rubber);
    }
    const doorRear=rear+arch+.019,doorFront=front-arch-.019;
    trace(suv?ink:sport?accent:chrome,t=>flank(mix(doorRear,doorFront,t),.085),suv?.036:.013);
    if(!far){
      for(const z of [doorRear+.028,doorFront-.027,...(cab||suv?[-.067]:[])])
        trace(ink,t=>flank(z,t),.0034);
      for(const z of [cab||suv?.009:doorRear+.136,...(cab||suv?[doorRear+.093]:[])])
        trace(chrome,t=>flank(z+t*.107,.818),.013);
    }
    if(cab && !royal)for(let j=0;j<12;j++){
      part(surface(2,1,(u,v)=>{
        const [x,y,z]=flank(mix(doorRear,doorFront,(j+u)/12),.59+v*.123);
        return [x+side*.003,y,z];
      },side>0),j%2?cream:accent);
    }
  }
  block(rubber,[0,lower+.092,0],[.46,.192,(end-tail)*.901]);
  // Broad curved valances with recessed grille openings and tucked lower lips.
  for(const face of [-1,1]) {
    const z=face>0?end:tail;
    const cap:Surface=(u,v)=>{
      const [x,y]=deck(u,z);
      return [x-u*.028*(1-v)**4,mix(lower,y,v),z+face*(.044*Math.sin(v*Math.PI)*(1-u*u))];
    };
    part(surface(far?8:24,far?3:8,(u,v)=>cap(u*2-1,v),face<0),'coachwork');
    const bumper:Surface=(t,v)=>{
      const u=t*2-1;
      const [x,y,p]=cap(u,.048+v*(sport?.203:.193)+.054*u*u);
      return [x*1.009,y,p+face*(.028+.024*Math.sin(v*Math.PI))];
    };
    part(surface(far?8:28,far?2:6,bumper,face<0),suv||sport?ink:'coachwork');
    trace(cab?chrome:ink,t=>bumper(t,.153),sport?.018:.022);
    if(!far)trace(suv?chrome:sport?accent:ink,t=>bumper(t,.945),.008);
    if(!far){
      const plate=new T.PlaneGeometry(.265,.092).rotateY(face<0?Math.PI:0);
      const uv=plate.getAttribute('uv');
      for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
      part(plate.translate(0,lower+.104,z+face*.089),'registration');
    }
    for(const side of [-1,1]){
      const lamp=(face>0?'front-':'rear-')+(side>0?'left':'right');
      const round=face>0&&(village||rally||royal||suv);
      const at:P=[side*hip(z)*.7,lower+(height(z)-lower)*.677,z+face*.034];
      const w=round?.087:sport?.138:.114,h=round?.087:face<0?.052:sport?.052:.059;
      for(const k of [1, .81]){
        const g=new T.SphereGeometry(1,far?8:18,far?4:9).scale(w*k,h*k,.034)
          .rotateZ(side*(round?0:sport?.241:.061)).rotateY(side*face*.17);
        part(g.translate(at[0],at[1],at[2]+face*(1-k)*.102),k===1?ink:lamp);
      }
    }
  }
  if(!royal){
    const grille= cab?.219:suv?.252:.273;
    const h=sport?.083:.119,y=lower+(height(end)-lower)*.51;
    block(ink,[0,y,end+.04],[grille*2,h*2,.038],.034);
    if(!far){
      if(cab||suv)for(let i=-4;i<=4;i++)
        block(chrome,[i*grille*.20,y,end+.063],[.012,h*1.76,.011]);
      else for(const dy of [-.047,0,.047])block(0x486071,[0,y+dy,end+.062],[grille*1.78,.01,.01]);
      block(accent,[0,y+.019,end+.073],[.061,.034,.019]);
    }
  }
  // A continuous greenhouse. The bow in both screens meets the tapered
  // side windows at the same A and C pillars, including at distant LOD.
  const roofHalf=half-(sport?.103:cab?.073:.055);
  const corner=(v:number)=>mix(half,roofHalf,v)+.015*Math.sin(v*Math.PI);
  const base=belt-.045;
  const eave=roof-.051;
  const frontZ=(v:number)=>screen-rake*v+.042*Math.sin(v*Math.PI);
  const backZ=(v:number)=>back+slope*v-.044*Math.sin(v*Math.PI);
  const lid:Surface=(u,t)=>[u*roofHalf,eave+.051*(1-u*u)+.012*Math.sin(t*Math.PI),
    mix(backZ(1)-.051*(1-u*u),frontZ(1)+.065*(1-u*u),t)];
  part(surface(far?8:20,far?3:8,(u,t)=>lid(u*2-1,t),true),suv||village?accent:'coachwork');
  for(const side of [-1,1]){
    const pane:Surface=(t,v)=>[side*(corner(v)+.018*Math.sin(t*Math.PI)),mix(base,eave,v)+.012*v*Math.sin(t*Math.PI),
      mix(backZ(v),frontZ(v),t)];
    const last=hatch?.142:cab?.094:coupe?.224:.082;
    const division=suv?.56:cab?.49:hatch?.395:.347;
    for(const [from,to,c] of [[0,last,'coachwork'],[last,division,'windscreen'],
      [division,division+.034,'black'],[division+.034,1,'windscreen']] as const){
      part(surface(far?2:6,far?3:8,(u,v)=>pane(mix(from,to,u),v),side>0),c==='black'?ink:c);
    }
    trace('coachwork',t=>pane(t,1),.029);
    trace(cab?chrome:ink,t=>pane(t,.106),.014);
    if(suv) trace(ink,t=>pane(.219+.049*t,t),.022);
    if(!far){
      trace(ink,t=>pane(t,.928),.009);
      trace(ink,t=>pane(last,t),.009);
      trace(ink,t=>pane(.857+.106*t,.171-.063*t),.014);
      const x=side*(half+.097), y=belt+.057, z=screen-.148;
      sweep(ink,[pane(.899,.131),[x,y-.037,z],[x,y,z]],.017);
      part(new T.SphereGeometry(1,14,8).scale(.082,.041,.061).translate(x,y,z),'coachwork');
      part(new T.SphereGeometry(1,12,6).scale(.067,.031,.011).translate(x,y,z-.044),chrome);
    }
    const endPane:Surface=(u,v)=>[u*corner(v),mix(base,eave,v)+.051*v*(1-u*u),
      side>0?frontZ(v)+.065*(1-u*u):backZ(v)-.051*(1-u*u)];
    part(surface(far?6:18,far?3:9,(u,v)=>endPane(u*2-1,v),side<0),'windscreen');
    for(const k of [-1,1])trace('coachwork',t=>endPane(k,t),side<0?.039:.026);
    trace('coachwork',t=>endPane(t*2-1,1),.023);
    trace(ink,t=>endPane(t*2-1,.087),.012);
    if(!far&&side>0)for(const w of [-.746,.051])
      trace(ink,t=>endPane(w+.655*t,.124+.062*t),.007);
    if(!far){
      const x=.216*side, z=suv?.077:coupe?-.073:-.041;
      const y=sport?.556:.659;
      block(ink,[x,y,z],[.344,.138,.374],.051);
      block(sport?ink:0x754832,[x,y+.137,z-.167],[.347,.339,.104],.047);
      block(sport?ink:0x754832,[x,y+.329,z-.186],[.211,.119,.105],.048);
      block(accent,[x,y+.203,z-.111],[.253,.019,.008]);
    }
  }
  if(!far){
    block(ink,[0,belt+.009,screen-.139],[.932,.089,.213],.036);
    part(new T.TorusGeometry(.097,.014,7,22).rotateX(.48).translate(.219,belt+.071,screen-.301),ink);
    block(chrome,[.219,belt+.071,screen-.301],[.181,.02,.022]);
  }
  if(sport){
    // Follow the actual crown rather than laying a straight strip through it.
    for(const k of [-1,1]){
      const band=(u:number)=>k*(coast?.304:rally?.168:.105)+u*(coast?.027:.117)-.058;
      part(surface(2,steps,(u,t)=>{
        const [x,y,z]=deck(band(u),mix(screen,end,t));
        return [x,y+.002,z];
      },true),accent);
      part(surface(2,far?3:8,(u,t)=>{
        const [x,y,z]=lid(band(u),t);
        return [x,y+.002,z];
      },true),accent);
    }
    if(!jet){
      const z=hatch?backZ(1)-.112:tail+.069,y=hatch?roof+.034:height(tail)+.077;
      const aero:Surface=(u,v)=>[(2*u-1)*(hatch?.489:.554),y+.048*(2*u-1)**4+.021*Math.sin(v*Math.PI),
        z+(v-.5)*.149+.062*(2*u-1)**2];
      part(surface(far?6:18,far?2:6,aero,true),rally?accent:ink);
      trace(ink,t=>aero(t,0),.013);
      for(const sign of [-1,1])sweep(ink,[[sign*.331,y-.103,z+.115],aero(.5+sign*.316,.67)],.021);
    }
  }
  if(suv)for(const k of [-1,1])
    sweep(ink,[[k*.387,roof-.046,-.822],[k*.387,roof+.062,-.746],[k*.387,roof+.062,.192],[k*.387,roof-.046,.264]],.026);
  if(cab&&!royal){
    block(ink,[0,roof+.033,-.168],[.433,.048,.213]);
    block(0xf8bc3c,[0,roof+.108,-.168],[.389,.137,.173],.047);
  }
  for(const [name,batch] of pieces){
    const g=mergeGeometries(batch)!;
    // Roll the entire nose and tail in plan and section, including lenses,
    // grille and bumper. Preserve their local depth on the new surface.
    const pos=g.getAttribute('position');
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const face=z>0?1:-1, d=face>0?end-z:z-tail;
      const roll=1-ease(d,0,face>0?.247:.172);
      const bend=(sport?.119:.088)*Math.min(1,(Math.abs(x)/.534)**3);
      const heightOffset=.057*ease(y,lower+.188,height(face>0?end:tail))+.064*(1-ease(y,lower,lower+.131));
      pos.setZ(i,z-face*roll*(bend+heightOffset));
    }
    batch.forEach(p=>p.dispose());
    let mat=paints.get(name);
    if(!mat){
      const color=name==='coachwork'?enamel:name.startsWith('front-')?0xffebaf:name.startsWith('rear-')?0xce202c:0xffffff;
      mat=new T.MeshStandardMaterial({color,vertexColors:name==='inlay',metalness:.176,roughness:.315,side:T.DoubleSide});
      mat.name=name;
      paints.set(name,mat);
    }
    const panel=new T.Mesh(g,mat);
    panel.name=s.name+'-'+name;
    body.add(panel);
  }
  return body;
}

/** Retain driver rigs and suspension sockets, replacing both shell LODs.
 * The far wheels have no animated part tag or steering pivot. */
export function passengerModel(template:T.Object3D,s:Service) {
  const root=template.clone(true);
  const near=root.children.find(child=>child.userData.detail);
  const old=root.children.find(child=>child.userData.distant);
  if(!near||!old)return root;
  const paints=new Map<string,T.MeshStandardMaterial>();
  const far=new T.Group();
  far.userData.distant=true;
  far.visible=false;
  old.removeFromParent();
  root.add(far);
  near.children.find(n=>n.userData.part==='body')?.removeFromParent();
  near.add(buildShell(s,false,paints));
  far.add(buildShell(s,true,paints));
  const tyre=new T.MeshStandardMaterial({color:rubber});
  const disc=new T.CylinderGeometry(.3,.3,.26,16).rotateZ(Math.PI/2);
  for(const wheel of near.children){
    if(wheel.name.endsWith('-driver')) {
      wheel.scale.multiplyScalar(.83);
      wheel.position.y-=.042;
    }
    if(!(wheel instanceof T.Mesh)||!String(wheel.userData.part).startsWith('wheel-')) continue;
    wheel.geometry.computeBoundingBox();
    const rim=new T.Mesh(disc,tyre);
    rim.position.copy(wheel.geometry.boundingBox!.getCenter(new T.Vector3())).add(wheel.position);
    far.add(rim);
  }
  return root;
}
