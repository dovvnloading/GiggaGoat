import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SpecialtyVehicleId } from '../core/specialty-vehicles';

type Point = readonly [number, number, number];
type Finish = THREE.MeshStandardMaterial;
type Palette = ReturnType<typeof finishes>;

/** The coachbuilt customs retain the fleet's licensed chassis, glass and seated drivers.
 * All parts use the Car Kit's metre scale and +Z nose. */
const COLOURS: Record<SpecialtyVehicleId, readonly [number, number, number]> = {
  starfall: [0x7144c9, 0x51e6e1, 0xecc783],
  lawnmageddon: [0xa5c93e, 0xf5aa43, 0xe1e5d2],
  sundae: [0xf7e6c6, 0xf06a87, 0x71d8ce],
  royal: [0x203f4b, 0xe5b45b, 0xf4dfaa],
  bass: [0x296c7b, 0xef68ba, 0x73e5de],
};

function finishes(id: SpecialtyVehicleId) {
  const [colour, accent, trim] = COLOURS[id];
  const material = (name: string, colour: number, metalness = 0, roughness = 0.5) => {
    const m = new THREE.MeshStandardMaterial({ color: colour, metalness, roughness });
    m.name = 'specialty-' + name;
    return m;
  };
  const paint = material('enamel', colour, 0.28, 0.3);
  const secondary = material('accent', accent, 0.16, 0.37);
  const metal = material('brushed-trim', trim, 0.5, 0.29);
  const dark = material('graphite', 0x25303c, 0.3, 0.56);
  const rubber = material('rubber', 0x202b32, 0, 0.88);
  const chrome = material('machined-alloy', 0xc6d5da, 0.55, 0.26);
  const light = material('light-pipe', accent, 0.1, 0.25);
  light.emissive.setHex(accent);
  light.emissiveIntensity = 0.7;
  const ivory = material('ivory', 0xfff1d5, 0, 0.66);
  return { paint, secondary, metal, dark, rubber, chrome, light, ivory };
}

/** Static coachwork is merged by finish. Far LODs retain hero silhouettes while
 * omitting bolts, grilles, tread blocks and lettering. */
class Coachwork {
  private readonly parts = new Map<Finish, THREE.BufferGeometry[]>();
  constructor(readonly parent: THREE.Object3D, readonly far: boolean, readonly p: Palette) {}
  piece(geometry: THREE.BufferGeometry, material: Finish, position: Point = [0, 0, 0], rotation: Point = [0, 0, 0]) {
    geometry.rotateX(rotation[0]); geometry.rotateY(rotation[1]); geometry.rotateZ(rotation[2]);
    geometry.translate(...position);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.deleteAttribute('uv');
    const bucket = this.parts.get(material) ?? [];
    bucket.push(flat); this.parts.set(material, bucket);
  }
  box(position: Point, dimensions: Point, material: Finish, radius = 0.04, rotation: Point = [0, 0, 0]) {
    this.piece(this.far ? new THREE.BoxGeometry(...dimensions) :
      new RoundedBoxGeometry(...dimensions, 2, Math.min(radius, ...dimensions.map(n => n * 0.45))),
    material, position, rotation);
  }
  cylinder(position: Point, radius: number, length: number, material: Finish,
    rotation: Point = [Math.PI / 2, 0, 0], top = radius) {
    this.piece(new THREE.CylinderGeometry(top, radius, length, this.far ? 10 : 24), material, position, rotation);
  }
  ring(position: Point, radius: number, tube: number, material: Finish, rotation: Point = [0, 0, 0], arc = Math.PI * 2) {
    this.piece(new THREE.TorusGeometry(radius, tube, this.far ? 4 : 6, this.far ? 12 : 28, arc), material, position, rotation);
  }
  beam(start: Point, end: Point, radius: number, material: Finish) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end), delta = b.clone().sub(a);
    const geometry = new THREE.CylinderGeometry(radius, radius, delta.length(), this.far ? 5 : 10);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
    this.piece(geometry, material, a.add(b).multiplyScalar(0.5).toArray() as [number, number, number]);
  }
  sweep(points: readonly Point[], radius: number, material: Finish, tip = radius) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const segments = this.far ? 10 : 22, radial = this.far ? 5 : 8;
    const geometry = new THREE.TubeGeometry(curve, segments, radius, radial, false);
    if (tip !== radius) {
      const position = geometry.getAttribute('position'), v = new THREE.Vector3();
      for (let i = 0; i <= segments; i++) {
        const centre = curve.getPointAt(i / segments), factor = 1 + (tip / radius - 1) * i / segments;
        for (let j = 0; j <= radial; j++) {
          const index = i * (radial + 1) + j;
          v.fromBufferAttribute(position, index).sub(centre).multiplyScalar(factor).add(centre);
          position.setXYZ(index, v.x, v.y, v.z);
        }
      }
      geometry.computeVertexNormals();
    }
    this.piece(geometry, material);
  }
  sphere(position: Point, scale: Point, material: Finish) {
    const geometry = new THREE.SphereGeometry(1, this.far ? 10 : 20, this.far ? 7 : 12);
    geometry.scale(...scale); this.piece(geometry, material, position);
  }
  finish(name: string) {
    for (const [material, pieces] of this.parts) {
      const geometry = mergeGeometries(pieces)!;
      for (const piece of pieces) piece.dispose();
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name + '-' + material.name; mesh.receiveShadow = true;
      this.parent.add(mesh);
    }
    this.parts.clear();
  }
}

