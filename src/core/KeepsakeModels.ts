import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ItemId } from './Keepsakes';

type Point = [number,number,number];
const gold=0xe9b85e, brass=0xa16b37, iron=0x374553, dark=0x332e38, leather=0x75452e,
  cream=0xf4dfab, red=0xaf4649, teal=0x367e82, navy=0x304d62, blue=0x81c2cb, amber=0xf9b245;
const half=Math.PI/2;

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
export function makeKeepsakeGeometry(id: ItemId, part?: 'helmet' | 'rotor' | 'coat' | 'hood'): T.BufferGeometry {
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
  const vein=(points:Point[], radius:number, color:number, steps=Math.max(8,points.length*2))=>{
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    shape(new T.TubeGeometry(curve,steps,radius,6,false),color,[0,0,0]);
  };
  const plaque=(outline:T.Shape,depth:number,color:number,p:Point,rot:Point=[0,0,0],bevel=.004)=>{
    shape(new T.ExtrudeGeometry(outline,{depth,curveSegments:5,bevelEnabled:true,bevelSize:bevel,
      bevelThickness:bevel,bevelSegments:2}),color,p,rot);
  };
  // A contoured saddle panel. The cross-section wraps the ribcage and the
  // hem follows the same curve, so there is no flat shelf above the wool.
  const saddle=(halfWidth:number,front:number,rear:number,color:number)=>{
    const section=new T.Shape();
    section.moveTo(-halfWidth,-.094);
    section.bezierCurveTo(-halfWidth*.77,.081,halfWidth*.77,.081,halfWidth,-.094);
    section.lineTo(halfWidth,-.12);
    section.bezierCurveTo(halfWidth*.77,.048,-halfWidth*.77,.048,-halfWidth,-.12);
    section.closePath();plaque(section,rear-front,color,[0,0,front]);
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
    ball([x,y,z-.026],[r*.92,r*.87,.034],0x39868c);
    ring([x,y,z-.036],r*.95,.009,brass,[0,0,0],[1,.95,1]);
    ring([x,y,z-.041],r*.87,.0035,gold,[0,0,0],[1,.95,1]);
    vein([[x-r*.58,y+r*.24,z-.05],[x-r*.43,y+r*.46,z-.051],[x-r*.15,y+r*.58,z-.052]],.0045,0xb0e1da);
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
    lathe([0,0,0],[[.001,0],[.145,0],[.18,.021],[.185,.05],[.16,.082],[.112,.098],[.105,.122]],iron);
    ring([0,.051,0],.184,.006,brass,[half,0,0]);
    lathe([0,0,0],[[.091,.097],[.126,.129],[.145,.19],[.137,.255],[.10,.36],[.093,.389]],amber);
    for(const side of [-1,1]){
      vein([[side*.108,.079,0],[side*.16,.145,0],[side*.163,.291,0],[side*.141,.371,0],[side*.112,.396,0]],.013,brass);
      for(const face of [-1,1])vein([[side*.103,.104,face*.054],[side*.075,.166,face*.124],
        [0,.225,face*.146],[-side*.07,.289,face*.111],[-side*.096,.361,face*.051]],.0065,iron);
    }
    lathe([0,0,0],[[.035,.365],[.139,.365],[.161,.376],[.16,.39],[.121,.408],[.094,.428],
      [.083,.455],[.058,.458],[.057,.473],[.002,.474]],iron);
    ring([0,.412,0],.111,.0065,gold,[half,0,0]);
    vein([[-.10,.406,0],[-.114,.477,0],[-.074,.542,0],[0,.561,0],[.074,.542,0],[.114,.477,0],[.10,.406,0]],.010,brass);
    for(const g of parts.slice(start))g.scale(size,size,size);
  };
  // Fold or pull a closed turned surface while keeping its atlas unwrap intact.
  const mould=(profile:[number,number][], deform:(x:number,y:number,z:number)=>Point,
    color:number, position:Point=[0,0,0], rotation:Point=[0,0,0])=>{
    const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),40);
    const vertices=g.getAttribute('position');
    for(let i=0;i<vertices.count;i++) vertices.setXYZ(i,...deform(vertices.getX(i),vertices.getY(i),vertices.getZ(i)));
    g.computeVertexNormals();
    shape(g,color,position,rotation);
  };
  const packHarness=(front:number,rear:number)=>{
    // The hero's fleece stays broad across the withers. Keep the panel flat
    // there, then turn its edge down outside the coat rather than through it.
    const pad=new T.Shape();
    pad.moveTo(-.309,-.094);
    pad.bezierCurveTo(-.308,.040,-.172,.061,0,.061);
    pad.bezierCurveTo(.172,.061,.308,.040,.309,-.094);
    pad.lineTo(.287,-.104);
    pad.bezierCurveTo(.285,.006,.165,.029,0,.029);
    pad.bezierCurveTo(-.165,.029,-.285,.006,-.287,-.104);
    pad.closePath();
    plaque(pad,rear-front,0x965f3c,[0,0,front]);
    for(const z of [front+.047,rear-.047]){
      vein([[-.307,-.092,z],[-.285,-.012,z],[-.172,.048,z],[0,.066,z],
        [.172,.048,z],[.285,-.012,z],[.307,-.092,z]],.015,leather);
      for(const side of [-1,1]){
        box([side*.301,-.039,z],[.032,.066,.068],brass,[0,0,side*.35]);
        box([side*.314,-.038,z],[.014,.035,.039],leather,[0,0,side*.35]);
      }
    }
  };
  switch(id){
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
      disc([0,.295,.195],.086,.038,brass,[half,0,0]);
      disc([0,.295,.222],.067,.017,cream,[half,0,0]);
      rod([-.018,.274,.238],[.037,.333,.238],.008,red);
      break;
    }
    case 'burp-helmet':
      mould([[.002,0],[.21,.005],[.235,.033],[.223,.084],[.196,.149],[.142,.207],[.081,.229],[.002,.238]],
        (x,y,z)=>[x,y,z*1.07],0xef8339);
      // The peak projects over the eyes. The can holsters sit forward of the horn roots.
      ball([0,.038,-.193],[.207,.025,.135],0xfab34e,[-.115,0,0]);
      vein([[0,.059,-.224],[0,.158,-.161],[0,.239,-.023],[0,.201,.117],[0,.095,.206]],.016,cream);
      for(const side of [-1,1]){
        const x=side*.228,z=-.108;
        box([side*.19,.105,z],[.069,.135,.098],leather);
        lathe([x,.041,z],[[.002,0],[.053,0],[.065,.022],[.065,.174],[.053,.192],[.002,.192]],side<0?0x3faaa5:0xd94764);
        for(const y of [.049,.223])ring([x,y,z],.055,.007,cream,[half,0,0]);
        ring([x,.138,z],.066,.012,navy,[half,0,0]);
        star([x,.176,z-.066],.029,cream,[0,Math.PI,0]);
        vein([[x,.232,z],[x+side*.018,.303,z],[side*.168,.328,-.159],[side*.127,.244,-.214],
          [side*.116,.079,-.28]],.011,cream);
        for(const h of [.246,.268,.291])disc([x+side*(h-.232)*.22,h,z],.013,.008,red);
      }
      break;
    case 'plunger-crown':
      lathe([0,0,0],[[.002,.02],[.152,.017],[.222,.002],[.249,.013],[.254,.034],[.243,.048],
        [.193,.063],[.176,.102],[.142,.138],[.088,.162],[.074,.199],[.044,.208]],0xb6374b);
      ring([0,.038,0],.243,.009,0xe76d6c,[half,0,0]);
      ring([0,.159,0],.089,.013,0x872d46,[half,0,0]);
      lathe([0,.185,0],[[.034,0],[.051,.014],[.043,.072],[.028,.108],[.029,.26],[.046,.32],
        [.055,.344],[.045,.371],[.002,.382]],0xc58749);
      for(const h of [.215,.473,.5])ring([0,h,0],h<.3?.046:.042,.008,brass,[half,0,0]);
      for(let k=0;k<5;k++){
        const a=k*2*Math.PI/5;
        ball([.201*Math.sin(a),.072,.201*Math.cos(a)],[.017,.015,.017],gold);
      }
      break;
    case 'egg-beret': {
      // One wavy perimeter, shared by the browned underside and soft cooked white.
      const edge=(x:number,y:number,z:number):Point=>{
        const a=Math.atan2(z,x), r=Math.hypot(x,z)/.28;
        const ripple=1+r*(.10*Math.sin(3*a+.3)+.055*Math.cos(5*a));
        return [x*ripple-.043*r,y+.022*Math.sin(2*a)*r*r-.028*r*r,z*ripple*.9];
      };
      lathe([0,0,0],[[.002,-.009],[.149,-.009],[.164,.006],[.167,.035],[.148,.05],[.002,.052]],0xb97337);
      mould([[.001,.059],[.19,.057],[.266,.065],[.28,.077],[.268,.083]],edge,0xe6a44e);
      mould([[.268,.083],[.258,.099],[.178,.114],[.002,.117]],edge,0xffedc6);
      ball([-.049,.113,-.021],[.124,.088,.121],0xffad19,[0,0,.085]);
      ball([-.098,.176,-.067],[.028,.008,.014],0xffda72,[0,0,.38]);
      for(const [x,z] of [[.14,-.052],[.09,.12],[-.165,.083],[-.18,-.062]] as const)
        rod([x,.107,z],[x+.022,.108,z+.014],.006,0x657c3a);
      break;
    }
    case 'pants-medal': {
      // A pleated prize ribbon, split swallowtails and a freestanding enamel pair of briefs.
      for(const side of [-1,1]){
        const tail=new T.Shape();tail.moveTo(-.041,0);tail.lineTo(.041,0);tail.lineTo(.042,-.156);
        tail.lineTo(0,-.123);tail.lineTo(-.041,-.166);tail.closePath();
        plaque(tail,.013,side<0?teal:navy,[side*.047,-.119,-.162],[0,0,side*.25]);
      }
      const rosette=new T.Shape();
      for(let k=0;k<32;k++){
        const a=k*Math.PI/16,r=k%2?.128:.15;
        if(k)rosette.lineTo(r*Math.cos(a),r*Math.sin(a));else rosette.moveTo(r,0);
      }
      rosette.closePath();plaque(rosette,.026,teal,[0,-.084,-.15],[0,Math.PI,0]);
      ring([0,-.084,-.184],.109,.013,gold);
      const briefs=new T.Shape();briefs.moveTo(-.143,.073);briefs.quadraticCurveTo(0,.058,.143,.073);
      briefs.lineTo(.132,.007);briefs.quadraticCurveTo(.063,.004,.044,-.092);
      briefs.quadraticCurveTo(0,-.104,-.044,-.092);briefs.quadraticCurveTo(-.06,.002,-.132,.007);briefs.closePath();
      plaque(briefs,.024,cream,[0,-.082,-.201],[0,Math.PI,0],.006);
      vein([[-.143,-.016,-.236],[0,-.027,-.236],[.143,-.016,-.236]],.014,red);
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
      star([-.04,.245,-.018],.078,cream,[-half,0,-.23]);
      // A single cinch follows the inflated shoulder all the way across the bag.
      vein([[-.306,-.053,-.085],[-.298,.083,-.085],[-.296,.153,-.085],[-.234,.201,-.085],
        [-.133,.237,-.085],[0,.248,-.085],[.133,.237,-.085],[.234,.201,-.085],
        [.296,.153,-.085],[.298,.083,-.085],[.306,-.053,-.085]],.014,leather);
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
          (x,y,z)=>[x*(1+.06*Math.cos(5*Math.atan2(x,z))),y*tall,z+.039*Math.sin(y*11)-.063*y],
          tint,point,[0,a,0]);
        for(let j=0;j<4;j++){
          const h=.08+j*.044, sideways=(j%2?1:-1)*.034;
          const radius=.165+.049+.039*Math.sin(h*11)-.063*h;
          ball([radius*Math.sin(a)+sideways*Math.cos(a),.063+h*tall,radius*Math.cos(a)-sideways*Math.sin(a)],
            [.012,.016,.012],0xa2be56);
        }
        ball([.221*Math.sin(a),.055,.221*Math.cos(a)],[.014,.016,.014],cream);
      }
      break;
    }
    case 'laundry-monster': {
      packHarness(-.17,.31);
      const basket=(x:number,y:number,z:number):Point=>[x*1.17,y,z+.057];
      mould([[.002,.035],[.152,.035],[.179,.078],[.213,.338],[.217,.367],
        [.192,.369],[.181,.329],[.15,.079],[.002,.064]],basket,0x926998);
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6;
        vein([[.177*1.17*Math.cos(a),.08,.057+.177*Math.sin(a)],
          [.198*1.17*Math.cos(a+.045),.223,.057+.198*Math.sin(a+.045)],
          [.214*1.17*Math.cos(a),.35,.057+.214*Math.sin(a)]],.009,0xc295a5);
      }
      for(const h of [.12,.195,.27])ring([0,h,.057],.18+(h-.08)*.129,.009,0xb083a4,[half,0,0],[1.17,1,1]);
      // The hinged lid lifts towards the tail to form a gaping mouth around the stray sock.
      ball([0,.411,.045],[.259,.042,.223],0x8ac2b0,[-.227,0,0]);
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
    case 'ufo-claw': {
      const hull=0x42748b,rim=0xffbe54,light=0x92ffe5,shadow=0x293e61;
      lathe([0,0,0],[[.69,.20],[.69,-.33],[.53,-.64],[.001,-.70],[.001,-.79],[.44,-.78],[.69,-.66],[.80,-.41],[1.03,-.25],[1.22,-.12],[1.23,-.012],[1.12,.046],[.88,.17],[.76,.224],[.69,.20]],hull);
      ring([0,-.048,0],1.225,.026,rim,[half,0,0]);
      ring([0,.185,0],.73,.045,shadow,[half,0,0]);
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5,x=Math.sin(a),z=Math.cos(a);
        ball([x*.987,.112,z*.987],[.097,.033,.065],i%2?light:0xff8bb4,[0,a,0]);
      }
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3,x=.72*Math.sin(a),z=.72*Math.cos(a);
        lathe([x,-.265,z],[[.075,-.025],[.15,0],[.145,.12],[.104,.15]],shadow);
        disc([x,-.29,z],.092,.024,light);
      }
      // The exhibit includes the winch; during flight its articulated counterpart follows the load.
      if(part!=='coat'){
        const winch=parts.length;
        rod([0,-.20,0],[0,-.62,0],.028,iron);
        ball([0,-.64,0],[.128,.105,.128],rim);
        for(let i=0;i<3;i++){
          const a=i*2*Math.PI/3,point=(r:number,y:number):Point=>[Math.sin(a)*r,y,Math.cos(a)*r];
          vein([point(.07,-.63),point(.23,-.76),point(.25,-.91),point(.11,-1.03)],.031,hull);
        }
        for(const g of parts.slice(winch))g.translate(0,-.56,0);
      }break;
    }
    case 'ghost-sheet': {
      const cloth=0xf4edcf;
      if(part!=='hood'){
      const geometry=new T.SphereGeometry(1,32,20);
      const pos=geometry.getAttribute('position');
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),a=Math.atan2(z,x);
        const skirt=Math.max(0,-y),r=(1+.055*Math.cos(8*a)*skirt);
        pos.setXYZ(i,x*.335*r,y*.235-.115*skirt+.046*Math.cos(8*a)*skirt,z*.51+.04);
      }
      geometry.computeVertexNormals();shape(geometry,cloth,[0,-.08,.025],[1.14,1.45,1.12]);
      ring([0,.108,.18],.057,.012,0xd3b171,[half,0,0]);
      }
      if(part!=='coat'){
        const start=parts.length;
        ball([0,.062,-.07],[.255,.214,.279],cloth);
        for(const s of [-1,1]){
          ball([s*.127,.107,-.302],[.048,.063,.021],0x322e55,[0,-s*.36,0]);
          ball([s*.13,.13,-.317],[.013,.017,.008],0xb7f9f4);
          ball([s*.201,.033,-.233],[.041,.018,.015],0xf3b4ac,[0,-s*.66,0]);
          ball([s*.201,-.086,-.049],[.073,.126,.13],cloth,[.18,0,s*.13]);
        }
        if(!part)for(const g of parts.slice(start))g.translate(0,.16,-.41);
      }
      break;
    }
    case 'wreck-a-rex': {
      const green=0x5f9d53,pale=0xffdb82,spine=0xee824d;
      if(part!=='hood'){
        ball([0,-.076,.07],[.345,.226,.44],green);
        ball([0,-.174,.05],[.30,.144,.37],pale);
        vein([[0,-.02,.31],[.01,-.045,.54],[.055,.024,.74],[.117,.097,.87]],.074,green);
        for(let i=0;i<5;i++){
          const z=-.19+i*.178;
          shape(new T.ConeGeometry(.071-i*.006,.165-i*.013,5),spine,[0,.173-i*.021,z],[-.24,0,0]);
        }
        for(const s of [-1,1]){
          ball([s*.31,-.086,-.12],[.11,.075,.074],green);
          for(let i=0;i<2;i++)ball([s*(.35+i*.037),-.10,-.183],[.023,.021,.037],pale);
        }
      }
      if(part!=='coat'){
        const start=parts.length;
        ball([0,.07,-.05],[.236,.167,.265],green);
        box([0,.045,-.285],[.37,.148,.24],green,[0,0,0],.069);
        for(const s of [-1,1]){
          ball([s*.177,.143,-.165],[.069,.067,.057],pale);
          ball([s*.209,.151,-.185],[.034,.043,.032],0x283635);
          ball([s*.218,.169,-.204],[.011,.012,.011],0xffffff);
          ball([s*.105,.106,-.366],[.022,.011,.024],0x425e3e);
          for(let i=0;i<4;i++)shape(new T.ConeGeometry(.028,.077,6),cream,[s*.156,-.054,-.19-i*.055],[0,0,Math.PI]);
        }
        if(!part)for(const g of parts.slice(start))g.translate(0,.17,-.43);
      }
      break;
    }
    case 'slime-sling': {
      const gel=0x7ed445,mint=0xb5f573;
      ball([0,-.062,.045],[.316,.198,.421],gel);
      for(const side of [-1,1]){
        ball([side*.249,-.103,.155],[.098,.108,.186],mint,[0,side*.4,0]);
        ball([side*.245,-.088,-.11],[.098,.143,.12],gel);
        vein([[side*.09,.085,.23],[side*.16,.176,.26],[side*.235,.19,.31],[side*.27,.13,.37]],.035,mint);
        ball([side*.269,.115,.37],[.062,.038,.059],0x86c4c0);
        ball([side*.166,.073,-.227],[.059,.076,.056],0xf8f3be);
        ball([side*.182,.079,-.271],[.029,.039,.018],0x254b48);
        ball([side*.108,.11,.055],[.055,.013,.08],0xdaf9bc);
      }break;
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
          ball([side*.296,-.094,.07],[.244,.055,.092],crest,[0,side*-.5,-side*.32]);
          vein([[side*.286,-.089,-.23],[side*.319,-.093,-.07],[side*.317,-.09,.22],[side*.278,-.073,.35]],.012,belly);
        }
        ball([0,.003,.425],[.092,.084,.19],ocean,[.11,0,0]);
        for(const flip of [-1,1]) ball([0,.012+flip*.079,.586],[.055,.174,.082],crest,[flip*.71,0,0]);
      }
      if(part!=='coat'){
        const start=parts.length;
        ball([0,.058,-.077],[.227,.145,.263],ocean);
        ball([0,.022,-.225],[.202,.074,.178],crest);
        for(const side of [-1,1]){
          ball([side*.166,.078,-.238],[.055,.049,.048],belly);
          ball([side*.195,.084,-.256],[.031,.033,.031],0x182e3e);
          ball([side*.21,.098,-.272],[.011,.01,.012],0xffffff);
          for(let j=0;j<3;j++) {
            const z=-.13+j*.055;
            vein([[side*.215,.069,z],[side*.221,.035,z+.018],[side*.211,.009,z+.02]],.008,navy);
          }
        }
        for(let j=-3;j<=3;j++){
          const u=j/3;
          shape(new T.ConeGeometry(.033,.095,6),belly,[u*.15,-.038,-.36+u*u*.064],[0,0,Math.PI-u*.22]);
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
        box([side*.234,-.006,.07],[.112,.147,.35],0xac6846,[0,0,side*.18]);
        for(let i=0;i<3;i++){
          const z=-.041+i*.115,x=side*(.23+i*.009),h=.11+.036*(i%2);
          const paint=[0xfa7c91,0x79d6cb,0xffcf58][(side<0?i:2-i)]!;
          rod([x,.01,z],[x+side*.052,h,z+.016],.049,paint,.043);
          rod([x,.009,z],[x+side*.023,.061,z+.007],.052,cream);
        }
        box([side*.292,-.007,.071],[.012,.044,.321],navy);
        star([side*.301,-.007,.07],.034,gold,[0,side*half,0]);
      }
      break;
    }
    case 'crane-winch': {
      saddle(.253,-.12,.24,leather);
      for(const side of [-1,1]){
        const bracket=new T.Shape();bracket.moveTo(-.135,0);bracket.lineTo(.13,0);bracket.lineTo(.057,.194);
        bracket.quadraticCurveTo(0,.25,-.059,.185);bracket.closePath();
        plaque(bracket,.035,0xf1aa32,[side*.166,.024,.076],[0,side*half,0]);
      }
      rod([-.23,.205,.07],[.23,.205,.07],.043,iron);
      for(const x of [-.14,.14])disc([x,.205,.07],.128,.024,teal,[0,0,half]);
      rod([-.125,.205,.07],[.125,.205,.07],.082,leather);
      const coil:Point[]=[];
      for(let i=0;i<=100;i++){const a=i*Math.PI/8;coil.push([-.12+i*.0024,.205+.082*Math.sin(a),.07+.082*Math.cos(a)]);}
      vein(coil,.012,cream,100);
      vein([[.112,.222,.151],[.095,.204,.221],[.073,.121,.258],[.07,.089,.263]],.014,cream);
      vein([[.07,.103,.263],[.072,.046,.273],[.126,.031,.273],[.15,.079,.269]],.02,brass);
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
      for(const g of parts.slice(start))g.rotateX(.25);
      break;
    }
    case 'meteor-mail': {
      saddle(.253,-.095,.235,navy);
      const start=parts.length;
      box([0,.142,.101],[.394,.227,.207],0xc74743,[0,0,0],.039);
      box([0,.164,.206],[.34,.15,.017],cream);
      vein([[-.167,.23,.218],[0,.136,.226],[.166,.23,.218]],.007,brass);
      disc([0,.141,.226],.031,.013,red,[half,0,0]);star([0,.141,.235],.02,gold);
      for(const side of [-1,1]){
        const feather=new T.Shape();feather.moveTo(0,0);feather.quadraticCurveTo(.082,-.014,.185,.086);
        feather.quadraticCurveTo(.139,.086,.119,.085);feather.lineTo(.185,.157);
        feather.quadraticCurveTo(.074,.124,0,.062);feather.closePath();
        plaque(feather,.018,gold,[side*.183,.11,.12],[0,side<0?Math.PI:0,0]);
      }
      for(const g of parts.slice(start))g.rotateX(-.12);
      break;
    }
    case 'beacon-crown': {
      lathe([0,0,0],[[.159,.009],[.19,.009],[.199,.027],[.194,.068],[.17,.082],[.158,.067]],teal);
      for(const side of [-1,1]){
        vein([[side*.144,.062,-.034],[side*.13,.19,-.067],[side*.18,.255,-.091]],.014,brass);
        const x=side*.18;
        ball([x,.266,-.091],[.046,.057,.046],0xffcf64);
        for(const y of [.227,.303])disc([x,y,-.091],.039,.015,brass);
      }
      const leaf=new T.Shape();leaf.moveTo(0,0);leaf.quadraticCurveTo(-.065,.06,0,.144);
      leaf.quadraticCurveTo(.066,.071,0,0);leaf.closePath();
      for(const side of [-1,1])plaque(leaf,.012,0x74c598,[side*.022,.058,-.172],[0,0,-side*.60]);
      ball([0,.071,-.18],[.034,.041,.021],gold);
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
        for(const y of [-.100,.144])lathe([0,y,0],[[.106,0],[.111,.004],[.111,.027],[.106,.031]],cream);
        lathe([0,.279,0],[[.039,0],[.052,.005],[.052,.021],[.041,.025]],gold);
        // Raised swallowtail fins are visible from behind in the chase camera.
        const fin=new T.Shape();fin.moveTo(.067,-.15);fin.lineTo(.17,-.19);fin.quadraticCurveTo(.19,-.13,.09,.035);fin.closePath();
        plaque(fin,.029,0x51aeb0,[0,0,-.015],[0,side<0?Math.PI:0,0]);
        star([side*.106,.061,.01],.049,cream,[0,side*half,0]);
        for(const g of parts.slice(start))g.rotateX(-.62).rotateZ(side*.13).translate(x,.145,.125);
        vein([[x-side*.05,.38,-.043],[x*.73,.391,-.02],[x*.64,.221,.051],[0,.19,.072]],.013,brass);
      }
      disc([0,.21,.15],.065,.033,brass,[half,0,0]);
      disc([0,.21,.171],.054,.008,cream,[half,0,0]);
      rod([0,.21,.178],[.032,.237,.178],.004,red);
      break;
    }
    case 'pinwheel-cap': {
      if(part!=='rotor'){
        lathe([0,0,0],[[0,0],[.183,.008],[.198,.042],[.183,.106],[.141,.154],[.077,.181],[0,.185]],0x318e94);
        lathe([0,0,0],[[.186,.009],[.201,.018],[.201,.048],[.192,.055]],gold);
        for(const side of [-1,1]){
          vein([[side*.182,.052,-.046],[side*.154,.105,-.071],[side*.103,.152,-.064],[0,.18,0]],.010,cream);
        }
        lathe([0,.18,0],[[.061,0],[.061,.015],[.034,.034],[.024,.045],[.021,.20],[.034,.21],[.034,.226]],brass);
      }
      if(part!=='helmet'){
        const y=part==='rotor'?0:.405;
        for(let i=0;i<3;i++){
          const blade=new T.Shape();blade.moveTo(.019,-.014);blade.bezierCurveTo(.12,-.04,.22,-.108,.294,-.079);
          blade.bezierCurveTo(.32,-.052,.236,.014,.176,.035);blade.quadraticCurveTo(.085,.051,.019,.015);blade.closePath();
          const start=parts.length;plaque(blade,.011,[0xf26447,0xf6ca50,0x53bfc0][i]!,[0,0,0],[-half,0,0]);
          for(const g of parts.slice(start))g.scale(1.16,1,1.16).rotateX(.15).rotateY(i*2*Math.PI/3).translate(0,y,0);
        }
        ball([0,y+.009,0],[.045,.039,.045],gold);
      }
      break;
    }
    case 'bubble-organ': {
      saddle(.255,-.12,.25,navy);
      // The reservoir sits in a brass cradle. The flared pipes and perforated
      // pink rims read from the side as well as from the player's chase camera.
      lathe([0,.051,.09],[[0,0],[.126,0],[.158,.04],[.16,.14],[.148,.187],[.114,.21],[.086,.21]],0x46b3b5);
      ring([0,.103,.09],.156,.011,gold,[half,0,0]);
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
      for(let i=0;i<3;i++){const x=(i-1)*.047;rod([x,.12,.234],[x,.17,.25],.011,brass);ball([x,.17,.25],[.02,.012,.016],cream);}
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
        plaque(cloth,.007,red,[x+side*.10,-.035,.082],[0,side*half,0]);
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
        for(const g of parts.slice(doughStart))g.scale(1,.85,1).translate(x,0,.065);
        for(const z of [-.075,.225])vein([[x*.75,-.007,z],[x*.91,-.052,z],[x,-.13,z]],.016,leather);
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
        const flap=new T.Shape();flap.moveTo(-.192,-.023);flap.quadraticCurveTo(-.02,.012,.19,-.034);
        flap.lineTo(.177,-.106);flap.quadraticCurveTo(.12,-.137,.025,-.172);
        flap.quadraticCurveTo(0,-.18,-.034,-.17);flap.lineTo(-.177,-.124);flap.closePath();
        plaque(flap,.018,red,[0,0,.106]);
        vein([[-.174,-.116,.129],[-.084,-.144,.13],[.006,-.166,.13],[.097,-.133,.13],[.165,-.107,.13]],.0038,0xd9ab83);
        box([.003,-.177,.136],[.047,.098,.020],leather);
        buckle([.003,-.164,.151],.045,.033);
        const envelope=new T.Shape();envelope.moveTo(-.117,-.025);envelope.lineTo(.126,-.025);
        envelope.lineTo(.121,.064);envelope.lineTo(-.113,.077);envelope.closePath();
        plaque(envelope,.012,cream,[.008,-.004,.044],[0,0,-.09],.002);
        vein([[-.103,.065,.06],[.008,.017,.06],[.122,.049,.06]],.0038,brass);
        disc([.011,.022,.064],.016,.008,red,[half,0,0]);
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
      rod([-.273,.078,-.076],[.267,.078,-.076],.049,0xb8824d);
      for(const x of [-.259,.253])rod([x-.009,.078,-.076],[x+.009,.078,-.076],.054,brass);
      for(const x of [-.182,.182])ring([x,.078,-.076],.05,.010,leather,[0,half,0]);
      break;
    }
    case 'backstage-rosette': {
      for(const side of [-1,1]){
        const tail=new T.Shape();tail.moveTo(-.035,0);tail.lineTo(.035,0);tail.lineTo(.038,-.135);
        tail.lineTo(.006,-.108);tail.lineTo(-.031,-.143);tail.closePath();
        plaque(tail,.008,red,[side*.041,-.13,-.15],[0,Math.PI,side*.29],.002);
      }
      const pleats=new T.Shape();
      for(let i=0;i<48;i++){
        const a=i*Math.PI/24,r=i%2?.116:.134;
        if(i)pleats.lineTo(r*Math.cos(a),r*Math.sin(a));else pleats.moveTo(r,0);
      }
      pleats.closePath();plaque(pleats,.019,red,[0,-.075,-.157],[0,Math.PI,0]);
      disc([0,-.075,-.183],.101,.015,dark,[half,0,0]);
      for(const r of [.061,.074,.091])ring([0,-.075,-.192],r,.0023,0x8f8586);
      disc([0,-.075,-.195],.042,.012,0xb66a52,[half,0,0]);
      star([0,-.074,-.201],.027,cream,[0,Math.PI,0]);break;
    }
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
      for(let i=0;i<42;i++){
        const a=i*Math.PI/21;
        vein([[.206*Math.sin(a),.015,.206*Math.cos(a)],[.208*Math.sin(a+.012),.038,.208*Math.cos(a+.012)],
          [.204*Math.sin(a+.023),.062,.204*Math.cos(a+.023)]],.0037,0x539090,4);
      }
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        vein([[.187*Math.sin(a),.084,.187*Math.cos(a)],[.149*Math.sin(a+.04),.156,.149*Math.cos(a+.04)],
          [.078*Math.sin(a+.095),.19,.078*Math.cos(a+.095)],[0,.198,0]],.0037,0x426076);
      }
      box([0,.044,-.204],[.074,.051,.012],0xb8824d);
      ring([0,.055,-.214],.008,.0029,cream);
      vein([[0,.049,-.214],[0,.027,-.214]],.003,cream);
      vein([[-.021,.041,-.214],[-.011,.030,-.214],[0,.028,-.214],[.011,.030,-.214],[.021,.041,-.214]],.0035,cream);break;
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
