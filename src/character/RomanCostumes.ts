import * as T from 'three';
import {workwear,isWorkwear,jacket,armBadge,cuff,gaiters,shoe,type WorkwearId} from './StuntOutfits';
import {Tailor,interpolate,wave,sea,lagoon,sky,deep,cream,ivory,gold,smooth,blend,rigid,type Row,type Point} from './CostumeTailor';
import {sharkCowl,sharkDorsal} from './LandShark';
import {ghostHood,ghostDrape,ghostBack} from './GhostSuit';
import {rexHood,rexBack,rexTail,slimeBack} from './PrizeSuits';
const {abs,sin,cos,PI}=Math,tau=PI*2;
export const costumes={
  ...workwear,
  'land-shark':{name:'Land Shark jumpsuit',dyes:[],hood:true},
  'wreck-a-rex':{name:'Wreck-a-Rex jumpsuit',dyes:[[sea,0x448842],[lagoon,0x7cbc4e],[sky,0xb8df72],[deep,0x214436],[cream,0xffda81],[gold,0xff873b]],hood:true},
  'ghost-sheet':{name:'Ghost Sheet costume',dyes:[[sea,0xfff2d5],[lagoon,0xe3d8f4],[sky,0x90efdf],[deep,0x594374],[gold,0xffaf78]],hood:true},
  'slime-sling':{name:'Slime Slingshot suit',dyes:[[sea,0x234764],[lagoon,0x83e942],[cream,0x24b498],[deep,0x34255e],[gold,0xff864a],[sky,0xcbff74]],hood:false},
} as const;
export type CostumeId=keyof typeof costumes;
export const costumeIds=Object.keys(costumes) as CostumeId[];
export function isCostume(id:unknown):id is CostumeId{
  return typeof id==='string' && Object.hasOwn(costumes,id);
}
type HoodId={ [Id in CostumeId]:typeof costumes[Id]['hood'] extends true?Id:never }[CostumeId];
export function hasHood(id:unknown):id is HoodId{return isCostume(id) && costumes[id].hood;}
export function costumeHood(id:HoodId){
  if(id==='land-shark')return sharkCowl();
  const b=new Tailor();
  (id==='wreck-a-rex'?rexHood:ghostHood)(b);
  return b.finish().translate(0,-1.770382,0);
}
export function costumeBack(id:Exclude<CostumeId,WorkwearId>){
  if(id==='land-shark')return sharkDorsal();
  const b=new Tailor();
  ({'ghost-sheet':ghostBack,'slime-sling':slimeBack,'wreck-a-rex':rexBack})[id](b);
  return b.finish();
}
function torso(b:Tailor,id:CostumeId){
  b.bind=([,y])=>y<1.07?blend('Hips','Spine',smooth(y,.87,1.055)):
    y<1.46?blend('Spine','Chest',smooth(y,1.07,1.24)):blend('Chest','Neck',smooth(y,1.46,1.574));
  if(id==='ghost-sheet'){ghostDrape(b);return;}
  const rows:Row[]=[
    [.755,0,0,.043,.041],[.781,0,.003,.128,.099],[.837,0,.003,.208,.144],
    [.92,0,0,.214,.151],[1.048,0,-.005,.192,.159],[1.167,0,0,.171,.151],
    [1.31,0,.001,.202,.144],[1.407,0,.008,.217,.138],[1.461,0,.012,.22,.121],
    [1.494,0,.007,.179,.109],[1.517,0,.002,.123,.099],[1.591,0,0,.1,.092]];
  const profile=interpolate(rows);
  const point=(t:number,a:number,r=0):Point=>{
    const [y,,z,w,h]=profile(t);
    return [(w+r)*sin(a),y,z-(h+r)*cos(a)];
  };
  if(isWorkwear(id)){jacket(b,id,point);return;}
  const panel=(t:number)=>.115+.765*Math.sin(PI*t)**.51;
  b.grid(56,44,sea,(a,t)=>point(t,a));
  b.grid(32,46,cream,(a,t)=>point(.14+.81*t,(a/PI-1)*panel(t),.0035),false);
  for(const s of [-1,1]){
    b.cord(wave(48,t=>point(.14+.81*t,s*panel(t),.004)),.0048,sky);
    for(let i=0;i<28;i++){
      const t=.08+i*.0285;
      const [x,y,z]=point(.14+t*.81,s*(panel(t)+.067),.002);
      b.oval([x,y,z],[.0019,.005,.0019],sky,[0,0,-s*.14*cos(t*PI)],8);
    }
    // Countershading on the flanks, with two rows of pale speckles.
    for(let i=0;i<10;i++){
      const t=.31+i*.043,a=1.32+.15*sin(i*2.15),r=.009+.004*cos(i*1.46);
      b.oval(point(t,s*a,.0005),[r,.016,.0025],i%3?lagoon:sky,[0,-s*a,0],10);
    }
  }
  for(const t of [0,1]){
    b.cord(wave(6,u=>point(.14+.81*t,(2*u-1)*panel(t),.004)),.0048,sky);
  }
  if(id==='wreck-a-rex'){
    for(let i=0;i<6;i++)b.cord(wave(22,t=>point(.32+i*.076-.019*sin(PI*t),.68*(2*t-1),.004)),.004,0xe4a359);
  }
  if(id==='slime-sling'){
    b.oval([0,1.57,.002],[.1,.112,.085],deep);
    for(const s of [-1,1])for(let i=0;i<3;i++)
      b.oval(point(.55-.058*i,s*(.54-.07*i),.008),[.019,.016,.013],i%2?sky:lagoon);
  }
  // Angled handwarmer welts follow the cloth right around the hips.
  for(const s of [-1,1]){
    const welt=(t:number,r:number):Point=>point(.29+.13*t,s*(.92-.38*t),r);
    b.cord(wave(14,t=>welt(t,.006)),.012,deep);
    b.cord(wave(14,t=>welt(t,.014)),.006,lagoon);
    for(const t of [.02,.98])b.oval(welt(t,.019),[.008,.008,.006],gold);
  }
  const zip=(t:number,r:number)=>point(.38+t*.46,0,r);
  b.cord(wave(30,t=>zip(t,.006)),.006,deep);
  for(let i=0;i<41;i++){
    const [x,y,z]=zip(i/41,.012);
    b.oval([x+(i%2?-.002:.002),y,z],[.004,.0026,.0018],gold,[0,0,0],8);
  }
  const [,y,z]=zip(.91,.025);
  b.oval([0,y,z+.004],[.012,.016,.012],gold);
  b.ring(a=>[.015*sin(a),y-.017+.019*cos(a),z-.013+.008*cos(a)],.004,gold);
  // Double welt at the throat bridges the hood and the jumpsuit.
  b.loft([[1.45,0,0,.141,.102],[1.48,0,0,.184,.144],[1.512,0,0,.177,.152],
    [1.545,0,0,.132,.103],[1.556,0,0,.105,.079]],lagoon);
  b.ring(a=>[.183*sin(a),1.483,-.144*cos(a)],.0075,deep);
  b.ring(a=>[.178*sin(a),1.504,-.152*cos(a)],.006,gold);
}