function motion(parent: THREE.Object3D, name: string, kind: string, position: Point, axis: 'x' | 'y' | 'z' = 'z') {
  const group = new THREE.Group();
  group.name = name; group.position.set(...position);
  group.userData.specialtyMotion = kind; group.userData.specialtyAxis = axis;
  parent.add(group); return group;
}

/** Shallow nacelles have a dark throat, concentric lip and pitched fan blades. */
function turbine(shop: Coachwork, centre: Point, radius: number, length: number) {
  const { p, far } = shop, [x, y, z] = centre;
  shop.cylinder(centre, radius, length, p.chrome, [Math.PI / 2, 0, 0], radius * 0.88);
  shop.cylinder([x, y, z - length * 0.5 - 0.003], radius * 0.83, 0.027, p.dark);
  shop.ring([x, y, z - length * 0.5 - 0.02], radius * 0.91, radius * 0.095, p.metal);
  shop.ring([x, y, z - length * 0.5 - 0.035], radius * 0.71, radius * 0.04, p.light);
  if (!far) {
    for (const offset of [-0.28, 0.03, 0.29])
      shop.ring([x, y, z + length * offset], radius * (0.96 - offset * 0.07), 0.014, p.dark);
    const fan = motion(shop.parent, 'specialty-turbine-fan', 'turbine', [x, y, z - length * 0.5 - 0.045]);
    const blades = new Coachwork(fan, false, p);
    blades.sphere([0, 0, 0], [radius * 0.19, radius * 0.19, radius * 0.1], p.chrome);
    for (let j = 0; j < 7; j++) {
      const angle = j * Math.PI * 2 / 7;
      blades.box([Math.sin(angle) * radius * 0.4, Math.cos(angle) * radius * 0.4, 0],
        [radius * 0.15, radius * 0.7, 0.035], p.chrome, 0.015, [0, 0.3, -angle + 0.27]);
    }
    blades.finish('turbine');
  }
}

