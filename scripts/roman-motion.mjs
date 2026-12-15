// Local joint angles, in radians. Positive pitch swings a hanging limb forward.
// Each side is half a cycle apart. Arm and leg rotations are counter-phased.
const { sin, cos, PI, max } = Math;
const tau = 2 * PI;
// Hermite interpolation through drive, contact, compression, toe-off,
// extension, heel lift and recovery. Each column advances 1/8 stride.
const sprint = {
  thigh: [1.13,.71,.27,-.24,-.55,-.22,.67,1.14],
  knee:  [-.83,-.54,-.68,-.52,-.67,-1.69,-2.04,-1.49],
  shoe:  [.14,.063,-.032,-.48,-1.05,-1.18,-.83,-.32],
  toe:   [0,0,0,.41,.22,0,0,0],
};
function cycle(samples,t) {
  const x=t*samples.length,i=Math.floor(x),u=x-i;
  const at=j=>samples[(i+j+samples.length)%samples.length];
  const a=at(-1),b=at(0),c=at(1),d=at(2);
  return b+.5*u*((c-a)+u*((2*a-5*b+4*c-d)+u*(3*(b-c)+d-a)));
}
function pose(clip,t) {
  const phase = tau*t, breath = sin(phase);
  const run = clip==='Run', walk = clip==='Walk', stride = run||walk;
  const jump=clip==='Jump', climb=clip==='Climb', glide=clip==='Glide', sit=clip==='Ride', flop=clip==='Flop';
  const pulse=(peak,width)=>Math.exp(-(((t-peak)/width)**2));
  const shove=clip==='Barge'?pulse(.46,.19)-.38*pulse(.17,.12):0;
  const call=clip==='Hiccup'?pulse(.42,.20)+.38*pulse(.74,.11):0;
  const tuck=jump?sin(PI*t):0;
  const land=clip==='Land'?pulse(.3,.27):0;
  const sway=stride?sin(phase-.55):0;
  const bob=walk?.023:0;
  const pitch=run?-.20:walk?-.072:climb?-.20:sit?-.08:glide?-.4:-.018;
  const twist=(run?.14:.095)*sway;
  const idleLook=clip==='Idle'? .33*pulse(.34,.11)-.22*pulse(.69,.09):0;
  const p={
    offset:[.025*sway, bob*(1-cos(phase*2-.35))*.5-.012-.106*land+.024*call+(run?.054*cos(phase*2):0),0],
    Hips:[0,twist,.035*sway],
    Spine:[pitch*.55-.30*shove-.23*land+.105*call,-twist,flop?.18*breath:0],
    Chest:[pitch*.45+.017*breath-.24*shove-.12*land+.09*call,-twist-.4*shove,.024*breath-.06*call],
    Neck:[-pitch*.36-.06*land,.3*idleLook,0],
    Head:[-pitch*.5+.032*sin(phase+.4)+.22*shove+.22*call-.10*tuck+.16*land,.74*idleLook+twist+.32*shove,.048*sin(phase-.8)-.13*call],
    Jaw:[-.13*call-.028*tuck,0,0],
  };
  for (const sign of [1,-1]) {
    const s=sign===1?'R':'L', a=phase+(sign<0?PI:0);
    const swing=cos(a), trailing=max(0,-sin(a)), passing=max(0,sin(a));
    let hip=.061,knee=-.112,ankle=.051,roll=-.046*sign;
    let arm=-.105+.04*breath, out=.19+.025*cos(phase), elbow=.245+.035*breath;
    let curl=.27, shrug=.02;
    const step=a/tau;
    if(run){
      hip=cycle(sprint.thigh,step);
      knee=cycle(sprint.knee,step);
      ankle=cycle(sprint.shoe,step)-hip-knee;
      arm=-.97*cos(a+.16)-.36;
      elbow=1.4-.31*swing;
      out=.28+.36*max(0,cos(a+.16));curl=.94;shrug=.045*swing;
    }
    if(walk){
      hip=.48*swing+.13;
      knee=-.18-.66*trailing**2-.14*passing;
      ankle=-(hip+knee)*.83-.47*max(0,-cos(a+.56));
      arm=-.56*swing-.23;
      elbow=.50-.18*swing;
      out=.20+.28*max(0,swing);curl=.48;shrug=.045*swing;
    }
    if(jump){
      hip+=tuck*(.98+.55*sign);knee-=tuck*(1.32-.29*sign);ankle+=.21*tuck;
      arm+=tuck*(.29-1.24*sign);out+=.77*tuck;elbow+=.39*tuck;shrug+=.14*tuck;
    }
    if(climb){
      hip=.97+.58*swing;knee=-1.18-.68*swing;ankle=.26;
      arm=2.12-.64*swing;elbow=.79+.47*swing;out=.91;shrug=.18-.10*swing;
    }
    if(glide){
      out=1.48+.09*breath;arm=.38;elbow=.14;hip=-.17+.13*sign;knee=-.51+.15*breath;ankle=.06;
    }
    if(sit){
      hip=1.53;knee=-1.41;ankle=-.09;arm=.56;elbow=.78;out=.13;curl=.72;
    }
    if(flop){
      hip=.57+.63*sin(a);knee=-.97+.57*cos(a);ankle=.21*breath;
      out=1.33+.64*sin(a);arm=1.05*cos(a);elbow=.85+.64*sin(a);roll=.28*sign;
    }
    hip+=.59*land;knee-=1.03*land;ankle+=.44*land;
    arm-=.62*land;out+=.54*land;
    arm+=shove*(sign>0?1.45:-.86)+call*(sign>0?.42:-.41);
    // Leave room for the panniers on both the wind-up and the follow-through.
    out+=.42*Math.abs(shove)+.28*call;
    elbow+=call*(sign>0?1.64:.49);curl+=.71*shove;
    p['Thigh'+s]=[hip,0,roll];
    p['Knee'+s]=[knee,0,0];
    p['Ankle'+s]=[ankle,-.075*sign,0];
    p['Toe'+s]=[run?cycle(sprint.toe,step):walk?.32*max(0,-swing):0,0,0];
    p['Collar'+s]=[0,.04*sign*sway,sign*shrug];
    p['Arm'+s]=[arm,0,sign*(out-PI/2)];
    p['Elbow'+s]=[0,sign*elbow,0];
    p['Wrist'+s]=[.06*sign,.02*sign,-sign*.082];
    for(const [i,d] of ['Thumb','Index','Middle','Ring','Little'].entries()){
      const flex=i?curl*(.67+i*.092):curl*.38;
      p[d+s]=[0,sign*(i?0:-.23),-sign*flex];
      p[d+'Tip'+s]=[0,0,-sign*flex*1.17];
    }
  }
  return p;
}
export const performanceClips = Object.entries({
  Idle:4.6,Walk:.91,Run:.63,Jump:1,Land:.28,Climb:1.1,Glide:1.7,
  Barge:.48,Hiccup:.7,Ride:2.3,Flop:1.36,
}).map(([name,duration])=>[name,duration,t=>pose(name,t)]);
