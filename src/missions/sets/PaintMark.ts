import * as T from 'three';

const vertex = /* glsl */`varying vec2 mk;`, head = /* glsl */`
varying vec2 mk; uniform float fill; uniform float peak; uniform float grain; uniform float wet; uniform float now; uniform vec3 paint; uniform float number; uniform float feet; uniform vec2 plank;
float mh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float mn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mh(i),mh(i+vec2(1.,0.)),f.x),mix(mh(i+vec2(0.,1.)),mh(i+vec2(1.,1.)),f.x),f.y);}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
// A cloven hoof, or the sole of a shoe.
float hoofprint(vec2 p){float s=1.;p.x=abs(p.x);vec2 q=(p-vec2(.062,0.))*mat2(.985,-.17,.17,.985);return (length(q/vec2(.05,.13+.02*q.y))-1.)*.05;}
float sole(vec2 p){float w=mix(.062,.085,smoothstep(-.02,.1,p.y));return min((length((p-vec2(0.,.07))/vec2(.08,.13))-1.)*.08,(length((p+vec2(0.,.13))/vec2(.062,.075))-1.)*.062);}
`, body = /* glsl */`
{
  vec2 p=mk;float r=length(p),turn=fract(atan(p.x,p.y)/6.2831853+1.),edge=(mn(vec2(turn*40.,1.))-.5)*.03;
  // Which way the boards run: the grain breaks up anything put on them.
  vec2 g=mat2(cos(grain),-sin(grain),sin(grain),cos(grain))*p;float wood=.6*mn(vec2(g.x*46.,g.y*2.2))+.4*mn(vec2(g.x*130.,g.y*6.)),dust=mn(p*70.)*.5+mn(p*150.)*.5;
  float a=0.;vec3 c=vec3(.95,.93,.88);
  // Chalk: two rings drawn by hand, a cross to stand on, a number, and where to put your feet.
  float hand=.012*sin(turn*19.+1.)+.008*sin(turn*44.),line=1.-smoothstep(.007,.016,abs(r-.955-hand));line=max(line,(1.-smoothstep(.006,.014,abs(r-.665+hand)))*.85);
  float cross=min(seg(p,vec2(-1.09,.01),vec2(-.86,0.)),min(seg(p,vec2(1.09,.0),vec2(.86,.012)),min(seg(p,vec2(0.,1.09),vec2(.01,.86)),seg(p,vec2(0.,-1.09),vec2(-.01,-.86)))));line=max(line,1.-smoothstep(.007,.017,cross));
  float tally=9.;for(int i=0;i<3;i++)if(float(i)<number)tally=min(tally,seg(p,vec2((float(i)-(number-1.)*.5)*.075-.01,.46),vec2((float(i)-(number-1.)*.5)*.075+.012,.59)));line=max(line,1.-smoothstep(.009,.02,tally));
  float print=feet>.5?min(sole((p-vec2(.115,-.02))*mat2(.99,-.12,.12,.99)),sole((p+vec2(.115,.02))*mat2(.99,.12,-.12,.99))):min(min(hoofprint(p-vec2(.2,.26)),hoofprint(p-vec2(-.2,.26))),min(hoofprint(p-vec2(.2,-.3)),hoofprint(p-vec2(-.2,-.3))));
  line=max(line,1.-smoothstep(.006,.014,abs(print)));line=max(line,(1.-smoothstep(-.004,.0,print))*.35);
  a=line*smoothstep(.2,.5,dust*.65+wood*.5)*.92;
  // The marks themselves: a thin coat of old paint under the chalk, worn along the grain.
  float band=smoothstep(.675+edge,.7+edge,r)*(1.-smoothstep(.91+edge,.935+edge,r)),coat=band*.34*smoothstep(.3,.62,wood+.25*dust);if(coat>a*.6){c=mix(paint*.8+.12,c,clamp(a/max(coat,.001)-.6,0.,1.));a=max(a,coat);}
  // Wet paint runs round as the pose is held, with a fat lip at the front. Let go and it runs back in drips.
  float lead=.018*sin(r*60.)+.012*(mn(p*22.)-.5),on=(1.-smoothstep(fill-.008,fill+.004,turn+lead*step(fill,.985)))*step(.001,fill),left=(1.-smoothstep(peak-.01,peak,turn))*step(fill,turn),beads=smoothstep(.5+.3*(1.-wet),.56+.3*(1.-wet),mn(vec2(turn*64.,r*11.)));
  float runs=0.;for(int i=0;i<3;i++){float n=26.+float(i)*11.,q=turn*n+float(i)*.37,id=floor(q),h=mh(vec2(id,float(i)));float far=.925+.16*h*h,w=abs(fract(q)-.5)*6.2831853/n*r,z=smoothstep(.0,.012,.017+.006*h-w)*step(r,far)*step(.88,r);float tip=length(vec2(w,r-far));runs=max(runs,max(z,1.-smoothstep(.016,.022,tip))*step(.45,h));}
  float full=on*max(band,runs)+left*beads*max(band,runs*.6);full=clamp(full,0.,1.);
  if(full>.01){float brush=mn(vec2(r*70.,turn*9.));c=mix(c,paint*(.82+.3*brush),smoothstep(.1,.6,full));a=max(a,full*(.93+.07*brush));wetness=full;thick=full*(.6+.4*brush)*(1.-smoothstep(.0,.05,abs(turn-fill))*.35);}
  // Paint stops at the gaps between boards, and each board has soaked up its own share.
  if(plank.x>0.){float b=(plank.y-p.y)/plank.x,seam=.5-abs(fract(b)-.5),soft=max(fwidth(b),.004);a*=smoothstep(.019-soft*.5,.019+soft*.5,seam)*(.86+.14*mh(vec2(floor(b),3.)));}
  if(a<.02)discard;diffuseColor=vec4(c,a);
}`;
const PAINTS = [0x1f6fe0, 0xe8362c, 0xffb21a];
/** One of the Painter's marks: chalked and painted straight on the boards, about a metre each way. */
export class PaintMark {
  readonly mesh: T.Mesh; private readonly u = { fill: { value: 0 }, peak: { value: 0 }, grain: { value: 0 }, wet: { value: 1 }, now: { value: 0 }, paint: { value: new T.Color() }, number: { value: 1 }, feet: { value: 0 }, plank: { value: new T.Vector2() } };
  /** `grain` turns the wood grain from front-to-back. `plank` is how wide the boards are and how far along them the mark sits. */
  constructor(index: number, grain: number, plank?: readonly [width: number, along: number], readonly colour = PAINTS[index % PAINTS.length]!) {
    const m = new T.MeshPhysicalMaterial({ transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, clearcoat: 1, clearcoatRoughness: .3 }), u = this.u; u.paint.value.set(colour); u.number.value = index % 3 + 1; u.grain.value = grain; if (plank) u.plank.value.set(...plank);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vertex).replace('#include <begin_vertex>', '#include <begin_vertex>\nmk=vec2(position.x,-position.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + head).replace('#include <map_fragment>', 'float wetness=0.;float thick=0.;\n' + body).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.2,wetness);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);float hx=clamp(dFdx(thick)*.03,-.0016,.0016),hy=clamp(dFdy(thick)*.03,-.0016,.0016);float calmEdge=1.-smoothstep(.06,.22,fwidth(thick));hx*=calmEdge;hy*=calmEdge;vec3 r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2));}')
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\nclearcoatNormal=normal;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=wetness;');
    }; m.customProgramCacheKey = () => 'painter mark';
    this.mesh = new T.Mesh(new T.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), m); this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; this.mesh.name = 'painter mark';
  }
  /** `held` runs from 0 to 1. `roman` draws shoes instead of hooves. */
  update(dt: number, held: number, roman: boolean): void {
    const { u } = this; u.feet.value = roman ? 1 : 0; if (held >= u.fill.value) { u.fill.value = held; u.peak.value = Math.max(u.peak.value, held); u.wet.value = 1; if (held >= u.peak.value) u.peak.value = held; } else { u.fill.value = held; u.wet.value = Math.max(0, u.wet.value - dt * .45); if (!u.wet.value) u.peak.value = held; }
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); }
}