function starfall(shop: Coachwork) {
  const { p, far } = shop;
  // Sweep the splitter, wing and diffuser from closed airfoil sections.
  // A shallow dihedral lifts the wing tips while the splitter wraps the nose.
  function foil(z:number,y:number,width:number,chord:number,sweep:number,lift:number,paint:Finish){
    const section=[[-.5,0],[-.37,.021],[.12,.037],[.424,.027],[.5,.004],[.438,-.016],[.112,-.024],[-.5,0]] as const;
    const positions:number[]=[],indices:number[]=[],n=far?6:20;
    for(let i=0;i<=n;i++){
      const u=2*i/n-1, blend=u*u;
      for(const [j,[v,h]] of section.entries()){
        const b=positions.length/3, a=b-section.length;
        positions.push(u*width,y+h+lift*blend-.041*v,z+sweep*blend+chord*v*(1-.26*blend));
        if(i&&j)indices.push(a-1,a,b-1,b-1,a,b);
      }
    }
    for(const end of [0,n]){
      const start=end*section.length;
      for(let j=1;j<section.length-2;j++){
        const a=start+j;
        if(end)indices.push(start,a,a+1);
        else indices.push(start,a+1,a);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setIndex(indices);g.computeVertexNormals();
    shop.piece(g,paint);
  }
  foil(1.271,.231,.871,.574,-.219,.052,p.dark);
  shop.sweep([[-.839,.272,1.278],[-.617,.244,1.423],[0,.209,1.552],
    [.617,.244,1.423],[.839,.272,1.278]],.015,p.light);
  shop.sweep([[0,.739,.633],[0,.697,.881],[0,.593,1.144]],.013,p.metal);
  for (const side of [-1, 1]) {
    shop.sweep([[side*.665,.272,-.36],[side*.739,.251,-.212],[side*.782,.213,.18],
      [side*.657,.348,.391]],.058,p.paint);
    shop.beam([side*.78,.19,-.275],[side*.793,.213,.236],.018,p.light);
    shop.sweep([[side * 0.45, 0.62, 1.16], [side * 0.69, 0.76, 1.20],
      [side * 0.75, 1.00, 1.02], [side * 0.61, 1.11, 0.82]], 0.087, p.metal, 0.012);
    shop.beam([side * 0.55, 0.57, -1.05], [side * 0.55, 1.39, -1.20], 0.045, p.dark);
    const tip=new THREE.Shape();
    tip.moveTo(-.228,-.097);tip.lineTo(.124,-.074);
    tip.quadraticCurveTo(.258,-.014,.199,.069);
    tip.lineTo(-.261,.12);tip.closePath();
    const plate=new THREE.ExtrudeGeometry(tip,{depth:.027,bevelEnabled:false,curveSegments:far?3:7});
    shop.piece(plate,p.paint,[side*.841-.013,1.482,-1.306],[0,Math.PI/2,0]);
    turbine(shop, [side * 0.48, 0.80, -1.25], 0.275, 0.79);
    if (!far) for (let i = 0; i < 5; i++)
      shop.box([side * 0.681, 0.692, -0.43 - i * 0.09], [0.097, 0.023, 0.035], p.dark, 0.009, [0, 0, side * 0.2]);
  }
  foil(-1.221,1.39,.855,.434,-.077,.087,p.paint);
  shop.sweep([[-.839,1.497,-1.224],[-.44,1.437,-1.132],[0,1.417,-1.1],
    [.44,1.437,-1.132],[.839,1.497,-1.224]],.012,p.metal);
  foil(-1.398,.273,.702,.577,.124,.063,p.dark);
  for (const x of [-0.5, -0.25, 0, 0.25, 0.5])
    shop.box([x, .238, -1.478+.226*x*x], [.023,.151,.394], p.dark,.009,[-.147,0,0]);
}

function monsterWheel(parent: THREE.Object3D, p: Palette, x: number, z: number, axle: string, far: boolean) {
  const wheel = new THREE.Group();
  wheel.name = 'wheel-' + axle + '-' + (x > 0 ? 'left' : 'right');
  wheel.userData.part = far ? 'silhouette-' + wheel.name : wheel.name; wheel.position.set(x, 0.415, z);
  const shop = new Coachwork(wheel, far, p);
  shop.cylinder([0, 0, 0], far ? 0.52 : 0.49, 0.36, p.rubber, [0, 0, Math.PI / 2]);
  const side = Math.sign(x);
  shop.cylinder([side * 0.184, 0, 0], 0.29, 0.028, p.metal, [0, 0, Math.PI / 2]);
  shop.cylinder([side * 0.206, 0, 0], 0.20, 0.04, p.dark, [0, 0, Math.PI / 2]);
  shop.cylinder([side * 0.229, 0, 0], 0.075, 0.06, p.chrome, [0, 0, Math.PI / 2]);
  if (!far) for (let j = 0; j < 16; j++) {
    const angle = j * Math.PI * 2 / 16;
    for (const shoulder of [-1, 1])
      shop.piece(new THREE.BoxGeometry(0.17, 0.065, 0.105).rotateY(shoulder * 0.32).rotateX(angle), p.rubber,
        [shoulder * 0.087, Math.cos(angle) * 0.49, Math.sin(angle) * 0.49]);
    if (j % 2 === 0) shop.cylinder([side * 0.212, Math.cos(angle) * 0.245, Math.sin(angle) * 0.245],
      0.019, 0.026, p.chrome, [0, 0, Math.PI / 2]);
  }
  shop.finish('monster-wheel');
  // Six separate chunky tyres need daylight between them, including the tread tips.
  // Bake this into the geometry so the fleet's measured axle radius stays exact.
  for (const child of wheel.children) if (child instanceof THREE.Mesh) child.geometry.scale(1, 0.79, 0.79);
  parent.add(wheel); return wheel;
}

function lawnmageddon(shop: Coachwork) {
  const { p, far } = shop;
  if (far) {
    shop.box([0, 0.74, 0.07], [1.12, 0.34, 2.3], p.dark, 0.06);
    shop.box([0, 0.82, 0.66], [0.80, 0.32, 1.0], p.paint, 0.08);
    shop.box([0, 1.77, -0.35], [1.24, 0.12, 0.92], p.paint, 0.04);
    for (const side of [-1, 1]) shop.beam([side * 0.48, 0.98, -0.69], [side * 0.48, 1.77, -0.69], 0.05, p.dark);
  }
  shop.box([0, 0.65, -0.14], [1.13, 0.15, 2.54], p.dark, 0.05);
  shop.box([0, 1.87, -0.32], [1.29, 0.14, 1.04], p.paint, 0.06);
  shop.box([0, 1.96, -0.18], [0.98, 0.07, 0.14], p.dark, 0.028);
  for (const x of [-0.37, -0.12, 0.12, 0.37]) shop.cylinder([x, 1.97, -0.09], 0.065, 0.035, p.ivory);
  // A mounted Roots-style blower bridges the measured .978 m bonnet and the
  // plenum's 1.395 m underside. Every housing overlaps its adjoining flange;
  // the profile must never read as a floating intake above the engine.
  shop.box([0, 0.992, 0.72], [0.55, 0.05, 0.57], p.dark, 0.026);
  shop.box([0, 1.027, 0.72], [0.53, 0.07, 0.55], p.chrome, 0.028);
  shop.box([0, 1.235, 0.72], [0.39, 0.38, 0.43], p.dark, 0.045);
  if (!far) {
    for (const y of [1.07, 1.145, 1.22, 1.295, 1.37])
      shop.box([0, y, 0.72], [0.44, 0.027, 0.48], p.chrome, 0.013);
    for (const x of [-0.22, 0.22]) for (const z of [0.50, 0.94])
      shop.cylinder([x, 1.069, z], 0.024, 0.022, p.metal, [0, 0, 0]);
  }
  shop.box([0, 1.48, 0.72], [0.54, 0.17, 0.53], p.chrome, 0.055);
  for (const x of [-0.15, 0.15]) {
    shop.cylinder([x, 1.59, 0.72], 0.13, 0.10, p.chrome, [0, 0, 0]);
    shop.cylinder([x, 1.646, 0.72], 0.092, 0.014, p.dark, [0, 0, 0]);
  }
  for (const side of [-1, 1]) {
    for (const z of [-0.87, 0, 0.87]) {
      const wheel = monsterWheel(shop.parent, p, side * 0.64, z, z > 0 ? 'front' : z < 0 ? 'back' : 'middle', far);
      if (far) {
        for (const child of wheel.children) if (child instanceof THREE.Mesh)
          shop.piece(child.geometry, child.material as Finish, wheel.position.toArray() as [number, number, number]);
        wheel.removeFromParent();
      }
      shop.beam([0, 0.57, z], [side * 0.64, 0.415, z], 0.055, p.chrome);
      shop.beam([side * 0.43, 0.93, z + 0.17], [side * 0.61, 0.44, z], 0.041, p.secondary);
    }
    shop.sweep([[side * 0.43, 0.98, 0.22], [side * 0.64, 1.17, 0.05],
      [side * 0.64, 1.88, 0.05], [side * 0.65, 2.00, -0.05]], 0.055, p.chrome);
    shop.box([side * 0.70, 1.11, -0.39], [0.23, 0.10, 1.33], p.paint, 0.04);
  }
  shop.cylinder([0, 0.44, 1.52], 0.23, 1.57, p.dark, [0, 0, Math.PI / 2]);
  for (const x of [-0.79, 0.79]) {
    shop.cylinder([x, 0.44, 1.52], 0.23, 0.06, p.secondary, [0, 0, Math.PI / 2]);
    shop.beam([x * 0.5, 0.73, 0.88], [x * 0.5, 0.50, 1.52], 0.06, p.dark);
  }
  for (let j = 0; j < (far ? 5 : 9); j++) {
    const x = -0.67 + j * 1.34 / (far ? 4 : 8);
    shop.box([x, 0.38, 1.72], [0.075, 0.25, 0.10], p.metal, 0.023, [-0.24, 0, 0]);
  }
  shop.beam([-0.83, 0.72, 1.55], [0.83, 0.72, 1.55], 0.043, p.secondary);
}

/** Reclassify only painted palette triangles: whole-material tinting also colours
 * tyres, lining and metalwork in the Car Kit's shared atlas. */
function repaint(root: THREE.Object3D, id: SpecialtyVehicleId, paint: Finish) {
  const swatch = { starfall: 0.844, lawnmageddon: 0.594, sundae: 0.969, royal: 0.594, bass: 0.469 }[id];
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const original = node.material;
    if (Array.isArray(original)) return;
    if (original.name === 'coachwork') { node.material = paint; return; }
    if (original.name !== 'base' && original.name !== 'colormap') return;
    const geometry = node.geometry, uv = geometry.getAttribute('uv'), index = geometry.index;
    if (!uv || !index) return;
    const neutral: number[] = [], coloured: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3;
      const v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
      const isPaint = Math.abs(u - swatch) < 0.015 && v > 0.25 && v < 0.5;
      const deliveryBox = id === 'bass' && original.name === 'colormap' &&
        Math.abs(u - 0.844) < 0.015 && v >= 0.5 && v < 0.75;
      const bucket = isPaint || deliveryBox ? coloured : neutral;
      bucket.push(a, b, c);
    }
    if (!coloured.length) return;
    const own = geometry.clone();
    own.setIndex([...neutral, ...coloured]); own.clearGroups();
    if (neutral.length) own.addGroup(0, neutral.length, 0);
    own.addGroup(neutral.length, coloured.length, 1);
    node.geometry = own; node.material = [original, paint];
  });
}

