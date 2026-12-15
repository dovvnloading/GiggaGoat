import {interpolate,wave,type Tailor,type Point} from './CostumeTailor';

const {sin,cos,PI,max}=Math;
const pearl=0xfff4d9, cream=0xf5e9cc, dusk=0x39305b, plum=0x594476;
const lilac=0xbea1d1, mint=0xa4f5dc, seafoam=0x46b7af, rose=0xf18f93;

// The little ghost's face is stitched onto the dome. Follow the double
// curvature of the fabric so the cheeks and pupils stay flush in profile.
export function ghostHood(b:Tailor){
  const rim=(a:number):Point=>[.128*sin(a),1.697+.142*cos(a),-.167+.052*sin(a)**2-.018*cos(a)];
  const outside=(a:number):Point=>{
    const up=max(0,cos(a)),down=max(0,-cos(a));
    return [(.199-.031*down*down)*sin(a),1.72+.25*cos(a)+.084*up**3,-.088-.032*cos(a)];
  };
  const silk=(a:number,t:number,d=0):Point=>{
    const [x,y,z]=rim(a),[u,v,w]=outside(a);
    const roll=sin(PI*t);
    return [x+(u-x)*t+.013*roll*sin(a),y+(v-y)*t,
      z+(w-z)*t-(.026+.047*max(0,cos(a)))*roll-d];
  };
  b.grid(64,6,dusk,(a,t)=>{
    const [x,y,z]=rim(a);
    return [x*(.62+.38*t),1.68+(y-1.68)*(.66+.34*t),z*t+(-.046+.024*sin(a)**2)*(1-t)];
  });
  b.grid(80,20,pearl,silk);
  b.grid(80,22,pearl,(a,t)=>{
    const [x,y,z]=outside(a),p=t*PI/2;
    const ripple=.006*sin(7*a+.8*t)*sin(PI*t)*(1-cos(a));
    return [(x+ripple*sin(a))*cos(p),1.72+(y-1.72)*cos(p),z*cos(p)**2+.203*sin(p)];
  });
  b.ring(rim,.012,plum);
  b.ring(a=>silk(a,.125,.002),.0055,mint);
  b.oval([0,1.549,-.091],[.122,.035,.067],cream,[.19,0,0],24);
  // A knotted corner folds over the crown.
  b.loft([[2.008,0,-.028,.067,.064],[2.043,.017,-.009,.063,.055],
    [2.076,.044,.011,.046,.037],[2.09,.074,.028,.027,.022],
    [2.095,.104,.041,.004,.004]],pearl);
  const applique=(a:number,t:number,w:number,h:number,d:number,c:number)=>{
    b.grid(24,6,c,(u,r)=>silk(a+w*r*sin(u),t+h*r*cos(u),d+.003*(1-r*r)));
  };
  for(const s of [-1,1]){
    const a=s*.456;
    applique(a,.52,.232,.219,.002,lilac);
    applique(a,.52,.195,.196,.006,dusk);
    applique(a-.046,.599,.060,.055,.011,mint);
    applique(a+.060,.483,.026,.023,.011,pearl);
    applique(s*.78,.39,.116,.073,.004,rose);
    for(let i=0;i<7;i++){
      const theta=s*(1.23+.226*i);
      b.cord(wave(3,t=>silk(theta+.105*t,.291,.003)),.0025,lilac);
    }
  }
  applique(0,.309,.108,.092,.004,plum);
  applique(0,.268,.068,.036,.009,rose);
}

