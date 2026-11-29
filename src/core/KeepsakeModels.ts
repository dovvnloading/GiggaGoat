import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ItemId } from './Keepsakes';

type Point = [number,number,number];
const gold=0xe9b85e, brass=0xa16b37, iron=0x374553, dark=0x332e38, leather=0x75452e,
  cream=0xf4dfab, red=0xaf4649, teal=0x367e82, navy=0x304d62, blue=0x81c2cb, amber=0xf9b245;
const half=Math.PI/2;

/** All dimensions are local metres. Bake pigment and transforms once for a single draw per object. */
export function makeKeepsakeGeometry(id: ItemId): T.BufferGeometry {
  const parts:T.BufferGeometry[]=[];
  const shape=(geometry:T.BufferGeometry, color:number, p:Point, rotation:Point=[0,0,0], size:Point=[1,1,1])=>{
    geometry.scale(...size);
    geometry.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation)));
    geometry.translate(...p);
    const g=geometry.index ? geometry.toNonIndexed() : geometry;
    if(g!==geometry) geometry.dispose();
    // The four atlas swatches are linen, saddlery, brushed metal and enamel.
    const cloth=[cream,navy,teal,red,0xdaa763].includes(color);
    const hide=[leather,0x965f3c,0xb8824d,0xd88c43].includes(color);
    const metal=[gold,brass,iron].includes(color);
    const uv=g.getAttribute('uv');
    for(let i=0;i<uv.count;i++){
      const u=T.MathUtils.clamp(uv.getX(i),0,1), v=T.MathUtils.clamp(uv.getY(i),0,1);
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
    shape(new T.TorusGeometry(radius,tube,7,28),c,p,r,size);
  const lathe=(p:Point,profile:[number,number][],c:number,r:Point=[0,0,0])=>
    shape(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),32),c,p,r);
  const rod=(a:Point,b:Point,r:number,c:number,r2=r)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const delta=end.clone().sub(start);
    const g=new T.CylinderGeometry(r2,r,delta.length(),12);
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
  const lens=(x:number,y:number,z:number,r:number)=>{
    disc([x,y,z],r,.035,iron,[half,0,0]);
    ball([x,y,z-.018],[r*.91,r*.87,.044],0x327477);
    ring([x,y,z-.031],r,.019,gold);
    rod([x-r*.45,y+r*.06,z-.059],[x+r*.08,y+r*.51,z-.059],.009,0xbde5d8);
  };
  const buckle=(p:Point,w:number,h:number)=>{
    const [x,y,z]=p;
    for(const side of [-1,1]){
      rod([x+side*w/2,y-h/2,z],[x+side*w/2,y+h/2,z],.009,gold);
      rod([x-w/2,y+side*h/2,z],[x+w/2,y+side*h/2,z],.009,gold);
    }
  };
  const lamp=(size:number)=>{
    const start=parts.length;
    lathe([0,0,0],[[.01,0],[.19,0],[.21,.045],[.18,.09],[.14,.13]],iron);
    lathe([0,0,0],[[.12,.10],[.16,.17],[.16,.34],[.12,.40],[.01,.40]],amber);
    for(const side of [-1,1]){
      rod([side*.16,.07,0],[side*.17,.39,0],.018,brass);
      rod([0,.08,side*.13],[0,.38,side*.14],.011,brass);
    }
    for(const side of [-1,1])rod([side*.125,.11,-.092],[-side*.125,.36,-.092],.013,gold);
    lathe([0,0,0],[[.01,.38],[.20,.38],[.20,.412],[.135,.44],[.09,.493],[.02,.493]],iron);
    ring([0,.52,0],.08,.014,gold);
    for(const g of parts.slice(start))g.scale(size,size,size);
  };
  switch(id){
    case 'tomorrow-bell':
      ball([0,.10,0],[.094,.10,.094],iron);
      lathe([0,0,0],[[.30,.045],[.37,.06],[.37,.11],[.30,.14],[.27,.21],[.20,.45],[.14,.50],[.045,.52]],brass);
      ring([0,.108,0],.333,.022,gold,[half,0,0]);
      ring([0,.565,0],.092,.027,iron);
      rod([-.16,.47,0],[.13,.61,0],.028,red);
      star([0,.235,.258],.066,gold);break;
    case 'bottled-midway':
      // An openwork souvenir bottle lets the six painted wheel cars read at goat height.
      lathe([0,0,0],[[0,0],[.25,.01],[.275,.045],[.25,.11],[.215,.12]],teal);
      for(const a of [0,2.1,4.2]){
        const dx=Math.cos(a),dz=Math.sin(a);
        rod([.24*dx,.08,.24*dz],[.22*dx,.58,.22*dz],.015,blue);
        rod([.22*dx,.58,.22*dz],[.095*dx,.68,.095*dz],.014,blue);
      }
      ring([0,.58,0],.22,.014,blue,[half,0,0]);
      lathe([0,0,0],[[.10,.66],[.105,.70],[.12,.70],[.12,.74],[.09,.75]],teal);
      disc([0,.77,0],.09,.07,leather);
      ring([0,.34,0],.175,.017,gold);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3,x=.178*Math.cos(a),y=.34+.178*Math.sin(a);
        rod([0,.34,0],[x,y,0],.010,cream);ball([x,y-.021,0],[.039,.035,.048],i%2?red:teal);
      }
      rod([-.113,.10,-.035],[0,.34,-.035],.02,iron);rod([.113,.10,-.035],[0,.34,-.035],.02,iron);break;
    case 'crooked-bob':
      lathe([0,0,0],[[.005,.09],[.18,.27],[.24,.41],[.22,.46],[.08,.52],[.035,.55]],brass,[0,0,-.24]);
      ring([.105,.423,0],.22,.017,gold,[half,0,-.24]);
      ring([.13,.58,0],.057,.016,iron);rod([.13,.62,0],[.13,.77,0],.011,cream);
      rod([-.25,.79,0],[.20,.79,0],.036,leather);rod([-.25,.05,0],[-.25,.79,0],.029,iron);
      disc([-.1,.047,0],.265,.085,iron);break;
    case 'moon-side': {
      const before=parts.length;
      disc([0,0,0],.36,.039,dark,[half,0,0]);
      for(const r of [.19,.24,.29,.335])ring([0,0,.019],r,.005,0x69656a);
      disc([0,0,.024],.12,.012,red,[half,0,0]);
      disc([0,0,.035],.028,.015,gold,[half,0,0]);
      const moon=new T.Shape();
      moon.absarc(0,0,.107,.80,Math.PI*2-.80,false);
      moon.quadraticCurveTo(-.095,0,.107*Math.cos(.80),.107*Math.sin(.80));
      shape(new T.ExtrudeGeometry(moon,{depth:.008,bevelEnabled:false}),cream,[-.14,.13,.027]);
      for(const g of parts.slice(before))g.rotateX(-.19).translate(0,.36,0);
      box([0,.035,.05],[.45,.07,.23],brass);break;
    }
    case 'downhill-compass':
      lathe([0,0,0],[[0,0],[.29,0],[.34,.055],[.34,.13],[.30,.155],[0,.155]],brass);
      disc([0,.16,0],.286,.018,teal);ring([0,.185,0],.305,.021,gold,[half,0,0]);
      for(let i=0;i<12;i++){const a=i*Math.PI/6;box([.24*Math.sin(a),.18,.24*Math.cos(a)],[.016,.012,i%3?.036:.065],cream,[0,a,0]);}
      for(const side of [-1,1])shape(new T.ConeGeometry(.047,.19,4),side>0?red:cream,[.035*side,.209,.08*side],[side*half,.37,0]);
      ball([0,.23,0],[.037,.034,.037],gold);ring([0,.09,-.385],.07,.018,gold,[half,0,0]);break;
    case 'starseed-cone':
      ball([0,.27,0],[.16,.25,.16],leather);
      for(let row=0;row<3;row++)for(let i=0;i<7;i++){
        const a=(i+row*.52)*2*Math.PI/7,r=.135-row*.009;
        ball([r*Math.sin(a),.14+.11*row,r*Math.cos(a)],[.079,.128,.071],row%2?0xb8824d:0x965f3c,[.34*Math.cos(a),a,-.34*Math.sin(a)]);
      }
      rod([0,.42,0],[.058,.57,0],.028,teal);
      star([.025,.52,.065],.14,gold);star([.024,.52,.045],.14,gold,[0,Math.PI,0]);break;
    case 'backflow-glass':
      for(const y of [.045,.68]){disc([0,y,0],.234,.075,iron);ring([0,y+.027,0],.216,.013,gold,[half,0,0]);}
      for(let i=0;i<3;i++){const a=i*2*Math.PI/3;rod([.195*Math.cos(a),.06,.195*Math.sin(a)],[.195*Math.cos(a),.66,.195*Math.sin(a)],.016,brass);}
      lathe([0,0,0],[[.12,.09],[.165,.14],[.145,.21],[.030,.33],[.026,.39],[.158,.51],[.17,.57],[.14,.635],[.001,.635]],blue);
      lathe([0,0,0],[[.002,.36],[.146,.51],[.152,.55],[.002,.55]],teal);
      ring([0,.355,0],.041,.014,gold,[half,0,0]);break;
    case 'pocket-fresnel':
      disc([0,.047,0],.24,.08,iron);rod([0,.06,0],[0,.165,0],.046,brass);
      ball([0,.41,0],[.276,.276,.056],teal);
      for(let i=0;i<5;i++)ring([0,.41,.041+i*.008],.245-i*.046,.018,i%2?blue:0x9edcd6);
      ring([0,.41,0],.28,.027,gold);ball([0,.41,.092],[.06,.06,.026],cream);
      ring([0,.736,0],.05,.018,brass);break;
    case 'honey-panniers':
    case 'dispatch-satchel':
    case 'surveyor-roll': {
      const mail=id==='dispatch-satchel', roll=id==='surveyor-roll';
      box([0,.028,.07],[.49,.086,.51],roll?teal:leather,[0,0,0],.046);
      for(const side of [-1,1]){
        const x=.284*side;
        box([x,-.085,.08],[.059,.26,.41],leather,[0,0,side*.10]);
        if(roll)continue;
        const base=mail?navy:0xdaa763;
        box([x+side*.049,-.126,.085],[.145,.29,.405],base,[0,0,side*.06],.047);
        box([x+side*.119,-.055,.085],[.049,.165,.418],mail?red:cream,[0,0,side*.06]);
        for(const z of [-.044,.209]){
          box([x+side*.14,-.133,z],[.021,.139,.034],leather);
          ball([x+side*.153,-.108,z],[.016,.015,.017],gold);
        }
        if(mail){
          box([x,.06,.09],[.029,.15,.23],cream,[.13,0,0]);
          box([x+side*.147,-.039,.09],[.014,.042,.12],cream);
        } else {
          ball([x,.041,.08],[.075,.095,.159],0xd88c43);
          for(const z of [.008,.092,.166])box([x,.127,z],[.077,.012,.019],cream,[0,.25,0],.005);
        }
      }
      if(roll){
        rod([-.335,.143,.17],[.335,.143,.17],.151,teal);
        for(const side of [-1,1]){
          const x=side*.207;
          ring([x,.143,.17],.15,.024,leather,[0,half,0]);
          box([x,.281,.12],[.068,.019,.08],brass);
          for(let i=0;i<4;i++)star([side*.34,.142+.077*Math.cos(i*half),.17+.077*Math.sin(i*half)],.025,gold,[0,side*half,0]);
        }
        rod([-.29,.086,-.085],[.28,.086,-.085],.057,cream);
        for(const x of [-.29,.28])ring([x,.086,-.085],.054,.012,brass,[0,half,0]);
      }
      break;
    }
    case 'backstage-rosette':
      for(const side of [-1,1])box([side*.06,-.168,-.14],[.071,.166,.018],red,[0,0,side*-.24]);
      disc([0,-.075,-.158],.132,.036,red,[half,0,0]);
      disc([0,-.075,-.18],.096,.025,dark,[half,0,0]);
      ring([0,-.075,-.195],.105,.012,gold);star([0,-.071,-.203],.052,cream,[0,Math.PI,0]);
      break;
    case 'lamp-charm':
      lamp(.67);for(const g of parts)g.translate(0,-.35,-.16);
      ring([0,.041,-.151],.043,.009,gold);
      box([0,.093,-.135],[.035,.102,.022],leather);
      ball([0,.120,-.15],[.012,.012,.006],gold);break;
    case 'saltwind-goggles':
      // The two lenses turn towards the sides of the goat's tapered brow.
      for(const side of [-1,1]){
        const start=parts.length;
        lens(0,0,0,.106);
        for(const g of parts.slice(start))g.rotateY(-side*.53).translate(side*.131,0,-.012);
      }
      rod([-.055,.018,-.033],[.055,.018,-.033],.021,leather);
      shape(new T.TubeGeometry(new T.CatmullRomCurve3([
        [-.22,0,.022],[-.242,.006,.10],[-.20,.019,.20],[0,.036,.255],
        [.20,.019,.20],[.242,.006,.10],[.22,0,.022],
      ].map(p=>new T.Vector3(...p))),24,.021,8,false),leather,[0,0,0]);
      for(const side of [-1,1])box([side*.226,.004,.046],[.019,.057,.04],brass);break;
    case 'harbour-cap':
      lathe([0,0,0],[[.001,0],[.182,.005],[.20,.046],[.19,.10],[.16,.155],[.085,.189],[.001,.198]],navy);
      lathe([0,0,0],[[.18,0],[.207,.01],[.207,.064],[.188,.078]],teal);
      for(let i=0;i<22;i++){
        const a=i*Math.PI/11;rod([.205*Math.sin(a),.014,.205*Math.cos(a)],[.20*Math.sin(a),.059,.20*Math.cos(a)],.0045,blue);
      }
      box([0,.046,-.206],[.087,.054,.012],cream);buckle([0,.046,-.214],.069,.042);break;
  }
  const result=mergeGeometries(parts)!;
  for(const part of parts) part.dispose();
  result.computeBoundingBox();result.computeBoundingSphere();
  return result;
}