function sleeve(b:Tailor,s:number,side:string,id:CostumeId){
  const first=b.pos.length;
  b.bind=([x])=>{
    const d=abs(x);
    if(d<.176)return blend('Chest','Collar'+side,smooth(d,.085,.166));
    if(d<.32)return blend('Collar'+side,'Arm'+side,smooth(d,.176,.292));
    if(d<.55)return blend('Arm'+side,'Elbow'+side,smooth(d,.331,.483));
    return blend('Elbow'+side,'Wrist'+side,smooth(d,.556,.645));
  };
  const arm=(z:number,x:number,y:number):Point=>[s*x,1.44+y,.023+s*z];
  const rows:Row[]=[[.114,0,0,.018,.025],[.17,0,0,.081,.069],[.21,0,0,.103,.089],
    [.259,0,-.002,.099,.092],[.33,0,0,.081,.082],[.39,0,0,.078,.079],
    [.414,0,0,.075,.074],[.438,0,0,.082,.08],[.517,0,-.004,.076,.076],
    [.565,0,-.003,.068,.07],[.599,0,0,.06,.062],[.63,0,0,.042,.047]];
  b.loft(rows,id==='meteor-mail'?sky:sea,arm,28);
  for(const [d,r,c,w] of [[.322,.082,lagoon,.009],[.343,.081,sky,.005],[.565,.069,deep,.012],
    [.582,.064,gold,.006],[.597,.060,deep,.009]] as const)
    b.ring(a=>arm(r*sin(a),d,r*cos(a)-.002),w,c);
  // Padded wrap mitt, separate thumb and a swept outer fin.
  b.loft([[.593,0,0,.047,.05],[.636,0,0,.068,.055],[.707,0,-.006,.073,.054],
    [.753,0,-.015,.048,.042],[.774,0,-.02,.008,.008]],lagoon,arm,24);
  b.oval([s*.682,1.409,-.034],[.063,.031,.029],sky,[0,s*.21,-s*.35]);
  if(id==='land-shark')b.loft([[.036,0,.467,.043,.083],[.083,0,.481,.034,.076],[.128,0,.521,.022,.05],
    [.155,0,.565,.012,.021],[.161,0,.577,.003,.004]],lagoon,(z,y,x)=>arm(z,x,y),24,true);
  if(id==='wreck-a-rex'){
    for(let i=-1;i<=1;i++)
      b.loft([[.734,0,0,.019,.02],[.762,0,-.004,.018,.013],[.789,0,-.014,.004,.004]],ivory,
        (z,x,y)=>arm(z+i*.031,x,y-.01),12);
  }else if(id==='slime-sling'){
    for(let i=-1;i<=1;i++)
      b.oval(arm(i*.033,.747,-.012),[.034,.024,.024],sky);
  }else if(id==='ghost-sheet'){
    for(let i=0;i<7;i++)b.oval(arm(.064*sin(i*tau/7),.588,.058*cos(i*tau/7)),[.022,.017,.017],sea);
  }
  if(isWorkwear(id))cuff(b,id,arm,s,rows);
  else for(let k=0;k<3;k++){
    const x=.459+k*.032;
    b.oval([s*x,1.447,.023-(k===0?.08:k===1?.079:.075)],[.009,.018,.003],sky,[0,0,-s*.34],12);
  }
  // Round embroidered shoulder patch, with a surf stripe and sun.
  b.bind=()=>blend('Collar'+side,'Arm'+side,.98);
  const patch=(x:number,y:number,r:number):Point=>[s*(.271-y*.76),1.44+s*x*.76,.023-r+.005-y*.17];
  b.oval(patch(0,0,.102),[.048,.048,.009],gold);
  b.oval(patch(0,0,.107),[.042,.042,.008],deep);
  if(isWorkwear(id))armBadge(b,id,patch);
  else if(id==='land-shark'){
    b.oval(patch(-.008,.01,.114),[.016,.016,.004],gold);
    for(let i=0;i<2;i++)
      b.cord(wave(12,t=>patch((t-.5)*(.066-.009*i),-.006-i*.012+.005*sin(t*tau),.117)),.0036,i?sky:ivory);
  }else if(id==='wreck-a-rex'){
    for(let i=-1;i<=1;i++)b.cord([patch(.017*i-.006,-.017,.116),patch(.017*i+.006,.017,.116)],.0045,cream);
  }else if(id==='ghost-sheet'){
    b.oval(patch(0,0,.116),[.025,.026,.005],sky);
    b.oval(patch(.009,.006,.119),[.021,.021,.004],deep);
  }else{
    b.oval(patch(0,-.003,.116),[.019,.021,.005],lagoon);
    b.oval(patch(-.009,.009,.121),[.005,.007,.003],ivory);
  }
  // A curved sleeve pattern eases the padded elbow around the rib cage.
  for(let k=first;k<b.pos.length;k+=3){
    const d=abs(b.pos[k]!);
    b.pos[k+1]=b.pos[k+1]!+.042*smooth(d,.22,.4)*(1-.65*smooth(d,.5,.71));
  }
}