export function ghostDrape(b:Tailor){
  // The closed lining meets both legs. Its hem is recessed behind the
  // folded sheet so Roman can lift either knee without exposing the waist.
  b.loft([[.754,0,0,.042,.039],[.783,0,.003,.125,.096],[.834,0,.003,.199,.137],
    [.924,0,0,.202,.14],[.98,0,0,.18,.126]],lilac);
  const profile=interpolate([
    [.856,0,.006,.215,.154],[.923,0,.002,.207,.153],[1.048,0,-.005,.188,.156],
    [1.167,0,0,.171,.15],[1.31,0,.001,.202,.144],[1.407,0,.008,.217,.138],
    [1.461,0,.012,.22,.121],[1.494,0,.007,.179,.109],[1.517,0,.002,.123,.099],
    [1.591,0,0,.1,.092]]);
  const sheet=(a:number,t:number,d=0):Point=>{
    const [y,,z,w,h]=profile(t);
    const fall=(1-t)**3;
    const scallop=cos(9*a+.53*sin(3*a)+1.8*t);
    const fold=(.004+.009*fall)*scallop*(1-t)+d;
    return [(w+fold)*sin(a),y-fall*(.038*scallop+.027*max(0,-cos(a))),
      z-(h+fold+.026*fall*max(0,-cos(a)))*cos(a)];
  };
  b.grid(96,42,pearl,sheet);
  // All rows of piping stay on the moving hem, including the low points.
  for(const [t,c,r] of [[0,plum,.007],[.025,mint,.005],[.059,lilac,.003]] as const)
    b.cord(wave(95,i=>sheet(i*PI*2*95/96,t,.002)),r,c,true,144);
  // A wonky patch on each side, worked directly into the pleats.
  for(const [a,t,c] of [[-.59,.22,lilac],[.73,.284,seafoam],[2.54,.191,lilac]] as const){
    const patch=(u:number,v:number,d:number)=>sheet(a+.288*u-.082*v,t+.082*v+.018*u,d);
    b.grid(12,8,c,(u,v)=>patch(u/PI-1,v*2-1,.003),false);
    for(const s of [-1,1])for(let i=0;i<4;i++){
      const x=i*.48-.84;
      // Flat embroidery follows the fold without a separate tube per stitch.
      b.grid(3,1,dusk,(u,v)=>patch(x+.27*u/(2*PI),.8*s+.062*(v-.5),.005),false);
      b.grid(1,3,dusk,(u,v)=>patch(.82*s+.062*(u/(2*PI)-.5),x+.27*v,.005),false);
    }
  }
  // Lavender shoulder capelet with a mint blanket edge.
  const mantle=(a:number,t:number):Point=>{
    const r=.01+.014*(1-t);
    return [(.169+r-.048*t)*sin(a),1.452+.101*t-.011*(1-t)*cos(9*a),
      .005-(.134+r-.042*t)*cos(a)];
  };
  b.grid(72,9,lilac,mantle);
  b.cord(wave(71,i=>mantle(i*PI*2*71/72,0)),.006,mint,true,96);
}

// A pocket-sized copy of the hood on the back. The silhouette is visible
// from the chase camera and gives way to the flight plate when gliding.
export function ghostBack(b:Tailor){
  b.oval([0,.014,.001],[.115,.12,.029],plum,[0,0,0],32);
  b.oval([0,.014,.009],[.106,.11,.027],dusk,[0,0,0],32);
  b.ring(a=>[.109*sin(a),.014+.113*cos(a),.013],.005,mint);
  const little=(x:number,t:number):Point=>[
    x*(.055-.009*t+.006*cos(t*PI*2)),
    -.04+.083*t+.01*cos(x*PI*2)*(1-t),.038-.007*x*x];
  b.grid(28,6,pearl,(a,t)=>little(a/PI-1,t),false,true);
  b.oval([0,.038,.032],[.051,.054,.011],pearl);
  for(const s of [-1,1]){
    b.oval([s*.022,.044,.044],[.009,.015,.005],dusk);
    b.oval([s*.035,.024,.041],[.009,.005,.003],rose);
    b.oval([s*.058,.01,.029],[.023,.012,.008],pearl,[0,0,s*.73]);
    b.oval([s*.021-.002,.049,.049],[.003,.004,.002],mint);
  }
  b.oval([0,.022,.043],[.006,.008,.003],plum);
}