/** Tiny locally drawn enamel badges avoid another downloaded texture atlas. */
function badge(parent: THREE.Object3D, id: SpecialtyVehicleId, p: Palette) {
  if (typeof document === 'undefined' || id === 'starfall' || id === 'royal') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const context = canvas.getContext('2d'); if (!context) return;
  const label = { lawnmageddon: ['LAWN', 'MAGEDDON', 'SIX WHEELS. ZERO MERCY.'],
    sundae: ['SUNDAE', 'AFTERBURNER', 'SOFT SERVE • HARD THRUST'],
    bass: ['BASS', 'CATHEDRAL', 'NONI’S CUSTOM SOUND'] }[id];
  context.fillStyle = '#' + p.paint.color.getHexString(); context.fillRect(0, 0, 512, 192);
  context.strokeStyle = '#' + p.metal.color.getHexString();
  context.lineWidth = 7; context.strokeRect(9, 9, 494, 174);
  context.textAlign = 'center'; context.fillStyle = id === 'bass' ? '#fff1d5' : '#25303c';
  context.font = '900 40px sans-serif'; context.fillText(label[0]!, 256, 55);
  context.font = '900 58px sans-serif'; context.fillText(label[1]!, 256, 117, 470);
  context.font = '700 18px sans-serif'; context.fillText(label[2]!, 256, 157, 470);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.47, metalness: 0.1 });
  material.name = 'specialty-enamel-badge';
  const size = id === 'lawnmageddon' ? [0.57, 0.22] : id === 'sundae' ? [0.81, 0.30] : [1.03, 0.39];
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), material);
    plate.rotation.y = side * Math.PI / 2;
    plate.position.set(side * (id === 'lawnmageddon' ? 0.425 : id === 'sundae' ? 0.759 : 0.657),
      id === 'lawnmageddon' ? 1.22 : id === 'sundae' ? 0.57 : 1.07,
      id === 'lawnmageddon' ? 0.62 : id === 'sundae' ? -0.43 : -0.56);
    plate.name = 'specialty-painted-nameplate'; parent.add(plate);
  }
}