function trousers(b:Tailor,s:number,side:string,id:CostumeId){
  b.bind=([,y,z])=>{
    if(y>.63)return blend('Hips','Thigh'+side,1-smooth(y,.77,.934));
    if(y>.27)return blend('Thigh'+side,'Knee'+side,1-smooth(y,.387,.578));
    if(y>.104)return blend('Knee'+side,'Ankle'+side,1-smooth(y,.095,.213));
    return blend('Ankle'+side,'Toe'+side,smooth(-z,.044,.135));
  };
  const leg=(x:number,y:number,z:number):Point=>[s*(.166-.065*y)+x,y,z];
  const rows:Row[]=[[.114,0,.033,.047,.05],[.173,0,.03,.069,.067],[.218,0,.026,.087,.083],
    [.251,0,.022,.092,.089],[.271,0,.018,.084,.083],[.317,0,.013,.098,.097],
    [.405,0,.004,.096,.093],[.451,0,0,.087,.087],[.491,0,0,.096,.098],[.528,0,0,.094,.094],
    [.615,0,0,.1,.107],[.737,0,.003,.108,.118],[.825,0,0,.098,.104],[.875,0,0,.075,.081],
    [.91,0,0,.045,.063]];
  b.loft(rows,sea,leg);
  for(const [y,r,z,c,w] of [[.194,.078,.031,deep,.014],[.216,.086,.026,gold,.006],[.231,.089,.024,lagoon,.008],
    [.592,.101,0,sky,.005],[.61,.102,0,lagoon,.01]] as const)
    b.ring(a=>leg(r*sin(a),y,z-r*cos(a)),w,c);
  if(isWorkwear(id))gaiters(b,id,leg,s,rows);
  if(id!=='meteor-mail' && id!=='laundry-monster'){
    // The piping and pad use one curved profile to keep their edges concentric.
    const pad=(x:number,y:number,d=0)=>leg(.068*x,.478+.079*y,-.121+.031*x*x+.009*y*y+d);
    b.grid(32,7,lagoon,(a,t)=>pad(t*sin(a),t*cos(a)));
    b.grid(32,3,deep,(a,t)=>pad(sin(a),cos(a),t*.05));
    b.ring(a=>pad(sin(a),cos(a)),.005,deep);
    for(let k=-1;k<=1;k++)
      b.cord(wave(12,t=>pad(1.24*(t-.5),k*.315+.08*sin(t*PI),-.002)),.004,sky);
  }
  // Slipper boots with a continuous rubber sole and a contrast welt.
  b.bind=([,,z])=>blend('Ankle'+side,'Toe'+side,smooth(-z,.044,.135));
  const boot=(x:number,y:number,z:number):Point=>[s*.166+x,y,z];
  b.loft([[.017,0,-.027,.089,.146],[.064,0,-.028,.094,.149],[.094,0,-.028,.09,.144],
    [.127,0,-.005,.086,.113],[.169,0,.025,.079,.083],[.21,0,.03,.073,.067]],lagoon,boot);
  b.loft([[.001,0,-.027,.001,.001],[.002,0,-.027,.077,.133],[.01,0,-.027,.093,.151],
    [.036,0,-.027,.098,.154],[.051,0,-.027,.091,.145]],deep,boot);
  b.ring(a=>boot(.095*sin(a),.046,-.027-.151*cos(a)),.006,cream);
  if(isWorkwear(id))shoe(b,id,boot);
  else if(id==='wreck-a-rex'){
    for(let i=-1;i<=1;i++)
      b.loft([[.126,0,0,.015,.015],[.16,0,0,.021,.021],[.191,0,-.01,.01,.01],[.2,0,-.016,.002,.002]],
        ivory,(x,z,y)=>boot(x+i*.043,.075+y,-z+.016*abs(i)),14);
  }else for(let i=-1;i<=1;i++)b.oval(boot(i*.037,.096,-.158+abs(i)*.011),[.013,.012,.016],sky);
}
function flukes(b:Tailor){
  b.bind=rigid('Hips');
  // Keep the flukes abaft the path of the heels during recovery.
  b.loft([[.118,0,-.034,.046,.049],[.166,0,-.011,.074,.074],[.234,0,.032,.092,.081],[.29,0,.073,.088,.078],
    [.38,0,.101,.065,.064],[.51,0,.092,.046,.05],[.59,0,.07,.024,.029]],sea,
    (x,z,y)=>[x,.902-y,z],28);
  for(const [x,y,r] of [[.38,.801,.065],[.41,.8,.06]] as const)
    b.ring(a=>[r*sin(a),y+r*cos(a),x],.006,sky);
  for(const s of [-1,1]){
    b.loft([[0,0,0,.046,.046],[.08,0,.024,.042,.068],[.151,0,.073,.03,.06],
      [.211,0,.139,.016,.035],[.234,0,.174,.003,.006]],lagoon,
      (x,y,z)=>[x+.12*s*y,.82+s*y*(s===1?1:.7),.555+z],24,s===-1);
  }
}
function suitGeometry(skeleton:T.Skeleton,id:CostumeId){
  const b=new Tailor(skeleton,new Map<number,number>(costumes[id].dyes));
  const cuts:Record<string,[number,number]>={};
  function section(name:string,make:()=>void){
    const start=b.index.length;
    make();cuts[name]=[start,b.index.length];
  }
  section('body',()=>torso(b,id));
  for(const s of [-1,1]){
    const side=s>0?'R':'L';
    section('arm'+side,()=>sleeve(b,s,side,id));section('leg'+side,()=>trousers(b,s,side,id));
  }
  if(id==='land-shark'||id==='wreck-a-rex')section('tail',()=>id==='land-shark'?flukes(b):rexTail(b));
  const suit=b.finish();suit.userData.sections=cuts;
  return suit;
}


