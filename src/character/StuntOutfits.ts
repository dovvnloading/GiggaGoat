import {Tailor,interpolate,rigid,type Row,cream,deep,gold,ink,ivory,lagoon,sea,sky,wave,type Point} from './CostumeTailor';

// Fabric roles use the same atlas and rig as the hooded suits. These four
// keep the actual working pack and all its animated parts on the back socket.
export const workwear={
  'soda-jumper':{name:'Pop Rocket racing suit',hood:false,dyes:[[sea,0xe34435],[lagoon,0x18384e],[deep,0x102341],[cream,0xffecd4],[sky,0x53dacf],[gold,0xffbc39]]},
  'sneeze-tank':{name:'Sneeze Reserve coveralls',hood:false,dyes:[[sea,0xffad20],[lagoon,0x19505b],[deep,0x132f43],[cream,0xfffaaf],[sky,0xa4ef51],[gold,0xfc5d38]]},
  'meteor-mail':{name:'Meteor Mail uniform',hood:false,dyes:[[sea,0x22366c],[lagoon,0x653438],[deep,0x1a1631],[cream,0xffefd1],[sky,0xe2353d],[gold,0xffbf48]]},
  'laundry-monster':{name:'Laundry Monster pajamas',hood:false,dyes:[[sea,0x655198],[lagoon,0x51bfae],[deep,0x392350],[cream,0xffdeb1],[sky,0xff8a94],[gold,0xffc14b]]},
} as const;
export type WorkwearId=keyof typeof workwear;
export function isWorkwear(id:unknown):id is WorkwearId{
  return typeof id==='string' && Object.hasOwn(workwear,id);
}
const {sin,cos,PI,abs}=Math,tau=PI*2;
const red=0xce3135, brass=0xffbf46, teal=0x3ed6c5, lilac=0xaba1ed;
type Cloth=(t:number,angle:number,depth?:number)=>Point;

