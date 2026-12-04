import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boardwalkBerths } from '../world/boardwalk';
import type { IslandData, Vec3 } from '../world/types';
import { midwayModel, type RideModel } from './MidwayModels';
import { isMidway, type MidwayId } from './MidwayRides';
import { RollerPaint } from './RollerPaint';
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
    this.add(new T.SphereGeometry(1, 18, 12), color, x, y, z, [w, h, d]);
  }
  rod(color: number, a: T.Vector3, b: T.Vector3, r: number) {
    const delta = b.clone().sub(a),
      mid = a.clone().lerp(b, 0.5);
    this.add(
      new T.CylinderGeometry(r, r, delta.length(), 8),
      color,
      mid.x,
      mid.y,
      mid.z,
      [1, 1, 1],
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), delta.normalize()),
    );
  }
  finish(mat: T.Material): T.Mesh {
    const geometry = mergeGeometries(this.parts)!;
    for (const g of this.parts) g.dispose();
    this.parts = [];
    const mesh = new T.Mesh(geometry, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

function boat(a: Assembly) {
  // Joined keel, chine, rubbing strake and narrow gunwales leave an open cockpit.
  const sections = [
    [-3.3, 0.05, 0.82],
    [-2.65, 0.82, 0.76],
    [-1.7, 1.15, 0.68],
    [-0.35, 1.25, 0.64],
    [1.35, 1.15, 0.6],
    [2.52, 0.92, 0.59],
  ];
  const points: number[] = [];
  function patch(p: number[], q: number[], r: number[], s: number[], color: number) {
    points.push(...p, ...q, ...r, ...p, ...r, ...s);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    g.computeVertexNormals();
    a.add(g, color);
    points.length = 0;
  }
  for (let i = 1; i < sections.length; i++) {
    const [z, w, h] = sections[i - 1]!,
      [zz, ww, hh] = sections[i]!;
    for (const side of [-1, 1]) {
      const ring = (s: number, width: number, height: number) => [
        [0, -0.37, s],
        [side * width * 0.74, -0.14, s],
        [side * width, height - 0.12, s],
        [side * width, height, s],
        [side * width * 0.8, height, s],
      ];
      const u = ring(z!, w!, h!),
        v = ring(zz!, ww!, hh!);
      for (let j = 0; j < 4; j++) patch(u[j]!, v[j]!, v[j + 1]!, u[j + 1]!, [dark, blue, cream, wood][j]!);
    }
  }
  a.box(blue, 0, 0.15, 2.5, 1.81, 0.85, 0.12);
  a.oval(wood, 0, 0.67, -1.95, 0.89, 0.11, 1.04);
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
    a.rod(brass, v(x * 0.7, 0.81, -2), v(x * 0.48, 0.94, -2.56), 0.04);
    a.oval(cream, x * 0.7, 0.66, 1.88, 0.1, 0.12, 0.17);
  }
}

function plane(a: Assembly) {
  a.oval(blue, 0, 1.33, 0, 0.65, 0.68, 2.83);
  a.oval(cream, 0, 1.55, -1.95, 0.66, 0.65, 0.85);
  a.oval(dark, 0, 1.51, -2.52, 0.58, 0.57, 0.37);
  a.oval(wood, 0, 1.84, 0.04, 0.54, 0.22, 0.78);
  a.oval(dark, 0, 1.94, 0.04, 0.42, 0.14, 0.56);
  for (const x of [-1, 1]) {
    a.oval(cream, x * 2.46, 1.02, -0.54, 2.58, 0.13, 0.92);
    a.oval(blue, x * 2.48, 3.03, -0.72, 2.71, 0.15, 0.94);
    a.oval(brass, x * 4.64, 3.04, -0.73, 0.54, 0.15, 0.86);
    a.rod(dark, v(x * 3.52, 1.1, -1.17), v(x * 3.7, 2.98, -0.15), 0.065);
    a.rod(dark, v(x * 3.52, 1.1, 0.01), v(x * 3.7, 2.98, -1.21), 0.065);
    a.rod(cream, v(x * 0.52, 1.65, -1.05), v(x * 1.06, 2.94, -0.83), 0.066);
    for (const z of [-0.95, 1.17]) a.rod(dark, v(x * 0.49, 1.03, z), v(x * 1.08, 0.04, z + 0.14), 0.07);
    a.oval(blue, x * 1.09, 0.02, 0.13, 0.34, 0.29, 2.35);
    a.oval(cream, x * 1.09, 0.14, 0.19, 0.32, 0.16, 2.21);
    a.oval(brass, x * 0.86, 1.5, 2.22, 0.95, 0.1, 0.47);
  }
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

function balloon(a: Assembly) {
  a.box(wood, 0, 0.14, 0, 2, 0.28, 1.64);
  for (const s of [-1, 1]) {
    for (let y = 0.28; y < 0.85; y += 0.14) {
      a.box(y < 0.5 ? wood : brass, s * 0.99, y, 0, 0.12, 0.13, 1.7);
      a.box(y < 0.5 ? wood : brass, 0, y, s * 0.81, 2, 0.13, 0.12);
    }
    for (const t of [-1, 1]) {
      a.rod(wood, v(s * 0.96, 0.16, t * 0.78), v(s * 0.96, 1, t * 0.78), 0.08);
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
  // Rail on the closed side; the exit side (+X) stays open.
  for (const z of [-2, -0.7, 0.7, 2]) a.rod(brass, v(-2.25, 0, z), v(-2.25, 1.05, z), 0.04);
  a.rod(brass, v(-2.25, 1.05, -2.1), v(-2.25, 1.05, 2.1), 0.045);
  a.rod(brass, v(-2.25, 0.55, -2.1), v(-2.25, 0.55, 2.1), 0.035);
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
  a.box(dark, 0, 0.14, 0, 2.55, 0.28, 2.8);
  // Skirt panels with a cream belt rail; the +X side leaves a doorway.
  a.box(red, -1.21, 0.62, 0, 0.1, 0.68, 2.62);
  for (const z of [-1, 1]) {
    a.box(red, 0, 0.62, z * 1.29, 2.42, 0.68, 0.1);
    a.box(cream, 0, 0.99, z * 1.29, 2.5, 0.07, 0.15);
    a.box(red, 1.21, 0.62, z * 0.95, 0.1, 0.68, 0.72);
    a.box(cream, 1.21, 0.99, z * 0.95, 0.15, 0.07, 0.76);
    a.box(dark, 1.36, 0.2, 0, 0.22, 0.07, 1.1);
  }
  a.box(cream, -1.21, 0.99, 0, 0.15, 0.07, 2.66);
  // Window frames: corner posts, mullions, door posts and a header band above the glazing line.
  for (const x of [-1, 1]) for (const z of [-1.29, 1.29]) a.rod(brass, v(x * 1.21, 0.19, z), v(x * 1.21, 2.36, z), 0.065);
  for (const z of [-1.29, 1.29]) a.rod(brass, v(0, 1, z), v(0, 2.2, z), 0.04);
  for (const z of [-0.45, 0.45]) a.rod(brass, v(-1.21, 1, z), v(-1.21, 2.2, z), 0.04);
  for (const z of [-0.58, 0.58]) a.rod(brass, v(1.21, 0.28, z), v(1.21, 2.2, z), 0.055);
  for (const z of [-1, 1]) a.box(cream, 0, 2.27, z * 1.29, 2.5, 0.16, 0.12);
  for (const x of [-1, 1]) a.box(cream, x * 1.21, 2.27, 0, 0.12, 0.16, 2.66);
  // Bench and backrest along the closed side.
  a.box(wood, -0.92, 0.6, 0, 0.42, 0.12, 2.1);
  a.box(wood, -1.1, 0.86, 0, 0.08, 0.42, 2.1);
  // Red trim and a domed cream roof.
  a.box(red, 0, 2.42, 0, 2.66, 0.13, 2.94);
  a.oval(cream, 0, 2.5, 0, 1.44, 0.34, 1.58);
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
  private readonly honeycomb = new T.MeshStandardMaterial({ map: honeycombTexture(), roughness: 0.42, metalness: 0.08, side: T.DoubleSide });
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
  constructor(
    private readonly travel: IslandTravel,
    island: IslandData,
  ) {
    this.root.name = 'Billy Isle travel';
    const ball=new Assembly();
    ball.oval(0xc7d7d8,0,0,0,.58,.58,.58);
    for(const y of [-.11,.11])ball.add(new T.TorusGeometry(.569,.018,8,36),blue,0,y,0,[1,1,1],new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI/2));
    ball.oval(red,0,.57,0,.107,.035,.107);
    this.pinball=ball.finish(this.pinballMaterial);this.pinball.name='Midway pinball';this.root.add(this.pinball);
    const cheeseMap=new T.TextureLoader().load(import.meta.env.BASE_URL+'assets/generated/deep-dish-deck.webp');
    cheeseMap.colorSpace=T.SRGBColorSpace;cheeseMap.anisotropy=4;
    this.cheese=new T.MeshStandardMaterial({map:cheeseMap,roughness:.72});
    this.paintTrail=new RollerPaint();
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
    this.propeller.position.set(0, 1.54, -2.8);
    this.rigs.plane.add(this.propeller);
    // Blade tips reach 1.18 m from the hub (two 0.62 m ovals centred 0.56 m out).
    this.propDisc = new T.Mesh(new T.CircleGeometry(1.18, 40), this.propDiscMaterial);
    this.propDisc.name = 'propeller blur';
    this.propDisc.position.set(0, 1.54, -2.84);
    this.propDisc.renderOrder = 4;
    this.propDisc.visible = false;
    this.rigs.plane.add(this.propDisc);
    const envelope = new T.Mesh(
      new T.LatheGeometry(BALLOON_PROFILE.map(([y, r]) => new T.Vector2(r, y)), 64), this.honeycomb);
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
  update(time: number, camera: T.Vector3, alpha = 1, dt = 0) {
    for (const id of rideIds) {
      const c = this.travel.craft[id],
        pose = this.travel.pose(id, alpha),
        rig = this.rigs[id],
        active = this.travel.active === id;
      rig.position.set(pose.position.x, pose.position.y, pose.position.z);
      rig.visible = rig.position.distanceToSquared(camera) < (isMidway(id)?80:240) ** 2 || active;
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
    this.paintTrail.update(this.travel.midway,time,camera);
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
    this.root.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    for (const s of this.stationSigns) {
      s.map?.dispose();
      s.dispose();
    }
    this.cheese.map?.dispose();this.cheese.dispose();
    this.paintTrail.dispose();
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
