import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PaintedTrim, type Point } from './painted-trim';
import { formYardVehicle } from './yard-vehicle-form';
import { villageTrim } from './village-trim';

const cream=0xffe3a6, red=0xd84231, brass=0xe5963a, navy=0x204050, green=0x318c77;
const stripe=[red,cream,green,brass,0xce5186];

/** Fittings share the original batch. Fit against the bare model before
 * installation so the streamed and preloaded versions use the same anchors. */
export function districtTrim(kind:string,g:T.BufferGeometry){
  const t=new PaintedTrim();
  let xSpan=1,ySpan=1,zSpan=1;
  function light(x:number,y:number,z:number,s:number){
    t.rod(navy,[x,y,z],[x,y+.12*s,z],.009*s);
    t.rod(brass,[x,y,z],[x,y+.041*s,z],.043*s,.011*s);
    t.oval(cream,x,y-.017*s,z,.028*s,.033*s,.028*s);
  }
  function flags(a:Point,b:Point,count:number,sag:number){
    const at=(i:number):Point=>{
      const u=i/count;
      return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u-4*u*(1-u)*sag,a[2]+(b[2]-a[2])*u];
    };
    for(let i=0;i<count;i++){
      const p=at(i+.5);
      p[1]-=Math.hypot(a[0]-b[0],a[2]-b[2])*.91/count;
      t.rod(navy,at(i),at(i+1),.003);
      t.face(stripe[i%5]!,at(i+.09),p,at(i+.91));
      t.face(stripe[i%5]!,at(i+.91),p,at(i+.09));
    }
  }
  if(kind.startsWith('kiosk-')||kind==='booth'){
    const plain=kind==='booth';
    xSpan=plain?1:.964;ySpan=plain?.852:.792;zSpan=plain?.902:1;
    const z=plain?.407:.35;
    flags([-.378,.46,z],[.378,.46,z],10,.033);
    if(!plain)for(const s of [-1,1]){
      t.box(navy,s*.369,.137,z,.033,.252,.046);
      t.box(brass,s*.369,.071,z,.038,.038,.052);
    }
    t.box(0xb8643f,0,.208,.03,.727,.026,.154);
    t.box(brass,0,.208,.113,.737,.019,.019);
    for(const s of [-1,1])t.box(0x854332,s*.331,.106,.042,.032,.214,.052);
    for(let i=-2;i<=2;i++){
      const x=i*.135,c=stripe[i+2]!,y=.222;
      if(kind==='kiosk-prizes'){
        t.oval(c,x,y+.05,.054,.049,.059,.04);
        t.oval(c,x,y+.119,.072,.06,.052,.049);
        for(const s of [-1,1]){
          t.oval(c,x+s*.041,y+.16,.066,.024,.024,.019);
          t.oval(navy,x+s*.022,y+.126,.117,.008,.009,.006);
          t.oval(c,x+s*.034,y+.022,.101,.025,.023,.029);
        }
        t.oval(cream,x,y+.103,.119,.025,.019,.012);
        t.oval(navy,x,y+.11,.131,.01,.007,.006);
      }else if(kind==='kiosk-games'){
        for(const [r,d,col] of [[.059,.056,red],[.045,.062,cream],[.029,.067,navy],[.016,.072,red]] as const)
          t.rod(col,[x,.316,.026],[x,.316,d],r,r,16);
        t.box(brass,x,.251,.034,.012,.07,.016);
      }else if(kind==='kiosk-icecream'){
        t.rod(brass,[x,y,.042],[x,y+.091,.042],.011,.037);
        t.oval(c,x,y+.107,.042,.044,.042,.042);
        t.oval(red,x+.011,y+.15,.04,.013,.013,.013);
      }else if(kind==='kiosk-candy'){
        t.rod(c,[x,y,.055],[x,y+.086,.055],.048);
        t.rod(brass,[x,y+.084,.055],[x,y+.105,.055],.052,.018);
        t.oval(cream,x,y+.11,.055,.013,.012,.013);
      }else{
        t.rod(red,[x,y,.05],[x,y+.081,.05],.032,.049,12);
        for(let j=0;j<6;j++){
          const a=j*1.047;
          t.rod(cream,[x+.032*Math.sin(a),y,.05+.032*Math.cos(a)],[x+.049*Math.sin(a),y+.082,.05+.049*Math.cos(a)],.006);
          t.oval(j%2?cream:0xffc347,x+.024*Math.sin(a),y+.089,.05+.024*Math.cos(a),.022,.026,.022);
        }
      }
    }
  }else switch(kind){
    case 'lookout':
      xSpan=zSpan=.378;
      for(const s of [-1,1]){
        light(.135*s,.834,.135,.52);
        t.rod(navy,[s*.131,.73,.134],[s*.131,.897,.134],.005);
      }
      flags([-.132,.886,.136],[.132,.886,.136],9,.023);
      t.rod(navy,[.067,.73,.099],[.067,.819,.099],.006);
      t.rod(brass,[.054,.813,.088],[.085,.84,.141],.009,.016);
      t.rod(navy,[.085,.84,.141],[.088,.843,.146],.018);
      break;
    case 'lighthouse':
      xSpan=zSpan=.31;
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,x=Math.sin(a),z=Math.cos(a);
        t.rod(0x94362d,[x*.082,.822,z*.082],[x*.008,.909,z*.008],.0026);
      }
      for(const [h,x,z,a] of [[.2555,.046,.111,.393],[.5655,.029,.097,.28]] as const){
        const first=t.xyz.length;
        t.box(navy,0,h,0,.036,.052,.009);
        t.box(cream,0,h,.006,.025,.043,.005);
        t.box(brass,0,h,.009,.003,.042,.004);
        t.box(navy,0,h,.01,.026,.004,.004);
        for(let i=first;i<t.xyz.length;i+=3){
          const u=t.xyz[i]!,v=t.xyz[i+2]!;
          t.xyz[i]=x+u*Math.cos(a)+v*Math.sin(a);
          t.xyz[i+2]=z-u*Math.sin(a)+v*Math.cos(a);
        }
      }
      for(const s of [-1,1])light(s*.039,.104,.124,.232);
      break;
    case 'cottage':{
      const house=villageTrim('pinkHome');
      xSpan=ySpan=zSpan=10;
      for(let i=0;i<house.xyz.length;i+=3){
        t.xyz.push(house.xyz[i]!,house.xyz[i+1]!,house.xyz[i+2]!);
        t.rgb.push(house.rgb[i]!,house.rgb[i+1]!,house.rgb[i+2]!);
      }
      break;
    }
    case 'control-house':
      ySpan=.706;zSpan=.596;
      for(const side of [-1,1]){
        for(let k=-3;k<=3;k++)for(const h of [.305,.505]){
          t.box(navy,k*.135,h,side*.299,.124,.123,.014);
          t.box(0x639eaf,k*.135,h,side*.307,.107,.099,.009);
          t.box(cream,k*.135,h+.067,side*.322,.133,.012,.061);
        }
        t.box(brass,0,.621,side*.301,1,.026,.02);
      }
      t.box(navy,0,.103,.3,.168,.206,.017);
      for(const s of [-1,1])t.box(green,s*.04,.099,.31,.075,.19,.012);
      t.box(brass,0,.213,.339,.28,.017,.107);
      break;
    case 'tower':
      ySpan=.913;
      for(const h of [.212,.527,.885])
        t.add(new T.CylinderGeometry(.551,.551,.038,8,1,true).rotateY(Math.PI/8),0x795033,0,h+.015,0);
      break;
    case 'scaffold':
      xSpan=zSpan=.116;
      for(const h of [.17,.195,.68,.704])t.rod(0xd7ae71,[0,h,0],[0,h+.018,0],.063);
      break;
    case 'crane':
      xSpan=zSpan=.088;
      for(let i=1;i<=5;i++)for(const s of [-1,1]){
        const h=i*.166;
        t.box(navy,0,h,s*.044,.089,.009,.004);
        t.box(brass,s*.044,h,0,.004,.009,.089);
      }
      break;
    case 'chickenCoop':
    case 'farm-hen-house':{
      const hen=kind==='farm-hen-house';
      xSpan=hen?.849:1;ySpan=hen?.882:.769;zSpan=hen?.999:.894;
      const z=hen ? .048 : .269;
      const x=hen ? -.059 : -.044, y=hen ? .705 : .558, r=hen ? .046 : .066;
      t.rod(navy,[x,y,z-.032],[x,y,z+.017],r,r,16);
      t.ring(brass,x,y,z+.018,r,.009);
      for(let j=-1;j<=1;j++)t.box(cream,x,y+.42*r*j,z+.021,1.58*r,.007,.01);
      break;
    }
    case 'farm-birdhouse':
      xSpan=.286;zSpan=.302;
      for(const s of [-1,1]){
        t.box(cream,s*.085,.77,.061,.016,.181,.018);
        t.oval(brass,s*.085,.721,.074,.012,.012,.012);
      }
      break;
    case 'town-bus-shelter':
      ySpan=.936;zSpan=.5;
      t.box(navy,.115,.858,.223,.61,.047,.018);
      for(let i=-2;i<=2;i++){
        t.box(cream,.115+i*.112,.858,.236,.106,.004,.006);
        t.oval(i===0?brass:cream,.115+i*.112,.858,.238,.012,.012,.007);
      }
      break;
    case 'shoreOffice':
      xSpan=.666;zSpan=.812;
      t.box(navy,0,.806,.096,.334,.204,.019);
      for(let i=0;i<3;i++)t.box(cream,0,.75+i*.052,.109,.258-i*.034,.015,.011);
      break;
    case 'produceStall':
    case 'market':
      xSpan=zSpan=.808;
      for(const side of [-1,1])flags([side*.336,.641,-.338],[side*.336,.641,.338],9,.038);
      for(const x of [-.12,.12]){
        t.box(0x874a25,x,.328,.167,.216,.06,.203);
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
          const u=x+.063*i,z=.164+j*.061,h=.372+.01*Math.sin(i+j);
          t.oval(x<0?0xe14429:0xfac03d,u,h,z,.036,.039,.035);
          t.rod(green,[u,h+.021,z],[u+.009,h+.052,z],.005);
        }
      }
      break;
    case 'fishStand':
      ySpan=.7;zSpan=.642;
      for(let j=-2;j<=2;j++){
        const x=j*.145,y=.273+.028*Math.sin(j*7);
        t.rod(0x795439,[x,.54,.016],[x,y+.104,.039],.007);
        t.oval(j%2?0x5099ab:0x24697d,x,y,.039,.057,.13,.044);
        for(const s of [-1,1]){
          t.oval(cream,x,y-.065,.039+s*.036,.015,.015,.01);
          t.oval(navy,x,y-.065,.039+s*.044,.009,.009,.008);
          t.face(0xf08249,[x,y+.09,.039],[x+s*.06,y+.162,.039],[x,y+.147,.039]);
        }
      }
      break;
    case 'sandShelter':
      ySpan=.876;
      flags([-.399,.115,.439],[0,.747,.439],7,.059);
      flags([0,.747,.439],[.399,.115,.439],7,.059);
      break;
    case 'openTent':
      ySpan=.641;zSpan=.762;
      t.box(cream,0,.219,.383,.169,.016,.044);
      t.box(cream,0,.316,.383,.169,.016,.044);
      for (const s of [-1,1])t.box(cream,s*.079,.269,.383,.014,.082,.044);
      t.rod(navy,[0,.597,.349],[0,.764,.349],.007);
      t.face(brass,[0,.757,.349],[0,.667,.349],[.194,.712,.349]);
      break;
    case 'fair-candyfloss-cart':
      xSpan=.767;ySpan=.998;zSpan=.588;
      for(const s of [-1,1]){
        t.ring(cream,s*.165,.306,.192,.071,.009);
        t.oval(0xcc477d,s*.165,.306,.194,.057,.057,.016);
        t.rod(cream,[s*.165,.25,.193],[s*.165,.369,.193],.007);
        t.rod(cream,[s*.225,.306,.193],[s*.105,.306,.193],.007);
      }
      break;
    case 'town-espresso-cart':
      xSpan=.8;ySpan=.996;zSpan=.538;
      for(const side of [-1,1])for(let i=0;i<3;i++)
        t.box(brass,side*.171,.355+i*.041,.265,.165-i*.019,.012,.016);
      for(let i=-6;i<=6;i++)t.box(i%2?cream:green,i*.06,.596,.269,.059,.076,.028);
      break;
    case 'town-hand-truck':
      xSpan=.54;ySpan=.997;zSpan=.53;
      for(let i=0;i<2;i++){
        const h=.206+i*.228;
        t.box(i?0xd99c51:0xb27c42,0,h,.064,.371,.219,.324,.012);
        t.box(cream,0,h,.064,.046,.222,.329);
        t.box(cream,-.092,h+.022,.229,.099,.061,.006);
        for(let j=0;j<3;j++)t.box(navy,-.096,h+.006+j*.013,.233,.068,.005,.002);
      }
      break;
    case 'works-generator-trailer':
      xSpan=.652;ySpan=.759;
      for(let k=-3;k<=3;k++)t.box(k%2?navy:brass,k*.053,.241,.081,.052,.042,.042);
      for(const s of [-1,1])for(const z of [-.352,-.122])
        t.rod(0x53535b,[s*.215,.334,z],[s*.215,.456,z],.012);
      break;
    case 'works-hose-cart':
      ySpan=.889;zSpan=.851;
      for(const s of [-1,1]){
        t.add(new T.TorusGeometry(.194,.01,6,24).rotateY(Math.PI/2),brass,.251*s,.514,-.063);
        for(let j=0;j<8;j++){
          const a=j*Math.PI*.25;
          t.rod(0x48788d,[s*.251,.517,-.063],[s*.251,.517+.188*Math.sin(a),-.063+.188*Math.cos(a)],.009);
        }
      }
      break;
    default:return g;
  }
  if(!g.boundingBox)g.computeBoundingBox();
  const bounds=g.boundingBox!,size=bounds.getSize(new T.Vector3()),c=bounds.getCenter(new T.Vector3());
  const extra=t.finish().scale(size.x/xSpan,size.y/ySpan,size.z/zSpan).translate(c.x,bounds.min.y,c.z);
  const fitted=mergeGeometries([g,extra])!;
  const result=/^(fair-candyfloss-cart|town-espresso-cart|town-hand-truck|works-generator-trailer|works-hose-cart)$/.test(kind)
    ? formYardVehicle(kind,fitted) : fitted;
  result.userData={...g.userData};
  result.computeBoundingBox();
  result.computeBoundingSphere();
  extra.dispose();
  g.dispose();
  return result;
}
