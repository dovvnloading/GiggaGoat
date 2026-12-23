import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ItemId } from './Keepsakes';
import { DRAPED, buildMissionWear, isMissionWear, type WearPart } from '../missions/MissionWear';
import { shapedSweep, smoothMeridian, type Point, type Section } from './WearableSurfaces';

const gold=0xe9b85e, brass=0xa16b37, iron=0x374553, dark=0x332e38, leather=0x75452e,
  cream=0xf4dfab, red=0xaf4649, teal=0x367e82, navy=0x304d62, blue=0x81c2cb, amber=0xf9b245;
const half=Math.PI/2;
// Both the machined lip and the liquid stream use this local outlet centre.
export const RESERVE_OUTLET = { x: .313, y: .384, z: -.099 } as const;
const fabrics=new Set([cream,navy,teal,red,0xdaa763,0xf4edcf,0xe8dfc6,0x287a9a,0x50b7bf,
  0xffe8bd,0x5f9d53,0xffdb82,0xee824d,0x426076,0x539090,0x78aaa5,0x66406c]);
const hides=new Set([leather,0x965f3c,0xb8824d,0xd88c43,0xac6846,0x764e45]);
const metals=new Set([gold,brass,iron,0x42748b,0x42677a,0x648995,0x97b6be,0xe6c288]);

