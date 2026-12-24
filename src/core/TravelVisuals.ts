import * as T from 'three';
import { WHEELS } from '../character/RomanDriver';
import { MeshoptSimplifier } from 'meshoptimizer';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { formPanels, type Form } from '../world/panel-form';
import { lacquer } from '../world/vehicle-finish';
import { shadeRelief } from '../world/painted-relief';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boardwalkBerths } from '../world/boardwalk';
import type { IslandData, Vec3 } from '../world/types';
import { midwayModel, type RideModel } from './MidwayModels';
import { isMidway, type MidwayId } from './MidwayRides';
import { RollerPaint } from './RollerPaint';
import { Headlights } from '../missions/cars/Headlights';
import { SwapDust } from '../missions/cars/SwapDust';
import { CAR_IDS } from '../missions/catalogue';
import { canThin, thin } from '../missions/thin';
import { familyOf, shadeAfter, shadeFirst } from '../missions/Lighter';
import { IslandTravel, rideIds, type CraftPose, type Ride } from './IslandTravel';

const cream = 0xffe6b4,
  blue = 0x1b6875,
  dark = 0x293c43,
  brass = 0xd9a14d,
  wood = 0x9a6240,
  red = 0xc64640;
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
interface WakeSample { x: number; y: number; z: number; heading: number; speed: number; age: number }
const WAKE_SAMPLES = 40, WAKE_STEP = 0.08, WAKE_LIFE = 3.1;
// Three ribbons of WAKE_SAMPLES segments (the live hull point plus the stored path), two triangles each.
const WAKE_VERTS = 3 * WAKE_SAMPLES * 6;

