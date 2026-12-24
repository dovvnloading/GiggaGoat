import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = readonly [number, number, number];
type Finish = THREE.MeshStandardMaterial;

/** The seat cushion's hip point, in native coachwork metres (+Z is forward).
 * The real islanders occupy these seats; there is deliberately no substitute driver. */
export const COMPANION_CAR_SEATS = {
  beth: { x: -.39, y: .55, z: -.20 },
  skyler: { x: .39, y: .55, z: -.20 },
} as const;

function finishes() {
  const material = (name: string, colour: number, roughness = .5, metalness = 0) => {
    const finish = new THREE.MeshStandardMaterial({ color: colour, roughness, metalness });
    finish.name = 'companion-' + name;
    return finish;
  };
  // High-value ivory stays white in shade; modest metalness retains the game's painted look.
  const pearl = material('pearl-white-enamel', 0xfffbf0, .23, .22);
  const silver = material('polished-alloy', 0xd9e4e5, .25, .5);
  const champagne = material('champagne-inlay', 0xd3b77d, .3, .45);
  const dark = material('graphite', 0x202d36, .5, .15);
  const rubber = material('tyre', 0x182229, .86);
  const leather = material('cognac-leather', 0xac6946, .79);
  const cream = material('ivory-upholstery', 0xf1dcba, .78);
  const glass = material('glass', 0x87b8c3, .16, .08);
  glass.name = 'windscreen'; glass.transparent = true; glass.opacity = .28;
  glass.depthWrite = false; glass.side = THREE.DoubleSide;
  const plate = material('plate', 0xffefc7, .52);
  plate.name = 'registration';
  const lamp = (name: string, colour: number) => {
    const finish = material(name, colour, .24);
    finish.name = name;
    return finish;
  };
  return { pearl, silver, champagne, dark, rubber, leather, cream, glass, plate,
    frontLeft: lamp('front-left', 0xfff4cc), frontRight: lamp('front-right', 0xfff4cc),
    rearLeft: lamp('rear-left', 0xd63734), rearRight: lamp('rear-right', 0xd63734) };
}
type Palette = ReturnType<typeof finishes>;

/** A complete, owned model, with static parts batched by finish at each LOD. */
class Coachwork {
  private readonly batches = new Map<Finish, THREE.BufferGeometry[]>();
  constructor(readonly root: THREE.Object3D, readonly far: boolean, readonly p: Palette) {}
  part(geometry: THREE.BufferGeometry, finish: Finish, at: Point = [0, 0, 0], turn: Point = [0, 0, 0]) {
    geometry.rotateX(turn[0]); geometry.rotateY(turn[1]); geometry.rotateZ(turn[2]);
    geometry.translate(...at);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    // Retain UVs only for the local registration print. All other surfaces are solid enamel.
    if (finish !== this.p.plate) flat.deleteAttribute('uv');
    const batch = this.batches.get(finish) ?? [];
    batch.push(flat); this.batches.set(finish, batch);
  }
  box(at: Point, size: Point, finish: Finish, radius = .025, turn: Point = [0, 0, 0]) {
    const geometry = this.far || radius === 0 ? new THREE.BoxGeometry(...size) :
      new RoundedBoxGeometry(...size, 1, Math.min(radius, ...size.map(n => n * .4)));
    this.part(geometry, finish, at, turn);
  }
  cylinder(at: Point, radius: number, depth: number, finish: Finish, turn: Point = [0, 0, Math.PI / 2]) {
    this.part(new THREE.CylinderGeometry(radius, radius, depth, this.far ? 10 : 24), finish, at, turn);
  }
  ring(at: Point, radius: number, tube: number, finish: Finish, turn: Point = [0, 0, 0]) {
    this.part(new THREE.TorusGeometry(radius, tube, this.far ? 4 : 6, this.far ? 12 : 28), finish, at, turn);
  }
  beam(a: Point, b: Point, radius: number, finish: Finish) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
    const geometry = new THREE.CylinderGeometry(radius, radius, delta.length(), this.far ? 5 : 8);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
    this.part(geometry, finish, start.add(end).multiplyScalar(.5).toArray() as [number, number, number]);
  }
  finish(name: string) {
    for (const [material, pieces] of this.batches) {
      const geometry = mergeGeometries(pieces)!;
      for (const part of pieces) part.dispose();
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name + '-' + material.name;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    this.batches.clear();
  }
}

