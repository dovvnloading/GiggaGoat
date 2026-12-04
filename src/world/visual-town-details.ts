import * as T from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skylineGeometry } from './district-lod';
import { honey, iron, ivory, siteGround, teal, timber, townFixtures, type TownSite } from './town-details';
import { winterSurface } from './winter-surfaces';
import { TownActivities } from './town-activities';
import { buildTownActivity } from './visual-town-activities';
import { carveFrontage } from './trade-frontages';
import { isTrade, type Trade } from './frontage-layout';
import { frontagePaving } from './frontage-paving';
import tradeSignsUrl from './assets/frontages/trade-signs.webp?url';
import graniteUrl from './assets/frontages/granite-setts.webp?url';
import { BUILDING_RAMP } from './visual-props';
import type { IslandData } from './types';

type Point = [number,number,number];
const clay=0xc77350, navy=0x385572, gold=0xe9ad4b, sage=0x84a55c, leaf=0x497b53, dark=0x35434a;
const inks=[0xd56a64,0x529aa2,0xf1b54e,0x7883b0];

function streetScene(island:IslandData,site:TownSite) {
  const parts:T.BufferGeometry[]=[];
  const accent=inks[site.variant%inks.length]!, second=inks[(site.variant+2)%inks.length]!;
  const ground=(x:number,z:number)=>siteGround(island,site,x,z);
  const bookLamp=site.kind==='books', lit=bookLamp||site.kind==='nets';
  const lampX=bookLamp?.12:-1.70, lampY=bookLamp?1.70:1.87, lampZ=bookLamp?.30:.13;
  let hangingFrom=0, lanternGlass=false;
  function paint(shape:T.BufferGeometry,color:number,x:number,y:number,z:number,rx=0,ry=0,rz=0,print?:Trade) {
    const g=shape.index?shape.toNonIndexed():shape;
    if(g!==shape)shape.dispose();
    const pos=g.getAttribute('position'),normal=g.getAttribute('normal'),sourceUv=g.getAttribute('uv');
    const tex=new Float32Array(pos.count*2);
    const rgb=new Float32Array(pos.count*3),tint=new T.Color(color);
    for(let i=0;i<pos.count;i++){
      // Every unprinted face samples the white swatch. Map only the front of
      // the enamel plate, so its edge and rear retain the construction material.
      if(print && normal && normal.getZ(i)>.999 && sourceUv){
        tex[i*2]=(print==='seedlings'?.5:0)+.005+.49*sourceUv.getX(i);
        tex[i*2+1]=(print==='nets'?0:.5)+.005+.49*sourceUv.getY(i);
        rgb.fill(1,i*3,i*3+3);
      }else{
        tex[i*2]=.75;tex[i*2+1]=.25;tint.toArray(rgb,i*3);
      }
    }
    g.setAttribute('uv',new T.BufferAttribute(tex,2));
    if(rz)g.rotateZ(rz);
    if(rx)g.rotateX(rx);
    if(ry)g.rotateY(ry);
    if(x || y || z)g.translate(x,y,z);
    if(!normal)g.computeVertexNormals();
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    const position=g.getAttribute('position'),free=new Float32Array(position.count);
    if(lanternGlass)free.fill(-1);
    if(hangingFrom)for(let i=0;i<free.length;i++)free[i]=Math.min(1,Math.max(0,hangingFrom-position.getY(i)));
    const warmth=new Float32Array(position.count);
    if(lit) for(let i=0;i<warmth.length;i++){
      const dx=position.getX(i)-lampX,dy=position.getY(i)-lampY,dz=position.getZ(i)-lampZ;
      warmth[i]=Math.max(0,1-(dx*dx+dy*dy+dz*dz)/5)**2;
    }
    g.setAttribute('lamplight',new T.BufferAttribute(warmth,1));
    g.setAttribute('townCloth',new T.BufferAttribute(free,1));parts.push(g);
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,ry=0,rz=0)=>
    paint(new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
  const pot=(x:number,y:number,z:number,top:number,bottom:number,h:number,color:number,rx=0)=>
    paint(new T.CylinderGeometry(top,bottom,h,10),color,x,y,z,rx);
  const oval=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rz=0)=>
    paint(new T.SphereGeometry(1,10,6).scale(w,h,d),c,x,y,z,0,0,rz);
  const ring=(x:number,y:number,z:number,r:number,t:number,c:number,rx=0)=>
    paint(new T.TorusGeometry(r,t,5,20),c,x,y,z,rx);
  function rod(a:Point,b:Point,r:number,color:number) {
    const from=new T.Vector3(...a),to=new T.Vector3(...b),axis=to.clone().sub(from);
    const g=new T.CylinderGeometry(r,r,axis.length(),5);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    from.lerp(to,.5);paint(g,color,from.x,from.y,from.z);
  }
  function silhouette(outline:number[][],x:number,y:number,z:number,depth:number,color:number,rz=0) {
    const shape=new T.Shape(outline.map(([u,v])=>new T.Vector2(u!,v!)));
    paint(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),color,x,y,z,0,0,rz);
  }
  function seedPot(x:number,y:number,z:number,r:number,flower:boolean) {
    pot(x,y+r*.67,z,r,r*.72,r*1.34,clay);pot(x,y+r*1.32,z,r*1.08,r*1.08,r*.21,0xdf9469);
    pot(x,y+r*1.44,z,r*.92,r*.92,.018,0x594336);
    for(const sign of [-1,1])oval(x+sign*r*.46,y+r*2.0,z,r*.25,r*.78,r*.31,sign===1?leaf:sage,-sign*.6);
    if(flower){rod([x,y+r*1.45,z],[x,y+r*2.93,z],.017,leaf);
      for(let j=0;j<5;j++){const a=j*Math.PI*2/5;oval(x+r*.32*Math.cos(a),y+r*(2.99+.32*Math.sin(a)),z,r*.23,r*.24,r*.12,ivory)}
      oval(x,y+r*2.99,z+.02,r*.18,r*.18,r*.13,gold);}
  }
  if (site.kind==='books'||site.kind==='nets') {
    const x=lampX,y=lampY+.265,z=lampZ;
    rod([bookLamp?-.24:x,y+.02,-.24],[x,y+.02,z],.029,iron);
    ring(x,y-.04,z,.058,.014,iron);pot(x,y-.13,z,.065,.139,.086,iron);
    lanternGlass=true;pot(x,y-.272,z,.105,.089,.21,0xffdc87);lanternGlass=false;
    pot(x,y-.392,z,.118,.088,.049,iron);
    for(const side of [-1,1])rod([x+side*.106,y-.17,z],[x+side*.089,y-.37,z],.012,iron);
  }
  for(const p of townFixtures(island,site))if(!p.collisionOnly)box(p.x,p.y,p.z,p.w,p.h,p.d,p.color);
  carveFrontage(site,paint,ground);
  switch (site.kind) {
    case 'wash': {
      const height=(x:number)=>1.77+.19*(x/1.98)**2;
      for(let i=0;i<8;i++){const x=-1.98+i*.495;rod([x,height(x),-.22],[x+.495,height(x+.495),-.22],.019,iron)}
      // The tops follow the drooping rope. Folded towel, shirt and heeled socks
      // have different silhouettes, plus seams and a pair of pegs on each.
      for(const [i,x] of [-1.34,-.39,.52,1.25].entries()){
        const y=height(x),z=-.21;
        hangingFrom=y;
        if(i===0){box(x,y-.39,z,.70,.78,.045,accent,.045);
          for(const dy of [-.62,-.69])box(x,y+dy,z+.047,.695,.034,.021,ivory);}
        else if(i===1){silhouette([[-.48,-.16],[-.27,0],[-.1,0],[0,-.08],[.1,0],[.27,0],[.48,-.16],[.35,-.36],[.23,-.29],[.24,-.72],[-.24,-.72],[-.23,-.29],[-.35,-.36]],x,y,z,.045,second);
          box(x,y-.50,z+.048,.46,.082,.014,ivory);}
        else {silhouette([[-.12,0],[.14,0],[.13,-.52],[.04,-.65],[-.23,-.69],[-.30,-.60],[-.25,-.52],[-.09,-.45]],x,y,z,.04,i===2?navy:teal,site.variant%2?.045:-.04);
          box(x,y-.08,z+.044,.25,.056,.014,ivory);}
        hangingFrom=0;
        for(const offset of [-1,1]) box(x+offset*(i<2?.20:.075),y+.005,z+.033,.041,.13,.052,honey,0,0,.07*offset);
      }
      const x=1.46,z=.48,y=ground(x,z);
      pot(x,y+.235,z,.38,.29,.47,honey);
      for(const h of [.12,.25,.40,.46])ring(x,y+h,z,.29+h*.18,.026,timber,Math.PI/2);
      oval(x,y+.46,z,.28,.10,.24,ivory);box(x+.14,y+.47,z+.16,.23,.06,.27,accent,.24);
      break;
    }
    case 'seedlings': {
      for(let i=0;i<5;i++)for(let row=0;row<2;row++)
        seedPot(-1.02+i*.49,.924,-.33+row*.43,.13+(i%2)*.025,(row+i)%3===0);
      break;
    }
    case 'books': {
      seedPot(-1.60,ground(-1.6,.1),.1,.21,true);
      break;
    }
    case 'cycles': {
      // Two bikes lean on the rack with a clear gap between their wheels (each spans about 2 m).
      for(const [i,bx] of [-1.06,1.06].entries()){
        const z=.15+i*.26,base=ground(bx,z),w=.38,f=i?accent:teal;
        // Follow both tyre contacts independently; the frame pitches between axles.
        const rearGround=ground(bx-.61,z),frontGround=ground(bx+.61,z);
        const pt=(x:number,y:number):Point=>[bx+x,y+rearGround+(frontGround-rearGround)*(x+.61)/1.22,z];
        for(const dx of [-.61,.61]){
          const hub=pt(dx,w);
          ring(...hub,w,.041,dark);ring(...hub,w-.044,.016,ivory);
          for(let j=0;j<5;j++){const a=j*Math.PI/5,rx=Math.cos(a)*(w-.06),ry=Math.sin(a)*(w-.06);
            rod(pt(dx-rx,w-ry),pt(dx+rx,w+ry),.009,iron);}
        }
        const rear=pt(-.61,w),front=pt(.61,w),crank=pt(-.08,.35),seat=pt(-.25,.88),stem=pt(.39,.87);
        for(const [a,b] of [[rear,seat],[rear,crank],[crank,seat],[seat,stem],[crank,stem],[stem,front]] as const)rod(a!,b!,.031,f);
        rod(seat,pt(-.29,1.02),.03,iron);box(bx-.29,base+1.035,z,.27,.065,.12,dark);
        rod(stem,pt(.36,1.06),.028,iron);rod([bx+.36,base+1.06,z-.14],[bx+.36,base+1.06,z+.14],.027,dark);
        ring(crank[0],crank[1],z+.04,.088,.02,iron);
      }
      break;
    }
    case 'nets': {
      // Diamond mesh hangs lower in the middle. Its top edge meets the
      // crossbar and every bottom row follows the same warp as the floats.
      const knot=(col:number,row:number):Point=>{
        const u=(col+(row%2)*.5)/10, t=row/7;
        const x=-1.78+2.08*u-.26*t*u;
        return [x,2.13-.245*Math.sin(u*Math.PI)-row*.17,
          -.12+(.04+.085*t)*Math.sin(u*10+row*.29)];};
      hangingFrom=1.90;
      for(let row=0;row<7;row++)for(let i=0;i<(row%2?10:11);i++){
        for(const k of [i,i+(row%2?1:-1)])if(k>=0&&k<(row%2?11:10))rod(knot(i,row),knot(k,row+1),.010,0x557b71);}
      for(let i=0;i<=10;i+=2){const [x,y,z]=knot(i,0);rod([x,2.2,-.22],[x,y,z],.023,honey);oval(x,y-.035,z,.10,.073,.064,i%4?clay:gold);}
      hangingFrom=0;
      const x=-1.37,z=.56,b=ground(x,z);
      for(let i=0;i<4;i++)ring(x,b+.056+i*.061,z,.29-i*.012,.045,honey,Math.PI/2);
      for(const [j,x] of [1.32,1.59].entries()){const y=ground(x,.37);oval(x,y+.24,.37,.14,.23,.14,ivory);
        pot(x,y+.27,.37,.14,.14,.11,j?teal:clay);pot(x,y+.48,.37,.043,.045,.07,timber);}
      break;
    }
    case 'boards': {
      for(const [i,x] of [-1.01,-.34,.34,1.00].entries()){
        const z=-.16+i*.06,c=inks[(site.variant+i)%4]!;
        const h=[1.65,2.01,1.82,2.13][i]!,wide=i%2?.245:.275;
        const board=new T.Shape();
        board.moveTo(-.104,0);board.bezierCurveTo(-wide,.09,-wide*1.13,h*.44,-wide,h*.63);
        board.bezierCurveTo(-wide*.96,h*.81,-.085,h-.03,0,h);
        board.bezierCurveTo(.086,h-.03,wide*.97,h*.82,wide,h*.63);
        board.bezierCurveTo(wide*1.13,h*.42,wide,.09,.104,0);board.closePath();
        paint(new T.ExtrudeGeometry(board,{depth:.064,bevelEnabled:true,bevelSegments:1,bevelSize:.019,bevelThickness:.014,curveSegments:5}),c,x,.34,z);
        box(x,.34+h*.51,z+.086,.028,h*.84,.009,ivory);
        for(const dy of [0,.115])box(x,1.24+dy,z+.095,wide*1.88,.049,.011,ivory,0,0,i%2?.18:-.18);
      }
      break;
    }
    case 'wood': {
      box(0,1.81,0,3.32,.13,1.53,teal,-.10);
      for(let j=0;j<3;j++)for(let i=0;i<6-j%2;i++){const x=-1.14+i*.45+(j%2)*.21,y=.53+j*.36,z=.08+(i%3)*.034;
        pot(x,y,z,.212,.204,.96,i%2?timber:0x694934,Math.PI/2);
        pot(x,y,z+.486,.181,.181,.018,i%2?honey:0xd4a778,Math.PI/2);
        const split=i*.8+j*2.2;
        rod([x+.047*Math.cos(split),y+.047*Math.sin(split),z+.497],
          [x+.17*Math.cos(split+.17),y+.17*Math.sin(split+.17),z+.497],.010,0x906946);}
      const x=1.93,z=.41,b=ground(x,z);pot(x,b+.24,z,.27,.31,.48,timber);pot(x,b+.482,z,.25,.25,.018,honey);
      break;
    }
    case 'lunch': {
      for(const [i,x] of [-.78,.47].entries()){
        box(x,1.08,-.23,.47,.32,.31,i?teal:accent);box(x,1.245,-.23,.49,.068,.33,ivory);
        ring(x,1.32,-.22,.085,.022,iron);box(x,1.19,-.058,.072,.10,.026,iron);}
      pot(.99,1.15,-.15,.102,.108,.50,navy);pot(.99,1.423,-.15,.105,.102,.063,ivory);
      oval(-.63,.65,.75,.235,.157,.20,gold);oval(-.63,.54,.79,.26,.04,.24,gold);
      box(.24,.538,.78,.41,.045,.41,accent);box(.24,.445,.98,.41,.20,.035,accent);
      for(const dx of [-.11,.11])box(.24+dx,.446,1.003,.037,.19,.012,ivory);
    }
  }
  // Give the working edge a planted boundary and leave the pavement side open.
  // The rear of a domestic plot is a hedge; salty and woodland sites grow in tufts.
  if (site.kind==='wash'||site.kind==='books'||site.kind==='seedlings'){
    const start=site.variant%2 ? -1.95 : -.65;
    for(let i=0;i<5;i++){
      const x=start+i*.49,z=-1.09+.09*Math.sin(i*2+site.variant),y=ground(x,z);
      const h=.48+.17*Math.cos(i*1.7+site.variant);
      paint(new T.IcosahedronGeometry(1,0).scale(.47,h,.35),i%2?0x668949:0x769752,x,y+h*.53,z,0,i*.83);
      paint(new T.IcosahedronGeometry(1,0).scale(.29,h*.64,.27),0x87a258,x+.1,y+h*.83,z+.055,0,-i*.5);
      if(site.kind==='seedlings'||site.variant%3===0){
        for(let j=0;j<3;j++){
          const bx=x+(j-1)*.16,by=y+h*(.60+.22*(j%2));
          paint(new T.IcosahedronGeometry(.052,0),j%2?ivory:accent,bx,by,z+.25+j*.015);
        }
      }
    }
  } else if(site.kind==='boards'||site.kind==='nets'||site.kind==='wood'){
    for(let i=0;i<4;i++){
      const x=(i%2?1:-1)*(1.80+.23*Math.cos(i+site.variant)),z=-.64-(i>>1)*.40,y=ground(x,z)-.026;
      for(let j=0;j<7;j++){
        const a=j*2.4+i,h=.26+.18*Math.sin(j*.9+i)**2;
        const blade=new T.BufferGeometry(),w=.042;
        blade.setAttribute('position',new T.Float32BufferAttribute([-w,0,0,w,0,0,.072,h*.58,.06,
          -w,0,0,.072,h*.58,.06,.01,h*.56,.04,.01,h*.56,.04,.072,h*.58,.06,.19,h,.14],3));
        paint(blade,j%2?0x91a36a:0x6b895b,x+.12*Math.cos(a),y,z+.12*Math.sin(a),0,a);
      }
      if(site.kind!=='wood'){
        paint(new T.IcosahedronGeometry(1,0).scale(.14,.072,.10),i%2?0xa49b8c:0xc3b9a7,
          x+.19,ground(x+.19,z)+.025,z,0,i);
      }
    }
  }
  const geometry=mergeGeometries(parts)!;for(const g of parts)g.dispose();
  geometry.computeBoundingSphere();return geometry;
}