export function createSpecialtyVehicle(template: THREE.Object3D, id: SpecialtyVehicleId): THREE.Object3D {
  const root = template.clone(true);
  root.name = 'specialty-' + id; root.userData.specialty = id;
  const near = root.children.find(child => child.userData.detail);
  const far = root.children.find(child => child.userData.distant);
  // Original donor fallback gets the same LOD hierarchy as the optimized bundle.
  const detailed = near ?? new THREE.Group();
  if (!near) {
    detailed.add(...[...root.children]); detailed.userData.detail = true; root.add(detailed);
  }
  const distant = far ?? new THREE.Group();
  if (!far) {
    distant.add(detailed.clone(true)); distant.userData.distant = true; root.add(distant);
  }
  const p = finishes(id);
  if (id === 'lawnmageddon') {
    const wheels: THREE.Object3D[] = [];
    detailed.traverse(node => { if (/^wheel-/.test(String(node.userData.part ?? node.name))) wheels.push(node); });
    for (const wheel of wheels) wheel.removeFromParent();
    for (const child of detailed.children) child.position.y += 0.24;
    distant.clear();
  }
  if (id === 'royal') {
    detailed.traverse(node => {
      const part = String(node.userData.part ?? node.name);
      if (part === 'body' || /-driver$/.test(node.name)) {
        node.position.z *= 1.19;
        if (part === 'body') node.scale.z *= 1.19;
      } else if (/^wheel-/.test(part)) node.position.z *= 1.19;
    });
    // Stretch only the baked donor, not the new close/far coachwork.
    {
      const donor = new THREE.Group();
      donor.add(...[...distant.children]); donor.scale.z = 1.19;
      if (distant instanceof THREE.Mesh) { distant.geometry = distant.geometry.clone().scale(1, 1, 1.19); }
      distant.add(donor);
    }
  }
  repaint(root, id, p.paint);
  distant.traverse(node => {
    const part = String(node.userData.part ?? node.name);
    if (/^wheel-/.test(part)) node.userData.part = 'silhouette-' + part;
  });
  const build = { starfall, lawnmageddon, sundae, royal, bass }[id];
  const closeArt = new Coachwork(detailed, false, p); build(closeArt); closeArt.finish(id + '-coachwork');
  badge(detailed, id, p);
  const farArt = new Coachwork(distant, true, p); build(farArt); farArt.finish(id + '-silhouette');
  distant.visible = false; return root;
}

