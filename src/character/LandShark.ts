import {Tailor,interpolate,wave,sea,lagoon,sky,deep,ink,cream,ivory,gold,coral,red,smooth,type Point} from './CostumeTailor';
const {sin,cos,PI}=Math;
// The opening turns back into the hood inside the coral lip. The inner
// liner ends behind the cheeks, so there is no view through to the neck.
export function sharkCowl(){
  const b=new Tailor();
  const rim=(a:number):Point=>[.128*sin(a),1.697+.142*cos(a),-.167+.052*sin(a)**2-.018*cos(a)];
  const liner=(a:number):Point=>[.085*sin(a),1.68+.094*cos(a),-.046+.024*sin(a)**2];
  const outer=(a:number):Point=>[.199*sin(a)*(1-.14*smooth(-cos(a),.23,.88)),1.72+.25*cos(a),-.088-.031*cos(a)];
  const between=(p:Point,q:Point,t:number):Point=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];
  b.grid(64,5,deep,(a,t)=>between(liner(a),rim(a),t));
  b.grid(64,8,cream,(a,t)=>{
    const [x,y,z]=between(rim(a),outer(a),t);
    return [x,y,z-.018*sin(PI*t)];
  });
  b.grid(64,22,sea,(a,t)=>{
    const [x,y,z]=outer(a),p=t*(PI/2+.15)-.15;
    return [x*cos(p)/cos(.15),1.72+(y-1.72)*cos(p)/cos(.15),z*(1-t)+.207*sin(t*PI/2)];
  });
  b.ring(rim,.015,coral);
  b.ring(a=>{const [x,y,z]=rim(a);return [x*.945,1.681+(y-1.681)*.946,z+.009];},.009,red);
  b.oval([0,1.551,-.089],[.128,.034,.07],cream,[.18,0,0],28);
  // Stuffed, two-tone bill. The lower edge is the upper jaw.
  b.oval([0,1.864,-.141],[.199,.092,.155],cream,[.05,0,0],36);
  b.oval([0,1.903,-.129],[.202,.116,.168],lagoon,[.06,0,0],40);
  b.cord(wave(28,t=>{const a=(t-.5)*2.85;return [.196*sin(a),1.836-.024*sin(a)**2,-.141-.147*cos(a)];}),.012,coral);
  // Rounded fleece teeth, set into the upper and side seams.
  for(let i=-4;i<=4;i++){
    const a=i*.298,h=.043+(i%2===0?.010:0);
    const x=.175*sin(a),z=-.145-.115*cos(a),y=1.819-.026*sin(a)**2;
    b.loft([[-h,0,0,.001,.001],[-h+.004,0,0,.006,.005],[-.014,0,0,.017,.01],[.012,0,0,.021,.011]],
      ivory,(u,w,d)=>[x+u*cos(a)+d*sin(a)+w*.15*sin(a),y+w,z+u*sin(a)-d*cos(a)],14);
  }
  for(const s of [-1,1]){
    // Sculpted inset eye patches with large pupils and two glints.
    b.oval([s*.154,1.9,-.143],[.059,.067,.069],deep,[0,0,0],28);
    b.oval([s*.161,1.904,-.151],[.056,.062,.064],cream,[0,0,0],28);
    b.oval([s*.184,1.907,-.181],[.042,.051,.045],ink,[0,0,0],24);
    b.oval([s*.198,1.927,-.218],[.012,.013,.009],ivory);
    b.oval([s*.205,1.899,-.218],[.005,.005,.004],ivory);
    b.oval([s*.069,1.918,-.282],[.014,.008,.007],deep,[.28,-s*.32,s*.17]);
    for(let k=0;k<3;k++){
      const z=-.044+.04*k;
      b.cord(wave(6,t=>{
        const y=1.771-.087*t,zz=z-.011*sin(t*PI);
        return [s*(.199*Math.sqrt(1-((y-1.72)/.25)**2-(Math.max(0,zz+.045)/.27)**2)),y,zz];
      }),.0055,deep);
    }
    for(const [a,h] of [[1.07,.028],[1.38,.026],[1.69,.023],[2,.022],[2.31,.019]] as const){
      const [x,y,z]=rim(a*s);
      b.loft([[-h,0,0,.001,.001],[-h+.006,0,0,.005,.005],[.002,0,0,.013,.009]],ivory,
        (u,w,d)=>[x+w*sin(a)*s+u*cos(a),y+w*cos(a)-s*u*sin(a),z+d-.009],12);
    }
    for(let i=0;i<5;i++){
      const a=1.08+i*.145;
      const [x,y,z]=outer(a*s);
      b.oval([x*.986,y+.034,z+.024],[.006,.009,.009],sky);
    }
  }
  // Dorsal crest running into the centre seam.
  b.loft([[1.885,0,.018,.021,.052],[1.957,0,.021,.035,.093],[2.016,0,.039,.031,.075],[2.065,0,.076,.021,.043],
    [2.099,0,.11,.01,.017],[2.104,0,.119,.002,.002]],sea);
  for(let i=0;i<18;i++){
    const a=(i-8.5)*.11+PI;
    const [x,y,z]=between(rim(a),outer(a),.42);
    b.oval([x,y,z-.017],[.005,.002,.003],coral,[0,0,-a],8);
  }
  const g=b.finish();
  g.translate(0,-1.770382,0);
  return g;
}

// The dorsal fin folds away with the sail. The tail stays on the pelvis.
export function sharkDorsal(){
  const b=new Tailor();
  b.loft([[0,0,0,.037,.159],[.082,0,.004,.055,.138],[.167,0,.038,.044,.097],
    [.245,0,.095,.026,.059],[.294,0,.149,.014,.027],[.301,0,.162,.004,.005]],sea,
    (x,z,y)=>[x,.012-y,z-.043]);
  const profile=interpolate([[0,0,0,.037,.159],[.082,0,.004,.055,.138],[.167,0,.038,.044,.097],
    [.245,0,.095,.026,.059],[.294,0,.149,.014,.027],[.301,0,.162,.004,.005]]);
  b.cord(wave(24,t=>{const [z,,y,,h]=profile(.15+t*.8);return [0,.012-y+h,z-.043];}),.005,sky);
  return b.finish();
}