// A worn patch between the curb and the working side of each fixture. Alpha
// tapers through uneven rings; every vertex is seated on the terrain face.
function wornGround(island:IslandData,s:TownSite) {
  const pos:number[]=[],paint:number[]=[],index:number[]=[];
  const shore=s.kind==='nets'||s.kind==='boards', gravel=s.kind==='cycles'||s.kind==='lunch';
  const tint=new T.Color(shore?0xc0a175:gravel?0x9b9286:0xad9566);
  const sectors=18;
  for(let row=0;row<4;row++)for(let i=0;i<sectors;i++){
    const a=2*Math.PI*i/sectors,radius=[.09,.47,.75,1][row]!;
    const edge=1+.074*Math.sin(5*a+s.variant)+.045*Math.cos(3*a+.5*s.variant);
    const x=Math.cos(a)*2.43*radius*edge,z=.16+Math.sin(a)*1.52*radius*edge;
    pos.push(x,siteGround(island,s,x,z)+.035,z);
    paint.push(tint.r,tint.g,tint.b,[.77,.81,.49,0][row]!);
    if(row){const k=row*sectors+i,next=row*sectors+(i+1)%sectors;
      index.push(k-sectors,next,k,next-sectors,next,k-sectors);}
  }
  for(let i=1;i<sectors-1;i++)index.push(0,i+1,i);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(paint,4));g.setIndex(index);g.computeVertexNormals();return g;
}