// Keep the original expressive face and UVs, with no hidden jacket or shoes
// underneath the suit. Share the live armature, including the jaw channel.
export class CostumeSkin{
  readonly body:T.SkinnedMesh;
  readonly face:T.SkinnedMesh;
  constructor(private source:T.SkinnedMesh,material:T.Material,id:CostumeId){
    const g=source.geometry,idx=g.index!,pos=g.getAttribute('position');
    const faces:number[]=[];
    for(let i=0;i<idx.count;i+=3){
      const ids=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
      // The open slime collar exposes the sides of the neck. Trim the
      // jacket's upturned lapels there, keeping the chin and jaw weights.
      if(ids.every(k=>{
        const y=pos.getY(k),x=abs(pos.getX(k)),z=pos.getZ(k);
        if(!costumes[id].hood)return y>1.619 || (y>1.58 && x<.073 && z<.055);
        return y>1.626 || (y>1.564 && x<.119 && z<.061);
      }))faces.push(...ids);
    }
    const mask=new T.BufferGeometry();
    for(const key of Object.keys(g.attributes))mask.setAttribute(key,g.getAttribute(key));
    mask.setIndex(faces);
    this.face=new T.SkinnedMesh(mask,source.material);
    this.face.name='Roman face';
    this.body=new T.SkinnedMesh(suitGeometry(source.skeleton,id),material);
    this.body.name=costumes[id].name;
    for(const mesh of [this.body,this.face]){
      mesh.bind(source.skeleton,source.bindMatrix);
      mesh.frustumCulled=false;
      mesh.castShadow=mesh.receiveShadow=true;
    }
  }
  show(on:boolean){
    this.source.visible=!on;
    if(on)this.source.parent!.add(this.face,this.body);
    else{this.face.removeFromParent();this.body.removeFromParent();}
  }
  dispose(){
    this.show(false);
    this.body.geometry.dispose();
    this.face.geometry.dispose();
  }
}