// The front appliqués follow the torso curvature and the same spine weights.
// Work in cloth coordinates to keep pockets and lapels flush while bending.
export function jacket(b:Tailor,id:WorkwearId,p:Cloth){
  const band=(c:number,lo:number,hi:number,d=.004,skew=(a:number)=>0)=>{
    b.grid(48,4,c,(a,t)=>p(lo+(hi-lo)*t+skew(a),a,d));
  };
  const panel=(c:number,lo:number,hi:number,L:(t:number)=>number,R:(t:number)=>number,d=.006)=>{
    b.grid(18,16,c,(a,t)=>p(lo+(hi-lo)*t,L(t)+(R(t)-L(t))*a/tau,d),false);
  };
  const seam=(c:number,r:number,fn:(t:number)=>Point)=>b.cord(wave(16,fn),r,c);
  const dot=(a:number,t:number,r:number,c:number,d=.014)=>b.oval(p(t,a,d),[r,r,.006],c,[0,-a,0],12);
  const belt=(c:number,t:number)=>{
    band(c,t,t+.061,.007);
    for(const v of [t+.004,t+.057])b.ring(a=>p(v,a,.007),.0035,deep);
    for(const s of [-1,1]){
      seam(brass,.005,u=>p(t+.032+s*.018,u*.35-.175,.016));
      seam(brass,.005,u=>p(t+.014+.036*u,s*.176,.016));
      for(let i=0;i<3;i++)dot(s*(.38+i*.156),t+.032,.004,ink,.011);
    }
  };
  if(id==='meteor-mail'){
    b.grid(52,8,sea,(a,t)=>p(.2*t,a));
    b.grid(52,36,sky,(a,t)=>p(.2+.8*t,a));
  }else b.grid(52,44,sea,(a,t)=>p(t,a));
  // High knit collar hides the cut edge of the aviator's jacket.
  b.oval([0,1.567,.003],[.097,.113,.084],deep);
  const top=id==='meteor-mail'?sky:id==='laundry-monster'?lilac:lagoon;
  b.loft([[1.47,0,0,.146,.113],[1.505,0,0,.132,.113],[1.546,0,0,.116,.099],[1.56,0,0,.104,.09]],top);
  b.ring(a=>[.119*sin(a),1.543,-.101*cos(a)],.006,id==='laundry-monster'?cream:gold);
  if(id==='soda-jumper'){
    // White racing yoke, sweeping aqua edge, double stripes and a parachute belt.
    band(cream,.57,.717,.004,a=>-.106*(1-abs(sin(a))));
    band(sky,.54,.566,.005,a=>-.106*(1-abs(sin(a))));
    for(const s of [-1,1]){
      panel(lagoon,.25,.78,t=>s*.7-.091+.17*s*sin(PI*t),t=>s*.7+.091+.17*s*sin(PI*t),.008);
      for(let i=0;i<3;i++)seam(cream,.007,t=>p(.29+i*.055+.047*t,s*(.28+.27*t),.009));
      dot(.694*s,.597,.017,gold,.014);
    }
    seam(deep,.006,t=>p(.332+.466*t,0,.01));
    b.ring(a=>p(.689+.026*cos(a),.079*sin(a),.016),.004,gold);
    belt(deep,.227);
  }else if(id==='sneeze-tank'){
    // Bib, twin regulator lines and a needle gauge connected to the tank valves.
    panel(lagoon,.245,.704,t=>-.71+.26*t,t=>.71-.26*t);
    band(cream,.414,.462,.009);
    band(deep,.424,.438,.011);
    for(const s of [-1,1]){
      seam(deep,.012,t=>p(.32+.45*t,s*(.61+.16*sin(t*PI)),.012));
      seam(sky,.006,t=>p(.32+.45*t,s*(.61+.16*sin(t*PI)),.021));
      dot(.606*s,.316,.021,gold,.019);
      dot(.606*s,.316,.012,ink,.025);
    }
    belt(deep,.206);
    const dial=(x:number,y:number,d:number):Point=>[x,1.006+y,-.17-d];
    b.oval(dial(0,0,0),[.065,.065,.018],deep);
    b.oval(dial(0,0,.011),[.053,.053,.014],ivory);
    b.ring(a=>dial(.055*sin(a),.055*cos(a),.016),.0055,brass);
    for(let i=-3;i<=3;i++){
      const a=.57*i;
      b.cord([.032,.043].map(r=>dial(r*sin(a),r*cos(a),.025)),.0028,i>=2?red:deep);
    }
    b.cord([dial(-.01,-.009,.027),dial(.033,.023,.027)],.004,red);
    b.oval(dial(0,0,.028),[.009,.009,.004],deep);
  }else if(id==='meteor-mail'){
    // Short scarlet post coat with a notched cream revers and brass buttons.
    band(0x931e39,.186,.21,.005);
    band(cream,.211,.22,.005);
    panel(cream,.521,.829,t=>-.02-.44*t,t=>.02+.44*t,.006);
    for(const s of [-1,1]){
      const lapel=(t:number)=>s*(.03+.55*t+.11*sin(t*PI));
      panel(sea,.505,.793,t=>lapel(t)-.118*t,t=>lapel(t)+.118*t,.01);
      seam(brass,.004,t=>p(.505+t*.288,lapel(t)+.118*t*s,.012));
      for(let k=0;k<3;k++)dot(.23*s,.368+.071*k,.011,gold);
    }
    belt(lagoon,.272);
    panel(lagoon,.25,.788,t=>-.99+t*1.67,t=>-.76+t*1.67,.018);
    for(const offset of [-.95,-.8])seam(0xffc488,.0028,t=>p(.25+.538*t,offset+t*1.67,.021));
    // Sealed envelope tucked under the cross-body strap.
    panel(cream,.226,.323,()=>-.96,()=>-.38,.025);
    for(const s of [-1,1])seam(red,.0034,t=>p(.267+.052*t,-.67+t*.279*s,.029));
    dot(-.67,.27,.012,red,.031);
  }else{
    // Striped nightshirt with a sock-eating kangaroo pocket.
    for(let i=0;i<6;i++)band(i%2?lilac:0x9483cc,.23+.083*i,.26+.083*i);
    band(lagoon,.179,.227);
    panel(lagoon,.27,.475,t=>-.622+.14*(1-t)**3,t=>.622-.14*(1-t)**3,.007);
    panel(deep,.383,.468,()=>-.554,()=>.554,.01);
    for(const s of [-1,1]){
      const a=s*.31;
      dot(a,.492,.033,ivory,.016);
      dot(a+.038,.49,.018,ink,.024);
      dot(a+.014,.5,.005,ivory,.031);
      for(const k of [.17,.421])
        panel(cream,.429,.465,t=>s*k-.076*t,t=>s*k+.076*t,.014);
    }
    panel(sky,.344,.414,()=>-.205,()=>.078,.016);
    b.oval(p(.345,.025,.022),[.039,.018,.009],sky);
    for(let i=0;i<2;i++)panel(cream,.36+i*.017,.367+i*.017,()=>-.205,()=>.078,.021);
    for(let i=0;i<3;i++)dot(0,.562+i*.068,.009,gold);
  }
  // Sewn-in load spreader under the pack. The glider clamps to its centre.
  b.bind=rigid('Chest');
  b.loft([[1.05,0,.141,.094,.014],[1.115,0,.151,.142,.043],[1.29,0,.15,.151,.049],
    [1.384,0,.147,.141,.042],[1.419,0,.131,.114,.018]],deep,undefined,20);
  const tray=id==='soda-jumper'?1.137:id==='meteor-mail'?1.103:id==='sneeze-tank'?1.055:1.043;
  for(const side of [-1,1]){
    const x=side*.082;
    b.cord([[x,1.294,.182],[x,1.232,.204],[x,tray+.034,.225],[x,tray,.261]],.018,lagoon);
    b.oval([x,tray+.009,.247],[.029,.027,.035],gold);
  }
}

