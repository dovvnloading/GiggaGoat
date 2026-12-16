import * as T from 'three';
import type { TrafficVehicle, FleetModel } from '../core/IslandTraffic';
import { ToyPaint } from '../core/PrizeArt';

const green=0x397566,steel=0xc7d5d6, charcoal=0x1f3242, cream=0xffedbc, amber=0xfc9824, oxblood=0xb33734;
type Point=[number,number,number];
// Rear edge, lower and upper front edge and top of the cab's side glass.
// The donor model has no recessed seals, and the rear quarter is solid.
const glazing:Record<FleetModel,[number,number,number,number]>={
  delivery:[.447,.993,.832,1.202],van:[.197,.743,.582,1.202],taxi:[-.04,.523,.201,1.202],
  ambulance:[.447,.993,.832,1.202],'garbage-truck':[.547,1.093,.932,1.202],
  firetruck:[.931,1.303,1.264,1.4],tractor:[-.551,.154,-.017,1.419],
  'sedan-sports':[-.195,.389,.115,1.005],'hatchback-sports':[-.38,.412,.138,1.005],
  suv:[-.04,.523,.264,1.124],truck:[.06,.623,.301,1.202],
};

export function coachTrim(a:ToyPaint,service:TrafficVehicle['service']){
  const {model:m,livery,specialty:id,name}=service;
  const [back,front,upper,top]=glazing[m];
  const fire=m==='firetruck', tractor=m==='tractor',sport=m.endsWith('sports');
  const belt=fire?.994:tractor?1.002:.8;
  const half=fire?.65:tractor?.426:.55;
  const crown=fire?.65:tractor?.366:sport?.482:m==='suv'?.485:.47;
  const stripe=name==='Coastal sport'?0xffb34d:name==='Harbour rally'?0x5df2ea:cream;
  const line=(color:number,points:Point[],r:number)=>{
    for(let i=1;i<points.length;i++)a.rod(color,points[i-1]!,points[i]!,r);
  };
  function lens(x:number,y:number,z:number,r:number,color:number) {
    a.add(new T.CylinderGeometry(r,r,.055,16).rotateX(Math.PI/2),charcoal,[x,y,z]);
    a.ball(color,[x,y,z+.026],[r*.83,r*.83,.018]);
  }
  for(const s of [-1,1]){
    const low=(z:number):Point=>[s*(half+.005),belt,z];
    const high=(z:number):Point=>[s*(crown+.005),top,z];
    line(charcoal,[low(back),low(front),high(upper),high(back),low(back)],.013);
    a.rod(steel,low(back),low(front),.009);
    // Cap the existing mirror housing instead of mounting a second mirror.
    if(!tractor){
      const z=fire?1.339:sport?(m==='sedan-sports'?.373:.523):
        m==='van'||m==='truck'?.573:m==='suv'||m==='taxi'?.473:m==='garbage-truck'?.923:.823;
      const x=s*(sport?.634:.701);
      const y=fire?.939:sport||m==='taxi'||m==='truck'?.75:.85;
      const height=fire?.291:.109;
      a.box(charcoal,[x,y,z],[sport?.115:.125,height,.114]);
      a.box(steel,[x,y,z-.058],[.098,height*.75,.009]);
      a.box(amber,[x,y-.012,z+.058],[.092,.014,.008]);
    }
    if(id)continue;
    if(m==='taxi'||m==='suv'||m==='van'){
      const rear=m==='taxi'?-.661:m==='suv'?-.869:-.25;
      const pane=[low(back-.054),low(rear),high(rear+.084),high(back-.054)];
      const coords=(s>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]).flatMap(i=>pane[i]!);
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(12),2));
      g.computeVertexNormals();
      a.add(g,0x375871);
      line(charcoal,[...pane,pane[0]!],.018);
      a.rod(steel,low(rear),low(back-.054),.01);
      if(m!=='van'){
        a.rod(charcoal,low(rear+.142),high(rear+.203),.014);
        a.box(charcoal,[s*.556,.756,rear+.172],[.018,.031,.108]);
      }
    }
    if(!tractor&&!fire){
      const foot=sport?.415:.437;
      const end=m==='truck'?-.174:back-.028;
      line(charcoal,[[s*.554,.784,end],[s*.554,foot+.046,end],[s*.554,foot,end+.042],
        [s*.554,foot,front-.244]],.0055);
      if(!sport&&m!=='taxi'&&m!=='suv'&&m!=='truck'){
        a.box(charcoal,[s*.556,.739,back+.097],[.015,.04,.128]);
        a.rod(steel,[s*.568,.743,back+.056],[s*.568,.743,back+.14],.009);
      }
    }
    if(livery){
      const edge=livery==='bakery'?oxblood:livery==='post'?cream:livery==='records'?amber:0x215463;
      if(m==='delivery'){
        for(const z of [-1.46,.37]){
          a.box(steel,[s*.654,1.11,z],[.027,.935,.029]);
          for(let i=0;i<5;i++)a.ball(charcoal,[s*.673,.69+.211*i,z],[.01,.012,.012]);
        }
        for(const h of [.636,1.543])a.box(edge,[s*.657,h,-.545],[.024,.026,1.835]);
        for(const z of [-1.447,-.346,.254])
          a.box(amber,[s*.665,.533,z],[.017,.045,.083]);
      }else{
        for(const h of [.603,.663])a.box(edge,[s*.552,h,-.557],[.012,.03,1.458]);
      }
    }
    if(sport){
      const hatch=m==='hatchback-sports';
      const x=s*(hatch?.656:.565);
      const z=hatch?-.105:-.018;
      a.box(charcoal,[x,hatch?.431:.49,z],[.024,.111,.648]);
      for(let j=0;j<3;j++)a.box(stripe,[x+s*.015,hatch?.431:.49,z-.206+j*.077],[.009,.104,.042],[-.32,0,0]);
      a.box(stripe,[x+s*.012,hatch?.441:.504,z+.121],[.012,.022,.359]);
    }
    if(m==='taxi'){
      for(let j=0;j<10;j++)a.box(j%2?cream:charcoal,[s*.557,.642,.435-.102*j],[.012,.055,.101]);
      a.rod(steel,[s*.56,.585,-.614],[s*.56,.585,.536],.012);
    }
    if(fire){
      a.box(cream,[s*.659,.764,.852],[.02,.083,1.068]);
      a.box(amber,[s*.663,.688,.852],[.015,.014,1.067]);
      a.add(new T.CylinderGeometry(.118,.118,.022,8).rotateZ(Math.PI/2),oxblood,[s*.674,.772,.996]);
      a.ring(amber,[s*.688,.772,.996],.097,.011,[0,Math.PI/2,0]);
      for(const z of [.364,-1.28])a.rod(steel,[s*.755,.396,z],[s*.755,1.512,z],.018);
      a.box(charcoal,[s*.473,1.741,-.428],[.051,.086,1.6]);
    }
    if(m==='ambulance'){
      a.box(0x27608d,[s*.659,1.476,-.765],[.02,.036,1.338]);
      for(let j=0;j<5;j++)a.box(0xf8d870,[s*.663,.622,-.218+j*.12],[.016,.122,.048],[.44,0,0]);
      a.box(steel,[s*.67,1.06,.352],[.029,.953,.043]);
    }
    if(m==='garbage-truck'){
      for(let j=0;j<4;j++)a.box(cream,[s*.661,.861,-.511+j*.188],[.018,.202,.081],[.55,0,0]);
      for(const h of [.715,1.082])a.box(charcoal,[s*.649,h,-.512],[.027,.024,1.326]);
      for(let j=0;j<4;j++)a.box(amber,[s*.652,1.524,-.591+j*.31],[.022,.065,.164]);
    }
  }
  if(id==='sundae'){
    for(const s of [-1,1])for(let j=0;j<5;j++){
      const z=-.89+.179*j;
      a.tube(amber,[s*.824,.871,z],.051,.106,.024);
      a.ball([0xffe8b8,0xe96074,0x78d6c1][j%3]!,[s*.824,.953,z],[.071,.068,.071]);
      a.ball(oxblood,[s*.824,1.016,z],[.018,.019,.018]);
    }
  }
  if(id==='royal'){
    for(const s of [-1,1]){
      lens(s*.446,.658,1.284,.085,cream);
      a.rod(amber,[s*.559,.776,-.664],[s*.559,.776,.403],.012);
      for(let j=0;j<3;j++)a.ball(j===1?oxblood:0x357381,[s*.238,1.456,-.345+.161*j],[.039,.047,.044]);
    }
  }
  if(id==='bass'){
    for(const s of [-1,1])for(let j=0;j<13;j++){
      const h=.033*(2+Math.round(2+2*Math.cos(j*2.4)));
      a.box(j%3?0x6ef2db:0xff68c1,[s*.66,.721+h*.5,.221-j*.094],[.016,h,.052]);
    }
  }
  if(id==='starfall'){
    for(const s of [-1,1]){
      a.rod(amber,[s*.187,.804,.535],[s*.187,.756,.901],.014);
      a.rod(amber,[s*.187,.756,.901],[s*.187,.606,1.15],.014);
      for(let j=0;j<4;j++)a.box(0x73f9fc,[s*.559,.623,-.205+j*.096],[.016,.136,.041],[-.46,0,0]);
    }
  }
  if(id==='lawnmageddon'){
    for(const x of [-.112,.112])lens(x,.684,1.019,.078,cream);
    for(const s of [-1,1])for(let j=0;j<5;j++)
      a.box(charcoal,[s*.241,.708,.33+.091*j],[.018,.131,.027],[.27,0,0]);
  }
  if(id)return;
  if(sport){
    const sedan=m==='sedan-sports';
    const stripes=name==='Harbour GT'||name==='Hillclimb hatch'?[.085,-.085]:[-.21,-.094];
    for(const x of stripes){
      const w=x===-.094?.031:.106;
      a.box(stripe,[x,1.1015,sedan?-.2:-.278],[w,.006,sedan?.684:.889]);
      const path=sedan?[[.548,.8],[.9,.75],[1.15,.6]]:[[.573,.8],[1.3,.60]];
      for(let i=1;i<path.length;i++){
        const [z,h]=path[i-1]!,[nextZ,nextH]=path[i]!;
        const dz=nextZ!-z!,dy=nextH!-h!;
        a.add(new T.BoxGeometry(w,.007,Math.hypot(dz,dy)),stripe,[x,(h!+nextH!)/2+.004,(z!+nextZ!)/2],[1,1,1],[-Math.atan2(dy,dz),0,0]);
      }
    }
    if(!sedan){
      for(const x of [-.209,.209]){
        a.rod(charcoal,[x,.421,1.301],[x,.592,1.35],.021);
        lens(x,.577,1.349,.093,cream);
      }
    }
  }
  if(m==='taxi'){
    const village=name==='Village cab';
    a.box(charcoal,[0,1.296,-.167],[.336,.059,.571]);
    for(const x of [-.229,.229])a.box(village?green:amber,[x,.802,.951],[.033,.009,.58]);
    if(village){
      a.rod(charcoal,[.348,1.237,-.551],[.348,1.556,-.716],.009);
      a.ball(0xea573d,[.348,1.556,-.716],[.035,.035,.035]);
    }
  }
  if(m==='tractor'){
    a.tube(charcoal,[.146,1.091,.424],.049,.68);
    a.tube(steel,[.146,1.264,.424],.067,.255);
    a.rod(charcoal,[.146,1.414,.424],[.146,1.493,.352],.047);
    for(const x of [-.31,.31])lens(x,1.547,.126,.066,cream);
    a.tube(charcoal,[.271,1.628,-.533],.088,.052);
    a.ball(amber,[.271,1.681,-.533],[.071,.085,.071]);
  }
  if(m==='truck'||m==='suv'||livery==='express'){
    const pickup=m==='truck', h=pickup?.829:m==='suv'?1.404:1.339;
    const z=pickup?-.828:-.564;
    a.box(charcoal,[0,h,z],[.906,.057,.847]);
    for(const s of [-1,1]){
      a.box(steel,[s*.438,h+.058,z],[.031,.097,.875]);
      for(const k of [-1,1])a.rod(charcoal,[s*.388,h-.137,z+k*.352],[s*.388,h+.065,z+k*.352],.021);
    }
    if(pickup){
      for(const dz of [-.264,.264]){
        a.box(0x314454,[0,h+.427,z+dz],[.841,.027,.061]);
        for(const s of [-1,1])a.box(0x314454,[s*.411,h+.213,z+dz],[.03,.427,.061]);
      }
      for(let k=0;k<2;k++)for(let j=-1;j<=1;j++){
        const x=.265*j,b=h+.143+k*.186;
        a.box(k?0xa66b39:0xb88554,[x,b,z],[.24,.174,.692]);
        for(const dz of [-.264,.264])a.box(0x69462e,[x,b,z+dz],[.249,.185,.031]);
      }
    }else if(livery==='express'){
      for(const x of [-.212,.212]){
        a.box(x>0?0xb6633f:0xe4b773,[x,h+.15,z],[.368,.245,.677]);
        for(const dz of [-.226,.226])a.box(charcoal,[x,h+.15,z+dz],[.378,.262,.045]);
      }
    }else{
      a.box(0x95663c,[0,h+.125,z],[.79,.204,.529]);
      for(const x of [-.23,.23])a.box(cream,[x,h+.125,z],[.054,.22,.537]);
      for(const x of [-.31,-.105,.105,.31])lens(x,h+.067,.109,.082,cream);
    }
  }
  if(m==='delivery'){
    const accent=livery==='records'?amber:livery==='bakery'?oxblood:cream;
    for(let j=-2;j<=2;j++)lens(j*.204,1.424,.464,.035,amber);
    a.box(accent,[0,1.309,.733],[1.026,.036,.628]);
    a.box(charcoal,[0,1.29,1.036],[1.022,.027,.032]);
    if(livery==='bakery'){
      a.box(steel,[0,1.575,-.536],[.777,.187,.649]);
      for(let i=-3;i<=3;i++)a.box(charcoal,[i*.089,1.597,-.207],[.045,.109,.016]);
    }
    if(livery==='records'){
      a.box(charcoal,[0,1.562,-.558],[.862,.118,1.167]);
      for(const z of [-.926,-.212])a.box(amber,[0,1.588,z],[.868,.089,.047]);
    }
  }
}
