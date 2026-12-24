import { shadeRelief } from '../world/painted-relief';
import * as T from 'three';
import { ToyPaint } from './PrizeArt';
import { paintPot, type MidwayDrive, type MidwayId } from './MidwayRides';
import type { Craft } from './IslandTravel';
import { CARS } from '../missions/GarageModels';
import type { LampSpot } from '../missions/cars/Headlights';
import { WHEELS } from '../character/RomanDriver';

export type P = [number, number, number];
const h = Math.PI / 2,
  tau = 2 * Math.PI;
export const ivory = 0xffedc9,
  rubber = 0x24313a,
  iron = 0x43555c,
  chrome = 0xcad7cc,
  brass = 0xf5b450,
  red = 0xbb4342;
const enamel = 0x238982,
  navy = 0x294b60,
  plum = 0x734864,
  leaf = 0x7db653,
  orange = 0xf78533;
type Motion = (d: MidwayDrive, c: Craft, time: number, active: boolean) => void;
export interface RideModel {
  rig: T.Group;
  move: Motion;
  /** Lamps that light the road after dark. */
  lamps?: readonly LampSpot[];
}

export function line(a: ToyPaint, col: number, points: P[], r: number, closed = false) {
  const curve = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...p)),
    closed,
    'centripetal',
  );
  a.add(new T.TubeGeometry(curve, Math.max(16, points.length * 5), r, 10, closed), col);
}
export function hoop(a: ToyPaint, col: number, p: P, rx: number, rz: number, r: number) {
  a.add(new T.TorusGeometry(1, r / Math.max(rx, rz), 12, 56), col, p, [rx, rz, Math.max(rx, rz)], [h, 0, 0]);
}
export function panel(a: ToyPaint, col: number, points: P[], triangles: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(points.length * 2), 2));
  g.setIndex(triangles);
  g.computeVertexNormals();
  a.add(g, col);
}
// Sweep a soft rectangular section instead of extruding a seat or cowling.
// The same section can crown an upholstered back or tuck under a chassis.
export function cushion(a:ToyPaint,paint:number,centre:P,span:P,tilt=0,waist=0){
  const shape=new T.SphereGeometry(1,32,16),p=shape.getAttribute('position');
  const curve=(f:number)=>Math.sign(f)*Math.abs(f)**.462;
  for(let i=0;i<p.count;i++){
    const z=curve(p.getZ(i)),y=curve(p.getY(i));
    const x=curve(p.getX(i))*(1-waist*(1-z*z));
    p.setXYZ(i,x*span[0]/2,y*span[1]/2,z*span[2]/2);
  }
  shape.computeVertexNormals();
  a.add(shape,paint,centre,[1,1,1],[tilt,0,0]);
}

// Oval coachwork built from a sequence of outer and inner rings. The cockpit stays hollow.
export function hull(a: ToyPaint, rings: [number, number, number, number][], colors: number[]) {
  const profile=new T.CatmullRomCurve3(rings.map(([y,x,z])=>new T.Vector3(x,y,z)));
  const sections=profile.getPoints(5*(rings.length-1));
  for(let j=1;j<rings.length;j++){
    const pts:P[]=[],idx:number[]=[];
    for(let k=0;k<=5;k++){
      const row=sections[(j-1)*5+k]!;
      const offset=T.MathUtils.lerp(rings[j-1]![3],rings[j]![3],k/5);
      for(let i=0;i<48;i++){
        const angle=tau*i/48;
        pts.push([row.x*Math.sin(angle),row.y,row.z*Math.cos(angle)+offset]);
        if(k){
          const b=k*48+i,c=k*48+(i+1)%48;
          idx.push(b-48,c-48,b,c-48,c,b);
        }
      }
    }
    panel(a,colors[j-1]!,pts,idx);
  }
  // Close the belly and cockpit well so looking up at a jumping ride reveals its underside.
  for (const underside of [true, false]) {
    const [y, rx, rz, z] = underside ? rings[0]! : rings[rings.length - 1]!;
    const pts: P[] = [[0, y, z]], idx: number[] = [];
    for (let i = 0; i < 48; i++) {
      const angle = tau * i / 48;
      pts.push([rx * Math.sin(angle), y, z + rz * Math.cos(angle)]);
      const here = i + 1, next = 1 + (i + 1) % 48;
      idx.push(0, underside ? next : here, underside ? here : next);
    }
    panel(a, underside ? colors[0]! : colors[colors.length - 1]!, pts, idx);
  }
}
export function axle(a: ToyPaint, col: number, p: P, r: number, length: number) {
  a.add(new T.CylinderGeometry(r, r, length, 24), col, p, [1, 1, 1], [0, 0, h]);
}
function wheel(radius: number, hub: number, tread: boolean) {
  const a = new ToyPaint(true),
    r = radius;
  axle(a, rubber, [0, 0, 0], r, 0.26);
  for (const s of [-1, 1]) {
    a.ring(iron, [s * 0.12, 0, 0], r * 0.74, r * 0.18, [0, h, 0]);
    axle(a, hub, [s * 0.151, 0, 0], r * 0.59, 0.044);
    a.ring(ivory, [s * 0.174, 0, 0], r * 0.49, 0.021, [0, h, 0]);
    for (let i = 0; i < 5; i++) {
      const t = (i * tau) / 5;
      a.rod(
        rubber,
        [s * 0.183, Math.cos(t) * r * 0.19, Math.sin(t) * r * 0.19],
        [s * 0.183, Math.cos(t + 0.2) * r * 0.43, Math.sin(t + 0.2) * r * 0.43],
        0.025,
      );
    }
    axle(a, brass, [s * 0.195, 0, 0], r * 0.16, 0.045);
  }
  if (tread)
    for (let i = 0; i < 14; i++) {
      const t = (i * tau) / 14;
      const centre = Math.sqrt(r * r - (r * .145) ** 2) - .0265;
      a.box(iron, [0, centre * Math.cos(t), centre * Math.sin(t)], [0.32, 0.053, r * 0.29], [t, 0, 0]);
    }
  return a;
}
function makeModel(material: T.Material, deckMaterial: T.Material) {
  const rig = new T.Group(),
    body = new ToyPaint(true),
    motions: Motion[] = [];
  function moving(
    part: ToyPaint,
    p: P,
    f: (m: T.Mesh, d: MidwayDrive, c: Craft, t: number, active: boolean) => void,
  ) {
    const m = part.mesh(material);
    m.position.set(...p);
    rig.add(m);
    motions.push((d, c, t, on) => f(m, d, c, t, on));
    return m;
  }
  function wheels(positions: P[], r: number, color: number, tread = false) {
    const template = wheel(r, color, tread).mesh(material);
    shadeRelief(template.geometry);
    for (const [i, p] of positions.entries()) {
      const w = i === 0 ? template : template.clone();
      w.position.set(...p);
      rig.add(w);
      motions.push((d, c, _t, on) => {
        // The amphibious chassis draws its road wheels inside the hull as it takes on draft.
        if (c.kind === 'duck') {
          const retracted = Math.max(0, Math.min(1, -(c.lift ?? 0) / .3));
          w.position.y = p[1] + retracted * .24;
          w.position.x = p[0] * (1 - retracted * .42);
          w.visible = retracted < 1;
        }
        if (on) w.rotation.x = -d.wheel / r;
      });
    }
  }
  return {
    body,
    deckMaterial,
    rig,
    moving,
    wheels,
    finish(): RideModel {
      const chassis = body.mesh(material);
      shadeRelief(chassis.geometry);
      rig.add(chassis);
      return {
        rig,
        move: (d, c, t, on) => {
          for (const f of motions) f(d, c, t, on);
        },
      };
    },
  };
}
export type Build = ReturnType<typeof makeModel>;

