import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PaintedTrim } from './painted-trim';
import { turnedWheel } from './turned-wheel';
import { formYardVehicle } from './yard-vehicle-form';
import { shadeRelief } from './painted-relief';

const alloy=0xb2c5c9;
const brass = 0xefad48, ivory = 0xffe4ab, ink = 0x203644, coral = 0xed5636, teal = 0x236278;
const glass: Record<string,[number,number]> = {
  tractor:[.45,.65],loader:[.317,.55],truck:[.29,.44],delivery:[.246,.37],harborFishingBoat:[.297,.388],
};

/** Fittings are measured in the kit's bottom-centred unit frame. Bake them
 * before placement and simplification to keep one draw for the whole yard. */
export function finishVehicleKit(model: string, source: T.BufferGeometry) {
  const parts = [source];
  const pos = source.getAttribute('position'), colors = source.getAttribute('color');
  const window = glass[model];
  if (window) {
    const [sill,top] = window;
    const low = new T.Color(0x21425a), high = new T.Color(0x79b4c8), paint = new T.Color();
    for (let i=0;i<pos.count;i++) {
      // Only the cyan glass swatch. White painted metal is neutral.
      const y = pos.getY(i);
      if (y<sill-.004 || y>top+.012 || colors.getZ(i)<.87 || colors.getY(i)-colors.getX(i)<.038) continue;
      paint.copy(low).lerp(high,T.MathUtils.clamp((y-sill)/(top-sill),0,1));
      colors.setXYZ(i,paint.r,paint.g,paint.b);
    }
  }
  function add(g: T.BufferGeometry,color: number,x: number,y: number,z: number) {
    const flat = g.index ? g.toNonIndexed() : g;
    if (g!==flat) g.dispose();
    flat.deleteAttribute('uv');
    flat.translate(x,y,z);
    const tint = new T.Color(color);
    const rgb = new Float32Array(flat.getAttribute('position').count*3);
    for (let j=0;j<rgb.length;j+=3) tint.toArray(rgb,j);
    flat.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(flat);
  }
  function box(color:number,x:number,y:number,z:number,w:number,h:number,d:number) {
    add(new T.BoxGeometry(w,h,d),color,x,y,z);
  }
  // Outer sidewall, axle height and fore/aft position in the packed kit.
  const hubs: Record<string,[number,number,number][]> = {
    tractor:[[.256,.148,.332],[.305,.239,-.261]],
    loader:[[.268,.109,.167],[.336,.177,-.278]],
    truck:[[.219,.109,.285],[.219,.109,-.232]],
    delivery:[[.185,.092,.318],[.185,.092,-.18]],
  };
  if (hubs[model]) {
    const hub=turnedWheel(false,true);
    for (const [width,r,z] of hubs[model]) for (const s of [-1,1])
      parts.push(hub.clone().scale(.32*r,r,r).rotateY(s<0 ? Math.PI : 0).translate(s*(width-.082*r),r,z));
    hub.dispose();
  }
  if (model==='farmWagon' || model==='harvestCart') {
    const hay = model==='farmWagon';
    const [x,y,z] = hay ? [.321,.168,.104] as const : [.333,.175,.127] as const;
    for (const side of [-1,1]) {
      add(new T.TorusGeometry(y*.895,.009,6,30).rotateY(Math.PI/2),ink,side*x,y,z);
      add(new T.TorusGeometry(y*.708,.006,6,30).rotateY(Math.PI/2),brass,side*(x-.014),y,z);
      add(new T.CylinderGeometry(.025,.032,.024,12).rotateZ(Math.PI/2),brass,side*x,y,z);
      for (let j=0;j<8;j++) {
        const angle=j*Math.PI/4;
        add(new T.CylinderGeometry(.006,.006,.142,6).translate(0,.08,0).rotateX(angle),
          0x804125,side*(x-.027),y,z);
      }
    }
  } else if (model==='harborFishingBoat') {
    for (const x of [-.102,0,.102]) box(ink,x,.343,.274,.012,.098,.012);
    box(brass,0,.295,.261,.28,.012,.031);
    box(ink,0,.615,-.08,.279,.014,.016);
    for (const s of [-1,1]) {
      box(s<0 ? coral : 0x68cb8e,s*.135,.66,-.081,.033,.024,.032);
      box(ivory,s*.155,.339,.12,.012,.088,.17);
      for (const z of [.08,.16]) box(teal,s*.162,.34,z,.008,.07,.065);
      add(new T.TorusGeometry(.046,.013,6,16).rotateY(Math.PI/2),coral,s*.235,.219,.13);
      box(ivory,s*.232,.22,.13,.019,.016,.116);
      box(brass,s*.231,.191,-.055,.008,.012,.867);
    }
  } else if (model==='harborSailboat') {
    // Sewn contrasting sail panels and a sun medallion on both faces.
    for (const s of [-1,1]) {
      for (const [r,paint,offset] of [[.066,teal,.021],[.05,ivory,.024],[.034,brass,.027]] as const)
        add(new T.CircleGeometry(r,18).rotateY(s*Math.PI/2),paint,s*offset,.603,-.039);
      box(teal,s*.02,.505,-.056,.004,.026,.222);
      box(coral,s*.02,.537,-.048,.004,.009,.208);
      box(ink,s*.104,.248,-.129,.008,.055,.174);
      for (const z of [-.184,-.128,-.072]) box(0x73bad1,s*.11,.249,z,.008,.037,.042);
    }
    for (const s of [-1,1]) {
      const line=new T.CatmullRomCurve3([new T.Vector3(.01*s,.95,.062),
        new T.Vector3(.092*s,.56,.124),new T.Vector3(.175*s,.183,.182)]);
      add(new T.TubeGeometry(line,10,.0028,6),ivory,0,0,0);
      for (const z of [-.184,.07]) {
        add(new T.CylinderGeometry(.014,.014,.087,12),ivory,.198*s,.159,z);
        add(new T.CylinderGeometry(.015,.015,.02,12),teal,.198*s,.178,z);
        box(ink,.187*s,.194,z,.024,.006,.006);
      }
    }
    box(brass,0,.91,.06,.061,.019,.052);
  } else if (model==='canoe' || model==='skiff') {
    const canoe = model==='canoe';
    for (const side of [-1,1]) {
      add(new T.TorusGeometry(.027,.006,5,18).rotateX(Math.PI/2),brass,0,canoe?.165:.213,side*.207);
    }
    for (const s of [-1,1]) {
      box(0xb46a3d,0,canoe ? .144 : .19,s*.209,canoe ? .18 : .374,.017,.068);
      box(brass,0,canoe ? .156 : .202,s*.209,canoe ? .11 : .28,.008,.015);
    }
  } else if (window) {
    const farm = model==='tractor' || model==='loader';
    const [nose,mid,width] = model==='tractor' ? [.46,.326,.078] as const :
      model==='truck' ? [.464,.19,.175] as const : [.469,.19,.146] as const;
    if (model!=='loader') {
      box(ink,0,mid,nose-.005,width,.083,.018);
      for (let i=-2;i<=2;i++) box(ivory,i*width*.176,mid,nose+.006,.005,.068,.007);
    }
    if (farm) {
      const y = model==='tractor' ? .728 : .612, z = model==='tractor' ? -.114 : -.224;
      box(ink,0,y,z,.12,.016,.073);
      add(new T.CylinderGeometry(.024,.031,.041,10),coral,0,y+.025,z);
      box(brass,0,y+.023,z,.057,.012,.053);
    }
    if (model==='delivery') for (const s of [-1,1]) {
      box(ivory,.201*s,.315,-.17,.008,.036,.57);
      box(brass,.201*s,.276,-.17,.008,.012,.57);
    }
  }
  const trim=new PaintedTrim();
  if(model==='tractor'||model==='loader'){
    const loader=model==='loader', y=loader?.588:.687,z=loader?-.054:.066;
    for(const s of [-1,1]){
      trim.rod(ink,[s*.121,y,z-.036],[s*.121,y,z+.028],.033);
      trim.oval(ivory,s*.121,y,z+.029,.027,.027,.009);
      trim.rod(alloy,[.156*s,y-.205,z-.066],[.19*s,y-.092,z+.034],.008);
      trim.box(ink,.19*s,y-.064,z+.034,.057,.082,.028,.009);
    }
    if(loader){
      for(let i=-4;i<=4;i++)trim.box(i%2?ink:brass,i*.057,.272,.437,.056,.028,.009);
      for(const s of [-1,1])trim.rod(alloy,[.196*s,.278,.071],[.196*s,.209,.393],.013);
    }else{
      trim.rod(ink,[.07,.386,.252],[.07,.651,.252],.019);
      trim.rod(ink,[.07,.643,.252],[.07,.692,.218],.019);
      for(let i=0;i<5;i++)trim.box(ink,.121,.35,.212+i*.039,.008,.067,.014);
    }
  }else if(model==='delivery'){
    for(const s of [-1,1]){
      for(const z of [.128,-.46])trim.box(alloy,.202*s,.32,z,.012,.306,.013);
      trim.box(ink,.202*s,.453,-.163,.011,.019,.591);
      for(let k=0;k<4;k++)trim.box(brass,.203*s,.184,.077-k*.158,.015,.017,.043);
    }
    trim.box(teal,0,.411,.23,.344,.018,.174,.007);
    trim.box(ivory,0,.514,-.183,.222,.067,.21,.016);
    for(let k=-3;k<=3;k++)trim.box(ink,k*.025,.514,-.076,.014,.042,.008);
  }else if(model==='truck'){
    for(const s of [-1,1]){
      trim.rod(ink,[s*.147,.292,-.34],[s*.147,.479,-.059],.012);
      trim.rod(ink,[s*.147,.294,-.05],[s*.147,.479,-.059],.012);
      trim.box(teal,s*.203,.223,.078,.009,.019,.269);
    }
    trim.box(ink,0,.481,-.059,.316,.021,.03);
    for(let j=-1;j<=1;j++){
      trim.box(0xad6b3a,j*.101,.283,-.276,.097,.135,.318,.01);
      for(const z of [-.365,-.189])trim.box(brass,j*.101,.283,z,.101,.14,.027);
    }
    for(let i=-2;i<=2;i++)trim.oval(ivory,i*.056,.498,-.04,.023,.024,.014);
  }else if(model==='harvestCart'){
    for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++){
      const x=j*.129,z=.111+k*.171;
      for(let i=0;i<6;i++){
        const a=i*1.047;
        trim.oval(i%2?0xdd6b24:0xf8892c,x+.037*Math.sin(a),.294,z+.037*Math.cos(a),.036,.065,.036);
      }
      trim.rod(0x5d6229,[x,.321,z],[x+.011,.381,z],.012);
    }
  }else if(model==='farmWagon'){
    for(const z of [.446,-.236]){
      for(let i=0;i<14;i++){
        const p=(j:number):[number,number,number]=>[.235*Math.cos(j*Math.PI/14),.386+.236*Math.sin(j*Math.PI/14),z];
        trim.rod(i%2?coral:ivory,p(i),p(i+1),.019);
      }
    }
    for(const s of [-1,1])trim.box(teal,.231*s,.263,.104,.018,.052,.713);
  }else if(model==='canoe'||model==='skiff'){
    const small=model==='canoe',h=small?.164:.243;
    trim.rod(0x9e562e,[-.069,h,-.308],[.071,h,.31],.008);
    trim.add(new T.SphereGeometry(1,12,6).scale(.04,.007,.102).rotateY(.218),brass,.049,h,.215);
    for(const z of [-.211,.211]){
      trim.rod(ink,[-.021,h-.012,z],[-.021,h+.019,z],.006);
      trim.rod(ink,[.022,h-.012,z],[.022,h+.019,z],.006);
      trim.rod(brass,[-.027,h+.019,z],[.029,h+.019,z],.006);
    }
    if(!small)trim.add(new T.TorusGeometry(.071,.018,8,24).rotateX(Math.PI/2),coral,0,.211,-.212);
  }else if(model==='harborFishingBoat'){
    trim.rod(ink,[0,.42,.093],[0,.597,.093],.012);
    trim.box(ivory,0,.585,.093,.211,.041,.043,.009);
    for(let i=-2;i<=2;i++){
      const x=i*.054;
      trim.rod(ink,[x,.455,.253],[x,.455,.287],.023);
      trim.oval(0xffdc8c,x,.455,.287,.019,.019,.008);
    }
    // Bent pulpit rail follows the gunwale around the prow. Leave both side gates clear.
    for (const side of [-1,1]) {
      const rim = [[0,.47],[.112,.443],[.203,.366],[.204,.194],[.204,.02]] as const;
      for (let i=1;i<rim.length;i++) {
        const [x,z]=rim[i]!, [prevX,prevZ]=rim[i-1]!;
        trim.rod(ivory,[side*x,.258,z],[side*x,.328,z],.004);
        trim.rod(ink,[side*prevX,.328,prevZ],[side*x,.328,z],.005);
        trim.rod(ivory,[side*prevX,.293,prevZ],[side*x,.293,z],.0025);
        trim.rod(ivory,[side*prevX,.26,prevZ],[side*x,.26,z],.009);
      }
      trim.rod(ink,[side*.204,.328,.02],[side*.253,.224,.02],.003);
      trim.rod(ivory,[side*.253,.12,.02],[side*.253,.225,.02],.019,.019,12);
      for (const y of [.129,.215]) trim.oval(teal,side*.253,y,.02,.02,.016,.02);
      // The wheelhouse roof sheds rain over a contrasting rolled coaming.
      const lip = [[0,.325],[.112,.325],[.18,.299],[.207,.231],[.207,-.011],[.18,-.036],[0,-.036]] as const;
      for (let j=1;j<lip.length;j++) {
        const [x,z]=lip[j]!, [u,w]=lip[j-1]!;
        trim.rod(ivory,[side*x,.426,z],[side*u,.426,w],.005);
      }
      trim.rod(ink,[.099*side,.306,.279],[.047*side,.367,.281],.003);
      trim.rod(ink,[.079*side,.346,.282],[.022*side,.369,.282],.003);
    }
    trim.rod(ivory,[0,.258,.47],[0,.328,.47],.004);
    trim.rod(ink,[0,.465,.11],[0,.563,.11],.007);
    trim.rod(ink,[0,.573,.093],[.133,.611,-.08],.003);
    trim.rod(ink,[0,.573,.093],[-.133,.611,-.08],.003);
    trim.rod(ivory,[.132,.435,.094],[.132,.679,.041],.004,.002);
    trim.oval(coral,.132,.679,.041,.009,.009,.009);
    for(const x of [-.148,.148]){
      for(const z of [-.301,-.163])trim.rod(ink,[x,.467,-.081],[x,.239,z],.005);
      trim.box(0x9b6634,x,.252,-.321,.124,.106,.176);
      for(let i=0;i<3;i++)trim.box(brass,x,.218+i*.035,-.321,.133,.012,.182);
    }
  }else if(model==='harborSailboat'){
    trim.rod(ink,[0,.977,.063],[0,1.115,.063],.006);
    for(const side of [-1,1]){
      const s=.004*side;
      trim.face(coral,[s,1.114,.063],[s,1.026,.063],[s,1.086,-.142]);
      trim.face(coral,[s,1.114,.063],[s,1.086,-.142],[s,1.026,.063]);
    }
    trim.add(new T.TorusGeometry(.044,.012,8,24).rotateX(Math.PI/2),ivory,0,.339,-.142);
  }
  if(trim.xyz.length)parts.push(trim.finish());
  const fitted=parts.length===1 ? source : mergeGeometries(parts)!;
  if(fitted!==source)for(const part of parts)part.dispose();
  const result=formYardVehicle(model,fitted,pos.count);
  result.userData.preserveSilhouette = true;
  shadeRelief(result);
  return result;
}