export function buildTownDetails(island:IslandData,winter:{value:number},state=new TownActivities(island)) {
  const group=new T.Group();group.name='everyday-town-scenes';
  const k=island.size/600,material=new T.MeshToonMaterial({vertexColors:true,side:T.DoubleSide,gradientMap:BUILDING_RAMP});
  const breeze={value:0}, night={value:0};
  const activityMaterial=new T.MeshLambertMaterial({vertexColors:true});
  const bookMaterial=new T.MeshLambertMaterial({vertexColors:true});
  material.onBeforeCompile=shader=>{
    shader.uniforms['townBreeze']=breeze;
    shader.uniforms['lampNight']=night;
    shader.vertexShader='attribute float townCloth,lamplight; uniform float townBreeze; varying float lampGlass, warmPool;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      float phase=townBreeze*1.65 + position.x*1.8 + modelMatrix[3].x*.19;
      lampGlass=max(-townCloth,0.);warmPool=lamplight;
      transformed.z += max(townCloth,0.)*(.072*sin(phase)+.025*sin(2.3*phase+position.y));
      transformed.y += max(townCloth,0.)*.012*cos(phase);`);
    shader.fragmentShader='uniform float lampNight; varying float lampGlass,warmPool;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>','outgoingLight+=lampNight*(lampGlass*vec3(1.55,.82,.22)+warmPool*diffuseColor.rgb*vec3(1.25,.76,.35));\n#include <opaque_fragment>');
  };
  winterSurface(material,winter,'scenery');
  const soil=new T.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
  soil.forceSinglePass=true;
  const paving=new T.MeshToonMaterial({vertexColors:true,gradientMap:BUILDING_RAMP});
  winterSurface(paving,winter,'scenery');
  let disposed=false;
  if(typeof document!=='undefined' && typeof document.createElementNS==='function'){
    const loader=new T.TextureLoader();
    for(const [url,finish] of [[tradeSignsUrl,material],[graniteUrl,paving]] as const){
      loader.load(url,texture=>{
        if(disposed){texture.dispose();return;}
        texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
        if(finish===paving)texture.wrapS=texture.wrapT=T.MirroredRepeatWrapping;
        finish.map=texture;finish.needsUpdate=true;
      });
    }
  }
  const entries=(island.townSites??[]).map(s=>{
    const m=new T.Mesh(streetScene(island,s),material);m.name=s.id+'-'+s.kind;
    m.position.set(s.x,s.y,s.z);m.rotation.y=s.yaw;m.scale.setScalar(k);m.receiveShadow=true;
    m.castShadow=isTrade(s.kind);group.add(m);
    const court=isTrade(s.kind)?frontagePaving(island,s):undefined;
    const wear=new T.Mesh(court??wornGround(island,s),court?paving:soil);
    wear.name=court?'paved-frontage':'worn-footing';wear.receiveShadow=true;m.add(wear);
    const activity=buildTownActivity(island,s,state,s.kind==='books'?bookMaterial:activityMaterial);
    if(activity){activity.group.name='street-activity';m.add(activity.group);activity.update(0);}
    return {mesh:m,wear,trade:isTrade(s.kind),near:m.geometry,far:m.geometry,activity};
  });
  let summer=true;
  if(MeshoptSimplifier.supported)void MeshoptSimplifier.ready.then(()=>{
    if(disposed)return;
    for(const entry of entries){
      entry.far=skylineGeometry(entry.near,.18,.046,false,true);
      entry.mesh.userData.shadowSilhouette=entry.far;
    }
  });
  return {group,setSummer(value:boolean){summer=value;},
    update(eye:T.Vector3,time:number,daylight=1){
      breeze.value=time;night.value=1-T.MathUtils.smoothstep(daylight,.07,.52);
      bookMaterial.emissive.setRGB(.070*night.value,.037*night.value,.012*night.value);
      for(const {mesh,wear,near,far,activity,trade} of entries){
        const distance=eye.distanceToSquared(mesh.position)/(k*k);
        mesh.castShadow=trade && distance<24**2;
        mesh.visible=distance<(mesh.visible?55:50)**2;
        mesh.geometry=distance<(mesh.geometry===near?21:18)**2?near:far;
        wear.visible=wear.material===paving || (summer && distance<28**2);
        if(activity){activity.group.visible=distance<24**2;if(activity.group.visible)activity.update(time);}
      }
    },
    dispose(){
      disposed=true;group.removeFromParent();
      for(const {wear,near,far} of entries){near.dispose();if(far!==near)far.dispose();wear.geometry.dispose();}
      for(const {activity} of entries) activity?.group.traverse(node=>{
        if(node instanceof T.Mesh)node.geometry.dispose();
        if(node instanceof T.InstancedMesh)node.dispose();
      });
      material.map?.dispose();paving.map?.dispose();paving.dispose();
      material.dispose();activityMaterial.dispose();bookMaterial.dispose();soil.dispose();
    }};
}