type Local=(x:number,y:number,z:number)=>Point;
// Evaluate trim on the exact same loft as the padded sleeve or pant leg.
// The profile parameter is non-linear, so a constant-radius ring can float.
function trim(b:Tailor,rows:Row[],local:Local){
  const profile=interpolate(rows);
  return (color:number,t0:number,t1:number,a0=0,width=tau,lift=.003)=>{
    const n=width===tau?28:6;
    b.grid(n,Math.max(3,Math.ceil((t1-t0)*48)),color,(u,t)=>{
      const [y,x,z,w,h]=profile(t0+(t1-t0)*t),a=a0+u/tau*width;
      return local(x+(w+lift)*sin(a),y,z-(h+lift)*cos(a));
    },width===tau);
  };
}
export function cuff(b:Tailor,id:WorkwearId,arm:Local,s:number,rows:Row[]){
  const colors=id==='sneeze-tank'?[deep,cream,sky]:id==='laundry-monster'?
    [lilac,s>0?sky:lagoon,lilac]:id==='meteor-mail'?[gold,sky,gold]:[cream,sky,cream];
  const stripe=trim(b,rows,arm);
  colors.forEach((c,i)=>stripe(c,.656+i*.052,.694+i*.052));
  if(id==='laundry-monster')stripe(lilac,.46,.499);
}
export function armBadge(b:Tailor,id:WorkwearId,patch:Local){
  const mark=(x:number,y:number)=>patch(x,y,.117);
  if(id==='laundry-monster'){
    for(const s of [-1,1])b.oval(mark(s*.013,.008),[.008,.011,.004],ivory);
    b.cord([mark(-.02,-.007),mark(0,-.018),mark(.02,-.007)],.004,sky);
  }else if(id==='sneeze-tank'){
    b.cord([mark(-.023,0),mark(.023,0)],.007,sky);
    b.cord([mark(0,-.023),mark(0,.023)],.007,sky);
  }else if(id==='meteor-mail'){
    for(const s of [-1,1])b.cord([mark(s*.023,-.013),mark(s*.023,.014),mark(0,-.002)],.004,cream);
    b.cord([mark(-.023,-.013),mark(.023,-.013)],.004,cream);
  }else b.cord([mark(.01,.024),mark(-.015,0),mark(.014,0),mark(-.01,-.024)],.006,gold);
}

export function gaiters(b:Tailor,id:WorkwearId,leg:Local,s:number,rows:Row[]){
  const stripe=trim(b,rows,leg);
  if(id==='laundry-monster'){
    for(let i=0;i<4;i++)stripe(i%2?lilac:s>0?sky:lagoon,.341+i*.064,.377+i*.064);
  }else if(id==='meteor-mail'||id==='sneeze-tank'){
    const bootRows:Row[]=[[.18,0,.027,.078,.073],[.278,0,.015,.098,.097],
      [.374,0,.009,.102,.101],[.407,0,.005,.099,.099]];
    b.loft(bootRows,lagoon,leg,24);
    const welt=trim(b,bootRows,leg);
    welt(id==='meteor-mail'?0x934c32:cream,.713,.987);
    welt(id==='meteor-mail'?gold:sky,.804,.868,0,tau,.005);
  }else{
    for(const [a,c] of [[1.42,cream],[1.72,sky]] as const)
      stripe(c,.622,.865,s>0?a:-a-.22,.22,.005);
  }
}
export function shoe(b:Tailor,id:WorkwearId,boot:Local){
  if(id==='laundry-monster'){
    for(const s of [-1,1]){
      b.oval(boot(s*.034,.1,-.123),[.022,.023,.022],ivory);
      b.oval(boot(s*.034,.106,-.14),[.012,.012,.009],ink);
    }
    b.cord([boot(-.041,.071,-.155),boot(0,.062,-.173),boot(.041,.071,-.155)],.004,deep);
  }else{
    for(let i=0;i<3;i++){
      const z=-.12+i*.025,y=.112+i*.008;
      b.cord([boot(-.045,y-.011,z),boot(0,y,z),boot(.045,y-.011,z)],.005,id==='meteor-mail'?brass:cream);
    }
  }
}