/** One wheel, one column. Roman's hands are fitted to the same numbers in `WHEELS`. */
export function steeringWheel(a: ToyPaint, { at, r, tilt }: { at: readonly [number, number, number]; r: number; tilt: number }, foot: P, rim: number, hub = brass): void {
  const [x, y, z] = at;
  a.rod(chrome, foot, [x, y, z], .044);
  a.ring(rim, [x, y, z], r, r * .16, [tilt, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const t = i * tau / 3 + Math.PI, up = Math.cos(t) * r;
    a.rod(chrome, [x, y, z], [x + Math.sin(t) * r, y + up * Math.cos(tilt), z + up * Math.sin(tilt)], r * .09);
  }
  a.ball(hub, [x, y, z], [r * .34, r * .34, r * .34]);
}

function bathtub(b: Build) {
  const a = b.body;
  steeringWheel(a,WHEELS.tub,[0,.74,-.82],enamel);
  hull(
    a,
    [
      [0.25, 0.53, 1.08, 0],
      [0.34, 0.73, 1.34, 0],
      [0.87, 0.98, 1.66, 0],
      [1.06, 1, 1.62, 0],
      [1.06, 0.89, 1.51, 0],
      [0.65, 0.7, 1.2, 0],
    ],
    [brass, enamel, 0x65b8a9, ivory, ivory],
  );
  // Perforated drain, hot and cold taps, plus a little passenger perched on
  // the rear rim. Everything stays in the static chassis draw.
  a.tube(chrome,[0,.725,-.885],.139,.019);
  a.ring(brass,[0,.736,-.885],.119,.009);
  for (let i=0;i<9;i++) {
    const t=tau*i/9;
    a.tube(iron,[.08*Math.sin(t),.737,-.885+.08*Math.cos(t)],.014,.006);
  }
  a.ball(orange,[.12,1.229,1.528],[.206,.126,.136]);
  a.ball(0xffca45,[.23,1.397,1.496],[.126,.133,.117]);
  a.ball(0xff7435,[.292,1.378,1.401],[.099,.037,.074]);
  for (const s of [-1,1]) {
    a.ball(rubber,[.256+s*.069,1.42,1.408+s*.026],[.022,.025,.023]);
    a.ball(0xffda63,[.108,1.25,1.528+s*.119],[.13,.067,.038],[0,0,-.19]);
    a.ring(chrome,[s*.438,1.10,-1.37],.091,.019);
    a.ring(ivory,[s*.44,1.23,-1.421],.091,.014,[0,0,0]);
    a.tube(brass,[s*.44,1.23,-1.42],.043,.079);
    for (const angle of [0,Math.PI/2]) {
      const dx=Math.cos(angle)*.108, dy=Math.sin(angle)*.108;
      a.rod(chrome,[s*.44-dx,1.23-dy,-1.427],[s*.44+dx,1.23+dy,-1.427],.014);
    }
  }
  hoop(a, brass, [0,.873,0],.988,1.671,.018);
  for (const s of [-1,1]) {
    a.rod(chrome,[s*.287,.897,-1.556],[s*.287,1.117,-1.556],.028);
    a.rod(chrome,[s*.287,1.117,-1.556],[s*.114,1.117,-1.556],.028);
  }
  hoop(a, ivory, [0, 1.06, 0], 1, 1.62, 0.08);
  // Foam catches against the porcelain even while the jets are off.
  for (const s of [-1, 1]) {
    for (const [z, r, lift] of [[.56,.09,0],[.71,.14,0],[.8,.075,.13],[.9,.11,0],[1.06,.07,0]] as const) {
      const x = s * .96 * Math.sqrt(1 - (z / 1.62) ** 2);
      a.ball(0xc9f0ed, [x, 1.11 + lift, z], [r,r,r]);
      a.ball(0xfffefa, [x + s*r*.45, 1.11 + lift + r*.71, z-r*.48], [r*.24,r*.2,r*.22]);
    }
  }
  // Fold a striped hand towel over the gunwale.
  for (let i = 0; i < 9; i++) {
    const z = -.51 + .054*i, x = Math.sqrt(1-(z/1.62)**2);
    line(a, i === 1 || i === 7 ? ivory : 0xe86761,
      [[x-.14,.992,z],[x-.083,1.14,z],[x+.041,1.17,z],[x+.113,1.093,z],[x+.103,.73+.026*Math.sin(i),z]],.032);
  }
  // Follow the oval well. Shorten each teak slat towards the sides.
  for (let i=-4; i<=4; i++) {
    const x=i*.151, length=2.31*Math.sqrt(1-(x/.708)**2);
    a.box(i%2 ? 0xc69c75 : 0xb88664,[x,.681,0],[.145,.078,length]);
  }
  for (const z of [-1.03, 1.03]) {
    axle(a, iron, [0, 0.26, z], 0.08, 1.52);
    a.rod(iron, [0, 0.26, z], [0, 0.4, z * 0.7], 0.12);
  }
  for (const s of [-1, 1]) {
    for (const z of [-0.96, 0.96]) a.ball(brass, [s * 0.66, 0.2, z], [0.19, 0.19, 0.25]);
    line(
      a,
      brass,
      [
        [s * 0.44, 0.94, -1.39],
        [s * 0.44, 1.32, -1.36],
        [s * 0.35, 1.4, -1.19],
        [s * 0.35, 1.29, -1.12],
      ],
      0.056,
    );
    a.ring(s === 1 ? red : navy, [s * 0.44, 1.23, -1.42], 0.13, 0.04, [0, 0, 0]);
    a.ball(iron, [s * 0.91, 0.6, 0.64], [0.235, 0.235, 0.9]);
    for (const z of [0.54, 1.02]) a.ring(chrome, [s * 0.91, 0.6, z], 0.236, 0.035, [0, 0, 0]);
    a.add(new T.CylinderGeometry(0.27, 0.19, 0.28, 20), brass, [s * 0.91, 0.6, 1.46], [1, 1, 1], [h, 0, 0]);
    const suds = new ToyPaint();
    for (let i = 0; i < 6; i++)
      suds.ball(
        i % 2 ? 0xa9e4d7 : 0xf1f7e2,
        [Math.sin(i * 3) * 0.09, Math.cos(i * 2) * 0.11, i * 0.19],
        [0.17 - i * 0.012, 0.17 - i * 0.012, 0.25],
      );
    b.moving(suds, [s * 0.91, 0.6, 1.57], (m, d, _c, t, on) => {
      m.visible = on && d.pulse > 0.02;
      m.scale.setScalar(0.7 + d.pulse * 1.05);
      m.rotation.z = t * 5;
    });
    // A burst of bubbles streams back from each tap and rises, swelling until it pops.
    for (let i = 0; i < 7; i++) {
      const bubble = new ToyPaint();
      bubble.ball(i % 3 ? 0xd8f3ee : 0xa9e4d7, [0, 0, 0], [1, 1, 1]);
      bubble.ball(0xffffff, [-0.38, 0.42, -0.5], [0.24, 0.24, 0.24]);
      const lane = Math.sin(i * 2.4 + s) * 0.3;
      b.moving(bubble, [s * 0.91, 0.6, 1.57], (m, d, _c, t, on) => {
        const phase = (t * 1.45 + i / 7) % 1;
        m.visible = on && d.pulse > 0.05 && phase < 0.93;
        if (!m.visible) return;
        m.position.set(s * (0.91 + phase * 0.55) + lane * phase, 0.6 + phase * (1.1 + lane), 1.57 + phase * 2.4);
        m.scale.setScalar((0.1 + phase * 0.2) * (0.55 + d.pulse * 0.6) * (phase > 0.86 ? 1.25 : 1));
      });
    }
  }
  b.wheels(
    [
      [-0.71, 0.26, -1.03],
      [0.71, 0.26, -1.03],
      [-0.71, 0.26, 1.03],
      [0.71, 0.26, 1.03],
    ],
    0.26,
    enamel,
  );
}

function bullfrog(b: Build) {
  const a = b.body;
  // Leather reins run from the corners of the grin to the rider's hands.
  for (const s of [-1,1]) line(a,0x774033,[[s*.82,.75,-1.2],[s*.66,1.16,-.8],[s*.4,1.32,-.44],[s*.2,1.4,-.2],[s*.13,1.24,-.06],[s*.05,1.13,.02]],.026);
  a.ball(leaf, [0, 0.55, 0.09], [0.91, 0.36, 1.24]);
  a.ball(0xcddf83, [0, 0.49, -0.66], [0.81, 0.3, 0.71]);
  a.ball(0x90c963, [0, 0.76, -0.9], [0.93, 0.47, 0.72]);
  line(
    a,
    0x476346,
    [
      [-0.8, 0.72, -1.2],
      [-0.53, 0.58, -1.435],
      [0, 0.57, -1.56],
      [0.53, 0.58, -1.435],
      [0.8, 0.72, -1.2],
    ],
    0.034,
  );
  cushion(a,0xb47d46,[0,.906,.2],[1.12,.16,1.51],0,.097);
  for (const s of [-1, 1]) {
    line(a,0x774033,[[s*.399,.931,-.48],[s*.497,.937,-.32],[s*.477,.946,.22],[s*.497,.937,.719],[s*.399,.93,.884]],.022);
    for (const z of [-.39,.2,.78]) a.ball(brass,[s*.436,.961,z],[.034,.017,.034]);
    for (let i=0; i<3; i++) {
      const x=.25+.089*i, z=-1.42+.055*i;
      const y=.76+.47*Math.sqrt(1-(x/.93)**2-((z+.9)/.72)**2);
      a.ball(0xe4e77d,[s*x,y,z],[.041,.031,.049]);
    }
    a.ball(0x477046,[s*.127,1.015,-1.492],[.049,.036,.032]);
    a.ball(0xf7a773,[s*.727,.817,-1.346],[.132,.066,.046],[0,-s*.62,0]);
    a.ball(leaf, [s * 0.56, 1.1, -1.02], [0.31, 0.37, 0.32]);
    a.ball(0xeede89, [s * 0.58, 1.15, -1.18], [0.247, 0.245, 0.2]);
    a.ball(rubber, [s * 0.62, 1.17, -1.32], [0.11, 0.14, 0.092]);
    a.ball(ivory, [s * 0.65, 1.23, -1.38], [0.035, 0.035, 0.026]);
    for (let i = 0; i < 3; i++)
      a.ball(
        0x528c4d,
        [s * (0.53 + 0.1 * Math.sin(i)), 0.96 - i * 0.025, 0.59 + i * 0.18],
        [0.105, 0.035, 0.13],
      );
    const leg = new ToyPaint(true);
    for (let j = 0; j < 4; j++) leg.ring(brass, [s * 0.12, 0.2 + j * 0.064, 0.35 + j * 0.037], 0.13, 0.028);
    leg.ball(0x529858, [0, 0.43, 0.15], [0.33, 0.27, 0.67], [0.24, 0, s * 0.25]);
    leg.rod(brass, [0, 0.35, 0.52], [s * 0.19, 0.07, -0.12], 0.09);
    leg.ball(leaf, [s * 0.17, 0.075, -0.29], [0.3, 0.08, 0.45]);
    for (let i = -1; i < 2; i++)
      leg.ball(0xafc966, [s * 0.17 + i * 0.14, 0.068, -0.63 - Math.cos(i) * 0.065], [0.09, 0.055, 0.19]);
    b.moving(leg, [s * 0.83, 0, 0.49], (m, d, c, _t, on) => {
      m.rotation.x = on ? d.charge * 0.26 - Math.min(1, Math.abs(c.vertical) / 10) * 0.5 : 0;
    });
    line(a,0x609d52,[[s*.65,.52,-.62],[s*.866,.392,-.73],[s*.951,.239,-.862],[s*.913,.101,-1.077]],.091);
    for(const toe of [-1,0,1])
      a.ball(0xa6d771,[s*.92+.136*toe,.062,-1.343+.052*Math.abs(toe)],[.081,.053,.148],[0,-toe*.34,0]);
    a.ball(leaf, [s * 0.91, 0.086, -1.1], [0.21, 0.08, 0.31]);
  }
  const key = new ToyPaint();
  key.rod(brass, [0, 0, 0], [0, 0, 0.28], 0.07);
  for (const s of [-1, 1]) key.ring(brass, [s * 0.18, 0, 0.3], 0.17, 0.052, [0, 0, 0]);
  b.moving(key, [0, 0.77, 1.27], (m, d, _c, _t, on) => {
    m.rotation.z = on ? d.charge * 7 + d.wheel * 0.18 : 0;
  });
}

function pizza(b: Build) {
  const a = b.body;
  const corners: P[] = [
    [-1.15, 0.39, 1.26],
    [1.15, 0.39, 1.26],
    [0, 0.39, -1.8],
    [-1.15, 0.59, 1.26],
    [1.15, 0.59, 1.26],
    [0, 0.59, -1.8],
  ];
  panel(a, 0xd78446, corners, [0, 2, 1, 3, 4, 5, 0, 4, 3, 0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 3, 5, 2, 0, 3]);
  const top = new T.BufferGeometry();
  top.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1.13, 0.605, 1.23, 1.13, 0.605, 1.23, 0, 0.605, -1.76], 3),
  );
  top.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  top.computeVertexNormals();
  const cheese = new T.Mesh(top, b.deckMaterial);
  cheese.receiveShadow = true;
  b.rig.add(cheese);
  a.ball(0xe39859, [0, 0.69, 1.21], [1.17, 0.18, 0.22]);
  // Two brass grip rails leave the cheese visible between the goat's hooves.
  for (const s of [-1, 1]) {
    a.box(brass, [s * 0.27, 0.634, 0.05], [0.1, 0.032, 1.22]);
  }
  a.rod(chrome, [0, 0.32, -1.26], [0, 0.49, -0.87], 0.09);
  // The rider sits on a pepperoni pad against a crust bolster, with a grab bar ahead.
  cushion(a,0xab3e33,[0,.667,.42],[.847,.116,.759]);
  // Soft baked edge rolled down to the pointed nose.
  for(const side of [-1,1]){
    const edge=new T.CatmullRomCurve3([[0,.498,-1.793],[.198,.504,-1.277],[.519,.503,-.417],
      [.824,.49,.413],[1.132,.503,1.197]].map(([x,y,z])=>new T.Vector3(x!*side,y!,z!)));
    const crust=new T.TubeGeometry(edge,25,.102,14);
    const p=crust.getAttribute('position');
    for(let i=0;i<p.count;i++){
      const t=Math.floor(i/15)/25,mid=edge.getPointAt(t);
      p.setX(i,mid.x+(p.getX(i)-mid.x)*(.231+t*.599));
    }
    crust.computeVertexNormals();
    a.add(crust,0xe49547);
  }
  a.ball(0xe39859, [0, 1.02, 0.98], [0.6, 0.27, 0.15]);
  for (const s of [-1, 1]) {
    // Basil leaves and sliced olives sit proud of the painted deck.
    for (const tilt of [-.53,.53])
      a.ball(tilt > 0 ? leaf : 0x489b55,[s*.552 + tilt*.109,.622,.184],[.056,.029,.124],[0,tilt,0]);
    a.ring(0x452e37,[s*.532,.634,.536],.072,.024);
    for (const x of [.139,.331]) {
      const r = Math.sqrt(1-(x/.6)**2);
      a.ball(0xc27438,[s*x,1.02+.218*r,.98-.083*r],[.035,.047,.086],[.71,0,.17*s]);
    }
    a.rod(brass, [s * 0.44, 0.62, 1.04], [s * 0.44, 1.0, 1.0], 0.04);
    a.rod(chrome, [s * 0.34, 0.62, -0.62], [s * 0.34, 1.13, -0.3], 0.035);
    a.rod(rubber, [s * 0.17, 1.13, -0.3], [s * 0.36, 1.13, -0.3], 0.05);
  }
  for (const s of [-1,1]) {
    line(a,0xffc868,[[0,.566,-1.787],[s*.51,.566,-.433],[s*1.128,.566,1.212]],.03);
    for (const z of [-.56,.1,.86]) {
      const x=s*(z+1.8)*.371;
      a.ball(0xf8b14c,[x,.53,z],[.056,.09,.051]);
    }
  }
  a.rod(chrome, [-0.38, 1.13, -0.3], [0.38, 1.13, -0.3], 0.036);
  for (const x of [-0.8, -0.38, 0.18, 0.65]) a.ball(0xc78342, [x, 0.834, 1.23], [0.1, 0.03, 0.064]);
  for (const [x, z] of [
    [-0.68, 0.72],
    [0.68, 0.77],
    [-0.36, -0.19],
    [0.32, -0.26],
    [0, -1.0],
  ] as const) {
    a.tube(0xab3e33, [x, 0.629, z], 0.14, 0.045);
    for (let j = 0; j < 3; j++)
      a.ball(
        0xe4885a,
        [x + 0.065 * Math.sin(j * 2), 0.654, z + 0.065 * Math.cos(j * 2)],
        [0.022, 0.009, 0.031],
      );
  }
  for (const s of [-1, 1]) {
    a.rod(iron, [s * 0.48, 0.32, 0.72], [s * 1.215, 0.34, 0.82], 0.1);
    a.rod(chrome, [s * 0.21, 0.187, -1.26], [s * 0.21, 0.46, -0.81], 0.039);
    a.ball(brass, [s*.205,.187,-1.26], [.036,.053,.053]);
  }
  // A smaller caster clears the point of the slice and turns on its own axle.
  axle(a,iron,[0,.187,-1.26],.034,.42);
  b.wheels([[0,.187,-1.26]],.187,red);
  b.wheels([[-1.215,.34,.82],[1.215,.34,.82]],.34,red);
  for (const s of [-1, 1]) {
    const sparks = new ToyPaint();
    for (let i = 0; i < 4; i++)
      sparks.rod(
        i % 2 ? ivory : brass,
        [0, 0.02, 0],
        [s * (0.09 + i * 0.05), 0.03 + i * 0.065, 0.22 + i * 0.14],
        0.024,
      );
    b.moving(sparks, [s * 1.03, 0.1, 1.05], (m, d, _c, t, on) => {
      m.visible = on && (d.charge > 0.18 || d.pulse > 0.1);
      m.scale.setScalar(0.75 + Math.sin(t * 28) * 0.22 + d.pulse * 0.55);
    });
  }
}