/** Sculpted shoulder panels have real wheel openings, not white slabs over the tyres. */
function sidePanel(side: number, far: boolean): THREE.BufferGeometry {
  // Sweep the shoulder from the cockpit out to a full-radius wing, then
  // turn the wheel opening back into the wheelhouse. No extruded side wall.
  const sections: [number,number][]=[];
  const arch=(z:number)=>{
    const n=far?8:24;
    sections.push([z-.341,.255]);
    for(let i=0;i<=n;i++){
      const a=i*Math.PI/n;
      sections.push([z-.34*Math.cos(a),.305+.34*Math.sin(a)]);
    }
    sections.push([z+.341,.255]);
  };
  sections.push([-1.661,.287],[-1.594,.254],[-1.49,.253]);
  arch(-1.01);
  for(let i=-3;i<=3;i++)sections.push([.186*i,.252]);
  arch(1.01);
  sections.push([1.453,.25],[1.592,.251],[1.667,.285]);
  const xyz:number[]=[],tri:number[]=[];
  for(const [j,[z,y]] of sections.entries()){
    const nose=THREE.MathUtils.smoothstep(z,1.116,1.713);
    const tail=1-THREE.MathUtils.smoothstep(z,-1.71,-1.082);
    const archHeight=Math.exp(-(((Math.abs(z)-1.01)/.438)**2));
    const top=.792+.025*archHeight-.261*nose-.208*tail;
    const outside=.807+.032*archHeight-.139*nose-.108*tail;
    const loop=[[.673-.21*nose-.156*tail,top-.067],[outside-.129,top-.012],
      [outside-.089,top+.011],[outside-.053,top+.005],[outside-.024,top-.019],
      [outside-.013,top-.047],[outside,THREE.MathUtils.lerp(y,top,.524)],
      [outside-.018,y+.028],[outside-.028,y],[outside-.115,y+.006]] as const;
    for(const [i,[x,h]] of loop.entries()){
      const d=xyz.length/3,a=d-loop.length-1;
      xyz.push(side*x,h,z);
      if(j&&i) {
        if(side>0)tri.push(a,d-1,a+1,d-1,d,a+1);
        else tri.push(a,a+1,d-1,d-1,a+1,d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setIndex(tri);
  geometry.computeVertexNormals();
  return geometry;
}

/** A gently crowned bonnet/deck with tapered planform; the open cabin is never capped. */
function panel(rows: readonly Point[], far: boolean): THREE.BufferGeometry {
  const positions: number[] = [], indices: number[] = [], cross = far ? 4 : 10;
  for (const [z, half, y] of rows) for (let i = 0; i <= cross; i++) {
    const t = i / cross * 2 - 1;
    positions.push(t * half, y + .035 * (1 - t * t), z);
  }
  for (let r = 1; r < rows.length; r++) for (let i = 1; i <= cross; i++) {
    const a = (r - 1) * (cross + 1) + i - 1, b = a + 1, c = a + cross + 1, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

function wheel(shop: Coachwork, side: number, front: boolean) {
  const { p, far } = shop, z = front ? 1.01 : -1.01;
  const root = new THREE.Group();
  root.name = 'wheel-' + (front ? 'front' : 'back') + '-' + (side > 0 ? 'left' : 'right');
  root.userData.part = far ? 'silhouette-' + root.name : root.name;
  root.position.set(side * .745, .305, z);
  const w = new Coachwork(root, far, p);
  // The first mesh is the full tyre and defines the rig's actual contact radius.
  w.ring([0, 0, 0], .244, .061, p.rubber, [0, Math.PI / 2, 0]);
  w.cylinder([0, 0, 0], .246, .10, p.rubber);
  w.cylinder([side * .059, 0, 0], .216, .018, p.silver);
  w.cylinder([side * .071, 0, 0], .187, .012, p.dark);
  w.ring([side * .083, 0, 0], .207, .011, p.silver, [0, Math.PI / 2, 0]);
  for (let i = 0; i < (far ? 5 : 10); i++) {
    const angle = i / (far ? 5 : 10) * Math.PI * 2;
    w.box([side * .083, Math.cos(angle) * .116, Math.sin(angle) * .116],
      [.018, .17, .024], p.silver, 0, [angle, 0, 0]);
  }
  w.cylinder([side * .091, 0, 0], .053, .016, p.champagne);
  if (!far) {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      w.cylinder([side * .102, Math.sin(a) * .036, Math.cos(a) * .036], .007, .006, p.dark);
    }
    // A fine tyre shoulder moulding catches the warm island light.
    w.ring([side * .043, 0, 0], .272, .005, p.dark, [0, Math.PI / 2, 0]);
  }
  w.finish('forged-wheel');
  if (far) {
    for (const child of root.children) if (child instanceof THREE.Mesh)
      shop.part(child.geometry, child.material as Finish, [side * .745, .305, z]);
  } else shop.root.add(root);
}

/** The driver's wheel faces the driver, square to its column, and turns about it. */
export const STEERING_WHEEL = { at: [-.39, .862, .187] as Point, tilt: .42, radius: .13, tube: .015 };
function steeringWheel(shop: Coachwork) {
  const { p, far } = shop, { at, tilt, radius, tube } = STEERING_WHEEL, root = new THREE.Group();
  root.name = root.userData.part = far ? 'silhouette-steering' : 'steering';
  root.position.set(...at); root.rotation.set(tilt, 0, 0);
  const w = new Coachwork(root, far, p);
  w.part(new THREE.TorusGeometry(radius, tube, far ? 4 : 10, far ? 12 : 44), p.dark);
  // Two spokes at quarter to three and one below, clear of the driver's thumbs.
  for (const angle of [-Math.PI / 2, Math.PI / 2, Math.PI]) w.beam([Math.sin(angle) * .025, Math.cos(angle) * .025, .006], [Math.sin(angle) * radius, Math.cos(angle) * radius, 0], .008, p.silver);
  w.cylinder([0, 0, 0], .036, .026, p.dark, [Math.PI / 2, 0, 0]);
  w.cylinder([0, 0, -.014], .021, .008, p.champagne, [Math.PI / 2, 0, 0]);
  w.finish('steering-wheel');
  if (far) {
    for (const child of root.children) if (child instanceof THREE.Mesh) shop.part(child.geometry, child.material as Finish, at, [tilt, 0, 0]);
  } else shop.root.add(root);
}

function build(far: boolean, p: Palette): THREE.Group {
  const root = new THREE.Group(), s = new Coachwork(root, far, p);
  root.name = far ? 'pearl-regent-street' : 'pearl-regent-close';
  root.userData[far ? 'distant' : 'detail'] = true;
  s.box([0, .285, 0], [1.41, .14, 3.02], p.dark, .055);
  s.box([0, .39, -.12], [1.38, .10, 1.35], p.leather, .035);
  for (const side of [-1, 1]) {
    s.part(sidePanel(side, far), p.pearl);
    s.box([side * .793, .31, 0], [.038, .042, 1.30], p.silver, .015);
    s.box([side * .779, .759, -.07], [.028, .021, 1.39], p.champagne, .01);
    // Inset door panel and fitted armrest: both seats remain visible from above.
    s.box([side * .692, .62, -.13], [.04, .24, 1.03], p.leather, .045);
    s.box([side * .645, .66, -.20], [.10, .045, .34], p.cream, .019);
    if (!far) {
      // Twin swept coach lines meet a brass side vent below the windscreen.
      for(const y of [.485,.517])s.beam([side*.811,y,-.59],[side*.809,y+.039,.519],.007,p.champagne);
      s.box([side*.817,.579,.618],[.017,.112,.18],p.dark,.012);
      for(let j=0;j<4;j++)s.box([side*.829,.578,.56+j*.039],[.014,.089,.013],p.champagne,.003,[-.23,0,0]);
      s.box([side * .815, .668, -.38], [.021, .034, .16], p.silver, .014);
      s.beam([side * .818, .38, -.59], [side * .818, .72, -.59], .006, p.dark);
      s.beam([side * .818, .39, .55], [side * .818, .73, .55], .006, p.dark);
    }
    wheel(s, side, true); wheel(s, side, false);
  }
  const bonnet: Point[] = [[.48, .70, .772], [.75, .75, .735], [1.05, .75, .713],
    [1.41, .66, .625], [1.63, .51, .53]];
  s.part(panel(bonnet, far), p.pearl);
  s.part(panel([[-1.63, .54, .555], [-1.36, .72, .677], [-1.01, .755, .731],
    [-.66, .70, .769]], far), p.pearl);
  s.box([0, .73, -.66], [1.38, .12, .12], p.leather, .055);
  s.box([0, .405, 1.622], [1.21, .275, .095], p.pearl, .045);
  s.box([0, .448, 1.678], [.89, .242, .041], p.silver, .04);
  s.box([0, .448, 1.704], [.82, .186, .014], p.dark, .029);
  for (let i = 0; i < (far ? 6 : 13); i++) {
    const x = -.36 + i * .72 / (far ? 5 : 12);
    s.box([x, .449, 1.714], [.015, .151, .01], p.silver, 0);
  }
  s.box([0, .266, 1.60], [1.34, .04, .14], p.dark, .018);
  s.box([0, .301, 1.67], [.41, .105, .017], p.plate, 0);
  s.box([0, .485, -1.638], [1.27, .24, .09], p.pearl, .045);
  s.box([0, .373, -1.688], [.43, .108, .017], p.plate, 0, [0, Math.PI, 0]);
  s.box([0, .535, -1.681], [1.23, .027, .024], p.silver, .01);
  s.box([0, .263, -1.56], [1.24, .08, .22], p.dark, .022);
  for (const side of [-1, 1]) {
    const front = side < 0 ? p.frontLeft : p.frontRight;
    const rear = side < 0 ? p.rearLeft : p.rearRight;
    s.box([side * .54, .579, 1.535], [.255, .108, .129], p.dark, .04, [0, side * .22, 0]);
    s.box([side * .54, .599, 1.598], [.214, .023, .021], front, .011, [0, side * .22, 0]);
    s.box([side * .54, .561, 1.598], [.192, .019, .021], front, .008, [0, side * .22, 0]);
    s.box([side * .488, .573, -1.677], [.274, .051, .041], rear, .022, [0, -side * .18, 0]);
    s.cylinder([side * .52, .27, -1.664], .054, .055, p.silver, [Math.PI / 2, 0, 0]);
    s.cylinder([side * .52, .27, -1.694], .039, .012, p.dark, [Math.PI / 2, 0, 0]);
    // Mirrors sit inside the declared road envelope.
    s.beam([side * .68, .81, .43], [side * .79, .873, .40], .018, p.silver);
    s.box([side * .777, .886, .40], [.106, .064, .14], p.pearl, .027);
    s.box([side * .777, .886, .329], [.075, .043, .01], p.silver, .012);
  }
  // A floating crest, hood centreline and bright beltline create a single luxury identity.
  s.box([0, .607, 1.517], [.062, .014, .084], p.champagne, .012, [-.31, 0, Math.PI / 4]);
  if (!far) {
    const spine: Point[] = bonnet.slice(0,-1).map(([z,,y]) => [0,y+.038,z]);
    spine.push([0,.622,1.495]);
    for (let j=1; j<spine.length; j++) s.beam(spine[j-1]!,spine[j]!, .007, p.champagne);
  }

  // Open two-place cabin: individual cushions, sculpted backs, headrests and piping.
  for (const at of Object.values(COMPANION_CAR_SEATS)) {
    s.box([at.x, .495, -.20], [.51, .105, .46], p.cream, .046);
    s.box([at.x, .731, -.447], [.51, .47, .105], p.cream, .046, [-.10, 0, 0]);
    s.box([at.x, 1.009, -.475], [.31, .17, .105], p.cream, .046);
    for (const sign of [-1, 1]) {
      s.box([at.x + sign * .22, .532, -.20], [.053, .071, .40], p.leather, .025);
      s.box([at.x + sign * .218, .735, -.425], [.052, .38, .065], p.leather, .02, [-.10, 0, 0]);
    }
    if (!far) for (let i = 0; i < 4; i++) {
      s.box([at.x - .12 + i * .08, .733, -.389], [.006, .29, .005], p.leather, 0, [-.10, 0, 0]);
      s.box([at.x - .12 + i * .08, .55, -.20], [.005, .005, .30], p.leather, 0);
    }
  }
  s.box([0, .56, -.13], [.19, .23, .80], p.leather, .038);
  s.box([0, .681, -.12], [.143, .027, .44], p.champagne, .012);
  s.box([0, .701, -.24], [.14, .046, .22], p.cream, .021);
  s.beam([0, .68, .12], [0, .77, .13], .014, p.silver);
  s.box([0, .771, .13], [.055, .031, .061], p.dark, .015);
  s.box([0, .77, .463], [1.34, .13, .23], p.leather, .045);
  s.box([0, .812, .435], [1.27, .026, .13], p.champagne, .013);
  s.box([-.39, .823, .366], [.31, .099, .02], p.dark, .034);
  for (const x of [-.46, -.33]) s.cylinder([x, .838, .351], .039, .008, p.cream, [Math.PI / 2, 0, 0]);
  s.beam([-.39, .72, .47], [-.39, .86, .19], .027, p.dark);
  steeringWheel(s);

  // Raked one-piece screen and a narrow chrome frame, never an opaque cabin shell.
  const wind=new THREE.BufferGeometry(),coords:number[]=[],indices:number[]=[];
  const n=far?5:14;
  for(let i=0;i<=n;i++){
    const u=2*i/n-1, arc=1-u*u;
    const low:Point=[.666*u,.825,.474+.068*arc], high:Point=[.586*u,1.238+.026*arc,.218+.077*arc];
    if(i){
      const b=i*2;
      indices.push(b-2,b,b-1,b,b+1,b-1);
      s.beam([coords[coords.length-6]!,coords[coords.length-5]!,coords[coords.length-4]!],low,.016,p.silver);
      s.beam([coords[coords.length-3]!,coords[coords.length-2]!,coords[coords.length-1]!],high,.016,p.silver);
    }
    if(i===0||i===n)s.beam(low,high,.021,p.silver);
    coords.push(...low,...high);
  }
  wind.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  wind.setIndex(indices);
  wind.computeVertexNormals();
  s.part(wind,p.glass);
  if (!far) {
    for (const x of [-.40, .13]) s.beam([x, .847, .523], [x + .20, .906, .489], .008, p.dark);
    s.beam([0, 1.255, .293], [0, 1.192, .269], .009, p.dark);
    s.box([0, 1.182, .263], [.17, .045, .028], p.silver, .012);
  }
  s.finish('pearl-regent');
  return root;
}

/** Coachbuilt Pearl Regent GT. Its independent geometry has no donor assets or hidden driver. */
export function createCompanionCar(): THREE.Group {
  const root = new THREE.Group(), palette = finishes();
  root.name = 'Pearl Regent GT';
  root.add(build(false, palette), build(true, palette));
  return root;
}