function speaker(shop: Coachwork, x: number, y: number, z: number, radius: number, rotation: Point = [0, 0, 0]) {
  const geometry = new THREE.CylinderGeometry(radius, radius * 0.72, 0.055, shop.far ? 10 : 24).rotateX(Math.PI / 2);
  shop.piece(geometry, shop.p.rubber, [x, y, z], rotation);
  shop.ring([x, y, z], radius, 0.024, shop.p.chrome, rotation);
  const cap = new THREE.SphereGeometry(radius * 0.38, shop.far ? 8 : 16, 8);
  cap.scale(1, 1, 0.40); shop.piece(cap, shop.p.dark, [x, y, z], rotation);
}

function bass(shop: Coachwork) {
  const { p, far } = shop;
  shop.box([0, 0.235, 0.191], [1.53, 0.113, .816], p.dark, .047);
  for (const side of [-1, 1]) {
    shop.sweep([[side*.612,.46,-.254],[side*.763,.252,-.094],[side*.763,.252,.48],
      [side*.611,.467,.652]],.027,p.light);
    shop.box([side * 0.48, 1.77, -1.42], [0.67, 1.50, 0.36], p.dark, 0.065);
    shop.box([side * 0.48, 2.52, -1.42], [0.69, 0.08, 0.38], p.secondary, 0.03);
    for (const y of [1.31, 1.86, 2.28]) speaker(shop, side * 0.48, y, -1.617, y > 2 ? 0.15 : 0.235);
    shop.box([side * 0.73, 1.77, -0.57], [0.24, 0.86, 1.27], p.dark, 0.055);
    for (const z of [-0.91, -0.23]) speaker(shop, side * 0.853, 1.79, z, 0.23, [0, Math.PI / 2, 0]);
    shop.box([side * 0.865, 2.14, -0.57], [0.024, 0.025, 1.17], p.light, 0.009);
    if (!far) for (const z of [-1.16, 0.02]) for (const y of [1.42, 2.10])
      shop.sphere([side * 0.865, y, z], [0.014, 0.019, 0.019], p.chrome);
  }
  shop.box([0, 1.74, -0.49], [1.30, 0.13, 1.85], p.paint, 0.05);
  shop.beam([0, 1.79, -0.49], [0, 2.48, -0.49], 0.035, p.chrome);
  const orb = motion(shop.parent, 'specialty-mirror-ball', 'disco', [0, 2.52, -0.49], 'y');
  const mirrored = new Coachwork(orb, far, p);
  mirrored.piece(new THREE.IcosahedronGeometry(0.285, far ? 1 : 2), p.chrome);
  mirrored.ring([0, 0, 0], 0.289, 0.014, p.secondary, [Math.PI / 2, 0, 0]);
  if (!far) for (let j = 0; j < 16; j++) {
    const angle = j * Math.PI * 2 / 16;
    mirrored.box([Math.cos(angle) * 0.281, 0.045, Math.sin(angle) * 0.281], [0.015, 0.043, 0.043],
      j % 3 ? p.ivory : p.light, 0.003, [0, -angle, 0]);
  }
  mirrored.finish('mirror-ball');
  shop.box([0, 1.92, -1.64], [0.24, 0.81, 0.055], p.paint, 0.025);
  for (let j = 0; j < (far ? 3 : 5); j++) {
    const x = (j - (far ? 1 : 2)) * 0.038;
    const bars = motion(shop.parent, 'specialty-equalizer-' + j, 'equalizer', [x, 1.61, -1.68], 'y');
    bars.userData.specialtyPhase = j * 1.17;
    bars.add(new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.48, 0.022).translate(0, 0.24, 0), p.light));
  }
  // The cab roof is at 1.30 m around z=.8, behind the raked windscreen.
  // Seat the visor on that header and brace its outer corners; the driver's
  // central sightline remains open below the shallow overhang.
  shop.box([0, 1.325, 0.92], [1.09, 0.10, 0.32], p.secondary, 0.035);
  for (const side of [-1, 1]) {
    shop.box([side * 0.455, 1.315, 0.79], [0.12, 0.05, 0.15], p.chrome, 0.018);
    shop.beam([side * 0.465, 1.305, 0.80], [side * 0.53, 1.25, 1.00], 0.018, p.chrome);
    shop.beam([side * 0.53, 1.25, 1.00], [side * 0.53, 1.325, 1.00], 0.018, p.chrome);
  }
}