function bandit(b: Build) {
  const a = b.body;
  hull(
    a,
    [
      [0.11, 0.75, 1.1, 0],
      [0.28, 1.16, 1.5, 0],
      [0.48, 1.14, 1.48, 0],
      [0.77, 0.95, 1.22, 0],
      [0.77, 0.78, 0.99, 0.03],
      [0.49, 0.72, 0.92, 0],
    ],
    [rubber, rubber, 0xc65368, ivory, plum],
  );
  hoop(a, chrome, [0, 0.45, 0], 1.15, 1.48, 0.05);
  hoop(a, brass, [0,.596,0], 1.109,1.434,.023);
  cushion(a,plum,[0,.68,.7],[1.24,.465,.21],-.21);
  for (const x of [-.4,-.2,0,.2,.4]) a.ball(brass,[x,.739,.609],[.031,.032,.02]);
  a.box(navy, [0, 0.475, 0], [1.4, 0.11, 1.89]);
  steeringWheel(a,WHEELS.bumper,[0,.736,-.955],rubber);
  a.ball(red, [0, 0.69, -1.06], [0.88, 0.24, 0.55]);
  for (const s of [-1, 1]) a.ball(0xffe29a, [s * 0.58, 0.78, -1.3], [0.17, 0.11, 0.13]);
  line(
    a,
    chrome,
    [
      [0.81, 0.6, 0.94],
      [0.84, 1.76, 1.09],
      [0.92, 2.25, 1.16],
    ],
    0.038,
  );
  a.ball(0xf2858f, [0.92, 2.28, 1.16], [0.13, 0.14, 0.13]);
  a.ring(brass, [0, 0.66, -1.55], 0.23, 0.055, [0, 0, 0]);
  const plunger = new ToyPaint(true);
  plunger.rod(chrome, [0, 0, 0.97], [0, 0, -0.23], 0.11);
  plunger.ball(red, [0, 0, -0.22], [0.34, 0.22, 0.15]);
  plunger.ball(ivory, [0, 0, -0.326], [0.16, 0.105, 0.054]);
  b.moving(plunger, [0, 0.63, -1.37], (m, d, _c, _t, on) => {
    m.position.z = -1.37 - (on ? d.pulse * 0.67 : 0);
  });
}