/** Bake each rigid assembly into one vertex-coloured draw. Wheels, burner and propeller move separately. */
class Assembly {
  private parts: T.BufferGeometry[] = [];
  profile?: Form;
  add(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, s = [1, 1, 1], rotation = new T.Quaternion()) {
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    flat.deleteAttribute('uv');
    flat.applyMatrix4(new T.Matrix4().compose(v(x, y, z), rotation, v(s[0]!, s[1]!, s[2]!)));
    const col = new T.Color(color),
      colors = new Float32Array(flat.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = col.r;
      colors[i + 1] = col.g;
      colors[i + 2] = col.b;
    }
    flat.setAttribute('color', new T.BufferAttribute(colors, 3));
    this.parts.push(flat);
  }
  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(new T.BoxGeometry(w, h, d), color, x, y, z);
  }
  oval(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(new T.SphereGeometry(1, 28, 18), color, x, y, z, [w, h, d]);
  }
  rod(color: number, a: T.Vector3, b: T.Vector3, r: number) {
    const delta = b.clone().sub(a),
      mid = a.clone().lerp(b, 0.5);
    this.add(
      new T.CylinderGeometry(r, r, delta.length(), 14),
      color,
      mid.x,
      mid.y,
      mid.z,
      [1, 1, 1],
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), delta.normalize()),
    );
  }
  panel(color: number, p: number[], q: number[], r: number[], s: number[]) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([...p,...q,...r,...p,...r,...s], 3));
    g.computeVertexNormals();
    this.add(g, color);
  }
  finish(mat: T.Material): T.Mesh {
    const flat = mergeGeometries(this.parts)!;
    const geometry=this.profile ? formPanels(flat,this.profile,.008) : flat;
    if(geometry!==flat)flat.dispose();
    for (const g of this.parts) g.dispose();
    this.parts = [];
    shadeRelief(geometry);
    const mesh = new T.Mesh(geometry, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

function boat(a: Assembly) {
  // Joined keel, chine, rubbing strake and narrow gunwales leave an open cockpit.
  const sections = [
    [-3.3, 0, 0.82],
    [-2.65, 0.82, 0.76],
    [-1.7, 1.15, 0.68],
    [-1.1, 1.21, 0.66],
    [-0.35, 1.25, 0.64],
    [1.35, 1.15, 0.6],
    [2.52, 0.92, 0.59],
  ];
  // Interpolate the waterlines between stations, keeping the cockpit and
  // foredeck endpoints exact. Rake the stem from the keel to the sheer.
  const outline=new T.CatmullRomCurve3(sections.map(([z,w,h])=>v(z!,w!,h!)));
  const lines=outline.getPoints((sections.length-1)*5).map(p=>p.toArray());
  for (let i = 1; i < lines.length; i++) {
    const [z, w, h] = lines[i - 1]!,
      [zz, ww, hh] = lines[i]!;
    for (const side of [-1, 1]) {
      const ring = (s: number, width: number, height: number) => {
        const x = side * width;
        return [
          [0, -.37, s+.392*(1-clamp01((s+3.3)/.91))],
          [x*.74, -.14, s+.24*(1-clamp01((s+3.3)/.91))], [x*.944, height-.22, s],
          [x*.967, height-.18, s], [x, height-.12, s], [x*1.014, height-.08, s],
          [x, height-.04, s], [x, height, s], [x*.82, height, s],
          [x*.82, height-.15, s], [x*.74, -.14, s],
        ];
      };
      const u = ring(z!, w!, h!), end = ring(zz!, ww!, hh!);
      const paints = [dark, blue, brass, blue, cream, cream, wood, wood, dark, blue];
      for (let j = 0; j < paints.length; j++)
        a.panel(paints[j]!, u[j]!, end[j]!, end[j+1]!, u[j+1]!);
      if (zz! <= -1.0999) {
        // Matched planks fan out with the sheer and meet at the stem.
        for (let k=0; k<6; k++) {
          const plank = (t:number, x:number, y:number, d:number) => [side*x*.82*t/6, y+.044*(1-t/6)*x, d];
          a.panel(k===0 ? brass : k%2 ? 0xb77343 : 0xc88650,
            plank(k,w!,h!,z!),plank(k,ww!,hh!,zz!),plank(k+1,ww!,hh!,zz!),plank(k+1,w!,h!,z!));
        }
      }
    }
  }
  // End the strakes against a transom following the chine, without square overhangs.
  for (const side of [-1,1]) {
    a.panel(blue,[0,-.37,2.52],[.681*side,-.14,2.52],[.92*side,.47,2.52],[0,.47,2.52]);
    a.panel(cream,[0,.47,2.52],[.92*side,.47,2.52],[.92*side,.59,2.52],[0,.59,2.52]);
  }
  a.box(wood,0,.59,2.46,1.84,.055,.13);
  a.box(wood, 0, .625, -1.10, 2.01, .095, .072);
  for (const x of [-.72,-.48,-.24,0,.24,.48,.72]) a.box(0xc68955,x,.38,.48,.225,.02,2.88);
  a.box(wood, 0, 0.31, 0.2, 1.7, 0.14, 3.4);
  a.box(cream, 0, 0.55, 1.23, 1.67, 0.28, 0.48);
  a.box(blue, 0, 0.76, 1.43, 1.72, 0.42, 0.16);
  a.box(cream, 0, 0.55, -0.1, 1.06, 0.23, 0.48);
  a.box(wood, 0, 0.83, -0.83, 1.65, 0.2, 0.37);
  a.rod(brass, v(-0.81, 0.86, -0.82), v(-0.72, 1.3, -0.9), 0.045);
  a.rod(brass, v(0.81, 0.86, -0.82), v(0.72, 1.3, -0.9), 0.045);
  a.rod(cream, v(-0.72, 1.3, -0.9), v(0.72, 1.3, -0.9), 0.041);
  // Outboard: transom clamp, two-tone cowling, leg down through the water, cavitation plate,
  // gearcase and skeg, with a tiller reaching forward into the cockpit.
  a.box(dark, 0, 0.74, 2.62, 0.34, 0.2, 0.2);
  for (const x of [-1, 1]) a.rod(brass, v(x * 0.12, 0.86, 2.55), v(x * 0.12, 0.62, 2.55), 0.03);
  a.oval(dark, 0, 0.86, 2.86, 0.27, 0.13, 0.31);
  a.oval(red, 0, 1.01, 2.88, 0.3, 0.24, 0.37);
  a.oval(cream, 0, 1.14, 2.9, 0.25, 0.1, 0.31);
  a.box(cream, 0, 0.98, 3.24, 0.36, 0.05, 0.05);
  a.box(dark, 0, 0.2, 2.92, 0.13, 1.18, 0.21);
  a.box(dark, 0, -0.24, 2.97, 0.34, 0.035, 0.36);
  a.oval(dark, 0, -0.42, 2.95, 0.1, 0.1, 0.27);
  a.box(dark, 0, -0.55, 3.02, 0.03, 0.2, 0.15);
  a.rod(dark, v(0, 0.95, 2.62), v(0, 0.99, 2.06), 0.035);
  a.oval(red, 0, 0.99, 2.0, 0.06, 0.06, 0.12);
  for (const x of [-1, 1]) {
    const rail = [v(0,1.01,-3.24),v(x*.72,.98,-2.65),v(x*1.04,.90,-1.7),v(x*1.08,.85,-1.18)];
    for (let j=1;j<rail.length;j++) {
      const p = rail[j]!;
      a.rod(brass,rail[j-1]!,p,.028);
      a.rod(cream,p,v(p.x,p.y-.24,p.z),.023);
    }
    a.rod(brass,v(.92*x,.56,1.83),v(.92*x,.71,1.83),.04);
    a.rod(cream,v(.92*x,.71,1.66),v(.92*x,.71,2.0),.041);
    a.rod(brass,v(.81*x,.38,-.83),v(.81*x,.82,-.83),.046);
    a.rod(dark,v(x*.79,.72,-2.43),v(x*.79,.79,-2.43),.067);
    a.oval(x<0 ? red : 0x54b79d,x*.79,.816,-2.43,.062,.058,.105);
  }
  a.rod(brass,v(0,.8,-3.24),v(0,1.56,-3.24),.032);
  a.oval(cream,0,1.56,-3.24,.051,.051,.051);
  // A forked burgee, folded off the centreline so it reads from the helm.
  for (const sign of [-1,1]) {
    a.panel(red,[0,1.372,-3.24],[0,1.372+.154*sign,-3.24],[.23,1.33+.138*sign,-2.72],[.085,1.35,-2.92]);
  }
  for (const r of [.167,.218,.269,.32])
    a.add(new T.TorusGeometry(r,.026,6,30).rotateX(Math.PI/2+.084),cream,0,.749,-2.135);
  for (const x of [-.08,.08]) a.rod(brass,v(x,.694,-2.135),v(x,.836,-2.135),.037);
  a.rod(brass,v(-.195,.836,-2.135),v(.195,.836,-2.135),.038);
  helm(a,WHEELS.boat,v(0,.84,-.74),wood);
  for (const x of [-.46,.46]) {
    a.rod(brass,v(x,.84,-.676),v(x,.84,-.63),.082);
    a.rod(dark,v(x,.84,-.632),v(x,.84,-.62),.066);
    a.rod(cream,v(x,.84,-.615),v(x+.024,.884,-.615),.008);
  }
  for (let i=0;i<8;i++) {
    const arc = new T.TorusGeometry(.235,.067,7,5,Math.PI/4).rotateZ(i*Math.PI/4);
    a.add(arc,i%2 ? cream : red,.49,.838,1.536);
  }
}

// The upper and lower wings share a cambered section. Bands follow the
// taper around the leading edge, including the rounded tips and underside.
function wing(a: Assembly, upper: boolean) {
  const span = upper ? 5.19 : 5.04;
  const paint = upper ? blue : cream;
  const sections = [
    [0,1,paint], [.71,.94,paint], [.76,.92,brass], [.79,.90,paint],
    [.83,.89,red], [.89,.85,cream], [.93,.79,brass], [.976,.54,brass], [1,0,brass],
  ] as const;
  const profile = [[-.95,0],[-.92,.07],[-.78,.113],[-.47,.14],[.12,.116],
    [.51,.067],[.91,.012],[.91,-.018],[.21,-.07],[-.55,-.084],[-.87,-.06],[-.95,0]] as const;
  for (const side of [-1,1]) {
    const rings = sections.map(([t,chord])=>profile.map(([z,y])=>[
      side*t*span,(upper ? 3.03 : 1.02)+y*chord+t*t*.09,(upper ? -.72 : -.54)+z*chord+.1*t,
    ]));
    for (let i=1;i<rings.length;i++) {
      const root=rings[i-1]!, tip=rings[i]!;
      for (let j=1;j<profile.length;j++) {
        const color = i<=2 && j===7 ? dark : sections[i]![2];
        if (side<0) a.panel(color,root[j-1]!,tip[j-1]!,tip[j]!,root[j]!);
        else a.panel(color,root[j]!,tip[j]!,tip[j-1]!,root[j-1]!);
      }
    }
    // Paint the roundel on the wing camber, following each change of slope.
    const mark = (r: number, angle: number) => {
      const x = side*(3.08 + r*Math.cos(angle));
      const t = Math.abs(x)/(.71*span);
      const chord = 1-.06*t;
      const depth = -.17+r*Math.sin(angle);
      const z = (upper ? -.72 : -.54)+depth*chord+.071*t;
      const y = upper
        ? Math.min(.14+(depth+.47)*.027/.31, .14-(depth+.47)*.024/.59, .116-(depth-.12)*.049/.39)
        : -.084+(depth+.55)*.014/.76;
      return [x, (upper ? 3.045 : 1.006)+chord*y+t*.71*.71*.09, z];
    };
    for (let i=0;i<32;i++) {
      const a0=i*Math.PI/16, a1=(i+1)*Math.PI/16;
      for (const [r,R,ink] of [[.009,.166,brass],[.166,.251,red],[.251,.335,upper ? cream : blue],[.335,.402,red]] as const) {
        const p=mark(r,a0), q=mark(r,a1), u=mark(R,a1), w=mark(R,a0);
        if ((side>0) === upper) a.panel(ink,p,q,u,w);
        else a.panel(ink,w,u,q,p);
      }
    }
    if (upper) a.oval(side<0 ? red : 0x68dfae,side*(span-.09),3.16,-.66,.084,.066,.12);
  }
}

function pontoon(a: Assembly, side: number) {
  // Bow rise, flare, planing step, then the narrower aft run.
  const sections = [
    [-2.22,0,.32,.32],[-2.04,.18,.35,.09],[-1.55,.305,.31,-.16],[-.7,.34,.29,-.265],
    [.34,.34,.29,-.29],[.355,.33,.29,-.18],[1.52,.28,.26,-.1],[2.33,.135,.21,.04],[2.48,0,.14,.14],
  ] as const;
  for (const s of [-1,1]) {
    const rings=sections.map(([z,w,top,base])=>{
      const p = (width:number,y:number)=>[side*1.09+s*w*width,base+(top-base)*y,z];
      return [p(0,0),p(.8,.19),p(1,.54),p(1,.64),p(.92,.84),p(.61,.97),p(0,1)];
    });
    const paint = [dark,blue,brass,cream,cream,cream];
    for (let i=1;i<rings.length;i++) for (let j=0;j<paint.length;j++) {
      const u=rings[i-1]!, end=rings[i]!;
      a.panel(paint[j]!,u[j]!,u[j+1]!,end[j+1]!,end[j]!);
    }
  }
}

/** A wheel on a column. Roman's hands are fitted to the same numbers. */
function helm(a: Assembly, {at,r,tilt}: {at:readonly [number,number,number];r:number;tilt:number}, foot: T.Vector3, rim: number) {
  const hub=v(...at);
  a.rod(dark,foot,hub,.04);
  a.add(new T.TorusGeometry(r,r*.146,6,24).rotateX(tilt),rim,hub.x,hub.y,hub.z);
  for (let i=0;i<3;i++) {
    const angle=i*Math.PI*2/3+Math.PI, up=r*Math.cos(angle);
    a.rod(brass,hub,v(hub.x+r*Math.sin(angle),hub.y+up*Math.cos(tilt),hub.z+up*Math.sin(tilt)),.014);
  }
  a.oval(cream,hub.x,hub.y,hub.z+.02,.056,.056,.033);
}

function plane(a: Assembly) {
  helm(a,WHEELS.plane,v(0,1.96,-.56),dark);
  wing(a,true);
  wing(a,false);
  // Round firewall, broad cockpit shoulders, then a rising tapered tail.
  const spine=new T.CatmullRomCurve3([
    v(-2.12,1.51,.504),v(-1.74,1.48,.628),v(-.81,1.389,.687),
    v(.04,1.34,.641),v(.86,1.334,.491),v(1.81,1.393,.287),
    v(2.51,1.49,.151),v(2.823,1.493,.008),
  ]);
  const fuselage=new T.LatheGeometry(spine.getPoints(36).map(p=>new T.Vector2(p.z,p.x)),36);
  fuselage.rotateX(Math.PI/2);
  const skin=fuselage.getAttribute('position');
  for(let i=0;i<skin.count;i++){
    const row=spine.getPoint((i%37)/36);
    skin.setY(i,row.y+skin.getY(i)*1.065);
  }
  fuselage.computeVertexNormals();
  a.add(fuselage,blue);
  a.oval(cream, 0, 1.55, -1.95, 0.66, 0.65, 0.85);
  a.oval(dark, 0, 1.51, -2.52, 0.58, 0.57, 0.37);
  a.oval(wood, 0, 1.84, 0.04, 0.54, 0.22, 0.78);
  a.oval(dark, 0, 1.94, 0.04, 0.42, 0.14, 0.56);
  for (const x of [-1, 1]) {
    pontoon(a,x);
    // Cross-braced float spreaders, non-slip step and cowl latches.
    a.rod(dark,v(0,.156,.78),v(x*1.10,.156,.78),.052);
    a.rod(dark,v(0,.156,-.85),v(x*1.10,.156,-.85),.052);
    a.rod(brass,v(x*.5,1.04,1.17),v(x*1.08,.27,-.81),.014);
    a.box(wood,x*.861,.531,.72,.287,.044,.986);
    for (const z of [.329,.48,.63,.78,.93,1.08])
      a.box(brass,x*.861,.557,z,.251,.012,.036);
    for (const z of [.32,1.12]) a.rod(dark,v(x*.85,.52,z),v(x*1.09,.254,z),.027);
    for (const z of [-1.91,-1.68]) {
      a.add(new T.CylinderGeometry(.056,.056,.065,14).rotateZ(Math.PI/2),brass,x*.636,1.54,z);
      a.add(new T.CylinderGeometry(.023,.023,.07,10).rotateZ(Math.PI/2),dark,x*.638,1.54,z);
    }
    a.rod(brass,v(x*1.06,3.01,-.83),v(x*3.52,1.1,.01),.016);
    a.rod(brass,v(x*.48,1.01,-1.11),v(x*3.7,3.04,-1.21),.016);
    a.rod(dark, v(x * 3.52, 1.1, -1.17), v(x * 3.7, 3.075, -0.15), 0.065);
    a.rod(dark, v(x * 3.52, 1.1, 0.01), v(x * 3.7, 3.075, -1.21), 0.065);
    a.rod(cream, v(x * 0.52, 1.65, -1.05), v(x * 1.06, 2.94, -0.83), 0.066);
    for (const z of [-0.95, 1.17]) a.rod(dark, v(x * 0.49, 1.03, z), v(x * 1.09, 0.27, z + 0.14), 0.07);
    for (const z of [-.81,1.31]) a.box(dark,x*1.09,.278,z,.25,.084,.26);
    // Ribbed tail roundels.
    for (const [radius,off,color] of [[.3,.103,cream],[.205,.119,blue],[.1,.135,brass]] as const)
      a.add(new T.CylinderGeometry(radius,radius,.04,22).rotateZ(Math.PI/2),color,x*off,2.26,2.17);
    a.oval(brass, x * 0.86, 1.5, 2.22, 0.95, 0.1, 0.47);
  }
  // A three-colour cowl bead catches the sun as the pilot banks.
  for (const [z,r,paint] of [[-2.38,.563,red],[-2.33,.588,brass],[-2.28,.606,blue]] as const)
    a.add(new T.TorusGeometry(r,.026,8,40),paint,0,1.551,z);
  a.add(new T.TorusGeometry(.539,.051,8,36),brass,0,1.51,-2.622);
  for (let i=0;i<12;i++) {
    const angle=i*Math.PI/6;
    a.add(new T.BoxGeometry(.112,.21,.128).rotateZ(-angle),0x6b8287,
      Math.sin(angle)*.392,1.51+.392*Math.cos(angle),-2.77);
  }
  a.add(new T.TorusGeometry(.274,.038,6,32),dark,0,1.51,-2.836);
  a.add(new T.TorusGeometry(.46,.035,7,32).rotateX(Math.PI/2),brass,0,2,.04,[1,1,1.39]);
  a.oval(red, 0, 2.03, 2.16, 0.12, 0.79, 0.65);
  a.oval(cream, 0, 1.54, -2.91, 0.22, 0.23, 0.28);
}

/** Envelope outline as [height, radius] from the throat to the crown. */
const BALLOON_PROFILE = [
  [3.1, 0.68], [3.64, 1.14], [4.52, 2.12], [5.65, 2.86], [6.83, 3.18],
  [7.91, 3.06], [8.84, 2.62], [9.57, 1.87], [10.02, 0.93], [10.13, 0.03],
] as const;

/**
 * Seamless honeycomb tile for the envelope: gold cells with a warm highlight, amber walls and a
 * dark seam, as on the ride portrait. Built from data so it also exists without a DOM.
 */
function honeycombTexture(): T.DataTexture {
  const width = 128, side = width / Math.sqrt(3), height = Math.round(3 * side);
  const data = new Uint8Array(width * height * 4);
  const inner = side * Math.sqrt(3) / 2;
  const centres = [[0, 0], [width, 0], [0, 3 * side], [width, 3 * side], [width / 2, 1.5 * side]];
  const mix = (a: number[], b: number[], t: number) => a.map((c, i) => c + (b[i]! - c) * t);
  const gold = [246, 182, 38], light = [255, 224, 110], amber = [190, 106, 18], seam = [122, 62, 14];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let e = Infinity;
    for (const [cx, cy] of centres) {
      const dx = Math.abs(x + .5 - cx!), dy = Math.abs(y + .5 - cy!);
      e = Math.min(e, Math.max(dx, dx / 2 + dy * Math.sqrt(3) / 2) / inner);
    }
    const colour = e > .95 ? seam : e > .82 ? mix(amber, seam, (e - .82) / .13) :
      mix(light, gold, Math.min(1, e / .7));
    data.set([...colour.map(Math.round), 255], (y * width + x) * 4);
  }
  const texture = new T.DataTexture(data, width, height);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(9, 2.6);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function balloonSilk() {
  // Align the nine honeycomb repeats to the sewn gores. Pull the seams
  // inward and shade them in vertex paint, keeping the inflated radius.
  const segments = 108;
  const silk=new T.CatmullRomCurve3(BALLOON_PROFILE.map(([y,r])=>v(r,y,0)));
  const contour=silk.getPoints((BALLOON_PROFILE.length-1)*5).map(p=>new T.Vector2(p.x,p.y));
  const g = new T.LatheGeometry(contour,segments);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  const colors = new Float32Array(p.count * 3);
  for (let i=0;i<p.count;i++) {
    const seam = (.5+.5*Math.cos(uv.getX(i)*18*Math.PI))**3;
    const radius = 1-(.033+.047*Math.sin(uv.getY(i)*Math.PI))*seam;
    p.setXYZ(i,p.getX(i)*radius,p.getY(i),p.getZ(i)*radius);
    const hem = uv.getY(i)<.12 || uv.getY(i)>.87;
    const warm = 1-.32*seam;
    colors.set([warm,warm*(hem ? .51 : .96),warm*(hem ? .31 : 1)],3*i);
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  g.computeVertexNormals();
  // The duplicated UV boundary shares one smooth fabric normal.
  const normal = g.getAttribute('normal'), stride=contour.length;
  for (let i=0;i<stride;i++) {
    const end=segments*stride+i;
    const n=v(0,0,0).fromBufferAttribute(normal,i).add(v(0,0,0).fromBufferAttribute(normal,end)).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
    normal.setXYZ(end,n.x,n.y,n.z);
  }
  return g;
}

function balloon(a: Assembly) {
  a.add(new T.TorusGeometry(.685,.065,7,36).rotateX(Math.PI/2),dark,0,3.13,0);
  a.add(new T.TorusGeometry(.74,.033,6,36).rotateX(Math.PI/2),cream,0,3.2,0);
  for (const s of [-1,1]) {
    a.box(wood,0,.924,s*.81,2.16,.12,.18);
    a.box(wood,s*.99,.924,0,.18,.12,1.52);
    for (let i=-3;i<=3;i++) {
      const binding = Math.abs(i)===3;
      a.box(binding ? dark : 0xc08244,i*.285,.514,s*.87,binding ? .108 : .033,.81,.028);
      a.box(binding ? dark : 0xc08244,s*1.05,.514,i*.228,.028,.81,binding ? .108 : .033);
      if (binding) {
        a.box(brass,i*.285,.77,s*.889,.137,.077,.032);
        a.box(brass,s*1.07,.77,i*.228,.032,.077,.137);
      }
    }
    a.rod(dark,v(-.37,2.28,.3*s),v(.37,2.28,.3*s),.036);
    a.rod(dark,v(.36*s,2.28,-.3),v(.36*s,2.28,.3),.036);
  }
  a.box(wood, 0, 0.14, 0, 2, 0.28, 1.64);
  for (const s of [-1, 1]) {
    for (let y = 0.28; y < 0.85; y += 0.14) {
      a.box(y < 0.5 ? wood : brass, s * 0.99, y, 0, 0.12, 0.13, 1.7);
      a.box(y < 0.5 ? wood : brass, 0, y, s * 0.81, 2, 0.13, 0.12);
    }
    for (const t of [-1, 1]) {
      a.rod(wood, v(s * 0.96, 0.16, t * 0.78), v(s * 0.96, 1, t * 0.78), 0.08);
      // The leather tie passes over the basket rim to a gathered canvas ballast bag.
      const x = s*.574, z = t*1.027;
      a.rod(dark,v(x,.981,.78*t),v(x,.981,z),.023);
      a.rod(dark,v(x,.981,z),v(x,.746,z),.023);
      a.oval(cream,x,.488,z,.189,.287,.155);
      a.add(new T.CylinderGeometry(.115,.038,.104,9),cream,x,.794,z);
      a.rod(red,v(x,.712,z),v(x,.758,z),.098);
      a.oval(red,x,.491,z+t*.146,.081,.097,.019);
      a.oval(brass,x,.491,z+t*.16,.048,.057,.015);
      // Hemp suspension lines from the basket corners to the envelope's load ring.
      a.rod(wood, v(s * 0.96, 0.99, t * 0.78), v(s * 0.5, 3.2, t * 0.42), 0.055);
    }
  }
  // Burner: a brass frame across the load ring carrying twin coils and a fuel tank in the basket.
  a.box(brass, 0, 2.28, 0, 0.82, 0.08, 0.08);
  a.box(brass, 0, 2.28, 0, 0.08, 0.08, 0.66);
  for (const x of [-0.18, 0.18]) a.add(new T.TorusGeometry(0.13, 0.04, 6, 14), dark, x, 2.38, 0, [1, 1, 1], new T.Quaternion().setFromAxisAngle(v(1, 0, 0), Math.PI / 2));
  for (const s of [-1, 1]) for (const t of [-1, 1]) a.rod(brass, v(s * 0.5, 3.2, t * 0.42), v(s * 0.36, 2.3, t * 0.3), 0.025);
  a.add(new T.CylinderGeometry(0.17, 0.17, 0.5, 12), brass, 0.55, 0.53, 0.45);
  // The blast cord hangs from the burner frame where the pilot can pull it.
  a.rod(red, v(0.02, 2.26, -0.3), v(0.14, 2.12, -0.3), 0.014);
  a.oval(red, 0.14, 2.1, -0.3, 0.05, 0.035, 0.05);
}

/**
 * Cable car platform in the cabin's frame (forward -Z). `end` is +1 where the line ends behind the
 * parked cabin (valley) and -1 where it ends ahead of it (summit). The exit side (+X) stays open.
 */
function cableStation(end: 1 | -1, paint: T.Material): T.Mesh {
  const a = new Assembly();
  a.box(wood, 0, -0.14, 0, 4.6, 0.28, 4.6);
  a.box(cream, 0, -0.06, end * 2.31, 4.7, 0.12, 0.1);
  for (const x of [-2.1, 2.1]) for (const z of [-2.1, 2.1]) a.rod(wood, v(x, -0.26, z), v(x, -2.8, z), 0.13);
  for (const x of [-2.25, 2.25]) for (const z of [-2.2, 2.2]) a.rod(red, v(x, 0, z), v(x, 4.95, z), 0.11);
  a.box(red, 0, 5.04, 0, 5.2, 0.2, 5);
  a.box(cream, 0, 4.86, 0, 5.32, 0.18, 5.12);
  a.box(cream, 0, 5.28, 0, 3.6, 0.32, 3.4);
  // Painted post boots and corbels, with an open boarding lane on +X.
  for (const x of [-1,1]) for (const z of [-1,1]) {
    a.box(dark, x*2.25, .18, z*2.2, .31,.36,.31);
    a.box(brass,x*2.25,.385,z*2.2,.32,.055,.32);
    a.box(brass,x*2.25,4.59,z*2.2,.36,.18,.36);
    a.rod(cream,v(x*2.25,3.84,z*2.2),v(x*2.25,4.82,z*1.28),.077);
    a.rod(cream,v(x*2.25,3.84,z*2.2),v(x*1.34,4.82,z*2.2),.077);
  }
  for (let i=-4; i<=4; i++) a.box(red, i*.39,5.452,0,.065,.054,3.37);
  for (let i=-7; i<=7; i++) a.box(i%2 ? 0xb47d50 : 0xc18c5e, i*.3,.001,0,.289,.018,4.53);
  for (const z of [-2.1,2.1]) for (const x of [-1,1])
    a.rod(wood,v(x*2.1,-1.52,z),v(x*.83,-.22,z),.088);
  // Rail on the closed side; the exit side (+X) stays open.
  for (const z of [-2, -0.7, 0.7, 2]) a.rod(brass, v(-2.25, 0, z), v(-2.25, 1.05, z), 0.04);
  a.rod(brass, v(-2.25, 1.05, -2.1), v(-2.25, 1.05, 2.1), 0.045);
  a.rod(brass, v(-2.25, 0.55, -2.1), v(-2.25, 0.55, 2.1), 0.035);
  // Mountain station clock, flanking lamps and diagonal boarding stripes.
  const face=end*2.567;
  for(const side of [-1,1]){
    for(let i=0;i<5;i++)a.box(i%2 ? brass : red,side*(.99+i*.354),4.92,face,.348,.205,.049);
    for(const z of [-1,1]){
      a.rod(dark,v(1.88*side,4.29,z*1.86),v(1.88*side,4.81,z*1.86),.031);
      a.oval(brass,1.88*side,4.36,z*1.86,.207,.096,.207);
      a.oval(cream,1.88*side,4.21,z*1.86,.132,.167,.132);
    }
  }
  a.oval(dark,0,5.19,face,.674,.674,.131);
  a.oval(cream,0,5.19,face+end*.062,.572,.572,.096);
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    a.oval(brass,Math.sin(angle)*.479,5.19+.479*Math.cos(angle),face+end*.148,.037,.037,.026);
  }
  for(const x of [-.29,.35])a.rod(dark,v(0,5.19,face+end*.169),v(x,5.19+Math.abs(x)*.62,face+end*.169),.027);
  // Bull wheel and its hanger where the haul rope turns back.
  const wheelZ = end * 2.05;
  a.add(new T.TorusGeometry(0.95, 0.1, 8, 28), dark, 0, 4.07, wheelZ, [1, 1, 1], new T.Quaternion().setFromAxisAngle(v(1, 0, 0), Math.PI / 2));
  for (let i = 0; i < 3; i++) {
    const t = (i * Math.PI) / 3;
    a.rod(brass, v(Math.cos(t) * 0.92, 4.07, wheelZ + Math.sin(t) * 0.92), v(-Math.cos(t) * 0.92, 4.07, wheelZ - Math.sin(t) * 0.92), 0.04);
  }
  a.rod(dark, v(0, 4.07, wheelZ), v(0, 4.86, wheelZ), 0.12);
  // Buffers stop the cabin at the platform end.
  for (const x of [-0.85, 0.85]) {
    a.box(dark, x, 0.22, end * 1.95, 0.32, 0.44, 0.22);
    a.box(brass, x, 0.22, end * 1.82, 0.36, 0.36, 0.06);
  }
  return a.finish(paint);
}

/**
 * Gondola cabin (forward -Z, cable along Z at y 3.84): panelled skirt, framed open windows under a
 * header band, a door on the exit side (+X), a domed roof, and a hanger arm up to a two-sheave
 * carriage that rides on the rope.
 */
function tram(a: Assembly) {
  a.profile=p=>{
    const bottom=1-T.MathUtils.smoothstep(p.y,.01,.85);
    const corners=Math.min(1,Math.abs(p.x*p.z)/1.644)**3;
    const body=1-T.MathUtils.smoothstep(p.y,2.56,3);
    p.x*=1-body*(.083*bottom+.067*corners);
    p.z*=1-body*(.064*bottom+.067*corners);
  };
  a.add(new RoundedBoxGeometry(2.55,.28,2.8,3,.106),dark,0,.14,0);
  a.box(dark, 1.36, 0.2, 0, 0.22, 0.07, 1.1);
  // Skirt panels with a cream belt rail; the +X side leaves a doorway.
  a.box(red, -1.21, 0.62, 0, 0.1, 0.68, 2.62);
  for (const z of [-1, 1]) {
    a.box(red, 0, 0.62, z * 1.29, 2.42, 0.68, 0.1);
    a.box(cream, 0, 0.99, z * 1.29, 2.5, 0.07, 0.15);
    a.box(red, 1.21, 0.62, z * 0.95, 0.1, 0.68, 0.72);
    a.box(cream, 1.21, 0.99, z * 0.95, 0.15, 0.07, 0.76);
    // Gold speed lines and the summit crest, facing both directions.
    for (const y of [.43,.53]) a.box(brass,0,y,z*1.347,2.38,.037,.023);
    for (const [r,color,offset] of [[.311,brass,1.361],[.264,blue,1.386]] as const)
      a.add(new T.CylinderGeometry(r,r,.032,30).rotateX(Math.PI/2),color,0,.641,z*offset);
    for (const side of [-1,1]) {
      a.rod(cream,v(.175*side,.548,z*1.412),v(0,.787,z*1.412),.028);
      a.box(brass,side*.784,2.265,z*1.357,.65,.04,.03);
    }
    a.rod(cream,v(0,.774,z*1.415),v(0,.632,z*1.415),.026);
    a.rod(cream,v(1.21,1,z*.58),v(1.21,1.56,z*.58),.071);
    a.rod(dark,v(-.91,.28,z*.88),v(-.91,.57,z*.88),.061);
    for (const x of [-1,1]) {
      a.rod(brass,v(.49*x,2.66,.61*z),v(0,3.15,0),.044);
      a.rod(brass,v(.16*x,4.07,.33*z),v(.188*x,4.07,.33*z),.073);
    }
  }
  a.box(cream, -1.21, 0.99, 0, 0.15, 0.07, 2.66);
  // Window frames: corner posts, mullions, door posts and a header band above the glazing line.
  for (const x of [-1, 1]) for (const z of [-1.29, 1.29]) a.rod(brass, v(x * 1.21, 0.19, z), v(x * 1.21, 2.36, z), 0.065);
  for (const z of [-1.29, 1.29]) a.rod(brass, v(0, 1, z), v(0, 2.2, z), 0.04);
  for (const z of [-0.45, 0.45]) a.rod(brass, v(-1.21, 1, z), v(-1.21, 2.2, z), 0.04);
  for (const z of [-0.58, 0.58]) a.rod(brass, v(1.21, 0.28, z), v(1.21, 2.2, z), 0.055);
  for (const z of [-1, 1]) a.box(cream, 0, 2.27, z * 1.29, 2.5, 0.16, 0.12);
  for (const x of [-1, 1]) a.box(cream, x * 1.21, 2.27, 0, 0.12, 0.16, 2.66);
  // Hand straps hang over the bench, leaving the centre and boarding side clear.
  a.rod(brass,v(-.733,2.163,-1.294),v(-.733,2.163,1.294),.033);
  for (const z of [-.828,-.28,.28,.828]) {
    a.box(wood,-.733,2.056,z,.026,.214,.058);
    a.add(new T.TorusGeometry(.099,.024,7,22).rotateY(Math.PI/2),brass,-.733,1.865,z);
    a.oval(blue,-.912,.657,z,.215,.058,.271);
  }
  for (const s of [-1,1]) {
    a.rod(brass,v(.91*s,2.214,1.201),v(.91*s,2.214,-1.201),.022);
    for (const z of [-1.15,1.15]) {
      a.add(new T.CylinderGeometry(.052,.124,.11,14),dark,.91*s,2.158,z);
      a.oval(0xffdf91,.91*s,2.057,z,.091,.103,.091);
    }
    a.box(brass,1.269,.662,.943*s,.022,.435,.548);
    a.box(0x993539,1.282,.662,.943*s,.018,.387,.501);
    a.oval(cream,1.298,.662,.943*s,.03,.092,.092);
  }
  // The conductor's stand: an iron column with a brass drive lever.
  a.rod(dark,v(-.1,.28,-.9),v(-.1,1.3,-.9),.07);
  a.oval(brass,-.1,1.33,-.9,.15,.05,.15);
  a.rod(brass,v(-.1,1.35,-.9),v(-.1,1.47,-.74),.026);
  a.oval(red,-.1,1.49,-.72,.05,.05,.05);
  // Bench and backrest along the closed side.
  a.box(wood, -0.92, 0.6, 0, 0.42, 0.12, 2.1);
  a.box(wood, -1.1, 0.86, 0, 0.08, 0.42, 2.1);
  // Red trim and a domed cream roof.
  a.add(new RoundedBoxGeometry(2.794,.146,3.01,3,.069), red,0,2.42,0);
  const canopy=new T.SphereGeometry(1,48,16,0,Math.PI*2,0,Math.PI/2);
  const pos=canopy.getAttribute('position');
  const arch=(x:number)=>Math.sign(x)*Math.abs(x)**.54;
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,arch(pos.getX(i))*1.35,pos.getY(i)*.379,arch(pos.getZ(i))*1.46);
  canopy.computeVertexNormals();
  a.add(canopy,cream,0,2.464,0);
  a.oval(red, 0, 2.82, 0, 0.32, 0.1, 0.32);
  // Hanger arm and the carriage: two sheaves on the rope between side plates.
  a.rod(dark, v(0, 2.8, 0), v(0, 3.66, 0.05), 0.085);
  a.box(dark, 0, 3.66, 0, 0.3, 0.12, 0.98);
  for (const x of [-1, 1]) a.box(dark, x * 0.13, 3.92, 0, 0.05, 0.44, 0.98);
  const wheelTurn = new T.Quaternion().setFromAxisAngle(v(0, 1, 0), Math.PI / 2);
  for (const z of [-0.33, 0.33]) a.add(new T.TorusGeometry(0.16, 0.045, 6, 16), brass, 0, 4.07, z, [1, 1, 1], wheelTurn);
}

export class TravelVisuals {
  readonly root = new T.Group();
  private readonly midwayModels = new Map<MidwayId,RideModel>();
  private readonly paintTrail:RollerPaint;
  private readonly cheese:T.MeshStandardMaterial;
  private readonly rigs = {} as Record<Ride, T.Group>;
  private readonly paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
    side: T.DoubleSide,
  });
  private readonly glow = new T.MeshBasicMaterial({ color: 0xffb244 });
  private readonly honeycomb = new T.MeshStandardMaterial({ map: honeycombTexture(), vertexColors: true, roughness: 0.42, metalness: 0.08, side: T.DoubleSide });
  private readonly foam = new T.MeshBasicMaterial({
    color: 0xe1ffff,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: T.DoubleSide,
  });
  readonly pinball:T.Mesh;
  private readonly pinballMaterial=new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.21});
  private readonly wakeTrail: WakeSample[] = [];
  private wakeEmit = 0;
  private readonly wakePositions = new Float32Array(WAKE_VERTS * 3);
  private readonly wakeColors = new Float32Array(WAKE_VERTS * 4);
  private readonly propeller: T.Mesh;
  private readonly propDiscMaterial = new T.MeshBasicMaterial({
    color: 0xf6e7c8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: T.DoubleSide,
  });
  private readonly propDisc: T.Mesh;
  private propAngle = 0;
  private propThrottle = 0;
  private readonly flame: T.Mesh;
  private readonly wake: T.Mesh;
  private readonly stationSigns: T.MeshStandardMaterial[] = [];
  private readonly distanceModels: Array<{root:T.Object3D; mesh:T.Mesh; near:T.BufferGeometry; far:T.BufferGeometry}> = [];
  /** A garage car a few steps away: every letter and rivet, a third of the triangles. Made when somebody walks up. */
  private readonly halfway = new Map<T.BufferGeometry, T.BufferGeometry>();
  private disposed = false;
  private readonly headlights: Headlights;
  private readonly swapDust = new SwapDust();
  private rider: Ride | null = null;
  constructor(
    private readonly travel: IslandTravel,
    island: IslandData,
  ) {
    this.root.name = 'Billy Isle travel';
    lacquer(this.paint);
    const ball=new Assembly();
    ball.oval(0xc7d7d8,0,0,0,.58,.58,.58);
    for(const y of [-.11,.11])ball.add(new T.TorusGeometry(.569,.018,8,36),blue,0,y,0,[1,1,1],new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI/2));
    ball.oval(red,0,.57,0,.107,.035,.107);
    this.pinball=ball.finish(this.pinballMaterial);this.pinball.name='Midway pinball';this.root.add(this.pinball);
    const cheeseMap=new T.TextureLoader().load(import.meta.env.BASE_URL+'assets/generated/deep-dish-deck.webp');
    cheeseMap.colorSpace=T.SRGBColorSpace;cheeseMap.anisotropy=4;
    this.cheese=new T.MeshStandardMaterial({map:cheeseMap,roughness:.72});
    this.paintTrail=new RollerPaint();
    this.headlights=new Headlights((x,z,near)=>travel.surface(x,z,near));
    this.root.add(this.headlights.root,this.swapDust.root);
    this.root.add(this.paintTrail.mesh);
    for (const id of rideIds) {
      if(isMidway(id)){
        const model=midwayModel(id,this.paint,this.cheese);
        this.midwayModels.set(id,model);this.rigs[id]=model.rig;this.root.add(model.rig);continue;
      }
      const a = new Assembly();
      ({ boat, plane, balloon, tram })[id](a);
      const rig = new T.Group();
      rig.name = id;
      rig.add(a.finish(this.paint));
      this.root.add(rig);
      this.rigs[id] = rig;
    }
    const prop = new Assembly();
    for (const s of [-1, 1]) prop.oval(wood, 0, s * 0.56, 0, 0.12, 0.62, 0.065);
    this.propeller = prop.finish(this.paint);
    this.propeller.position.set(0, 1.54, -2.942);
    this.rigs.plane.add(this.propeller);
    // Blade tips reach 1.18 m from the hub (two 0.62 m ovals centred 0.56 m out).
    this.propDisc = new T.Mesh(new T.CircleGeometry(1.18, 40), this.propDiscMaterial);
    this.propDisc.name = 'propeller blur';
    this.propDisc.position.set(0, 1.54, -2.97);
    this.propDisc.renderOrder = 4;
    this.propDisc.visible = false;
    this.rigs.plane.add(this.propDisc);
    const envelope = new T.Mesh(
      balloonSilk(), this.honeycomb);
    envelope.name = 'honeycomb envelope';
    envelope.castShadow = envelope.receiveShadow = true;
    this.rigs.balloon.add(envelope);
    this.flame = new T.Mesh(new T.ConeGeometry(0.23, 0.95, 10), this.glow);
    this.flame.position.y = 2.8;
    this.rigs.balloon.add(this.flame);
    // The wake is rebuilt each frame from the hull's recent path, so it bends through turns.
    const wg = new T.BufferGeometry();
    wg.setAttribute('position', new T.BufferAttribute(this.wakePositions, 3).setUsage(T.DynamicDrawUsage));
    wg.setAttribute('color', new T.BufferAttribute(this.wakeColors, 4).setUsage(T.DynamicDrawUsage));
    wg.setDrawRange(0, 0);
    this.foam.vertexColors = true;
    this.wake = new T.Mesh(wg, this.foam);
    this.wake.renderOrder = 4;
    this.wake.frustumCulled = false;
    this.root.add(this.wake);
    const cable = new Assembly();
    for (let i = 0; i <= 32; i++) {
      const p = travel.cablePoint(i / 32),
        top = v(p.x, p.y + 3.84, p.z);
      if (i) {
        const prev = travel.cablePoint((i - 1) / 32);
        cable.rod(dark, v(prev.x, prev.y + 3.84, prev.z), top, 0.057);
      }
      if (i % 8 === 0) {
        const mounts = travel.cableSupports(i / 32);
        for (const { transform: { position }, size } of mounts) {
          const { x, y, z } = position;
          const crown = v(x, y + size.y / 2, z);
          cable.rod(wood, v(x, y - size.y / 2, z), crown, size.x / 2);
          cable.rod(dark, crown, top.clone().add(v(0, -.12, 0)), size.x / 2);
          // A saddle at the tower head carries the rope instead of the rope passing through the post.
          cable.oval(brass, top.x, top.y - .1, top.z, .3, .08, .3);
          cable.oval(dark, top.x, top.y + .02, top.z, .2, .1, .2);
          const brace = v(x, crown.y - .85 * island.size / 600, z);
          cable.rod(wood, brace, crown.clone().lerp(top, .46), size.x * .27);
        }
      }
    }
    this.root.add(cable.finish(this.paint));
    // A boarding platform under a canopy at each end; the cable turns round a bull wheel there.
    const cabin = travel.craft.tram;
    for (const [end, at] of [[1, cabin.stop], [-1, travel.summit]] as const) {
      const station = cableStation(end, this.paint);
      station.position.set(at.x, at.y, at.z);
      station.rotation.y = -cabin.homeHeading;
      station.name = end > 0 ? 'summit line valley station' : 'summit line top station';
      this.root.add(station);
    }
    const berths = boardwalkBerths(island);
    for (const id of rideIds) if(!isMidway(id)) {
      const title = { boat: 'MARINA', plane: 'SEAPLANES', balloon: 'BALLOON FIELD', tram: 'SUMMIT LINE' }[id];
      const berth = id === 'boat' ? berths[0] : id === 'plane' ? berths[1] : undefined;
      // Berth boards stand along the pier edge, lettered toward the walkway; field
      // and cable stations face their boarding point.
      if (berth) this.sign(berth.sign, title, { x: berth.sign.x - berth.side * 6, z: berth.sign.z });
      else this.sign(travel.stationSignPoint(travel.craft[id].stop, id === 'tram' ? cabin.homeHeading : undefined),
        title, travel.craft[id].stop);
    }
    this.sign(travel.stationSignPoint(travel.summit, cabin.homeHeading), 'SUMMIT LINE', travel.summit);
    if (MeshoptSimplifier.supported) void MeshoptSimplifier.ready.then(() => {
      if (this.disposed) return;
      const reduced = new Map<T.BufferGeometry,T.BufferGeometry>();
      for (const root of this.root.children) {
        if (!rideIds.some(id => this.rigs[id] === root) && !root.name.endsWith(' station')) continue;
        root.traverse(node => {
          if (!(node instanceof T.Mesh)) return;
          const near = node.geometry as T.BufferGeometry;
          const position = near.getAttribute('position'), color = near.getAttribute('color');
          const count = near.index?.count ?? position.count;
          if (count < 600 || color?.itemSize !== 3) return;
          let far = reduced.get(near);
          if (!far) {
            // Collapse sub-pixel edges while keeping the original painted vertices
            // and UVs. Wheels and moving parts retain their own local pivots.
            const indices = near.index ? Uint32Array.from(near.index.array) : Uint32Array.from({length:count},(_,i)=>i);
            const [simple] = MeshoptSimplifier.simplifyWithAttributes(indices, position.array as Float32Array, 3,
              color.array as Float32Array, 3, [.12,.12,.12], null, Math.floor(count*.08/3)*3, .065,
              ['ErrorAbsolute','Permissive','Prune']);
            if (!simple.length || simple.length >= count) return;
            far = new T.BufferGeometry();
            for (const [key,attribute] of Object.entries(near.attributes)) far.setAttribute(key,attribute);
            far.setIndex(new T.BufferAttribute(simple,1));
            reduced.set(near, far);
          }
          this.distanceModels.push({root,mesh:node,near,far});
        });
      }
    });
  }
  /**
   * A painted station board on two posts. It faces `face` (the boarding point) and carries
   * the lettering on both sides, instead of a camera-facing card balanced on one post.
   */
  private sign(p: Vec3, title: string, face?: { x: number; z: number }) {
    const a = new Assembly();
    for (const x of [-1.02, 1.02]) {
      a.box(wood, x, .98, 0, .15, 1.96, .15);
      a.box(brass, x, 1.99, 0, .2, .06, .2);
    }
    a.box(dark, 0, 1.9, 0, 2.3, .7, .07);
    a.box(wood, 0, 2.28, 0, 2.38, .08, .16);
    const board = a.finish(this.paint);
    board.position.set(p.x, p.y, p.z);
    board.rotation.y = face ? Math.atan2(face.x - p.x, face.z - p.z) : 0;
    this.root.add(board);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#264952';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e3bd71';
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#fff1d3';
    ctx.font = 'bold 54px Georgia';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 67, 460);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const mat = new T.MeshStandardMaterial({ map, roughness: .7 });
    this.stationSigns.push(mat);
    for (const side of [1, -1]) {
      const face = new T.Mesh(new T.PlaneGeometry(2.18, .58), mat);
      face.position.set(0, 1.9, side * .04);
      face.rotation.y = side > 0 ? 0 : Math.PI;
      board.add(face);
    }
  }
  /**
   * Draw each craft at its interpolated pose. `alpha` must be the physics alpha the rider's
   * ragdoll is drawn with, or the passenger slides around the cockpit.
   */
  update(time: number, camera: T.Vector3, alpha = 1, dt = 0, night = false) {
    for (const id of rideIds) {
      const c = this.travel.craft[id],
        pose = this.travel.pose(id, alpha),
        rig = this.rigs[id],
        active = this.travel.active === id;
      rig.position.set(pose.position.x, pose.position.y, pose.position.z);
      // A car nobody has earned yet is only a shape under a dust sheet, drawn with the garage.
      rig.visible = !this.travel.locked.has(id) && (rig.position.distanceToSquared(camera) < (isMidway(id)?80:240) ** 2 || active);
      if(isMidway(id)){
        rig.scale.setScalar(pose.scale);
        rig.position.y += pose.lift * pose.scale;
        if(rig.visible)this.midwayModels.get(id)!.move(this.travel.midway,c,time,active);
      }
      // An occupied boat carries simulated swell (its rider rides it too); a moored one idles.
      const idle = id === 'boat' && !active ? Math.sin(time * 1.7) : 0;
      rig.rotation.set(pose.pitch, -pose.heading, -pose.bank + pose.sway + idle * 0.025, 'YXZ');
      rig.position.y += pose.bob + idle * 0.06;
    }
    let making = false;
    for (const {root,mesh,near,far} of this.distanceModels) {
      if (!root.visible) continue;
      const distance = root.position.distanceToSquared(camera), close = root.name === this.travel.active || distance < 28 ** 2;
      let shape = close ? near : far;
      if (close && distance > 11 ** 2 && CAR_IDS.some(id => id === root.name) && root.name !== this.travel.active) {
        // One piece a frame, so walking up the drive never stutters.
        if (!this.halfway.has(near) && !making && canThin()) { making = true; this.halfway.set(near, thin(near, .3, .012, .3)); }
        shape = this.halfway.get(near) ?? near;
      }
      // Up close a won car keeps its lines, its shadow comes from a light version, and from the driver's camera every other point is plenty.
      const family = shape === near ? familyOf(near) : undefined;
      if (family) { shape = family.of(distance > 6 ** 2 ? 1 : 0); mesh.onBeforeShadow = shadeFirst; mesh.onAfterShadow = shadeAfter; }
      mesh.geometry = shape;
    }
    this.paintTrail.update(this.travel.midway,time,camera);
    const driven = this.travel.active;
    this.headlights.update(driven ? this.rigs[driven] : undefined, driven && isMidway(driven) ? this.midwayModels.get(driven)!.lamps : undefined, night, dt);
    if (driven !== this.rider) {
      // The goat goes in and Roman comes out, or the other way round. Nobody sees how.
      const ride = driven ?? this.rider!, c = this.travel.craft[ride], size = c.scale ?? 1;
      if (camera.distanceToSquared(this.rigs[ride].position) < 60 ** 2) {
        const seat = driven ? this.travel.seat() : this.travel.moored[ride] ?? c.stop;
        this.swapDust.pop(seat.x, seat.y + .75 * size, seat.z, size);
      }
      this.rider = driven;
    }
    this.swapDust.update(dt, time);
    this.spinPropeller(dt);
    this.flame.visible = this.travel.active === 'balloon' && this.travel.craft.balloon.vertical > 0.15;
    this.flame.scale.y = 0.82 + 0.13 * Math.sin(time * 34);
    const duck=this.travel.active==='duck'&&this.travel.midway.submerged;
    const boat = duck ? this.travel.craft.duck : this.travel.craft.boat;
    const wakePose = this.travel.pose(duck ? 'duck' : 'boat', alpha);
    this.updateWake(this.travel.active === 'boat' || duck, wakePose, boat.speed, duck ? .64 : 1, time, dt);
  }

  /**
   * Foam trail behind the boat: a bow wave on each side opens into a Kelvin V along the path the
   * hull actually took, with churned water off the stern. Old foam keeps spreading and fades out.
   */
  private updateWake(running: boolean, pose: CraftPose, speed: number, size: number, time: number, dt: number) {
    const trail = this.wakeTrail;
    for (const sample of trail) sample.age += dt;
    while (trail.length && trail[trail.length - 1]!.age > WAKE_LIFE) trail.pop();
    if (!running) trail.length = 0;
    const moving = running && Math.abs(speed) > 1.5;
    this.wakeEmit += dt;
    if (moving && this.wakeEmit >= WAKE_STEP) {
      this.wakeEmit = 0;
      trail.unshift({ x: pose.position.x, y: pose.position.y - pose.bob, z: pose.position.z, heading: pose.heading, speed: Math.abs(speed), age: 0 });
      if (trail.length > WAKE_SAMPLES) trail.length = WAKE_SAMPLES;
    }
    const points: WakeSample[] = moving ?
      [{ x: pose.position.x, y: pose.position.y - pose.bob, z: pose.position.z, heading: pose.heading, speed: Math.abs(speed), age: 0 }, ...trail] : trail;
    let vertex = 0;
    const positions = this.wakePositions, colors = this.wakeColors;
    const put = (x: number, y: number, z: number, a: number) => {
      positions[vertex * 3] = x; positions[vertex * 3 + 1] = y; positions[vertex * 3 + 2] = z;
      colors[vertex * 4] = 1; colors[vertex * 4 + 1] = 1; colors[vertex * 4 + 2] = 1; colors[vertex * 4 + 3] = a;
      vertex++;
    };
    // [side, along-hull anchor (bow +, stern -), spread rate, base width, width growth, strength]
    const strips = [[-1, 1.45, .34, .12, .3, .9], [1, 1.45, .34, .12, .3, .9], [0, -1.35, 0, .4, .55, .5]] as const;
    for (const [side, anchor, spreadRate, width, growth, strength] of strips) {
      for (let k = 0; k + 1 < points.length; k++) {
        const edge = (p: WakeSample) => {
          const fx = Math.sin(p.heading), fz = -Math.cos(p.heading), rx = Math.cos(p.heading), rz = Math.sin(p.heading);
          const bx = p.x + fx * anchor * size, bz = p.z + fz * anchor * size;
          const half = (width + p.age * growth) * size;
          const centre = side * (.62 * size + p.age * Math.min(p.speed, 24) * spreadRate);
          const fade = (1 - p.age / WAKE_LIFE) ** 1.6 * clamp01((p.speed - 1.5) / 5) * strength;
          const shimmer = .86 + .14 * Math.sin(time * 6 + p.age * 9 + side);
          return { ix: bx + rx * (centre - half), iz: bz + rz * (centre - half),
            ox: bx + rx * (centre + half), oz: bz + rz * (centre + half), y: p.y + .16, a: fade * shimmer };
        };
        const a = edge(points[k]!), b = edge(points[k + 1]!);
        put(a.ix, a.y, a.iz, a.a); put(a.ox, a.y, a.oz, a.a * .55); put(b.ox, b.y, b.oz, b.a * .55);
        put(a.ix, a.y, a.iz, a.a); put(b.ox, b.y, b.oz, b.a * .55); put(b.ix, b.y, b.iz, b.a);
      }
    }
    const geometry = this.wake.geometry;
    geometry.setDrawRange(0, vertex);
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('color').needsUpdate = true;
    this.wake.visible = vertex > 0;
  }

  /**
   * Integrate the propeller angle so a throttle change never jumps the blades. Real blade speed
   * aliases into a slow or backwards spin, so the blades cap below the strobe limit and a
   * translucent disc carries the rest of the speed.
   */
  private spinPropeller(dt: number) {
    const plane = this.travel.craft.plane;
    const running = this.travel.active === 'plane';
    const goal = running ? clamp01(0.35 + Math.abs(plane.speed) / 38) : 0;
    this.propThrottle += (goal - this.propThrottle) * (1 - Math.exp(-3 * dt));
    // A two-blade prop strobes at half a turn per frame (94 rad/s at 30 fps); 26 rad/s stays clear.
    this.propAngle = (this.propAngle + dt * 26 * this.propThrottle) % (Math.PI * 2);
    this.propeller.rotation.z = this.propAngle;
    const blur = clamp01((this.propThrottle - 0.45) / 0.4);
    this.propDisc.visible = blur > 0.01;
    this.propDiscMaterial.opacity = 0.34 * blur;
  }
  dispose() {
    this.disposed = true;
    const distant = new Set<T.BufferGeometry>();
    for (const {mesh,near,far} of this.distanceModels) { mesh.geometry = near; distant.add(far); }
    for (const shape of distant) shape.dispose();
    for (const [near, half] of this.halfway) if (half !== near) half.dispose();
    this.halfway.clear();
    this.distanceModels.length = 0;
    this.root.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    for (const s of this.stationSigns) {
      s.map?.dispose();
      s.dispose();
    }
    this.cheese.map?.dispose();this.cheese.dispose();
    this.paintTrail.dispose();
    this.headlights.dispose();
    this.swapDust.dispose();
    this.pinballMaterial.dispose();
    this.paint.dispose();
    this.glow.dispose();
    this.honeycomb.map?.dispose();
    this.honeycomb.dispose();
    this.foam.dispose();
    this.propDiscMaterial.dispose();
    this.root.removeFromParent();
  }
}