function royal(shop: Coachwork) {
  const { p, far } = shop;
  const water = new THREE.MeshStandardMaterial({ color: 0x57c9d5, roughness: 0.24, metalness: 0.12 });
  water.name = 'specialty-spa-water';
  shop.box([0, 0.313, -0.03], [1.42, 0.16, 1.01], p.paint, 0.055);
  for (const side of [-1, 1]) {
    shop.box([side * 0.736, 0.381, 0], [0.034, 0.026, .939], p.metal, 0.012);
    shop.box([side * 0.71, 0.73, -1.14], [0.13, 0.21, 0.80], p.paint, 0.05, [-0.18, 0, 0]);
    shop.box([side * 0.72, 0.84, -1.16], [0.054, 0.045, 0.77], p.metal, 0.021, [-0.18, 0, 0]);
    shop.box([side * .713, .241, 0], [.179,.087,1.028], p.dark, .031);
    shop.sweep([[side*.727,.375,.557],[side*.782,.228,.417],
      [side*.782,.228,-.417],[side*.727,.375,-.557]],.021,p.metal);
  }
  shop.box([0, 0.64, 1.63], [0.72, 0.47, 0.12], p.metal, 0.045);
  shop.box([0, 0.64, 1.704], [0.56, 0.35, 0.024], p.dark, 0.018);
  for (let j = 0; j < (far ? 6 : 11); j++)
    shop.box([-0.25 + j * 0.5 / (far ? 5 : 10), 0.64, 1.72], [0.018, 0.33, 0.025], p.chrome, 0.008);
  shop.sphere([0, 0.98, 1.52], [0.075, 0.085, 0.075], p.metal);
  shop.beam([0, 0.83, 1.52], [0, 1.00, 1.52], 0.022, p.metal);
  // The donor taxi sign lies along Z on the roof. Enclose it completely in a
  // coachbuilt plinth, centred on the roof rather than cantilevering the crown.
  shop.box([0, 1.40, -0.23], [0.66, 0.24, 0.69], p.paint, 0.045);
  shop.box([0, 1.30, -0.23], [0.70, 0.035, 0.73], p.metal, 0.017);
  shop.box([0, 1.50, -0.23], [0.70, 0.035, 0.73], p.metal, 0.017);
  for (const side of [-1, 1]) shop.sphere([side * 0.331, 1.40, -0.23], [0.018, 0.045, 0.045], p.metal);
  shop.cylinder([0, 1.54, -0.23], 0.31, 0.095, p.metal, [0, 0, 0]);
  shop.ring([0, 1.61, -0.23], 0.30, 0.029, p.chrome, [Math.PI / 2, 0, 0]);
  for (let j = 0; j < 7; j++) {
    const angle = j * Math.PI * 2 / 7, x = Math.cos(angle) * 0.25, z = -0.23 + Math.sin(angle) * 0.25;
    shop.cylinder([x, 1.74, z], 0.072, 0.28, p.metal, [0, 0, 0], 0.017);
    shop.sphere([x, 1.89, z], [0.039, 0.039, 0.039], p.secondary);
  }
  // A painted cradle carries the spa; the rear feet penetrate the boot surface
  // and the upper crossrails overlap the basin underside, including in profile.
  shop.box([0, 0.70, -1.08], [1.08, 0.34, 0.88], p.paint, 0.06);
  for (const z of [-1.40, -0.75]) shop.box([0, 0.87, z], [1.15, 0.07, 0.12], p.metal, 0.027);
  for (const side of [-1, 1]) {
    shop.box([side * 0.46, 0.42, -1.40], [0.16, 0.06, 0.16], p.metal, 0.02);
    shop.beam([side * 0.46, 0.42, -1.40], [side * 0.46, 0.88, -1.40], 0.029, p.metal);
    shop.beam([side * 0.64, 0.67, -1.03], [side * 0.50, 0.88, -1.03], 0.026, p.metal);
  }
  shop.box([0, 0.99, -1.08], [1.19, 0.27, 0.97], p.ivory, 0.12);
  shop.box([0, 1.132, -1.08], [0.94, 0.03, 0.72], water, 0.12);
  for (const side of [-1, 1]) shop.box([side * 0.54, 1.15, -1.08], [0.12, 0.13, 1.03], p.metal, 0.05);
  shop.box([0, 1.15, -1.55], [1.13, 0.13, 0.12], p.metal, 0.05);
  shop.beam([0, 1.10, -1.49], [0, 1.83, -1.49], 0.025, p.metal);
  shop.sweep([[0, 1.83, -1.49], [0, 1.95, -1.25], [0, 1.88, -1.04]], 0.021, p.metal);
  if (far) shop.beam([0, 1.89, -1.04], [0, 1.785, -1.04], 0.014, p.metal);
  else for (let j = 0; j < 3; j++)
    shop.ring([0, 1.865 - j * 0.03, -1.04], 0.018, 0.005, p.metal, [0, j % 2 ? Math.PI / 2 : 0, 0]);
  shop.sphere([0, 1.785, -1.04], [0.022, 0.022, 0.022], p.metal);
  for (let j = 0; j < 3; j++) {
    const angle = j * Math.PI * 2 / 3;
    shop.beam([0, 1.785, -1.04], [Math.cos(angle) * 0.15, 1.76, -1.04 + Math.sin(angle) * 0.15], 0.009, p.metal);
  }
  shop.ring([0, 1.76, -1.04], 0.15, 0.018, p.metal, [Math.PI / 2, 0, 0]);
  for (let j = 0; j < 5; j++) {
    const angle = j * Math.PI * 2 / 5;
    shop.beam([Math.cos(angle) * 0.15, 1.76, -1.04 + Math.sin(angle) * 0.15],
      [Math.cos(angle) * 0.15, 1.62, -1.04 + Math.sin(angle) * 0.15], 0.008, p.metal);
    shop.sphere([Math.cos(angle) * 0.15, 1.60, -1.04 + Math.sin(angle) * 0.15], [0.03, 0.05, 0.03], p.ivory);
  }
}

