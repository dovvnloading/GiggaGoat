import {Tailor,ivory,ink,wave,rigid,type Point} from './CostumeTailor';
const {sin,cos,PI}=Math;
const moss=0x448842,leaf=0x70b34a,fern=0x28613a,pear=0xb8df72,butter=0xffda81;
const orange=0xf77c36,paprika=0xbb4331,plum=0x542937;
const gel=0x83e942,mint=0xcbff74,pool=0x18b594,violet=0x432c71;

// Rounded orange plates repeat from the padded crest to the tail tip.
function plate(b:Tailor,x:number,y:number,z:number,r:number,back=false){
  b.loft([[-.2,0,0,.19,.44],[.06,0,0,.24,.52],[.53,0,.09,.18,.37],
    [.9,0,.23,.09,.17],[1,0,.29,.02,.04]],orange,
    (u,h,d)=>back?[x+u*r,y-d*r,z+h*r]:[x+u*r,y+h*r,z+d*r],16);
}
export function rexHood(b:Tailor){
  const rim=(a:number):Point=>[.13*sin(a),1.697+.143*cos(a),-.167+.052*sin(a)**2-.018*cos(a)];
  b.grid(56,6,plum,(a,t)=>{
    const [x,y,z]=rim(a);
    return [x*(.66+.34*t),1.68+(y-1.68)*(.65+.35*t),-.036+(z+.036)*t];
  });
  b.grid(56,9,leaf,(a,t)=>{
    const [x,y,z]=rim(a);
    return [x*(1+.54*t),1.697+(y-1.697)*(1+.49*t)+.017*t,z*(1-t)-.076*t-.03*sin(t*PI)];
  });
  b.grid(56,19,moss,(a,t)=>{
    const f=cos(PI*t/2);
    return [.2002*sin(a)*f,1.714+.21307*cos(a)*f,-.076+.281*sin(PI*t/2)];
  });
  b.ring(rim,.014,paprika);
  b.oval([0,1.551,-.112],[.132,.038,.081],butter,[.12,0,0],32);
  b.oval([0,1.878,-.032],[.202,.153,.191],moss,[0,0,0],32);
  for(const [y,z,r] of [[2.01,-.037,.084],[1.999,.04,.079],[1.962,.119,.071],[1.897,.165,.055]] as const)
    plate(b,0,y,z,r);
  // Broad stuffed snout, a contrasting lip and staggered milk teeth.
  b.loft([[-.363,0,1.872,.036,.018],[-.35,0,1.867,.115,.052],[-.309,0,1.868,.165,.077],
    [-.24,0,1.863,.178,.077],[-.148,0,1.879,.161,.086],[-.074,0,1.88,.128,.078]],
    leaf,(x,z,y)=>[x,y,z],36,true);
  b.oval([0,1.809,-.243],[.172,.028,.111],plum,[0,0,0],32);
  b.ring(a=>[.171*sin(a),1.812-.009*sin(a)**2,-.241-.111*cos(a)],.011,butter);
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const a=.18+i*.36,h=i===2?.063:i===1?.044:.033;
      b.loft([[-h,0,0,.002,.003],[-h+.008,0,0,.009,.008],[.007,0,0,.023,.016]],ivory,
        (x,y,z)=>[s*.15*sin(a)+x,y+1.799,z-.238-.097*cos(a)],12);
    }
    b.oval([s*.09,1.91,-.328],[.032,.021,.018],moss,[-.24,-s*.28,0]);
    b.oval([s*.09,1.917,-.339],[.018,.012,.01],fern,[-.24,-s*.28,0]);
    const eye=(d:number,h:number,z:number):Point=>[s*(.143+d),1.94+h,-.145+z];
    b.oval(eye(0,0,0),[.068,.079,.07],fern);
    b.oval(eye(.009,0,-.014),[.066,.072,.065],butter,[0,0,0],24);
    b.oval(eye(.027,.003,-.045),[.044,.055,.043],ink,[0,0,0],24);
    b.oval(eye(.029,.024,-.082),[.012,.014,.009],ivory);
    b.oval(eye(.049,-.004,-.083),[.005,.005,.004],ivory);
    b.cord([eye(-.046,.037,-.039),eye(.007,.073,-.02),eye(.056,.049,.005)],.013,leaf);
    for(let i=0;i<3;i++){
      const y=1.755-i*.057;
      b.cord([[s*.197,y,-.057],[s*.202,y+.005,-.025],[s*.194,y+.02,.002]],.009,pear);
    }
    for(let i=0;i<4;i++){
      const a=1.73+i*.226,[x,y,z]=rim(s*a);
      b.loft([[-.006,0,0,.014,.01],[.012,0,0,.011,.007],[.023,0,0,.003,.002]],ivory,
        (u,w,d)=>[x-w*s*sin(a)+u*cos(a),y-w*cos(a)-u*s*sin(a),z+d-.011],12);
    }
  }
}
export function rexBack(b:Tailor){
  for(let i=0;i<4;i++)plate(b,0,.154-i*.098,-.006,.113+.045*sin(i*1.26),true);
  for(const s of [-1,1])for(let i=0;i<3;i++){
    const y=.1-.11*i;
    b.cord([[s*.039,y,.009],[s*.084,y-.015,-.002],[s*.119,y-.041,-.027]],.012,pear);
  }
}
export function rexTail(b:Tailor){
  b.bind=rigid('Hips');
  b.loft([[.118,0,-.034,.046,.049],[.168,0,-.012,.074,.074],[.237,0,.029,.092,.081],[.285,0,.057,.094,.086],
    [.447,0,.087,.071,.063],[.599,0,.055,.052,.047],[.725,0,-.02,.031,.034],
    [.791,0,-.105,.012,.014],[.798,0,-.12,.003,.003]],moss,(x,z,y)=>[x,.902-y,z],28);
  for(const [y,z,r] of [[.939,.286,.078],[.894,.394,.079],[.873,.502,.072],[.888,.6,.064],[.93,.681,.048]] as const)
    plate(b,0,y,z,r);
  for(const s of [-1,1])b.cord([[s*.085,.877,.222],[s*.083,.801,.339],[s*.052,.794,.523],[s*.023,.885,.72]],.009,pear);
}
export function slimeBack(b:Tailor){
  // A jelly passenger with a sling stretched between its antennae.
  b.oval([0,-.035,.07],[.172,.183,.128],pool,[0,0,0],28);
  b.oval([0,-.034,.105],[.163,.17,.128],gel,[0,0,0],32);
  for(const s of [-1,1]){
    b.cord([[s*.089,.057,.122],[s*.125,.13,.15],[s*.131,.182,.164]],.028,pool);
    b.oval([s*.13,.178,.167],[.04,.035,.038],mint);
    b.cord([[s*.13,.183,.19],[s*.088,.152,.217],[s*.03,.146,.218]],.009,orange);
    b.oval([s*.061,.004,.218],[.033,.041,.017],ivory);
    b.oval([s*.058,.009,.231],[.018,.026,.009],violet);
    b.oval([s*.055,.018,.24],[.006,.007,.003],ivory);
    b.oval([s*.093,-.041,.203],[.023,.01,.008],butter);
    for(let i=0;i<2;i++)b.oval([s*(.041+i*.064),-.17+i*.032,.123],[.05,.064,.065],gel);
  }
  b.oval([0,.145,.218],[.048,.028,.021],violet);
  b.cord(wave(12,t=>[.064*(t-.5),-.042-.019*sin(t*PI),.232]),.006,violet);
}