function manta(b: Build) {
  const a = b.body;
  a.ball(0x366585, [0, 0.46, -0.13], [0.7, 0.24, 1.42]);
  a.ball(0x90c6c2, [0, 0.4, -0.41], [0.57, 0.16, 1.06]);
  cushion(a,0x804459,[0,.678,0],[1.023,.136,1.67],0,.09);
  for (const s of [-1,1]) {
    a.rod(brass,[s*.445,.718,-.76],[s*.445,.718,.76],.023);
    line(a,ivory,[[s*.4,.703,-.64],[s*.407,.88,-.56],[s*.407,.88,-.26],[s*.4,.703,-.18]],.028);
    for (let i=0;i<3;i++)
      a.box(0xf9a663,[s*.34,.722,.276+i*.169],[.101,.014,.101],[0,Math.PI/4,0]);
  }
  line(
    a,
    0x497da0,
    [
      [0, 0.57, 0.91],
      [0, 0.64, 1.62],
      [0.19, 0.77, 2.15],
      [0.1, 1.01, 2.78],
    ],
    0.076,
  );
  for (const s of [-1, 1]) {
    a.ball(0x5a91a3, [s * 0.4, 0.54, -1.22], [0.18, 0.16, 0.48], [-0.08, -s * 0.27, 0]);
    a.ball(0xf3c86b, [s * 0.5, 0.64, -1.12], [0.1, 0.08, 0.1]);
    a.ball(navy,[s*.506,.651,-1.177],[.061,.059,.062]);
    a.ball(ivory,[s*.531,.68,-1.219],[.022,.02,.019]);
    const wing = new ToyPaint(true);
    const shape: P[] = [
      [0, 0.13, -0.99],
      [s * 0.76, 0.25, -0.78],
      [s * 1.66, 0.39, -0.33],
      [s * 2.24, 0.52, -0.41],
      [s * 1.82, 0.25, 0.34],
      [s * 1.0, 0.12, 0.68],
      [0, -0.03, 1.03],
      [s * 0.72, 0.32, 0.05],
    ];
    // Two cambered skins meet at the moving edge. The old flat triangles
    // were particularly visible when a fin lifted above the rider.
    const centre=shape[7]!, outline=new T.CatmullRomCurve3(shape.slice(0,7).map(p=>new T.Vector3(...p)),true);
    const wingPoint=(t:number,r:number,face:number):P=>{
      const p=outline.getPoint(t);
      return [T.MathUtils.lerp(centre[0],p.x,r),
        T.MathUtils.lerp(centre[1],p.y,r)+face*.081*(1-r*r),T.MathUtils.lerp(centre[2],p.z,r)];
    };
    for(const face of [-1,1])for(let j=0;j<7;j++){
      const points:P[]=[],idx:number[]=[];
      for(let i=0;i<=6;i++)for(let k=0;k<=6;k++){
        points.push(wingPoint((j+i/6)/7,k/6,face));
        if(i&&k){
          const d=i*7+k;
          if(face*s>0)idx.push(d-8,d-1,d-7,d-1,d,d-7);
          else idx.push(d-8,d-7,d-1,d-1,d-7,d);
        }
      }
      panel(wing,face<0?0x90c6c2:[0x345e90,0x437a99,0x73b2af,0x56839c,0x465d91,0x465483,0x365182][j]!,points,idx);
    }
    line(wing, 0xb1dcd0, shape.slice(0, 4), 0.044);
    for (const j of [1,3,5]) line(wing,0x93b5be,[0,.33,.66,1].map(r=>wingPoint(j/7,r,1)),.017);
    // Place the ray's spots in the fan triangles so they stay on the flexing fins.
    for (let j=0; j<6; j++) {
      for(const f of [.23,.48,.73]){
        const r=f===.48?.058:.033;
        wing.ball(f===.48?ivory:0x95edd7,wingPoint((j+f)/7,.76,1),[r,.026,r]);
      }
    }
    b.moving(wing, [s * 0.34, 0.4, 0], (m, _d, c, t, on) => {
      m.rotation.z =
        s * (on ? 0.07 * Math.sin(t * 5) + Math.max(-0.18, Math.min(0.28, c.vertical * 0.02)) : 0);
    });
    a.rod(brass, [s * 0.53, 0.18, 0.69], [s * 0.42, 0.41, -0.48], 0.055);
    a.ball(navy, [s * 0.52, 0.12, 0.05], [0.095, 0.12, 0.91]);
  }
}