function sundae(shop: Coachwork) {
  const { p, far } = shop;
  const waffle = new THREE.MeshStandardMaterial({ color: 0xc99a5e, roughness: 0.78 });
  waffle.name = 'specialty-waffle';
  const mint = new THREE.MeshStandardMaterial({ color: 0x8ad8c5, roughness: 0.74 });
  mint.name = 'specialty-mint-ice-cream';
  shop.box([0, .286, 0], [1.474,.14,.765], p.secondary, .058);
  for (const side of [-1,1]) for (const z of [-.76,.76])
    shop.ring([side*.599,.3,z],.361,.036,p.secondary,[0,Math.PI/2,0],Math.PI);
  shop.box([0, 1.39, -0.37], [1.54, 0.10, 1.75], p.ivory, 0.055);
  for (const side of [-1, 1]) {
    shop.box([side * 0.78, 0.69, -0.47], [0.06, 0.055, 1.61], p.metal, 0.022);
    shop.box([side * 0.80, 1.23, -0.49], [0.17, 0.09, 1.37], p.secondary, 0.035);
    shop.box([side * 0.77, 0.94, -0.51], [0.037, 0.40, 1.08], p.dark, 0.023);
    shop.box([side * 0.803, 0.79, -0.51], [0.17, 0.055, 1.17], p.chrome, 0.025);
    if (!far) for (let j = 0; j < 7; j++)
      shop.box([side * 0.80, 1.234, -1.01 + j * 0.172], [0.19, 0.096, 0.085], p.ivory, 0.016);
    turbine(shop, [side * 0.61, 1.02, -1.18], 0.24, 0.84);
    shop.ring([side * 0.61, 1.02, -1.25], 0.244, 0.035, p.secondary);
  }
  shop.cylinder([0, 1.64, -0.42], 0.12, 0.46, waffle, [0, 0, 0], 0.32);
  shop.ring([0, 1.87, -0.42], 0.31, 0.035, waffle, [Math.PI / 2, 0, 0]);
  if (!far) for (let j = 0; j < 10; j++) {
    const angle = j * Math.PI * 2 / 10;
    const a: Point = [Math.cos(angle) * 0.13, 1.44, -0.42 + Math.sin(angle) * 0.13];
    const b: Point = [Math.cos(angle + 0.42) * 0.31, 1.86, -0.42 + Math.sin(angle + 0.42) * 0.31];
    const c: Point = [Math.cos(angle - 0.42) * 0.31, 1.86, -0.42 + Math.sin(angle - 0.42) * 0.31];
    shop.beam(a, b, 0.009, p.ivory); shop.beam(a, c, 0.009, p.ivory);
  }
  const scoops: [Point, Point, Finish][] = [
    [[0, 1.99, -0.42], [0.39, 0.31, 0.39], p.ivory],
    [[-0.045, 2.32, -0.41], [0.345, 0.29, 0.345], p.secondary],
    [[0.02, 2.59, -0.43], [0.285, 0.25, 0.285], mint],
  ];
  for (const [point, scale, material] of scoops) {
    shop.sphere(point, scale, material);
    for (let j = 0; j < (far ? 5 : 9); j++) {
      const angle = j * Math.PI * 2 / (far ? 5 : 9);
      shop.sphere([point[0] + Math.cos(angle) * scale[0] * 0.72, point[1] - scale[1] * 0.48,
        point[2] + Math.sin(angle) * scale[2] * 0.72], [0.095, 0.07, 0.095], material);
    }
  }
  shop.sphere([0.06, 2.86, -0.41], [0.085, 0.08, 0.085], p.secondary);
  if (!far) {
    shop.sweep([[0.06, 2.9, -0.41], [0.10, 2.945, -0.40], [0.15, 2.946, -0.40]], 0.009, p.dark);
    for (let j = 0; j < 16; j++) {
      const angle = j * 2.39996;
      shop.box([Math.cos(angle) * 0.31, 2.32 + Math.sin(j * 2.7) * 0.14,
        -0.41 + Math.sin(angle) * 0.31], [0.045, 0.014, 0.018], j % 2 ? p.ivory : p.metal, 0.006,
      [0, -angle, j * 0.6]);
    }
  }
}