/** A swept, fabric-stuffed dorsal fin. Lofted ellipses keep the leading edge round. */
export function sharkFinGeometry(): T.BufferGeometry {
  const geometry=new T.SphereGeometry(1,20,12);
  const pos=geometry.getAttribute('position');
  for(let i=0;i<pos.count;i++){
    const t=(pos.getY(i)+1)/2;
    pos.setXYZ(i,pos.getX(i)*.099*(1-.76*t),t*.58,
      pos.getZ(i)*.31*(1-.81*t)+t*t*.27);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** All dimensions are local metres. Bake pigment and transforms once for a single draw per object. */
export function makeKeepsakeGeometry(id: ItemId | 'roman-harness' | 'flight-wings' | 'flight-deck' | 'flight-saddle', part?: 'helmet' | 'rotor' | 'coat' | 'hood' | 'jaw' | 'hub' | 'aviator' | 'pinned' | 'integrated' | WearPart): T.BufferGeometry {
  const parts:T.BufferGeometry[]=[];
  const shape=(geometry:T.BufferGeometry, color:number, p:Point, rotation:Point=[0,0,0], size:Point=[1,1,1])=>{
    geometry.scale(...size);
    geometry.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation)));
    geometry.translate(...p);
    const g=geometry.index ? geometry.toNonIndexed() : geometry;
    if(g!==geometry) geometry.dispose();
    // The four atlas swatches are linen, saddlery, brushed metal and enamel.
    const cloth=fabrics.has(color), hide=hides.has(color), metal=metals.has(color);
    const uv=g.getAttribute('uv');
    // ExtrudeGeometry's cap UVs are in model metres. Fit them to the swatch
    // before packing, otherwise half a curved flap samples one stretched texel.
    let minU=0,maxU=1,minV=0,maxV=1;
    if(geometry.type==='ExtrudeGeometry'){
      minU=minV=Infinity;maxU=maxV=-Infinity;
      for(let i=0;i<uv.count;i++){
        minU=Math.min(minU,uv.getX(i));maxU=Math.max(maxU,uv.getX(i));
        minV=Math.min(minV,uv.getY(i));maxV=Math.max(maxV,uv.getY(i));
      }
    }
    for(let i=0;i<uv.count;i++){
      const u=T.MathUtils.clamp((uv.getX(i)-minU)/(maxU-minU || 1),0,1), v=T.MathUtils.clamp((uv.getY(i)-minV)/(maxV-minV || 1),0,1);
      uv.setXY(i,(hide || (!cloth && !metal) ? .5 : 0)+.008+.484*u,(cloth || hide ? .5 : 0)+.008+.484*v);
    }
    const rgb=new T.Color(color), count=g.getAttribute('position').count;
    const paint=new Float32Array(count*3);
    for(let i=0;i<count;i++) rgb.toArray(paint,i*3);
    g.setAttribute('color',new T.BufferAttribute(paint,3));
    parts.push(g);
  };
  const box=(p:Point,size:Point,c:number,r:Point=[0,0,0],bevel=.025)=>
    shape(new RoundedBoxGeometry(...size,1,Math.min(bevel,Math.min(...size)*.45)),c,p,r);
  const ball=(p:Point,size:Point,c:number,r:Point=[0,0,0])=>shape(new T.SphereGeometry(1,16,10),c,p,r,size);
  const ring=(p:Point,radius:number,tube:number,c:number,r:Point=[0,0,0],size:Point=[1,1,1])=>
    shape(new T.TorusGeometry(radius,tube,7,40),c,p,r,size);
  const lathe=(p:Point,profile:[number,number][],c:number,r:Point=[0,0,0])=>
    shape(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),32),c,p,r);
  const rod=(a:Point,b:Point,r:number,c:number,r2=r,sides=12)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const delta=end.clone().sub(start);
    const g=new T.CylinderGeometry(r2,r,delta.length(),sides);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));
    shape(g,c,start.lerp(end,.5).toArray() as Point);
  };
  const disc=(p:Point,r:number,h:number,c:number,rot:Point=[0,0,0])=>
    shape(new T.CylinderGeometry(r,r,h,32),c,p,rot);
  const star=(p:Point,r:number,c:number,rot:Point=[0,0,0])=>{
    const outline=new T.Shape();
    for(let i=0;i<10;i++){
      const a=half+i*Math.PI/5,reach=i%2?r*.45:r;
      if(i)outline.lineTo(reach*Math.cos(a),reach*Math.sin(a));else outline.moveTo(reach*Math.cos(a),reach*Math.sin(a));
    }
    outline.closePath();
    shape(new T.ExtrudeGeometry(outline,{depth:.013,bevelEnabled:false}),c,p,rot);
  };
  const vein=(points:Point[], radius:number, color:number, steps=Math.max(8,points.length*2))=>{
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    shape(new T.TubeGeometry(curve,steps,radius,6,false),color,[0,0,0]);
  };
  const sweep=(sections:Section[],widthAxis:Point,color:number)=>
    shape(shapedSweep(sections,widthAxis),color,[0,0,0]);
  const stitches=(points:Point[],count:number,radius:number,color:number)=>{
    const seam=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    for(let i=0;i<count;i++){
      const a=seam.getPointAt((i+.12)/count),b=seam.getPointAt((i+.76)/count);
      rod(a.toArray(),b.toArray(),radius,color,radius,6);
    }
  };
  const plaque=(outline:T.Shape,depth:number,color:number,p:Point,rot:Point=[0,0,0],bevel=.004)=>{
    shape(new T.ExtrudeGeometry(outline,{depth,curveSegments:5,bevelEnabled:true,bevelSize:bevel,
      bevelThickness:bevel,bevelSegments:2}),color,p,rot);
  };
  const saddle=(halfWidth:number,front:number,rear:number,color:number)=>{
    if(part==='aviator'){
      // Fold the saddle under the load as a reinforced luggage tray. The
      // shoulder yoke replaces the underbelly straps and curved horse blanket.
      const z=(front+rear)*.5, w=halfWidth*1.83, d=rear-front;
      box([0,.005,z],[w,.065,d],color);
      box([0,-.017,z],[w+.008,.017,d+.008],leather);
      for(const s of [-1,1]){
        box([s*w*.464,.012,z],[.037,.063,d+.013],brass);
        for(const end of [front,rear])ball([s*w*.46,.016,end],[.012,.012,.011],gold);
      }
      return;
    }
    // Rounded blanket corners roll down the ribcage. The binding and quilting
    // follow the same surface as the padding, including at the rear corners.
    const onPad=(x:number,h:number,z:number):Point=>[
      x*halfWidth,.056-.153*Math.abs(x)**2.3+.006*z*z+h,(rear+front+z*(rear-front))/2,
    ];
    const rounded=(n:number)=>Math.sign(n)*Math.abs(n)**.56;
    const pad=(x:number,y:number,z:number):Point=>{
      const r=Math.hypot(x,z),a=Math.atan2(z,x);
      return onPad(r*rounded(Math.cos(a)),y,r*rounded(Math.sin(a)));
    };
    mould([[.002,-.035],[.58,-.035],[.98,-.029],[1,-.016],[1,-.008],
      [.975,.001],[.82,.006],[.61,.009],[.39,.008],[.002,.011]],pad,color);
    const binding:Point[]=[];
    for(let i=0;i<=64;i++){const a=i*Math.PI/32;binding.push(pad(Math.cos(a),-.007,Math.sin(a)));}
    vein(binding,.009,leather,64);
    for(const end of [-1,1]){
      const line:Point[]=[];
      for(let i=-5;i<=5;i++){const u=i/6;line.push(onPad(u,.007,end*(.83-.10*u*u)));}
      stitches(line,14,.0038,0xe7c699);
    }
  };
  const spiral=(turns:number,center:Point,axis:'x'|'y',outer:number,color:number,wire:number)=>{
    const path:Point[]=[];
    for(let k=0;k<=48;k++){
      const t=k/48, a=t*turns*Math.PI*2, r=.008+(outer-.008)*t;
      const [x,y,z]=center;
      path.push(axis==='x'?[x,y+r*Math.cos(a),z+r*Math.sin(a)]:[x+r*Math.cos(a),y+.015*(1-t),z+r*Math.sin(a)]);
    }
    vein(path,wire,color,48);
  };
  const glassParts:T.BufferGeometry[]=[];
  const glass=(profile:[number,number][],color:number)=>{
    lathe([0,0,0],profile,color);glassParts.push(parts.pop()!);
  };
  const lens=(x:number,y:number,z:number,r:number)=>{
    lathe([x,y,z],[[.005,-.024],[r*.89,-.024],[r*1.08,-.004],[r*1.09,.023],[r,.034],[r*.86,.034]],leather,[-half,0,0]);
    mould([[.001,-.011],[.85,-.011],[.92,.002],[.88,.013],[.65,.029],[.32,.040],[.002,.043]],
      (u,h,v)=>[u*r,h,v*r*.94],0x39868c,[x,y,z-.026],[-half,0,0]);
    ring([x,y,z-.036],r*.95,.009,brass,[0,0,0],[1,.95,1]);
    ring([x,y,z-.041],r*.87,.0035,gold,[0,0,0],[1,.95,1]);
    vein([[x-r*.59,y+r*.14,z-.058],[x-r*.45,y+r*.35,z-.063],[x-r*.18,y+r*.54,z-.062]],.006,0xc4f0df);
    vein([[x+r*.31,y-r*.43,z-.060],[x+r*.45,y-r*.30,z-.061]],.0035,0x7bd5ce);
  };
  const buckle=(p:Point,w:number,h:number)=>{
    const [x,y,z]=p;
    for(const side of [-1,1]){
      rod([x+side*w/2,y-h/2,z],[x+side*w/2,y+h/2,z],.009,gold);
      rod([x-w/2,y+side*h/2,z],[x+w/2,y+side*h/2,z],.009,gold);
    }
    rod([x,y-h*.54,z+.003],[x+.003,y+h*.32,z+.004],.0048,brass);
  };
  const lamp=(size:number)=>{
    const start=parts.length;
    lathe([0,0,0],[[.001,0],[.145,0],[.18,.021],[.185,.05],[.16,.082],[.112,.098],[.105,.122]],iron);
    ring([0,.051,0],.184,.006,brass,[half,0,0]);
    mould([[.091,.097],[.126,.129],[.145,.19],[.147,.216],[.137,.255],[.121,.31],[.10,.36],[.093,.389]],
      (x,y,z)=>{
        const flute=1+.055*Math.cos(8*Math.atan2(z,x))*Math.sin(Math.PI*(y-.097)/.292);
        return [x*flute,y,z*flute];
      },amber,[0,0,0],[0,0,0],64);
    for(const side of [-1,1]){
      vein([[side*.108,.079,0],[side*.16,.145,0],[side*.163,.291,0],[side*.141,.371,0],[side*.112,.396,0]],.013,brass);
      for(const face of [-1,1])vein([[side*.103,.104,face*.054],[side*.075,.166,face*.124],
        [0,.225,face*.146],[-side*.07,.289,face*.111],[-side*.096,.361,face*.051]],.0065,iron);
    }
    lathe([0,0,0],[[.035,.365],[.139,.365],[.161,.376],[.16,.39],[.121,.408],[.094,.428],
      [.083,.455],[.058,.458],[.057,.473],[.002,.474]],iron);
    ring([0,.412,0],.111,.0065,gold,[half,0,0]);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      ball([Math.sin(a)*.095,.422,Math.cos(a)*.095],[.017,.006,.006],dark,[0,a,0]);
    }
    rod([.119,.096,0],[.184,.096,0],.012,brass);
    disc([.182,.096,0],.034,.015,gold,[0,0,half]);
    for(const face of [-1,1]){
      vein([[-.046,.156,face*.128],[-.048,.195,face*.148],[-.043,.241,face*.142]],
        .007,0xffd27c);
    }
    vein([[-.10,.406,0],[-.114,.477,0],[-.074,.542,0],[0,.561,0],[.074,.542,0],[.114,.477,0],[.10,.406,0]],.010,brass);
    for(const g of parts.slice(start))g.scale(size,size,size);
  };
  // Fold or pull a closed turned surface while keeping its atlas unwrap intact.
  const mould=(profile:[number,number][], deform:(x:number,y:number,z:number)=>Point,
    color:number, position:Point=[0,0,0], rotation:Point=[0,0,0],segments=40)=>{
    const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments);
    const vertices=g.getAttribute('position');
    for(let i=0;i<vertices.count;i++) vertices.setXYZ(i,...deform(vertices.getX(i),vertices.getY(i),vertices.getZ(i)));
    smoothMeridian(g,profile.length,segments);
    shape(g,color,position,rotation);
  };
  const packHarness=(front:number,rear:number)=>{
    saddle(.309,front,rear,0x965f3c);
    if(part==='aviator')return;
    for(const z of [front+.047,rear-.047]){
      vein([[-.307,-.092,z],[-.285,-.012,z],[-.172,.048,z],[0,.066,z],
        [.172,.048,z],[.285,-.012,z],[.307,-.092,z]],.015,leather);
      for(const side of [-1,1]){
        box([side*.301,-.039,z],[.032,.066,.068],brass,[0,0,side*.35]);
        box([side*.314,-.038,z],[.014,.035,.039],leather,[0,0,side*.35]);
      }
    }
  };
  const pressureGauge=(p:Point,r:number)=>{
    const start=parts.length;
    lathe([0,0,0],[[.002,-.26],[.91,-.26],[1,-.1],[1,.12],[.92,.20],[.82,.20]],brass,[half,0,0]);
    disc([0,0,.14],.86,.08,cream,[half,0,0]);
    for(let i=0;i<9;i++){
      const a=(i-4)*.49, x=Math.sin(a),y=Math.cos(a);
      rod([x*.60,y*.60,.193],[x*.77,y*.77,.193],.038,i>6?red:navy,.038,6);
    }
    rod([-.18,-.18,.23],[.46,.49,.23],.067,red,.027);
    disc([0,0,.259],.116,.065,iron,[half,0,0]);
    for(const g of parts.slice(start))g.scale(r,r,r).translate(...p);
  };
  const cockade=(y:number,z:number,r:number,folds:number,color:number)=>{
    // Each radial ribbon fold has a raised ridge and a recessed valley. The
    // fold dies into the mounting hub, leaving a scalloped edge at the hem.
    mould([[.49,-.09],[.87,-.10],[1,-.046],[1,.018],[.91,.033],[.67,.050],[.49,.04]],
      (x,h,d)=>{
        const t=Math.hypot(x,d),a=Math.atan2(d,x),wave=Math.cos(a*folds);
        const hem=1+.031*wave*t;
        return [r*x*hem,r*(h+.13*(t-.42)*wave),r*d*hem];
      },color,[0,y,z],[-half,0,0],folds*4);
  };
  const extendCoatToRump=()=>{
    if(part==='aviator'){
      // Turn the lower wrap into a flat-backed costume shell. Pull its
      // rim behind the straps, retaining the raised spines and stitching.
      for(const g of parts){
        const p=g.getAttribute('position');
        for(let i=0;i<p.count;i++){
          const y=p.getY(i);
          const bend=y<0?Math.tanh(y*6)*.103:y;
          const gather=.88+.12*T.MathUtils.smoothstep(y,-.08,.1);
          p.setXYZ(i,p.getX(i)*gather,bend,p.getZ(i)*1.16+.11);
        }
        g.computeVertexNormals();
      }
      return;
    }
    // On the hero, the withers sit near z=0 and the fleece runs to z=.84
    // in saddle space. Stretch only the coat, before building its separate hood.
    for(const g of parts){
      g.scale(1.08,1.10,1.28).translate(0,.012,.145);
      if(id==='ghost-sheet'||id==='slime-sling'){
        // Leave a bell-shaped flare over the top of each rear leg.
        const p=g.getAttribute('position');
        for(let i=0;i<p.count;i++){
          const rear=T.MathUtils.smoothstep(p.getZ(i),.24,.67);
          const fold=1-T.MathUtils.smoothstep(p.getY(i),-.29,.08);
          p.setX(i,p.getX(i)*(1+rear*fold*(id==='ghost-sheet'?.54:.32)));
          if(id==='ghost-sheet')p.setZ(i,p.getZ(i)+.198*rear*fold);
        }
        g.computeVertexNormals();
      }
    }
  };
  if(isMissionWear(id))buildMissionWear({parts,shape,box,ball,ring,lathe,rod,star,vein,sweep,plaque,glass},id,
    part==='shell' || part==='left' || part==='right' || part==='cloth' ? part : undefined);
  else switch(id){
    case 'flight-saddle': {
      saddle(.276,-.092,.362,navy);
      for(const x of [-.137,.137]){
        box([x,.041,.135],[.064,.049,.377],leather);
        for(const z of [.074,.287]){
          disc([x,.072,z],.036,.025,brass);
          ball([x,.089,z],[.026,.022,.026],gold);
        }
      }
      break;
    }
    case 'flight-wings': {
      // A sewn wing patch on the back of Roman's jacket. The gold star
      // and sunset stripes echo the goat's scarf and the island airfield.
      for (const side of [-1,1]){
        for (let i=0;i<3;i++){
          const end=.152-i*.027,y=.059-i*.026;
          sweep([[side*.022,y-.021,.011,.019,.004],[side*.065,y-.014,.008,.016,.005],
            [side*(end-.015),y+.003,.001,.012,.005],[side*end,y+.018,-.003,.003,.003]],
            [0,1,0],i===1?0xea672d:gold);
        }
      }
      disc([0,.022,.014],.063,.012,navy,[half,0,0]);
      ring([0,.022,.023],.058,.006,gold);
      star([0,.022,.024],.046,cream);
      break;
    }
    case 'roman-harness': {
      // Local origin at the jacket's back seam. Padded yoke, piping, a
      // stitched chest strap and brass keepers support the old saddle load.
      box([0,-.012,.027],[.337,.383,.072],navy,[0,0,0],.034);
      box([0,-.006,.065],[.298,.321,.029],leather);
      for(const s of [-1,1]){
        const x=s*.118;
        rod([x,-.185,.079],[x,.166,.079],.011,brass);
        for(const y of [-.15,.13]){
          box([x,y,.084],[.047,.042,.024],teal);
          ball([x,y,.099],[.009,.009,.005],gold);
        }
        // Padded suits carry the plate in the back seam instead of routing
        // rigid aviator straps around the armholes.
        if(part==='integrated')continue;
        sweep([[x,-.174,.049,.025,.011],[x,.112,.048,.03,.014],
          [s*.154,.227,.023,.03,.014],[s*.163,.301,-.068,.028,.012],
          [s*.152,.306,-.145,.027,.012],[s*.131,.254,-.22,.026,.011],
          [x,.149,-.268,.024,.01],[x,-.064,-.268,.023,.011],
          [s*.168,-.137,-.221,.023,.012],[s*.188,-.155,-.123,.023,.011],
          [s*.165,-.162,-.03,.022,.011],[x,-.173,.03,.022,.011]],[1,0,0],leather);
        for(const e of [-1,1])stitches([[x+.016*e,.135,-.276],[x+.016*e,.061,-.277],
          [x+.016*e,-.039,-.276]],9,.0018,cream);
        buckle([x,.067,-.281],.053,.044);
        box([x,.012,-.276],[.056,.022,.014],0xb8824d);
      }
      break;
    }
    case 'sneeze-tank': {
      packHarness(-.17,.32);
      // Twin pressure vessels with a recessed sight glass, numbered ticks and a brass manifold.
      for(const side of [-1,1]){
        const x=side*.149;
        lathe([x,.032,.066],[[.002,0],[.093,.008],[.121,.046],[.122,.288],
          [.114,.339],[.091,.37],[.045,.386],[.002,.386]],0x42677a);
        for(const h of [.091,.323]) ring([x,h,.066],.121,.013,gold,[half,0,0]);
        for(const face of [-1,1]){
          const z=.066+face*.117;
          box([x,.207,z],[.119,.204,.023],iron);
          box([x,.204,z+face*.012],[.091,.17,.016],0x9ee65c);
          for(let k=0;k<3;k++)box([x+.025,.153+k*.044,z+face*.024],[.03,.008,.005],teal);
        }
        disc([x,.441,.066],.047,.054,brass);
        rod([x,.458,.066],[x,.498,.066],.019,iron);
        ring([x,.503,.066],.059,.012,red,[half,0,0]);
        rod([x-.053,.503,.066],[x+.053,.503,.066],.009,red);
      }
      vein([[-.149,.388,.098],[-.192,.445,.175],[-.128,.481,.229],
        [.057,.468,.236],[.148,.399,.151]],.023,leather);
      rod([-.148,.32,.163],[.148,.32,.163],.021,brass);
      pressureGauge([0,.295,.222],.086);
      for(const s of [-1,1]){
        const x=s*.149;
        rod([x,.503,.013],[x,.503,.119],.009,red);
        disc([x,.515,.066],.021,.013,gold);
        vein([[x+s*.102,.297,.10],[x+s*.136,.276,.11],[x+s*.137,.152,.109],
          [x+s*.106,.117,.10]],.01,brass);
        const lip=RESERVE_OUTLET, start=parts.length;
        // A ceramic-lined bell and a rolled brass lip at the end of each feed pipe.
        shape(new T.LatheGeometry([[.024,.110],[.032,.103],[.035,.056],[.051,.026],
          [.055,.008],[.053,0],[.036,0],[.031,.017],[.022,.049]].map(([a,b])=>new T.Vector2(a,b)),20),gold,[0,0,0]);
        disc([0,.032,0],.028,.008,0x335634);
        shape(new T.TorusGeometry(.036,.0045,5,20),iron,[0,.065,0],[half,0,0]);
        for(const g of parts.slice(start))g.rotateX(half+.10).rotateY(-s*.19).translate(s*lip.x,lip.y,lip.z);
        vein([[x+s*.092,.30,.044],[s*.273,.333,.072],[s*.292,.358,.047],
          [s*.292,.373,.007]],.024,brass);
      }
      break;
    }
    case 'burp-helmet':
      mould([[.002,0],[.21,.005],[.235,.033],[.223,.084],[.196,.149],[.142,.207],[.081,.229],[.002,.238]],
        (x,y,z)=>[x,y+.012*Math.cos(6*Math.atan2(z,x))*Math.sin(Math.PI*y/.238),z*1.07],0xef8339);
      // The peak projects over the eyes. The can holsters sit forward of the horn roots.
      ball([0,.038,-.193],[.207,.025,.135],0xfab34e,[-.115,0,0]);
      sweep([[0,.039,-.255,.023,.009],[0,.080,-.244,.028,.012],[0,.143,-.215,.030,.012],
        [0,.203,-.156,.032,.012],[0,.233,-.088,.034,.012],[0,.245,0,.034,.010],
        [0,.233,.088,.033,.012],[0,.203,.156,.031,.012],[0,.143,.215,.030,.012],
        [0,.080,.244,.027,.012],[0,.039,.255,.023,.009]],[1,0,0],cream);
      for(const side of [-1,1]){
        const x=side*.228,z=-.108;
        box([side*.19,.105,z],[.069,.135,.098],leather);
        lathe([x,.041,z],[[.002,0],[.053,0],[.065,.022],[.065,.174],[.053,.192],[.002,.192]],side<0?0x3faaa5:0xd94764);
        for(const y of [.049,.223])ring([x,y,z],.055,.007,cream,[half,0,0]);
        disc([x,.235,z],.048,.008,0x97b6be);
        ring([x,.242,z+.019],.015,.004,iron,[half,0,0],[.8,1.22,1]);
        ring([x,.138,z],.066,.012,navy,[half,0,0]);
        star([x,.176,z-.066],.029,cream,[0,Math.PI,0]);
        for(const h of [.080,.098])vein([[x+side*.047,h,z+.04],[x+side*.064,h+.008,z],
          [x+side*.046,h+.022,z-.045]],.0045,cream);
        for(const d of [-.04,.027,.094])
          ball([side*(.179-d*.14),.156,d],[.013,.009,.029],0x935331,[0,0,-side*.68]);
        vein([[x,.232,z],[x+side*.018,.303,z],[side*.168,.328,-.159],[side*.127,.244,-.214],
          [side*.116,.079,-.28]],.011,cream);
        for(const h of [.246,.268,.291])disc([x+side*(h-.232)*.22,h,z],.013,.008,red);
      }
      break;
    case 'plunger-crown':
      lathe([0,0,0],[[.032,.156],[.075,.129],[.126,.089],[.186,.046],[.221,.009],
        [.249,.013],[.254,.034],[.243,.048],[.192,.059],[.177,.072],[.181,.081],[.179,.094],
        [.162,.101],[.146,.104],[.145,.121],[.134,.141],[.088,.162],[.074,.199],[.044,.208]],0xb6374b);
      ring([0,.038,0],.243,.009,0xe76d6c,[half,0,0]);
      ring([0,.159,0],.089,.013,0x872d46,[half,0,0]);
      lathe([0,.185,0],[[.034,0],[.051,.014],[.043,.072],[.028,.108],[.029,.26],[.046,.32],
        [.055,.344],[.045,.371],[.002,.382]],0xc58749);
      for(const h of [.215,.473,.5])ring([0,h,0],h<.3?.046:.042,.008,brass,[half,0,0]);
      {
        const wrap:Point[]=[];
        for(let i=0;i<=48;i++){const a=i*Math.PI/6;wrap.push([.032*Math.sin(a),.299+i*.00265,.032*Math.cos(a)]);}
        vein(wrap,.0065,leather,48);
        ring([0,.575,0],.027,.0065,gold);
      }
      for(let k=0;k<5;k++){
        const a=k*2*Math.PI/5;
        ball([.201*Math.sin(a),.072,.201*Math.cos(a)],[.017,.015,.017],gold);
      }
      break;
    case 'egg-beret': {
      // One wavy perimeter, shared by the browned underside and soft cooked white.
      const edge=(x:number,y:number,z:number):Point=>{
        const a=Math.atan2(z,x), r=Math.hypot(x,z)/.28;
        const ripple=1+r*(.10*Math.sin(3*a+.3)+.055*Math.cos(5*a)+.029*r*r*Math.sin(11*a));
        return [x*ripple-.043*r,y+(.022*Math.sin(2*a)+.012*Math.cos(7*a)*r)*r*r-.028*r*r,z*ripple*.9];
      };
      lathe([0,0,0],[[.002,-.014],[.149,-.014],[.168,.002],[.168,.032],[.153,.054],[.002,.055]],0x925c36);
      ring([0,.012,0],.168,.007,0xe1a84c,[half,0,0]);
      mould([[.001,.059],[.19,.057],[.266,.065],[.28,.077],[.268,.083]],edge,0xd7913e,[0,0,0],[0,0,0],72);
      mould([[.268,.083],[.258,.099],[.212,.105],[.178,.114],[.002,.117]],edge,0xffedc6,[0,0,0],[0,0,0],72);
      ball([-.049,.113,-.021],[.124,.088,.121],0xffad19,[0,0,.085]);
      ball([-.098,.176,-.067],[.028,.008,.014],0xffda72,[0,0,.38]);
      for(let k=0;k<11;k++){
        const a=k*2.4,r=.18+.026*Math.sin(3*a);
        const [x,y,z]=edge(r*Math.cos(a),.112,r*Math.sin(a));
        ball([x,y,z],[.019+(k%3)*.004,.009,.014],k%3?0xffe6b2:0xe9bb77,[0,a,0]);
      }
      for(const [x,z,a] of [[.14,-.052,.9],[.106,-.078,-.6],[.09,.12,2],[-.165,.083,.6]] as const)
        rod([x,.116,z],[x+.037*Math.sin(a),.119,z+.037*Math.cos(a)],.006,0x607d3c,.004);
      break;
    }
    case 'pants-medal': {
      // A pleated prize ribbon, split swallowtails and a freestanding enamel pair of briefs.
      for(const side of [-1,1]){
        const tail=new T.Shape();tail.moveTo(-.041,0);tail.lineTo(.041,0);tail.lineTo(.042,-.156);
        tail.lineTo(0,-.123);tail.lineTo(-.041,-.166);tail.closePath();
        const ribbon=parts.length;
        plaque(tail,.013,side<0?teal:navy,[0,0,0]);
        stitches([[side*.024,-.057,-.006],[side*.024,-.097,-.006],[side*.024,-.145,-.006]],6,.0035,gold);
        for(const g of parts.slice(ribbon))g.rotateZ(side*.25).translate(side*.047,-.119,-.162);
      }
      cockade(-.084,-.169,.157,16,teal);
      disc([0,-.084,-.163],.12,.039,brass,[half,0,0]);
      ring([0,-.084,-.184],.109,.013,gold);
      const briefs=new T.Shape();briefs.moveTo(-.143,.073);briefs.quadraticCurveTo(0,.058,.143,.073);
      briefs.lineTo(.132,.007);briefs.quadraticCurveTo(.063,.004,.044,-.092);
      briefs.quadraticCurveTo(0,-.104,-.044,-.092);briefs.quadraticCurveTo(-.06,.002,-.132,.007);briefs.closePath();
      plaque(briefs,.024,cream,[0,-.082,-.201],[0,Math.PI,0],.006);
      vein([[-.143,-.016,-.236],[0,-.027,-.236],[.143,-.016,-.236]],.014,red);
      for(const h of [-.041,-.06])vein([[-.127,h,-.23],[0,h-.008,-.231],[.127,h,-.23]],.0045,0xd99580);
      for(const side of [-1,1])vein([[side*.127,-.071,-.235],[side*.083,-.088,-.235],
        [side*.051,-.129,-.235],[side*.035,-.16,-.235]],.007,blue);
      break;
    }
    case 'whoopee-pack': {
      packHarness(-.19,.34);
      const bladder=(x:number,y:number,z:number):Point=>{
        const a=Math.atan2(z,x),fold=1+.035*Math.sin(7*a)*Math.hypot(x,z)/.3;
        return [x*(1-.75*z)*fold,y,.04+1.13*z*fold];
      };
      mould([[.002,.039],[.177,.042],[.259,.066],[.293,.112],[.304,.135],[.287,.161],
        [.238,.2],[.153,.238],[.002,.248]],bladder,0xf57090);
      const seam:Point[]=[];
      for(let i=0;i<=48;i++){const a=i*Math.PI/24;seam.push(bladder(.302*Math.cos(a),.135,.302*Math.sin(a)));}
      vein(seam,.009,0xb03e65,48);
      lathe([0,.138,.32],[[.046,0],[.052,.043],[.044,.097],[.064,.129],[.064,.147],[.045,.147],[.039,.115]],
        0xe76083,[1.24,0,0]);
      disc([0,.18,.441],.046,.007,0x732d4b,[1.24,0,0]);
      ring([0,.180,.444],.052,.008,0xff9ea6,[-.33,0,0]);
      star([-.04,.245,-.018],.078,cream,[-half,0,-.23]);
      // A broad cinch pinches the pink bladder. Three short pressed folds
      // fan out from each side of its exhaust neck.
      sweep([[-.306,-.053,-.085,.024,.008],[-.305,.080,-.085,.024,.008],[-.295,.153,-.085,.024,.009],
        [-.234,.201,-.085,.024,.009],[-.133,.237,-.085,.025,.009],[0,.249,-.085,.025,.009],
        [.133,.237,-.085,.025,.009],[.234,.201,-.085,.024,.009],[.295,.153,-.085,.024,.009],
        [.305,.080,-.085,.024,.008],[.306,-.053,-.085,.024,.008]],[0,0,1],leather);
      for(const s of [-1,1]){
        for(let k=0;k<3;k++){
          const x=.057+k*.039,z=.330-k*.021;
          sweep([[s*x,.149,z,.003,.002],[s*(x+.015),.167,z-.017,.01,.004],
            [s*(x+.035),.188,z-.047,.004,.002]],[1,0,0],0xf98ba1);
        }
        stitches([[s*.15,.239,-.086],[s*.20,.222,-.086],[s*.25,.198,-.086]],5,.0042,cream);
      }
      break;
    }
    case 'pickle-crown': {
      lathe([0,0,0],[[.168,.011],[.218,.012],[.225,.032],[.21,.089],[.176,.094],[.168,.011]],0xbc8239);
      for(const y of [.028,.081])ring([0,y,0],y<.04?.221:.21,.009,gold,[half,0,0]);
      for(let k=0;k<5;k++){
        const a=k*2*Math.PI/5,tall=k%2?.82:1;
        const tint=k%2?0x719f3a:0x4e873f;
        const point:Point=[.165*Math.sin(a),.063,.165*Math.cos(a)];
        mould([[.002,0],[.041,.01],[.058,.054],[.064,.127],[.059,.208],[.047,.265],[.022,.292],[.002,.295]],
          (x,y,z)=>{
            const ribs=1+.085*Math.cos(5*Math.atan2(x,z)+y*6);
            return [x*ribs+.018*Math.sin(y*9),y*tall,z*ribs+.039*Math.sin(y*11)-.063*y];
          },
          tint,point,[0,a,0]);
        for(let j=0;j<4;j++){
          const h=.08+j*.044, sideways=(j%2?1:-1)*.034;
          const radius=.165+.049+.039*Math.sin(h*11)-.063*h;
          shape(new T.IcosahedronGeometry(1,1),0xa2be56,
            [radius*Math.sin(a)+sideways*Math.cos(a),.063+h*tall,radius*Math.cos(a)-sideways*Math.sin(a)],
            [0,0,0],[.012,.016,.012]);
        }
        const cusp=new T.Shape();
        cusp.moveTo(-.094,0);cusp.quadraticCurveTo(-.039,.022,0,.084);
        cusp.quadraticCurveTo(.038,.022,.094,0);cusp.lineTo(0,-.023);cusp.closePath();
        const mark=parts.length;
        plaque(cusp,.013,gold,[0,0,0]);
        shape(new T.OctahedronGeometry(.029),k%2?0x45c4aa:0xc94c59,[0,.019,.018],[0,0,0],[.85,1.2,.47]);
        for(const g of parts.slice(mark))g.translate(0,.075,.207).rotateY(a+Math.PI/5);
      }
      break;
    }
    case 'laundry-monster': {
      packHarness(-.17,.31);
      const basket=(x:number,y:number,z:number):Point=>[x*1.17,y,z+.057];
      mould([[.002,.035],[.147,.035],[.163,.078],[.192,.338],[.215,.354],[.217,.367],
        [.192,.369],[.179,.329],[.14,.079],[.002,.064]],basket,0x66406c);
      for(let k=0;k<14;k++){
        const a=k*Math.PI/7, x=Math.cos(a),z=Math.sin(a);
        const stake:Section[]=[];
        for(let j=0;j<=6;j++){
          const h=.071+j*.047,r=.172+(h-.071)*.14+.006*Math.cos((k+j)*Math.PI);
          stake.push([r*1.17*x,h,.057+r*z,.013,.007]);
        }
        sweep(stake,[-z,0,x],0xd5a4ac);
      }
      for(let j=0;j<5;j++){
        const h=.096+j*.052,r=.177+(h-.08)*.143;
        mould([[r,h-.010],[r+.005,h-.011],[r+.009,h-.005],[r+.009,h+.006],[r,h+.010]],
          (x,y,z)=>{
            const weave=1+.029*Math.cos(Math.atan2(z,x)*7+j*Math.PI);
            return basket(x*weave,y,z*weave);
          },j%2?0x9b6b91:0xbb849f,[0,0,0],[0,0,0],56);
      }
      // The hinged lid lifts towards the tail to form a gaping mouth around the stray sock.
      ball([0,.411,.045],[.259,.042,.223],0x8ac2b0,[-.227,0,0]);
      vein([[-.216,.413,.124],[-.153,.443,.21],[0,.454,.252],[.155,.44,.211],[.215,.415,.123]],
        .012,0x477f7c);
      rod([-.126,.364,-.15],[.126,.364,-.15],.022,brass);
      for(const side of [-1,1]){
        ball([side*.107,.474,.158],[.068,.083,.072],cream);
        ball([side*.105,.483,.218],[.035,.045,.021],dark);
        ball([side*.101-.008,.499,.236],[.009,.009,.004],0xffffff);
        rod([side*.165,.432,.214],[side*.16,.401,.212],.026,cream,.004);
      }
      // A bent stocking hangs from the mouth, with a doubled cuff and contrasting heel and toe.
      box([.072,.361,.251],[.092,.073,.049],cream,[-.27,0,-.14]);
      for(const y of [.343,.368])box([.072,y,.275],[.093,.01,.009],red,[0,0,-.14]);
      vein([[.069,.347,.261],[.071,.321,.282],[.07,.266,.277],
        [.087,.245,.275],[.148,.248,.28]],.038,red);
      ball([.062,.25,.277],[.039,.034,.038],cream);
      ball([.15,.249,.28],[.045,.038,.038],cream);
      break;
    }
    case 'flight-deck': {
      // Twin side sticks are set inside the pilot's curled hands. Two
      // cantilevers run to the inner rim, leaving space for both knees.
      for(const s of [-1,1]){
        const x=s*.25;
        rod([s*.415,.085,-.54],[x,.21,-.354],.043,iron,.031);
        rod([x,.19,-.354],[x,.235,-.354],.058,brass,.039);
        rod([x,.228,-.354],[x,.321,-.354],.017,cream);
        rod([x,.314,-.354],[x,.413,-.354],.026,leather,.022);
        for(const y of [.319,.405])disc([x,y,-.354],.028,.011,gold);
        ball([x,.416,-.354],[.018,.013,.018],s>0?red:0x92ffe5);
      }
      box([0,.209,-.66],[.465,.156,.112],navy,[.36,0,0]);
      box([0,.22,-.601],[.226,.085,.012],teal,[.36,0,0]);
      for(let i=-2;i<=2;i++){
        const h=.017+.009*(i+2);
        box([.037*i,.195+h*.5,-.602+h*.19],[.019,h,.01],i===2?amber:0x92ffe5,[.36,0,0]);
      }
      for(const s of [-1,1]){
        disc([s*.169,.216,-.604],.039,.016,gold,[half+.36,0,0]);
        disc([s*.169,.213,-.593],.029,.013,cream,[half+.36,0,0]);
        rod([s*.169,.21,-.585],[s*.184,.226,-.578],.004,red);
      }
      break;
    }
    case 'ufo-claw': {
      const hull=0x42748b,rim=0xffbe54,light=0x92ffe5,shadow=0x293e61;
      const clawHub=()=>{
        lathe([0,0,0],[[.028,-.11],[.133,-.089],[.173,-.038],[.175,.037],[.13,.084],[.087,.095],
          [.082,.147],[.043,.159]],rim);
        ring([0,.023,0],.174,.012,shadow,[half,0,0]);
        disc([0,-.099,0],.069,.020,light);
      };
      const jaw=()=>{
        sweep([[0,-.016,.096,.049,.036],[0,-.105,.226,.057,.043],[0,-.197,.286,.064,.046],
          [0,-.282,.312,.053,.041],[0,-.396,.297,.045,.033],[0,-.471,.224,.035,.025],
          [0,-.505,.141,.012,.014]],[1,0,0],hull);
        rod([-.061,-.187,.276],[.061,-.187,.276],.052,brass);
        for(const s of [-1,1])rod([s*.061,-.187,.276],[s*.072,-.187,.276],.026,cream,.025,8);
        sweep([[0,-.397,.277,.043,.018],[0,-.456,.217,.035,.022],[0,-.493,.144,.021,.018],
          [0,-.499,.118,.009,.010]],[1,0,0],shadow);
      };
      if(part==='jaw'){jaw();break;}
      if(part==='hub'){clawHub();break;}
      lathe([0,0,0],[[.69,.20],[.69,-.33],[.53,-.64],[.001,-.70],[.001,-.79],[.44,-.78],[.69,-.66],[.80,-.41],[1.03,-.25],[1.22,-.12],[1.23,-.012],[1.12,.046],[.88,.17],[.76,.224],[.69,.20]],hull);
      ring([0,-.048,0],1.225,.026,rim,[half,0,0]);
      ring([0,.185,0],.73,.045,shadow,[half,0,0]);
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5,x=Math.sin(a),z=Math.cos(a);
        const panel=parts.length;
        sweep([[0,.218,.752,.066,.016],[0,.179,.858,.109,.02],[0,.126,.972,.132,.020],
          [0,.079,1.065,.125,.019],[0,.038,1.132,.093,.013]],[1,0,0],i%2?0x648995:0x517d92);
        for(const g of parts.slice(panel))g.rotateY(a);
        ball([x*.992,.140,z*.992],[.094,.035,.061],i%2?light:0xff8bb4,[.32,a,0]);
      }
      box([0,.171,.702],[.40,.14,.15],shadow,[-.25,0,0]);
      box([-.052,.248,.682],[.16,.016,.065],light,[-.25,0,0]);
      rod([.114,.23,.70],[.129,.34,.70],.020,iron);
      ball([.129,.354,.70],[.041,.038,.041],0xff8172);
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3,x=.72*Math.sin(a),z=.72*Math.cos(a);
        lathe([x,-.265,z],[[.075,-.025],[.15,0],[.145,.12],[.104,.15]],shadow);
        disc([x,-.29,z],.092,.024,light);
      }
      // The stand and the flying machine use the same cast hub and articulated jaws.
      if(part!=='coat' && part!=='aviator'){
        rod([0,-.76,0],[0,-1.17,0],.028,iron);
        const winch=parts.length;clawHub();
        for(let i=0;i<3;i++){
          const start=parts.length;jaw();
          for(const g of parts.slice(start))g.rotateY(i*2*Math.PI/3);
        }
        for(const g of parts.slice(winch))g.translate(0,-1.22,0);
      }break;
    }
    case 'ghost-sheet': {
      const cloth=0xf4edcf;
      if(part!=='hood'){
        const drape=(x:number,h:number,z:number):Point=>{
          const a=Math.atan2(z,x),hang=1-h;
          const fold=Math.cos(9*a+.8*h+.45*Math.sin(3*a));
          const gather=1+hang*hang*(.105*fold+.035*Math.sin(4*a));
          return [.355*x*gather,h*.47-.286+hang**3*(.052*fold+.024*Math.sin(3*a)),
            .492*z*gather+.045];
        };
        mould([[.002,.92],[.64,.76],[.91,.41],[.97,.018],[1,0],[1,.042],[.994,.10],
          [.975,.25],[.936,.43],[.865,.60],[.731,.76],[.54,.89],[.27,.965],[.002,1]],
          drape,cloth,[0,0,0],[0,0,0],80);
        const hem:Point[]=[];
        for(let i=0;i<=90;i++){
          const a=i*Math.PI/45;hem.push(drape(1.004*Math.cos(a),.06,1.004*Math.sin(a)));
        }
        vein(hem,.007,0xc9bac4,90);
        for(const side of [-1,1]){
          const patch=new T.Shape();patch.moveTo(-.056,-.051);patch.lineTo(.049,-.044);
          patch.lineTo(.064,.038);patch.lineTo(-.039,.057);patch.closePath();
          const start=parts.length;
          plaque(patch,.006,0xd8ccd1,[0,0,0],[0,0,0],.002);
          stitches([[-.044,-.035,.009],[.002,-.030,.010],[.045,-.027,.009]],4,.0038,navy);
          stitches([[-.030,.042,.009],[.012,.036,.010],[.051,.029,.009]],4,.0038,navy);
          for(const g of parts.slice(start))g.rotateY(side*1.15).translate(side*.319,-.126,.228);
        }
        extendCoatToRump();
      }
      if(part!=='coat' && part!=='aviator'){
        const start=parts.length;
        mould([[.72,-.087],[1,-.079],[.992,-.013],[.948,.080],[.82,.165],[.60,.228],[.29,.266],[.002,.278]],
          (x,y,z)=>[x*.252+.016*y,y+.018*Math.cos(5*Math.atan2(z,x))*Math.max(0,1-y*9),
            -.061+.278*z+.10*y],cloth);
        for(const s of [-1,1]){
          ball([s*.127,.105,-.300],[.056,.069,.021],0xc1b0b7,[0,-s*.36,s*.08]);
          ball([s*.127,.107,-.309],[.048,.061,.021],0x322e55,[0,-s*.36,s*.08]);
          ball([s*.13,.13,-.328],[.013,.017,.008],0xb7f9f4);
          ball([s*.201,.033,-.233],[.041,.018,.015],0xf3b4ac,[0,-s*.66,0]);
          sweep([[s*.211,.075,-.085,.066,.032],[s*.239,-.012,-.094,.086,.041],
            [s*.238,-.095,-.066,.091,.039],[s*.256,-.171,-.034,.056,.021],
            [s*.272,-.193,-.019,.012,.008]],[0,0,1],0xe8dfc6);
        }
        ball([0,.016,-.337],[.027,.037,.010],0x594b64);
        if(!part)for(const g of parts.slice(start))g.translate(0,.16,-.41);
      }
      break;
    }
    case 'wreck-a-rex': {
      const green=0x5f9d53,pale=0xffdb82,spine=0xee824d;
      if(part!=='hood'){
        ball([0,-.076,.07],[.345,.226,.44],green);
        ball([0,-.174,.05],[.30,.144,.37],pale);
        sweep([[0,-.009,.301,.124,.109],[.004,-.020,.424,.125,.102],[.015,-.030,.55,.103,.084],
          [.047,.003,.674,.078,.066],[.095,.072,.785,.047,.046],[.132,.131,.846,.020,.022],
          [.145,.155,.862,.006,.007]],[1,0,0],green);
        for(let i=0;i<5;i++){
          const z=-.20+i*.176,y=[.109,.145,.138,.066,.036][i]!,h=.163-i*.012;
          sweep([[0,y-.026,z,.082,.027],[0,y+.021,z,.084,.029],[0,y+h*.53,z+.022,.061,.024],
            [0,y+h*.87,z+.048,.031,.014],[0,y+h,z+.062,.007,.006]],[0,0,1],spine);
        }
        for(const s of [-1,1]){
          for(let k=0;k<3;k++){
            const z=-.150+k*.142;
            sweep([[s*.203,.093,z,.038,.011],[s*.267,.058,z+.015,.034,.012],
              [s*.308,.005,z+.028,.021,.01],[s*.32,-.036,z+.052,.005,.006]],[0,0,1],0x9bc56c);
          }
          ball([s*.31,-.086,-.12],[.11,.075,.074],green);
          for(let i=0;i<2;i++)ball([s*(.35+i*.037),-.10,-.183],[.023,.021,.037],pale);
        }
        extendCoatToRump();
      }
      if(part!=='coat' && part!=='aviator'){
        const start=parts.length;
        ball([0,.07,-.05],[.236,.167,.265],green);
        sweep([[0,.051,-.154,.147,.072],[0,.041,-.217,.185,.082],[0,.033,-.301,.192,.079],
          [0,.038,-.370,.164,.067],[0,.046,-.404,.103,.044],[0,.050,-.413,.035,.021]],[1,0,0],green);
        vein([[-.174,.001,-.265],[-.177,-.006,-.317],[-.133,-.012,-.375],[0,-.008,-.403],
          [.133,-.012,-.375],[.177,-.006,-.317],[.174,.001,-.265]],.011,0x805344);
        for(const s of [-1,1]){
          ball([s*.177,.143,-.165],[.069,.067,.057],pale);
          ball([s*.209,.151,-.185],[.034,.043,.032],0x283635);
          ball([s*.218,.169,-.204],[.011,.012,.011],0xffffff);
          sweep([[s*.140,.192,-.135,.020,.01],[s*.171,.207,-.164,.032,.016],
            [s*.197,.196,-.194,.026,.013],[s*.205,.179,-.214,.008,.007]],[0,0,1],0x82b665);
          ball([s*.105,.090,-.366],[.022,.012,.024],0x425e3e,[-.29,0,-s*.32]);
          // Set the broad end of each fabric fang inside the rounded muzzle.
          for(let i=0;i<4;i++){
            const x=[.126,.137,.134,.103][i]!;
            shape(new T.ConeGeometry(.025,.095,8),cream,[s*x,-.028,-.199-i*.05],[0,0,Math.PI]);
          }
        }
        if(!part)for(const g of parts.slice(start))g.translate(0,.17,-.43);
      }
      break;
    }
    case 'slime-sling': {
      const gel=0x7ed445,mint=0xb5f573;
      mould([[.003,-.236],[.76,-.223],[.98,-.157],[1,-.101],[.96,-.043],[.85,.027],[.67,.091],
        [.41,.13],[.002,.148]],(x,y,z)=>{
        const a=Math.atan2(z,x),skirt=Math.max(0,-y)*4;
        const ripple=1+skirt*.14*Math.sin(6*a+.6);
        return [x*.316*ripple,y-.042*skirt*Math.cos(5*a),z*.421*ripple+.045];
      },gel);
      for(const side of [-1,1]){
        ball([side*.249,-.103,.155],[.098,.108,.186],mint,[0,side*.4,0]);
        ball([side*.245,-.088,-.11],[.098,.143,.12],gel);
        vein([[side*.09,.085,.23],[side*.16,.176,.26],[side*.235,.19,.31],[side*.27,.13,.37]],.035,mint);
        ball([side*.269,.115,.37],[.062,.038,.059],0x86c4c0);
        ring([side*.27,.103,.406],.042,.009,0x53a591,[-.61,0,0]);
        vein([[side*.266,.125,.388],[side*.219,.110,.428],[side*.131,.073,.456],[side*.064,.068,.46]],.012,0xf3aa69);
        ball([side*.166,.073,-.227],[.059,.076,.056],0xf8f3be);
        ball([side*.182,.079,-.271],[.029,.039,.018],0x254b48);
        ball([side*.108,.11,.055],[.055,.013,.08],0xdaf9bc);
      }
      sweep([[-.087,.070,.455,.026,.009],[-.055,.066,.465,.042,.014],[0,.065,.475,.047,.014],
        [.055,.066,.465,.042,.014],[.087,.070,.455,.026,.009]],[0,1,0],0xb77957);
      vein([[-.071,-.104,-.346],[-.031,-.123,-.356],[.013,-.125,-.359],[.055,-.110,-.348]],.009,0x47735a);
      extendCoatToRump();
      break;
    }
    case 'land-shark': {
      const ocean=0x287a9a, crest=0x50b7bf, belly=0xffe8bd;
      if(part!=='hood'){
        ball([0,-.091,.055],[.345,.229,.476],ocean);
        ball([0,-.188,.046],[.32,.146,.423],belly);
        shape(sharkFinGeometry(),ocean,[0,.095,.06]);
        vein([[0,.143,-.067],[0,.26,-.038],[0,.416,.099],[0,.54,.227]],.009,crest);
        for (const side of [-1,1]) {
          for (let j=0;j<3;j++){
            const z=-.22+j*.112;
            vein([[side*.207,.083,z],[side*.286,.035,z+.025],[side*.335,-.06,z+.041]],.014,crest);
          }
          sweep([[side*.245,-.069,.021,.073,.038],[side*.317,-.101,.045,.099,.038],
            [side*.389,-.135,.085,.079,.030],[side*.471,-.157,.145,.054,.021],
            [side*.527,-.163,.204,.024,.012],[side*.545,-.157,.230,.007,.005]],[0,0,1],crest);
          vein([[side*.286,-.089,-.23],[side*.319,-.093,-.07],[side*.317,-.09,.22],[side*.278,-.073,.35]],.012,belly);
        }
        sweep([[0,-.007,.345,.115,.095],[0,.001,.436,.096,.081],[0,.013,.524,.068,.059],
          [0,.025,.582,.048,.041]],[1,0,0],ocean);
        for(const flip of [-1,1]){
          const h=flip>0?.24:.171;
          sweep([[0,.016,.532,.064,.035],[0,.025+flip*h*.29,.574,.080,.039],
            [0,.025+flip*h*.63,.619,.057,.028],[0,.025+flip*h*.88,.67,.032,.017],
            [0,.025+flip*h,.706,.008,.006]],[0,0,1],crest);
        }
        const zip:Point[]=[[.061,.125,.158],[.074,.107,.238],[.083,.079,.305],[.077,.042,.369]];
        vein(zip,.012,navy);stitches(zip,7,.0065,gold);
        ring([.078,.052,.365],.021,.0055,gold,[-.68,0,0]);
        extendCoatToRump();
      }
      if(part!=='coat' && part!=='aviator'){
        const start=parts.length;
        ball([0,.058,-.077],[.227,.145,.263],ocean);
        sweep([[0,.050,-.138,.145,.071],[0,.033,-.21,.198,.079],[0,.024,-.287,.189,.066],
          [0,.020,-.35,.144,.046],[0,.019,-.39,.066,.021],[0,.019,-.399,.019,.009]],[1,0,0],crest);
        vein([[-.17,-.016,-.265],[-.147,-.02,-.321],[-.075,-.011,-.371],[0,-.002,-.383],
          [.075,-.011,-.371],[.147,-.02,-.321],[.17,-.016,-.265]],.012,0xe99c90);
        for(const side of [-1,1]){
          ball([side*.166,.078,-.238],[.055,.049,.048],belly);
          ball([side*.195,.084,-.256],[.031,.033,.031],0x182e3e);
          ball([side*.21,.098,-.272],[.011,.01,.012],0xffffff);
          ball([side*.077,.061,-.331],[.015,.008,.021],navy,[-.30,0,-side*.15]);
          for(let j=0;j<3;j++) {
            const z=-.13+j*.055;
            vein([[side*.215,.069,z],[side*.221,.035,z+.018],[side*.211,.009,z+.02]],.008,navy);
          }
        }
        for(let j=-3;j<=3;j++){
          const u=j/3;
          shape(new T.ConeGeometry(.026,.098,8),belly,[u*.131,-.038,-.337+u*u*.071],[0,0,Math.PI-u*.16]);
        }
        for(const g of parts.slice(start)){
          g.scale(1.22,1.24,1.18);
          if(!part)g.translate(0,.19,-.44);
        }
      }
      break;
    }
    case 'chalk-saddle': {
      saddle(.26,-.12,.25,teal);
      for(const side of [-1,1]){
        // A scalloped leather holster cups each chalk stick. Its edge rises
        // between the colours and dips where a hoof would pull one out.
        const start=parts.length,holster=new T.Shape();
        holster.moveTo(-.179,.033);
        for(let i=0;i<3;i++){
          const z=-.177+i*.118;holster.quadraticCurveTo(z+.059,-.004,z+.118,.043);
        }
        holster.lineTo(.184,-.052);holster.quadraticCurveTo(.17,-.091,.128,-.093);
        holster.lineTo(-.122,-.092);holster.quadraticCurveTo(-.178,-.09,-.182,-.056);holster.closePath();
        plaque(holster,.090,0xac6846,[0,0,0]);
        stitches([[-.155,-.056,.094],[-.096,-.073,.094],[.107,-.073,.094],[.154,-.052,.094]],12,.004,cream);
        for(const g of parts.slice(start))g.rotateY(side*half).translate(side*.204,0,.073);
        for(let i=0;i<3;i++){
          const z=-.041+i*.115,x=side*(.23+i*.009),h=.11+.036*(i%2);
          const paint=[0xfa7c91,0x79d6cb,0xffcf58][(side<0?i:2-i)]!;
          const tip=new T.CylinderGeometry(.043,.049,.123,12,1);
          const vertices=tip.getAttribute('position');
          for(let j=0;j<vertices.count;j++)if(vertices.getY(j)>0)
            vertices.setY(j,vertices.getY(j)+.18*vertices.getX(j)-.14*vertices.getZ(j));
          tip.computeVertexNormals();shape(tip,paint,[x+side*.032,h-.052,z+.010],[.10,0,-side*.31]);
          rod([x,.009,z],[x+side*.023,.061,z+.007],.052,cream);
          rod([x+side*.020,.053,z+.006],[x+side*.022,.060,z+.007],.053,paint);
        }
        box([side*.301,-.022,.071],[.012,.037,.311],navy);
        star([side*.310,-.022,.07],.034,gold,[0,side*half,0]);
      }
      break;
    }
    case 'crane-winch': {
      saddle(.253,-.12,.24,leather);
      for(const side of [-1,1]){
        const bracket=new T.Shape();bracket.moveTo(-.135,0);bracket.lineTo(.13,0);bracket.lineTo(.057,.194);
        bracket.quadraticCurveTo(0,.25,-.059,.185);bracket.closePath();
        plaque(bracket,.035,0xf1aa32,[side*.166,.024,.076],[0,side*half,0]);
        const guard=new T.Shape();guard.moveTo(-.120,.007);guard.lineTo(.111,.007);
        guard.lineTo(.074,.054);guard.lineTo(-.091,.055);guard.closePath();
        const edge=parts.length;plaque(guard,.008,iron,[0,0,0]);
        for(const d of [-.065,.01,.071])vein([[d-.012,.017,.010],[d+.010,.046,.010]],.006,gold);
        for(const g of parts.slice(edge))g.rotateY(side*half).translate(side*.205,.025,.076);
      }
      rod([-.23,.205,.07],[.23,.205,.07],.043,iron);
      for(const x of [-.14,.14])disc([x,.205,.07],.128,.024,teal,[0,0,half]);
      rod([-.125,.205,.07],[.125,.205,.07],.082,leather);
      const coil:Point[]=[];
      for(let i=0;i<=100;i++){const a=i*Math.PI/8;coil.push([-.12+i*.0024,.205+.082*Math.sin(a),.07+.082*Math.cos(a)]);}
      vein(coil,.012,cream,100);
      vein([[.112,.222,.151],[.095,.204,.221],[.073,.121,.258],[.07,.089,.263]],.014,cream);
      vein([[.07,.103,.263],[.072,.046,.273],[.126,.031,.273],[.15,.079,.269]],.02,brass);
      // The geared cheek and hand crank break the flat side view of the spool.
      const gear=new T.Shape();
      for(let i=0;i<40;i++){const a=i*Math.PI/20,r=i%4===1 || i%4===2?.091:.074;
        if(i)gear.lineTo(r*Math.cos(a),r*Math.sin(a));else gear.moveTo(r,0);}
      gear.closePath();plaque(gear,.019,iron,[.206,.205,.07],[0,half,0],.0025);
      disc([.237,.205,.07],.039,.018,brass,[0,0,half]);
      rod([.244,.205,.07],[.25,.269,.137],.014,brass);
      rod([.246,.269,.137],[.306,.269,.137],.022,leather);
      break;
    }
    case 'scratch-deck': {
      saddle(.252,-.126,.26,red);
      const start=parts.length;
      box([0,.102,.085],[.446,.116,.362],dark,[0,0,0],.035);
      box([0,.162,.085],[.42,.018,.337],0xa84f72);
      disc([-.038,.18,.08],.144,.02,iron);
      disc([-.038,.195,.08],.138,.011,0x272435);
      for(const r of [.072,.092,.116])ring([-.038,.202,.08],r,.0023,0x696074,[half,0,0]);
      disc([-.038,.204,.08],.05,.009,0xf1a856);disc([-.038,.21,.08],.008,.011,cream);
      disc([.144,.187,-.021],.028,.044,brass);
      vein([[.144,.214,-.021],[.157,.226,.074],[.114,.222,.14],[.074,.217,.157]],.009,cream);
      box([.073,.217,.155],[.044,.018,.024],teal);
      // Reinforced case corners, mixer faders and two oversized cue keys.
      for(const s of [-1,1])for(const e of [-1,1]){
        box([s*.196,.119,.085+e*.151],[.060,.058,.059],brass,[0,0,0],.014);
      }
      for(let j=0;j<2;j++){
        const x=.146+j*.032;
        box([x,.178,.17],[.012,.009,.103],dark);
        box([x,.185,.147+j*.040],[.031,.017,.020],cream);
        box([.077+j*.037,.178,-.052],[.026,.014,.033],j?0xffb861:0x74c6b2);
      }
      vein([[-.086,.116,.269],[-.080,.105,.297],[0,.102,.303],[.080,.105,.297],[.086,.116,.269]],.011,leather);
      for(let i=0;i<5;i++)rod([-.139+i*.044,.104,-.098],[-.12+i*.044,.121,-.098],.0055,0x97b6be);
      for(const g of parts.slice(start))g.rotateX(.25);
      break;
    }
    case 'meteor-mail': {
      saddle(.253,-.095,.235,navy);
      const start=parts.length;
      const satchel=new T.Shape();
      satchel.moveTo(-.182,-.085);satchel.quadraticCurveTo(-.22,-.005,-.193,.073);
      satchel.quadraticCurveTo(-.18,.136,-.107,.129);satchel.quadraticCurveTo(.049,.111,.151,.137);
      satchel.quadraticCurveTo(.212,.126,.202,.031);satchel.lineTo(.191,-.079);
      satchel.quadraticCurveTo(.001,-.128,-.182,-.085);satchel.closePath();
      plaque(satchel,.19,0xc74743,[0,.139,.008],[0,0,0],.010);
      box([0,.164,.206],[.34,.15,.017],cream);
      vein([[-.167,.23,.218],[0,.136,.226],[.166,.23,.218]],.007,brass);
      disc([0,.141,.226],.031,.013,red,[half,0,0]);star([0,.141,.235],.02,gold);
      for(const side of [-1,1]){
        for(let i=0;i<3;i++){
          const rise=i*.038,length=.093+i*.031;
          sweep([[side*.171,.108+rise,.106,.018,.009],[side*.209,.112+rise,.114,.029,.014],
            [side*(.181+length*.63),.124+rise+i*.013,.124,.030,.014],
            [side*(.181+length),.147+rise+i*.024,.129,.008,.005]],[0,1,0],i%2?0xf6d389:gold);
        }
        box([side*.15,.245,.082],[.028,.044,.102],leather,[-.22,0,side*.16]);
        stitches([[side*.15,.093,.221],[side*.09,.09,.221],[side*.03,.09,.221]],6,.0035,0xd9ab83);
      }
      vein([[-.092,.249,.095],[-.079,.292,.088],[.012,.306,.084],[.084,.29,.089],[.095,.254,.095]],.014,leather);
      for(const g of parts.slice(start))g.rotateX(-.12);
      break;
    }
    case 'beacon-crown': {
      mould([[.159,.009],[.19,.009],[.199,.027],[.194,.068],[.17,.082],[.158,.067],[.159,.009]],
        (x,y,z)=>[x,y+.017*Math.cos(5*Math.atan2(z,x))*(y/.082)**2,z],teal);
      ring([0,.024,0],.196,.007,gold,[half,0,0]);
      for(const side of [-1,1]){
        vein([[side*.144,.062,-.034],[side*.13,.19,-.067],[side*.18,.255,-.091]],.014,brass);
        const x=side*.18;
        ball([x,.278,-.084],[.045,.056,.044],0xffd670,[-.35,0,0]);
        ball([x,.307,-.118],[.032,.027,.031],iron);
        ring([x,.278,-.084],.044,.0055,brass,[half-.35,0,0]);
        for(const wing of [-1,1]){
          sweep([[x,.302,-.103,.010,.005],[x+wing*.027,.317,-.078,.025,.010],
            [x+wing*.055,.329,-.054,.030,.011],[x+wing*.076,.336,-.029,.015,.007],
            [x+wing*.078,.337,-.018,.005,.004]],[0,0,1],0x9adcbc);
          vein([[x+wing*.012,.321,-.126],[x+wing*.018,.343,-.14],[x+wing*.029,.35,-.148]],.0038,brass);
        }
        vein([[side*.048,.072,-.173],[side*.090,.102,-.164],[side*.118,.156,-.139]],.0065,gold);
      }
      const leaf=new T.Shape();leaf.moveTo(0,0);leaf.quadraticCurveTo(-.065,.06,0,.144);
      leaf.quadraticCurveTo(.066,.071,0,0);leaf.closePath();
      for(const side of [-1,1])plaque(leaf,.012,0x74c598,[side*.022,.058,-.172],[0,0,-side*.60]);
      ball([0,.071,-.18],[.034,.041,.021],gold);
      for(let k=-1;k<=1;k++)shape(new T.OctahedronGeometry(.021),0xf5cc68,
        [.175*Math.sin(k*1.08),.060,.175*Math.cos(k*1.08)],[0,k*1.08,0],[.8,1.28,.58]);
      break;
    }
    case 'soda-jumper': {
      // Two enamel soda siphons share a leather saddle and a copper pressure manifold.
      saddle(.255,-.12,.25,leather);
      box([0,.099,.075],[.27,.13,.24],iron);
      for(const side of [-1,1]){
        const x=side*.255, start=parts.length;
        lathe([0,0,0],[[.001,-.17],[.077,-.17],[.106,-.105],[.108,.17],[.098,.227],
          [.071,.262],[.043,.274],[.041,.299],[.001,.299]],0xe95743);
        lathe([0,0,0],[[.050,-.187],[.097,-.205],[.105,-.224],[.10,-.243],[.073,-.244],
          [.053,-.212],[.047,-.166],[.076,-.157]],iron);
        // Ceramic throat inside each bell and rolled cooling fins around it.
        disc([0,-.210,0],.060,.01,0xe78342);
        for(const [h,r] of [[-.202,.094],[-.228,.105]] as const)
          ring([0,h,0],r,.0055,brass,[half,0,0]);
        for(const y of [-.100,.144])lathe([0,y,0],[[.106,0],[.111,.004],[.111,.027],[.106,.031]],cream);
        lathe([0,.279,0],[[.039,0],[.052,.005],[.052,.021],[.041,.025]],gold);
        // Raised swallowtail fins are visible from behind in the chase camera.
        const fin=new T.Shape();fin.moveTo(.067,-.15);fin.lineTo(.17,-.19);fin.quadraticCurveTo(.19,-.13,.09,.035);fin.closePath();
        plaque(fin,.029,0x51aeb0,[0,0,-.015],[0,side<0?Math.PI:0,0]);
        star([side*.106,.061,.01],.049,cream,[0,side*half,0]);
        for(const z of [-.092,.092]){
          sweep([[-.045,-.078,z,.010,.003],[-.011,-.038,z*1.15,.018,.005],
            [.020,.011,z*1.16,.015,.005],[.049,.043,z,.006,.003]],[1,0,0],0xf7af59);
        }
        rod([0,.297,0],[0,.332,0],.019,iron);
        box([0,.333,0],[.083,.020,.029],teal,[0,side*.31,0]);
        for(const g of parts.slice(start))g.rotateX(-.62).rotateZ(side*.13).translate(x,.145,.125);
        vein([[x-side*.05,.38,-.043],[x*.73,.391,-.02],[x*.64,.221,.051],[0,.19,.072]],.013,brass);
      }
      pressureGauge([0,.21,.171],.073);
      for(const s of [-1,1])rod([s*.043,.201,.132],[s*.171,.178,.119],.015,brass);
      break;
    }
    case 'pinwheel-cap': {
      if(part!=='rotor'){
        // Six sewn helmet gores converge on the bearing at the top.
        const crown:[number,number][]=[[.001,0],[.183,.008],[.198,.042],
          [.183,.103],[.150,.148],[.103,.175],[.054,.188],[.001,.194]];
        for(let i=0;i<6;i++){
          const gore=new T.LatheGeometry(crown.map(([r,y])=>new T.Vector2(r,y)),9,i*Math.PI/3,Math.PI/3);
          shape(gore,[0x318e94,0x459e9d,0xe4a350,0x318e94,0x459e9d,0xe4a350][i]!,[0,0,0]);
        }
        ball([0,.019,-.157],[.156,.020,.104],0x347b82,[-.14,0,0]);
        lathe([0,0,0],[[.186,.009],[.201,.018],[.201,.048],[.192,.055]],gold);
        for(let i=0;i<6;i++){
          const a=i*Math.PI/3;
          const seam:Point[]=crown.slice(2).map(([r,y])=>[r*Math.sin(a),y+.001,r*Math.cos(a)]);
          stitches(seam,8,.0038,cream);
        }
        lathe([0,.18,0],[[.061,0],[.061,.015],[.034,.034],[.024,.045],[.021,.20],[.034,.21],[.034,.226]],brass);
      }
      if(part!=='helmet'){
        const y=part==='rotor'?0:.405;
        for(let i=0;i<3;i++){
          const start=parts.length;
          sweep([[.017,0,0,.014,.009],[.072,.002,.003,.028,.011],[.141,.004,.011,.052,.014],
            [.205,.008,.032,.061,.016],[.260,.014,.054,.045,.012],[.286,.018,.067,.029,.010]],
            [0,.23,1],[0xf26447,0xf6ca50,0x53bfc0][i]!);
          sweep([[.277,.016,.062,.036,.012],[.289,.018,.068,.027,.010],[.302,.019,.074,.015,.007],
            [.307,.020,.076,.005,.004]],[0,.23,1],cream);
          rod([.038,.011,0],[.079,.014,.003],.010,brass,.007);
          for(const g of parts.slice(start))g.scale(1.16,1,1.16).rotateX(.15).rotateY(i*2*Math.PI/3).translate(0,y,0);
        }
        lathe([0,y,0],[[.01,-.019],[.054,-.012],[.059,.003],[.05,.018],[.037,.032],[.014,.04],[.002,.04]],gold);
        disc([0,y+.042,0],.017,.010,iron);
      }
      break;
    }
    case 'bubble-organ': {
      saddle(.255,-.12,.25,navy);
      // The reservoir sits in a brass cradle. The flared pipes and perforated
      // pink rims read from the side as well as from the player's chase camera.
      lathe([0,.051,.09],[[0,0],[.126,0],[.158,.04],[.16,.14],[.148,.187],[.114,.21],[.086,.21]],0x46b3b5);
      ring([0,.103,.09],.156,.011,gold,[half,0,0]);
      // Pleated bellows face the rider's tail, with alternating dark valleys
      // and bright leather ridges framed by the two rails.
      for(let j=0;j<5;j++){
        const y=.107+j*.023;
        sweep([[-.101,y,.202,.007,.008],[-.074,y,.234,.008,.011],[0,y,.249,.008,.012],
          [.074,y,.234,.008,.011],[.101,y,.202,.007,.008]],[0,1,0],j%2?0xc86b66:0xf0a16d);
      }
      for(const s of [-1,1])rod([s*.107,.096,.201],[s*.107,.219,.201],.012,brass);
      lathe([0,.25,.09],[[.08,0],[.10,.013],[.094,.029],[.032,.035],[0,.035]],brass);
      for(const side of [-1,1]){
        const x=side*.226, height=side<0?.30:.21;
        vein([[side*.115,.13,.09],[side*.19,.09,.1],[x,.137,.1],[x,height,.09]],.029,brass);
        const start=parts.length;
        lathe([0,0,0],[[.026,0],[.037,.04],[.054,.076],[.094,.109],[.123,.126],[.125,.14],
          [.114,.148],[.095,.131],[.045,.087],[.023,.046]],gold);
        ring([0,.14,0],.12,.012,0xe5688b,[half,0,0]);
        for(let i=0;i<3;i++){
          const a=i*2*Math.PI/3;
          ring([.048*Math.cos(a),.136,.048*Math.sin(a)],.039,.006,0xf09aab,[half,0,0]);
        }
        for(const g of parts.slice(start))g.rotateZ(-side*.43).rotateX(.46).translate(x,height,.09);
      }
      box([0,.085,.239],[.236,.047,.115],0x764e45,[-.23,0,0]);
      for(let i=0;i<5;i++){
        const x=(i-2)*.041;
        box([x,.111,.248],[.038,.016,.100],cream,[-.23,0,0],.006);
        if(i===1 || i===3)box([x-.019,.127,.225],[.018,.016,.054],iron,[-.23,0,0],.004);
      }
      break;
    }
    case 'tomorrow-bell': {
      // One closed profile turns back up inside the lip. The tied clapper is visible below it.
      lathe([0,0,0],[[.024,.41],[.126,.39],[.17,.26],[.20,.15],[.275,.077],[.286,.067],
        [.303,.073],[.304,.094],[.289,.109],[.249,.126],[.201,.196],[.166,.337],[.151,.408],
        [.129,.451],[.071,.476],[.019,.48]],brass);
      for(const [y,r] of [[.103,.291],[.141,.235],[.414,.144]] as const)ring([0,y,0],r,.0075,gold,[half,0,0]);
      rod([.015,.411,0],[.08,.088,.021],.019,iron);
      ball([.080,.074,.021],[.052,.061,.052],iron);
      ring([0,.524,0],.064,.015,brass);
      vein([[-.046,.552,0],[-.087,.52,.012],[-.098,.421,.043],[-.177,.23,.09],[-.249,.127,.081],
        [-.275,.078,.060],[-.214,.062,.039],[.079,.074,.018]],.009,red);
      star([0,.237,.186],.036,gold,[-.23,0,0]);break;
    }
    case 'bottled-midway': {
      const bottle:[number,number][]=[[.003,.048],[.192,.049],[.215,.062],[.229,.093],[.229,.447],
        [.225,.513],[.203,.55],[.125,.591],[.079,.628],[.077,.681],[.091,.688],[.092,.709],[.073,.714]];
      glass(bottle,0xb0e4db);
      lathe([0,0,0],[[.002,.01],[.218,.012],[.239,.038],[.234,.066],[.217,.081]],teal);
      for(const y of [.036,.067])ring([0,y,0],.228,.006,gold,[half,0,0]);
      disc([0,.726,0],.076,.073,0xb8824d);ring([0,.672,0],.083,.01,teal,[half,0,0]);
      for(const z of [-.032,.032])ring([0,.316,z],.16,.0085,gold);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,x=.157*Math.cos(a),y=.316+.157*Math.sin(a);
        rod([0,.316,.031],[x,y,.031],.0048,cream);
        rod([x,y,-.035],[x,y,.035],.0075,brass);
        rod([x,y,.021],[x,y-.025,.021],.0045,iron);
        const gondola=new T.Shape();gondola.moveTo(-.027,0);gondola.lineTo(.027,0);
        gondola.quadraticCurveTo(.022,-.043,0,-.038);gondola.quadraticCurveTo(-.021,-.041,-.027,0);
        plaque(gondola,.049,i%2?red:teal,[x,y-.019,-.026],[0,0,0],.0025);
      }
      for(const z of [-.058,.058])for(const side of [-1,1])
        rod([side*.112,.069,z],[0,.316,z],.0095,iron);
      rod([0,.316,-.069],[0,.316,.069],.026,brass);break;
    }
    case 'crooked-bob': {
      const start=parts.length;
      lathe([0,0,0],[[.001,-.32],[.026,-.268],[.048,-.24],[.138,-.096],[.157,-.044],
        [.157,-.014],[.145,.001],[.116,.032],[.077,.052],[.059,.072],[.047,.096],[.024,.096]],brass);
      for(const [y,r] of [[-.047,.157],[-.019,.157],[.067,.055]] as const)ring([0,y,0],r,.005,gold,[half,0,0]);
      ring([0,.13,0],.037,.0085,iron);
      for(const g of parts.slice(start))g.rotateZ(.25).translate(.079,.431,0);
      rod([.04,.584,0],[.04,.748,0],.0055,cream);
      lathe([-.12,0,0],[[.001,.008],[.217,.009],[.237,.024],[.231,.044],[.185,.064],[.001,.067]],iron);
      vein([[-.266,.058,0],[-.266,.668,0],[-.251,.742,0],[-.199,.768,0],[.068,.769,0]],.018,iron);
      for(const x of [-.159,-.131,-.103,-.075])ring([x,.769,0],.021,.006,brass,[0,half,0]);
      rod([-.266,.558,0],[-.127,.765,0],.0095,brass);
      ring([.041,.749,0],.016,.006,gold);break;
    }
    case 'moon-side': {
      const before=parts.length;
      disc([0,0,0],.36,.039,dark,[half,0,0]);
      for(const r of [.146,.166,.195,.216,.243,.266,.291,.317,.339])
        ring([0,0,.020],r,.0019,0x595967);
      // The B label follows the spindle; pressed silver crescent sits in the grooves.
      disc([0,0,.024],.12,.012,red,[half,0,0]);
      ring([0,0,.033],.095,.0035,cream);
      disc([0,0,.035],.014,.008,iron,[half,0,0]);
      for(const y of [-.076,-.063])box([0,y,.033],[y<-.07?.051:.083,.004,.004],cream);
      for(const [x,y] of [[-.21,.16],[-.145,.255],[-.05,.174]] as const)star([x,y,.027],.012,cream);
      const moon=new T.Shape();
      moon.absarc(0,0,.107,.80,Math.PI*2-.80,false);
      moon.quadraticCurveTo(-.095,0,.107*Math.cos(.80),.107*Math.sin(.80));
      shape(new T.ExtrudeGeometry(moon,{depth:.008,bevelEnabled:false}),cream,[-.14,.13,.027]);
      for(const g of parts.slice(before))g.rotateX(-.19).translate(0,.36,0);
      box([0,.027,.018],[.32,.053,.169],leather);
      for(const x of [-.11,.11])vein([[x,.039,-.08],[x,.142,-.1],[x,.047,.058],[x,.063,.083]],.012,brass);break;
    }
    case 'downhill-compass':
      lathe([0,0,0],[[0,0],[.29,0],[.34,.055],[.34,.13],[.30,.155],[0,.155]],brass);
      disc([0,.16,0],.286,.018,teal);ring([0,.185,0],.305,.021,gold,[half,0,0]);
      for(let i=0;i<32;i++){
        const a=i*Math.PI/16,major=i%4===0, r=major?.242:.255;
        rod([r*Math.sin(a),.176,r*Math.cos(a)],[(r+(major?.031:.015))*Math.sin(a),.176,(r+(major?.031:.015))*Math.cos(a)],major?.005:.003,cream);
      }
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,r=i%2?.112:.19;
        const ray=new T.Shape();ray.moveTo(-.023,0);ray.lineTo(0,r);ray.lineTo(.023,0);ray.closePath();
        plaque(ray,.002,i%2?0x70a399:0xaac0a5,[0,.18,0],[-half,0,a],.001);
      }
      for(const side of [-1,1]){
        const needle=new T.Shape();needle.moveTo(-.039,0);needle.lineTo(0,.205);needle.lineTo(.039,0);needle.closePath();
        plaque(needle,.009,side>0?red:cream,[0,.198,0],[-half,0,.55+(side<0?Math.PI:0)],.002);
      }
      ball([0,.216,0],[.023,.016,.023],gold);
      ring([0,.09,-.385],.064,.014,gold,[half,0,0]);
      rod([0,.092,-.305],[0,.092,-.337],.026,brass);break;
    case 'starseed-cone': {
      // A single folded bract has a narrow root, convex keel and a pointed tip.
      // Stagger five whorls around the core so the scales overlap like a real cone.
      lathe([0,0,0],[[.017,.012],[.092,.042],[.133,.169],[.104,.336],[.039,.432],[.016,.45]],leather);
      const bractProfile:[number,number,number][]=[
        [.002,.002,0],[.028,.008,.019],[.049,.012,.049],[.061,.014,.084],
        [.053,.013,.105],[.033,.010,.124],[.003,.003,.152]
      ];
      const bract=new T.BufferGeometry(),positions:number[]=[],uvs:number[]=[],indices:number[]=[];
      for(const [row,[w,thickness,h]] of bractProfile.entries()){
        for(let j=0;j<=12;j++){
          const a=j*Math.PI/6, across=Math.cos(a);
          positions.push(w*across,h,.038*(h/.152)**2+thickness*Math.sin(a)-.017*across**2*Math.sin(Math.PI*h/.152));
          uvs.push(j/12,h/.152);
          if(row && j){const n=row*13+j;indices.push(n-14,n-1,n,n-14,n,n-13);}
        }
      }
      bract.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      bract.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      bract.setIndex(indices);bract.computeVertexNormals();
      for(let row=0;row<5;row++){
        const count=[7,9,9,7,5][row]!, reach=[.064,.102,.116,.099,.061][row]!;
        for(let i=0;i<count;i++){
          const angle=(i+.47*row)*Math.PI*2/count, start=parts.length;
          shape(bract.clone(),[0xaa7147,0xb47b4f,0x98613e][(i+row)%3]!,[0,0,0]);
          for(const g of parts.slice(start))g.scale(1.26-row*.055,1.03-row*.047,1)
            .rotateX(.32-row*.028).translate(0,.014+row*.073,reach).rotateY(angle);
        }
      }
      bract.dispose();
      vein([[0,.397,0],[-.012,.469,0],[.023,.50,-.011]],.015,leather);
      star([.073,.325,.139],.053,gold,[-.30,.48,-.16]);break;
    }
    case 'backflow-glass': {
      for(const y of [.015,.605]){
        lathe([0,y,0],[[.001,0],[.171,0],[.199,.012],[.202,.027],[.189,.043],[.165,.052],[.001,.052]],iron);
        ring([0,y+.022,0],.202,.0065,gold,[half,0,0]);
      }
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3,x=.174*Math.cos(a),z=.174*Math.sin(a);
        lathe([x,0,z],[[.026,.057],[.028,.089],[.015,.102],[.009,.164],[.011,.519],[.019,.57],[.027,.579],[.023,.611]],brass);
      }
      glass([[.006,.065],[.109,.067],[.135,.089],[.146,.127],[.139,.178],[.101,.238],[.037,.306],
        [.014,.33],[.019,.350],[.091,.425],[.141,.492],[.146,.538],[.127,.581],[.107,.606],[.001,.607]],0xcbe9e5);
      lathe([0,0,0],[[.002,.072],[.088,.073],[.113,.090],[.123,.111],[.086,.118],[.024,.147],[.002,.154]],blue);
      lathe([0,0,0],[[.002,.338],[.016,.354],[.089,.439],[.129,.50],[.131,.52],[.09,.512],[.021,.489],[.002,.486]],0x499aa5);
      vein([[0,.151,0],[.007,.197,0],[-.005,.243,.003],[.004,.292,-.002],[0,.355,0]],.005,blue);
      ring([0,.333,0],.020,.006,gold,[half,0,0]);break;
    }
    case 'pocket-fresnel': {
      // A stepped optical profile creates concentric prisms with continuous faces.
      lathe([0,.347,.008],[[.001,-.014],[.251,-.014],[.258,0],[.001,0]],0x286874,[half,0,0]);
      for(let i=5;i>0;i--){
        const r=i*.050, h=.008+(5-i)*.006;
        lathe([0,.347,.008],[[r+.002,h],[r,h+.009],[r-.038,h+.033]],i%2?0x74bcb9:0x81c5bf,[half,0,0]);
        lathe([0,.347,.008],[[r-.038,h+.033],[r-.045,h+.032],[r-.048,h+.006]],0x407f86,[half,0,0]);
      }
      ball([0,.347,.070],[.023,.023,.012],0x9cd9cd);
      ring([0,.347,0],.262,.016,brass);ring([0,.347,.014],.258,.006,gold);
      vein([[-.282,.349,0],[-.263,.23,0],[-.162,.11,0],[0,.073,0],[.162,.11,0],[.263,.23,0],[.282,.349,0]],.014,iron);
      for(const x of [-.278,.278])rod([x-.011,.347,0],[x+.011,.347,0],.024,gold);
      lathe([0,0,0],[[.001,.004],[.150,.004],[.161,.019],[.129,.039],[.065,.047],[.031,.076]],brass);
      ring([0,.649,0],.040,.009,brass);break;
    }
    case 'honey-panniers': {
      saddle(.269,-.12,.26,0xb8824d);
      for(const side of [-1,1]){
        // A gathered flour sack with a rolled mouth and a bakery napkin.
        const start=parts.length;
        lathe([0,0,0],[[.002,-.264],[.115,-.25],[.177,-.187],[.182,-.115],[.159,-.062],
          [.174,-.038],[.165,-.019],[.15,-.025],[.142,-.071]],0xdaa763);
        ring([0,-.035,0],.165,.014,cream,[half,0,0]);
        for(let i=0;i<8;i++){
          const a=i*Math.PI/4;
          vein([[.142*Math.cos(a),-.221,.142*Math.sin(a)],[.179*Math.cos(a+.04),-.15,.179*Math.sin(a+.04)],
            [.162*Math.cos(a),-.069,.162*Math.sin(a)]],.004,0xb8824d);
        }
        for(const g of parts.slice(start))g.scale(.62,1,1.24).translate(.288*side,0,.076);
        const x=.288*side;
        const cloth=new T.Shape();cloth.moveTo(-.074,.012);cloth.lineTo(.072,.012);
        cloth.quadraticCurveTo(.030,-.062,-.012,-.118);cloth.closePath();
        const napkin=parts.length;
        plaque(cloth,.007,red,[0,0,0]);
        for(const [h,w] of [[-.017,.052],[-.045,.034],[-.073,.017]] as const)
          rod([-w-.005,h,.009],[w-.005,h,.009],.0037,cream);
        for(const d of [-.036,-.007,.023])rod([d,.01,.009],[d,d===-.007?-.096:-.052,.009],.0035,cream);
        for(const g of parts.slice(napkin))g.rotateY(side*half).translate(x+side*.103,-.032,.082);
        // The bun is a coiled length of dough. Its crest rises toward the centre
        // while its outer end tapers back into the crust.
        ball([x,-.039,.065],[.087,.054,.136],0xd38d4d);
        const dough:Point[]=[];
        for(let j=0;j<=50;j++){
          const t=j/50,a=t*Math.PI*3.85, r=.012+.106*t;
          dough.push([.69*r*Math.cos(a),.048-.044*t,1.04*r*Math.sin(a)]);
        }
        const doughStart=parts.length;
        vein(dough,.030,0xdc9955,55);
        const glaze:Point[]=dough.slice(2,45).map(([dx,dy,dz])=>[dx,dy+.026,dz]);
        vein(glaze,.009,0xffc66e,42);
        for(const g of parts.slice(doughStart))g.scale(1,.85,1).translate(x,0,.065);
        for(const z of [-.075,.225])vein([[x*.75,-.007,z],[x*.91,-.052,z],[x,-.13,z]],.016,leather);
        for(const dz of [-.049,.034,.081]){
          const seed=parts.length;ball([0,0,0],[.008,.004,.014],cream,[0,dz*21,0]);
          parts[seed]!.translate(x+dz*.45,.044-Math.abs(dz)*.19,.066+dz);
        }
      }
      break;
    }
    case 'dispatch-satchel': {
      saddle(.267,-.104,.248,leather);
      for(const side of [-1,1]){
        const start=parts.length;
        // Draw in the side elevation so the gusset and the flap share a stitched contour.
        const bag=new T.Shape();bag.moveTo(-.185,-.025);bag.quadraticCurveTo(-.209,-.06,-.184,-.224);
        bag.quadraticCurveTo(-.177,-.268,-.109,-.275);bag.lineTo(.132,-.259);
        bag.quadraticCurveTo(.199,-.245,.196,-.189);bag.lineTo(.186,-.042);
        bag.quadraticCurveTo(.09,-.014,-.185,-.025);
        plaque(bag,.109,navy,[0,0,0]);
        stitches([[-.174,-.152,.113],[-.161,-.225,.113],[-.12,-.251,.113],
          [.109,-.243,.113],[.166,-.215,.113],[.18,-.167,.113]],18,.0038,0x88aaa5);
        for(const u of [-.17,.167]){
          vein([[u,-.046,.013],[u*1.077,-.131,.036],[u*1.083,-.195,.072],[u,-.219,.099]],.007,0x527183);
        }
        const flap=new T.Shape();flap.moveTo(-.192,-.023);flap.quadraticCurveTo(-.02,.012,.19,-.034);
        flap.lineTo(.177,-.106);flap.quadraticCurveTo(.12,-.137,.025,-.172);
        flap.quadraticCurveTo(0,-.18,-.034,-.17);flap.lineTo(-.177,-.124);flap.closePath();
        plaque(flap,.018,red,[0,0,.106]);
        vein([[-.174,-.116,.129],[-.084,-.144,.13],[.006,-.166,.13],[.097,-.133,.13],[.165,-.107,.13]],.0038,0xd9ab83);
        box([.003,-.177,.136],[.047,.098,.020],leather);
        buckle([.003,-.164,.151],.045,.033);
        const envelope=new T.Shape();envelope.moveTo(-.117,-.025);envelope.lineTo(.126,-.025);
        envelope.lineTo(.121,.064);envelope.lineTo(-.113,.077);envelope.closePath();
        plaque(envelope,.010,0xe4bd86,[-.018,.017,.022],[0,0,.088],.002);
        plaque(envelope,.012,cream,[.008,-.004,.044],[0,0,-.09],.002);
        vein([[-.103,.065,.06],[.008,.017,.06],[.122,.049,.06]],.0038,brass);
        disc([.011,.022,.064],.016,.008,red,[half,0,0]);
        box([.092,.044,.061],[.028,.023,.005],0x57a7a0,[0,0,-.09],.002);
        for(const u of [-.123,-.089,.089,.123])rod([u,-.063,.130],[u+.011,-.045,.130],.0038,0xf1c090);
        for(const g of parts.slice(start))g.rotateY(side*half).translate(.25*side,0,.074);
      }
      break;
    }
    case 'surveyor-roll': {
      for(const x of [-.181,.181]) {
        // Narrow cradles follow the roll and sit directly on the saddle pad.
        box([x,.024,.092],[.052,.059,.31],leather);
      }
      saddle(.241,-.068,.237,navy);
      const y=.153,z=.124;
      lathe([0,y,z],[[0,-.302],[.123,-.302],[.136,-.294],[.139,-.248],[.132,-.181],
        [.14,-.124],[.142,.065],[.134,.181],[.139,.238],[.135,.296],[.123,.302],[0,.302]],teal,[0,0,half]);
      for(const side of [-1,1]){
        const end=side*.303;
        ring([end,y,z],.128,.0055,0x55847d,[0,half,0]);
        spiral(2.24,[end+side*.005,y,z],'x',.117,0x567f78,.0048);
        const x=side*.182;
        lathe([x,y,z],[[.132,-.023],[.14,-.023],[.143,-.019],[.143,.019],[.14,.023],[.132,.023]],leather,[0,0,half]);
        buckle([x,.267,.031],.046,.038);
        for(let i=0;i<4;i++){
          const a=.34+i*.70;
          const mark=parts.length;star([0,0,0],.014,gold);parts[mark]!.scale(1,1,.22).rotateX(a-half).translate(x,y+.143*Math.cos(a),z+.143*Math.sin(a));
        }
      }
      // The woven edge disappears beneath both straps, and reappears between them.
      for(const [from,to] of [[-.291,-.208],[-.152,.152],[.208,.291]] as const){
        const edge=(x:number,r:number):Point=>{
          const a=.68+.12*Math.sin((x+.293)/.0586*.8);
          return [x,y+r*Math.cos(a),z+r*Math.sin(a)];
        };
        const fold:Section[]=[];
        for(let j=0;j<=6;j++)fold.push([...edge(from+(to-from)*j/6,.138),.025,.009]);
        sweep(fold,[0,-.7,.72],0x78aaa5);
        stitches([edge(from,.148),edge((from+to)/2,.148),edge(to,.148)],Math.ceil((to-from)/.027),.0034,cream);
      }
      rod([-.273,.078,-.076],[.267,.078,-.076],.049,0xb8824d);
      for(const x of [-.259,.253])rod([x-.009,.078,-.076],[x+.009,.078,-.076],.054,brass);
      for(const x of [-.182,.182])ring([x,.078,-.076],.05,.010,leather,[0,half,0]);
      rod([.263,.078,-.076],[.315,.078,-.076],.039,cream);
      spiral(1.6,[.317,.078,-.076],'x',.032,0xad885c,.0035);
      break;
    }
    case 'backstage-rosette': {
      for(const side of [-1,1]){
        const tail=new T.Shape();tail.moveTo(-.035,0);tail.lineTo(.035,0);tail.lineTo(.038,-.135);
        tail.lineTo(.006,-.108);tail.lineTo(-.031,-.143);tail.closePath();
        const ribbon=parts.length;
        plaque(tail,.008,red,[0,0,0],[0,0,0],.002);
        stitches([[side*.020,-.040,-.003],[side*.020,-.081,-.003],[side*.020,-.126,-.003]],5,.0044,0xe4ac75);
        for(const g of parts.slice(ribbon))g.rotateZ(side*.29).translate(side*.041,-.13,-.155);
      }
      cockade(-.075,-.172,.145,20,red);
      disc([0,-.075,-.161],.104,.027,brass,[half,0,0]);
      disc([0,-.075,-.183],.101,.015,dark,[half,0,0]);
      for(const r of [.061,.074,.091])ring([0,-.075,-.192],r,.0023,0x8f8586);
      disc([0,-.075,-.195],.042,.012,0xb66a52,[half,0,0]);
      star([0,-.074,-.201],.027,cream,[0,Math.PI,0]);
      for(const r of [.068,.079,.09]){
        const glint:Point[]=[];
        for(let j=0;j<6;j++){const a=.35+j*.12;glint.push([r*Math.cos(a),-.075+r*Math.sin(a),-.195]);}
        vein(glint,.0028,0xdcc2a4,6);
      }
      rod([-.058,-.075,-.138],[.058,-.075,-.138],.005,iron);
      break;
    }
    case 'lamp-charm':
      lamp(.67);for(const g of parts)g.translate(0,-.35,-.16);
      ring([0,.041,-.151],.043,.009,gold);
      box([0,.093,-.135],[.035,.102,.022],leather);
      ball([0,.120,-.15],[.012,.012,.006],gold);break;
    case 'saltwind-goggles': {
      if(part==='aviator'){
        // Close-set eyes and a longer occipital strap than the goat's.
        for(const s of [-1,1]){
          const start=parts.length;
          lens(0,0,0,.088);
          for(const g of parts.slice(start))g.rotateY(-s*.24).translate(s*.107,0,-.012);
          rod([s*.032,.005,-.035],[0,.023,-.044],.011,brass);
          sweep([[s*.185,0,-.006,.025,.009],[s*.222,.002,.037,.03,.01],
            [s*.245,.015,.122,.031,.01],[s*.204,.022,.202,.03,.01],
            [s*.116,.027,.244,.03,.01],[0,.03,.262,.03,.01]],[0,1,0],leather);
          box([s*.242,.006,.094],[.019,.079,.038],gold);
          box([s*.251,.006,.094],[.01,.047,.024],leather);
          stitches([[s*.249,.036,.131],[s*.21,.046,.2],[s*.119,.05,.247]],9,.003,cream);
        }
        // Preserve circular lenses in a socket with a deep wraparound band.
        for(const g of parts.slice(0)) {
          const p=g.getAttribute('position');
          for(let i=0;i<p.count;i++)if(p.getZ(i)<0)p.setZ(i,p.getZ(i)*.56);
          g.computeVertexNormals();
        }
        break;
      }
      // The two lenses turn towards the sides of the goat's tapered brow.
      for(const side of [-1,1]){
        const start=parts.length;
        lens(0,0,0,.106);
        for(const g of parts.slice(start))g.rotateY(-side*.53).translate(side*.131,0,-.012);
      }
      sweep([[-.059,.007,-.04,.015,.010],[-.038,.023,-.050,.017,.013],[0,.033,-.057,.018,.013],
        [.038,.023,-.050,.017,.013],[.059,.007,-.04,.015,.010]],[0,1,0],brass);
      const strap:Section[]=[[-.215,0,.018,.026,.009],[-.242,.005,.095,.031,.013],
        [-.218,.015,.169,.031,.013],[-.153,.028,.225,.031,.013],[-.076,.034,.25,.031,.013],
        [0,.036,.257,.031,.013],[.076,.034,.25,.031,.013],[.153,.028,.225,.031,.013],
        [.218,.015,.169,.031,.013],[.242,.005,.095,.031,.013],[.215,0,.018,.026,.009]];
      sweep(strap,[0,1,0],leather);
      for(const side of [-1,1]){
        box([side*.243,.006,.085],[.023,.074,.064],brass,[0,side*.06,0]);
        box([side*.255,.006,.086],[.009,.043,.039],leather);
        rod([side*.236,.017,.034],[side*.255,.017,.034],.014,iron);
        stitches([[side*.24,.027,.117],[side*.222,.04,.169],[side*.16,.05,.225]],7,.0036,cream);
      }
      break;
    }
    case 'harbour-cap': {
      const knit=(x:number,y:number,z:number):Point=>{
        const t=y/.237,a=Math.atan2(z,x);
        const gather=1+.040*Math.cos(8*a+.6*t)*Math.sin(Math.PI*t);
        return [x*gather-.066*t*t,y-.025*t*t+.010*Math.sin(2*a)*t*(1-t),z*gather+.052*t*t];
      };
      mould([[.001,0],[.182,.005],[.201,.046],[.198,.088],[.178,.129],[.157,.162],
        [.127,.194],[.094,.214],[.047,.230],[.002,.237]],knit,navy);
      lathe([0,0,0],[[.18,0],[.207,.01],[.207,.064],[.188,.078]],teal);
      for(let i=0;i<42;i++){
        const a=i*Math.PI/21;
        vein([[.206*Math.sin(a),.015,.206*Math.cos(a)],[.208*Math.sin(a+.012),.038,.208*Math.cos(a+.012)],
          [.204*Math.sin(a+.023),.062,.204*Math.cos(a+.023)]],.0037,0x539090,4);
      }
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        const cable:Point[]=[];
        for(const [r,h] of [[.199,.076],[.191,.103],[.175,.135],[.151,.167],[.12,.197],[.074,.222],[.020,.235]] as const){
          const angle=a+.13*Math.sin(h*19);
          cable.push(knit(r*Math.sin(angle),h,r*Math.cos(angle)));
        }
        vein(cable,i%2?.0045:.0065,0x426076);
      }
      box([0,.044,-.204],[.096,.068,.016],0xb8824d);
      ring([0,.061,-.218],.010,.0037,cream);
      vein([[0,.051,-.218],[0,.026,-.218]],.004,cream);
      vein([[-.029,.042,-.218],[-.018,.028,-.218],[0,.023,-.218],[.018,.028,-.218],[.029,.042,-.218]],.0045,cream);
      for(const x of [-.039,.039])stitches([[x,.021,-.214],[x,.067,-.214]],4,.0028,cream);
      break;
    }
  }
  if(part==='pinned' && !DRAPED.has(id)){
    // The backplate and pin bridge the thickness of the straps and
    // jacket. The smaller return loop carries the lamp's leather tab.
    if(id==='lamp-charm'){
      sweep([[0,.087,-.137,.018,.012],[0,.135,-.132,.018,.012],
        [0,.152,-.08,.019,.011],[0,.139,-.009,.018,.012],[0,.072,.008,.017,.011]],
        [1,0,0],leather);
      rod([0,.092,-.131],[0,.092,.036],.014,brass);
    }else{
      const y=id==='pants-medal'?-.084:-.075;
      disc([0,y,-.133],.075,.034,leather,[half,0,0]);
      rod([0,y,-.125],[0,y,.041],.034,brass,.022);
      disc([0,y,-.085],.052,.036,navy,[half,0,0]);
    }
  }
  const opaqueVertices=parts.reduce((n,g)=>n+g.getAttribute('position').count,0);
  parts.push(...glassParts);
  const result=mergeGeometries(parts)!;
  if(glassParts.length){
    result.addGroup(0,opaqueVertices,0);
    result.addGroup(opaqueVertices,result.getAttribute('position').count-opaqueVertices,1);
  }
  for(const part of parts) part.dispose();
  result.computeBoundingBox();result.computeBoundingSphere();
  return result;
}