function duck(b: Build) {
  const a = b.body;
  steeringWheel(a,WHEELS.duck,[0,.72,-.62],0x9a5b35);
  // Captain's spokes poke out past the rim.
  for (let i=0;i<8;i++) {
    const t=(i+.5)*tau/8,{at:[x,y,z],r,tilt}=WHEELS.duck,p=(d:number):P=>[x+Math.sin(t)*d,y+Math.cos(t)*d*Math.cos(tilt),z+Math.cos(t)*d*Math.sin(tilt)];
    a.rod(0x9a5b35,p(r*.9),p(r*1.36),.02);
  }
  hull(
    a,
    [
      [0.15, 0.47, 0.88, 0.05],
      [0.42, 0.93, 1.34, 0.04],
      [0.68, 1, 1.48, 0],
      [0.89, 0.9, 1.27, 0],
      [0.89, 0.7, 1.02, 0],
      [0.64, 0.67, 0.98, 0],
    ],
    [0xdf9430, 0xf3ac37, 0xf9be43, 0xffda71, 0xb78037],
  );
  cushion(a,enamel,[0,.651,0],[1.247,.149,1.503]);
  a.ball(0xfcc94d, [0, 1.1, -1.12], [0.6, 0.67, 0.55]);
  a.ball(orange, [0, 0.98, -1.63], [0.47, 0.13, 0.4]);
  a.ball(0xb85336, [0, 0.907, -1.61], [0.39, 0.072, 0.35]);
  hoop(a,red,[0,.798,-1.12],.56,.513,.073);
  a.ball(red,[.476,.822,-.823],[.115,.107,.118]);
  for (const [x,y,z] of [[.679,.745,-.673],[.568,.875,-.57]] as const)
    a.ball(red,[x,y,z],[.084,.053,.279],[.822-y,.57,.3]);
  a.tube(navy, [0, 1.72, -1.09], 0.43, 0.105, 0.415);
  a.ball(brass,[0,1.734,-1.525],[.072,.069,.02]);
  a.ball(navy,[0,1.734,-1.544],[.042,.042,.01]);
  a.ball(ivory, [0, 1.77, -1.09], [0.407, 0.16, 0.407]);
  for (const s of [-1, 1]) {
    a.ball(0x8b502e,[s*.13,1.103,-1.739],[.03,.012,.044]);
    a.ball(0xf68e54,[s*.473,1.054,-1.436],[.103,.037,.049],[0,-s*.54,0]);
    a.ball(rubber, [s * 0.41, 1.22, -1.45], [0.1, 0.13, 0.1]);
    a.ball(ivory, [s * 0.46, 1.28, -1.49], [0.031, 0.039, 0.028]);
    a.ball(0xf4b440, [s * 0.79, 0.75, 0.23], [0.26, 0.21, 0.78], [-0.23, 0, 0]);
    const paddle = new ToyPaint(true);
    axle(paddle, enamel, [0, 0, 0], 0.22, 0.24);
    for (let i = 0; i < 8; i++) {
      const t = (i * tau) / 8;
      paddle.rod(brass, [0, 0, 0], [0, Math.cos(t) * 0.49, Math.sin(t) * 0.49], 0.035);
      const blade=new T.PlaneGeometry(.344,.264,5,7);
      const p=blade.getAttribute('position');
      for(let j=0;j<p.count;j++){
        const u=p.getX(j),v=p.getY(j);
        p.setXYZ(j,u*(1-.16*(v/.132)**2),.49-2.86*v*v,v);
      }
      blade.computeVertexNormals();
      paddle.add(blade,i%2?0x46a695:ivory,[0,0,0],[1,1,1],[t,0,0]);
    }
    paddle.ring(brass, [s * 0.174, 0, 0], 0.42, 0.036, [0, h, 0]);
    b.moving(paddle, [s * 1.01, 0.53, 0.16], (m, d, _c, _t, on) => {
      if (on) m.rotation.x = -d.wheel * 2;
    });
  }
  a.ball(0xffc447, [0, 0.85, 1.26], [0.4, 0.25, 0.47], [-0.6, 0, 0]);
  b.wheels(
    [
      [-0.65, 0.23, -0.86],
      [0.65, 0.23, -0.86],
      [-0.65, 0.23, 0.89],
      [0.65, 0.23, 0.89],
    ],
    0.23,
    orange,
  );
}

function couch(b: Build) {
  const a = b.body;
  // Nobody has ever driven a couch any other way.
  const pad = new ToyPaint();
  pad.box(0x3a2a5c,[0,0,0],[.26,.06,.15]);
  for (const s of [-1,1]) {
    pad.ball(0x3a2a5c,[s*.14,-.015,.03],[.08,.05,.12],[.3,0,0]);
    pad.ball(iron,[s*.06,.045,.035],[.03,.03,.03]);
  }
  for (let i=0;i<4;i++) pad.ball([red,leaf,brass,enamel][i]!,[.13+.03*Math.sin(i*h),.036,-.02+.03*Math.cos(i*h)],[.015,.014,.015]);
  pad.box(ivory,[-.13,.036,-.02],[.07,.014,.022]);pad.box(ivory,[-.13,.036,-.02],[.022,.014,.07]);
  b.moving(pad,[0,1.5,-.16],(m,_d,_c,t,on)=>{
    m.position.set(on?0:.42,on?1.5:1.04,on?-.16:-.4);
    m.rotation.set(on?.5+.02*Math.sin(t*9):0,on?0:.5,0);
  });
  a.box(iron, [0, 0.46, 0], [1.96, 0.22, 2.22]);
  a.box(0x864e65, [0, 0.72, -0.02], [1.98, 0.41, 2.12]);
  line(a,0xe3ac8a,[[-.98,.734,-.921],[-.929,.734,-1.066],[0,.734,-1.08],[.929,.734,-1.066],[.98,.734,-.921]],.018);
  for (const x of [-.79,-.48,-.16,.16,.48,.79])
    a.ball(brass,[x,.65,-1.084],[.024,.024,.016]);
  for(const x of [-.416,.416])cushion(a,0xc47987,[x,.849,-.08],[.853,.298,1.819]);
  cushion(a,0xa95f74,[0,1.239,.98],[2.099,1.061,.442],-.12);
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 2; j++)
      a.ball(0xe3a093, [i * 0.32, 1.13 + j * 0.29, 0.747 + j * 0.031], [0.057, 0.057, 0.043]);
  for (const s of [-1, 1]) {
    // Round bolster cushions with a turned welt and button on each end.
    a.ball(s < 0 ? 0x459a96 : 0xe7a240,[s*.617,1.222,.423],[.193,.281,.338],[-.16,0,-s*.27]);
    a.ball(ivory,[s*.615,1.202,.094],[.047,.046,.023]);
    for (let i=-2; i<=1; i++) {
      const x=i*.32+(s>0 ? 0 : .32);
      a.rod(0x91475f,[x,1.13,.746],[x+s*.32,1.42,.781],.012);
    }
    a.ball(0xb86b7b, [s * 0.96, 1.02, 0.03], [0.23, 0.26, 1.16]);
    a.ball(0xde9292, [s * 0.97, 1.1, -0.92], [0.22, 0.23, 0.28]);
    line(
      a,
      0xf2baa0,
      [
        [s * 0.81, 1.1, -0.99],
        [s * 0.87, 1.22, -0.6],
        [s * 0.89, 1.24, 0.4],
        [s * 0.88, 1.26, 0.83],
      ],
      0.035,
    );
    a.rod(chrome, [s * 0.82, 0.36, 0.85], [s * 0.73, 0.8, 0.6], 0.085);
    a.rod(chrome, [s * 0.82, 0.36, -0.8], [s * 0.7, 0.7, -0.53], 0.085);
  }
  a.rod(chrome, [1.15, 0.72, 0.51], [1.25, 1.16, 0.28], 0.055);
  a.ball(0x734435, [1.25, 1.16, 0.27], [0.11, 0.095, 0.15]);
  b.wheels(
    [
      [-1.06, 0.46, -0.78],
      [1.06, 0.46, -0.78],
      [-1.06, 0.46, 0.89],
      [1.06, 0.46, 0.89],
    ],
    0.46,
    brass,
    true,
  );
}

function roller(b: Build) {
  const a = b.body;
  cushion(a,0xd78e38,[0,.678,.03],[1.748,.48,2.034],-.026,.111);
  cushion(a,navy,[0,.892,.1],[1.633,.167,1.824],.031,.089);
  for (const s of [-1, 1]) {
    a.rod(iron, [s * 1.02, 0.4, -1.26], [s * 0.73, 0.66, -0.32], 0.092);
    a.ball(brass, [s * 1.02, 0.41, -1.27], [0.14, 0.14, 0.14]);
    a.rod(brass, [s * 0.69, 0.88, -0.49], [s * 0.71, 1.31, -0.74], 0.056);
  }
  const drum = new ToyPaint(true);
  axle(drum, 0x71aca5, [0, 0, 0], 0.43, 1.93);
  for (let i = 0; i < 5; i++) axle(drum, paintPot[i]!, [(i - 2) * 0.374, 0, 0], 0.437, 0.34);
  for (const s of [-1, 1]) axle(drum, navy, [s * 0.967, 0, 0], 0.37, 0.04);
  b.moving(drum, [0, 0.435, -1.27], (m, d, _c, _t, on) => {
    if (on) m.rotation.x = -d.wheel / 0.435;
  });
  a.rod(chrome, [-0.71, 1.31, -0.74], [0.71, 1.31, -0.74], 0.055);
  for (const s of [-1, 1]) {
    a.rod(iron,[s*.486,.731,.587],[s*.6,.749,.957],.078);
    a.tube(navy,[s*.6,.776,.94],.276,.068,.234);
    a.tube(s < 0 ? enamel : red, [s * 0.6, 1.1, 0.94], 0.27, 0.65);
    line(a, navy, [[s*.6,1.45,.94],[s*.7,1.58,.951],[s*.939,1.414,.877],
      [s*.919,.888,.492],[s*.84,.769,-.323],[s*.982,.483,-1.13]],.038);
    a.tube(iron,[s*.6,1.493,.94],.065,.068);
    a.rod(rubber,[s*.398,1.31,-.74],[s*.678,1.31,-.74],.072);
    a.ball(iron,[s*.238,1.321,-.74],[.143,.144,.063]);
    a.ball(ivory,[s*.238,1.321,-.699],[.119,.118,.038]);
    a.rod(s<0 ? enamel : red,[s*.238,1.321,-.659],[s*.287,1.384,-.668],.012);
    a.ring(brass,[s*.6,.923,.94],.27,.023);
    a.ring(navy,[s*.6,1.229,.94],.265,.021);
    a.ball(ivory,[s*.6,1.154,.673],[.118,.131,.023]);
    a.ball(s<0 ? enamel : red,[s*.6,1.14,.655],[.065,.075,.019]);
    a.ring(ivory, [s * 0.6, 1.41, 0.94], 0.27, 0.035);
    a.tube(brass, [s * 0.6, 1.44, 0.94], 0.11, 0.065);
  }
  b.wheels(
    [
      [-0.83, 0.37, 0.78],
      [0.83, 0.37, 0.78],
    ],
    0.37,
    brass,
    true,
  );
}

export function midwayModel(id: MidwayId, material: T.Material, deckMaterial: T.Material): RideModel {
  // Garage cars carry their own paint, glass and moving parts.
  if (id in CARS) return CARS[id as keyof typeof CARS]();
  const b = makeModel(material, deckMaterial);
  ({ tub: bathtub, frog: bullfrog, pizza, bumper: bandit, manta, duck, sofa: couch, roller })[id as Exclude<MidwayId, keyof typeof CARS>](b);
  const result = b.finish();
  result.rig.name = id;
  return result;
}
