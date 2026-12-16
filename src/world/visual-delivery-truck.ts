import { shadeRelief } from './painted-relief';
import { buildCourierWork } from './visual-courier-work';
import * as THREE from 'three';
import { formPanels, courierProfile } from './panel-form';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { workshop, paintedFinish, signTexture } from './copper-claw-art';
import { deliveryRun } from './delivery-run';
import { truckGlassAndLights } from './truck-lights';
import { WORLD_LOD } from './lod';
import { diningFloor } from './copper-claw';
import { terrainSurfaceHeight } from './terrain';
import { axleFooting } from './vehicle-footing';
import type { IslandData } from './types';

/** An enamel trade panel on each side of the ice truck. */
function signwriting() {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 400;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return;
  g.fillStyle = '#f4e4bd';
  g.fillRect(0, 0, 1024, 400);
  g.strokeStyle = '#a9744d';
  g.lineWidth = 5;
  g.strokeRect(10, 10, 1004, 380);
  g.strokeStyle = '#396667';
  g.lineWidth = 2;
  g.strokeRect(19, 19, 986, 362);
  // A lobster with two open pincers and a spread tail leaves a readable silhouette at street distance.
  g.save();
  g.translate(174, 191);
  g.rotate(-0.19);
  const oval = (x: number, y: number, rx: number, ry: number, angle = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
    g.fill();
  };
  const line = (x: number, y: number, ax: number, ay: number, bx: number, by: number, w: number) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(ax, ay, bx, by);
    g.stroke();
  };
  g.fillStyle = '#ae4934';
  g.strokeStyle = '#ae4934';
  g.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++)
      line(side * 19, -7 + j * 13, side * 44, 2 + j * 12, side * (56 - j * 3), 18 + j * 13, 4);
    line(side * 15, -18, side * 53, -22, side * 64, -47, 13);
    oval(side * 69, -57, 17, 25, side * 0.43);
    line(side * 75, -68, side * 91, -79, side * 88, -98, 9);
    line(side * 63, -68, side * 66, -89, side * 70, -92, 6);
    line(side * 9, -32, side * 15, -88, side * 42, -116, 3);
    oval(side * 15, 94, 14, 23, -side * 0.65);
  }
  oval(0, -2, 24, 43);
  for (let j = 0; j < 5; j++) oval(0, 34 + j * 11, 21 - j * 1.7, 9);
  oval(0, 95, 10, 19);
  g.restore();
  g.textAlign = 'center';
  g.fillStyle = '#356469';
  g.font = 'bold 33px Georgia';
  g.fillText('S O U T H   S H O R E', 638, 88);
  g.fillStyle = '#21494b';
  g.font = 'bold 103px Georgia';
  g.fillText('Copper Claw', 632, 197, 703);
  g.fillStyle = '#aa4a35';
  g.font = 'italic bold 53px Georgia';
  g.fillText('Fresh Seafood', 632, 271);
  g.fillStyle = '#426164';
  g.font = 'bold 26px sans-serif';
  g.fillText('PIER  •  MARKET  •  HOME DELIVERY', 628, 337);
  const map = signTexture(g);
  const mat = new THREE.MeshLambertMaterial({
    map,
    emissive: 0xffdda9,
    emissiveMap: map,
    emissiveIntensity: 0.14,
  });
  mat.addEventListener('dispose', () => map.dispose());
  const panel = new THREE.PlaneGeometry(2.56, 0.99).rotateY(Math.PI / 2);
  const signs = new THREE.InstancedMesh(panel, mat, 2);
  for (const side of [-1, 1]) {
    const m = new THREE.Matrix4().makeRotationY(side === 1 ? 0 : Math.PI);
    m.setPosition(side * 0.984, 1.64, -0.73);
    signs.setMatrixAt(side === 1 ? 0 : 1, m);
  }
  signs.name = 'fish-truck-enamel-panels';
  return signs;
}

export function buildDeliveryTruck(
  island: IslandData,
  night: { value: number },
  pavedAt: (x: number, z: number) => number,
  illuminate: (model: THREE.Object3D) => void,
) {
  const root = new THREE.Group();
  root.name = 'copper-claw-delivery-truck';
  const detail = new THREE.Group();
  root.add(detail);
  const scale = island.size / 600;
  root.scale.setScalar(scale);
  const shop = workshop(),
    { box, beam, part } = shop,
    paint = paintedFinish(night);
  const green = 0x286668,
    deep = 0x244a4d,
    ivory = 0xf6e6c1,
    rust = 0xc65e42,
    chrome = 0xb4c0af,
    iron = 0x364445;
  const round = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, r = 0.07) =>
    part(new RoundedBoxGeometry(w, h, d, 3, r), c, x, y, z);
  const disc = (x: number, y: number, z: number, r: number, d: number, c: number, glow = 0) =>
    part(new THREE.CylinderGeometry(r, r, d, 32).rotateX(Math.PI / 2), c, x, y, z, glow);
  box(0, 0.52, 0, 1.45, 0.24, 4.32, iron);
  // Insulated box body and stainless rubbing rails, with a separate refrigeration unit.
  round(0, 1.53, -0.52, 1.94, 1.82, 2.41, ivory, 0.12);
  box(0, 1.58, -1.74, 1.76, 1.44, 0.04, deep);
  box(0, 2.34, -1.92, 1.93, 0.17, 0.44, ivory);
  for (const x of [-0.92, 0.92]) box(x, 1.57, -1.92, 0.1, 1.54, 0.44, ivory);
  round(0, 0.81, -0.73, 1.96, 0.37, 2.85, green);
  for (const side of [-1, 1]) {
    box(side * 0.973, 1.025, -0.73, 0.024, 0.052, 2.66, rust);
    for (const z of [-2.02, 0.56]) box(side * 0.971, 1.68, z, 0.033, 1.24, 0.074, chrome);
    box(side * 0.959, 2.3, -0.73, 0.044, 0.056, 2.52, chrome);
  }
  round(0, 2.44, 0.01, 1.12, 0.27, 0.67, ivory);
  for (let i = 0; i < 8; i++) box(-0.38 + i * 0.108, 2.46, 0.352, 0.043, 0.14, 0.018, deep);
  // Rounded bonnet cab. The open side lights frame the driver and wheel.
  round(0, 0.68, 1.26, 1.78, 0.3, 1.38, green, 0.07);
  box(0, 0.83, 1.16, 1.63, 0.035, 0.99, deep);
  const doorArt = workshop();
  doorArt.box(0, 1.055, -0.45, 0.09, 0.49, 0.9, green);
  doorArt.box(-0.058, 1.11, -0.65, 0.035, 0.038, 0.19, chrome);
  doorArt.box(0, 1.3, -0.45, 0.065, 0.051, 0.91, ivory);
  const cabDoor = doorArt.finish('fish-truck-driver-door', paint);
  cabDoor.position.set(-0.86, 0, 1.7);
  detail.add(cabDoor);
  round(0, 1.07, 1.92, 1.51, 0.4, 0.73, green, 0.14);
  round(0, 2.04, 1.22, 1.83, 0.17, 1.26, ivory, 0.073);
  box(0, 1.63, 0.722, 1.72, 0.72, 0.1, deep);
  for (const side of [-1, 1]) {
    beam([side * 0.83, 1.18, 1.91], [side * 0.77, 2.02, 1.72], 0.1, 0.1, ivory);
    box(side * 0.82, 1.6, 0.73, 0.093, 0.85, 0.105, ivory);
    if (side > 0) {
      round(side * 0.866, 1.13, 1.24, 0.085, 0.36, 0.88, green, 0.035);
      box(side * 0.912, 1.1, 0.997, 0.035, 0.038, 0.19, chrome);
      box(side * 0.85, 1.3, 1.27, 0.054, 0.051, 0.91, ivory);
    }
    beam([side * 0.82, 1.42, 1.73], [side * 1.016, 1.49, 1.7], 0.029, 0.029, iron);
    round(side * 1.026, 1.54, 1.7, 0.08, 0.17, 0.11, chrome, 0.026);
    round(side * 0.82, 0.78, 1.22, 0.29, 0.29, 1.03, green, 0.115);
    round(side * 0.82, 0.77, -1.21, 0.29, 0.25, 1.0, green, 0.1);
    beam([side*.31,1.286,1.902],[side*.494,1.467,1.859],.017,.018,iron);
    beam([side*.262,1.437,1.865],[side*.663,1.49,1.853],.019,.015,iron);
    part(new THREE.TorusGeometry(.106,.012,8,30),ivory,side*.64,1.078,2.348);
    disc(side*.764,.685,1.945,.073,.043,chrome);
    disc(side*.764,.685,1.97,.053,.024,0xffae55,.38);
    for (const z of [-1.92,-1.34,-.73,-.12,.475]) {
      part(new THREE.CylinderGeometry(.016,.016,.02,10).rotateZ(Math.PI/2),chrome,side*.988,1.025,z);
      box(side*.982,.869,z,.018,.058,.137,ivory);
    }
    disc(side * 0.64, 1.078, 2.276, 0.128, 0.095, chrome);
    disc(side * 0.64, 1.078, 2.333, 0.104, 0.032, 0xf8e6b3, 0.85);
    for (const z of [-1.22, 1.22]) {
      part(
        new THREE.TorusGeometry(0.37, 0.074, 12, 32, Math.PI).rotateY(Math.PI / 2),
        green,
        side * 0.868,
        0.34,
        z,
      );
      box(side * 0.8, 0.41, z - 0.36, 0.2, 0.31, 0.048, iron);
    }
    box(side * 0.87, 0.82, -2.16, 0.14, 0.09, 0.035, rust);
    box(side * 0.45, 2.4, -2.08, 0.09, 0.04, 0.072, rust);
  }
  round(0, 0.655, 2.25, 1.88, 0.15, 0.16, chrome, 0.052);
  round(0, 0.69, -2.21, 1.98, 0.12, 0.16, chrome, 0.046);
  round(0, 0.975, 2.27, 0.82, 0.35, 0.054, deep, 0.024);
  for (let i = 0; i < 5; i++) box(0, 0.85 + i * 0.063, 2.302, 0.72, 0.022, 0.023, chrome);
  box(0, 0.72, 2.337, 0.36, 0.11, 0.018, ivory);
  box(0, 1.22, 1.67, 1.52, 0.12, 0.32, deep);
  box(0, 1.59, 1.837, 0.041, 0.74, 0.05, ivory, -0.22);
  // A lobster medallion and a pair of amber clearance lamps on the sun visor.
  for(const side of [-1,1]){
    disc(.73*side,2.035,1.861,.058,.042,iron);
    disc(.73*side,2.035,1.893,.041,.025,0xffab3d);
    round(.114*side,.989,2.358,.093,.091,.041,rust,.019);
    beam([side*.081,.951,2.351],[side*.112,.982,2.361],.025,.026,rust);
  }
  disc(0,.975,2.316,.144,.027,ivory);
  round(0,.974,2.348,.094,.197,.043,rust,.031);
  // Rear double doors, polished hardware and the driver's seat.
  const cargoDoors = [-1, 1].map((side) => {
    const door = workshop();
    door.box(-side * 0.42, 1.6, 0, 0.84, 1.29, 0.047, ivory);
    door.box(-side * 0.48, 1.58, -0.041, 0.028, 1.14, 0.035, chrome);
    door.box(-side * 0.41, 1.55, -0.062, 0.17, 0.026, 0.033, iron);
    for (const y of [1.17, 2.06]) door.box(-side * 0.045, y, -0.035, 0.13, 0.048, 0.035, chrome);
    const mesh = door.finish('fish-truck-cargo-door', paint);
    mesh.position.set(side * 0.86, 0, -2.15);
    detail.add(mesh);
    return mesh;
  });
  box(-0.39, 1.22, 1.1, 0.43, 0.49, 0.29, deep);
  part(new THREE.TorusGeometry(0.159, 0.024, 6, 16).rotateX(-0.53), iron, -0.39, 1.41, 1.45);
  const coachwork = shop.finish('fish-truck-coachwork', paint);
  shadeRelief(coachwork.geometry);
  detail.add(coachwork);
  const lettering = signwriting();
  if (lettering) detail.add(lettering);
  // One instanced tyre assembly for all four wheels; the valve and hub bolts rotate with it.
  const wheels = workshop();
  const tyre = (r: number, d: number, c: number, x = 0) =>
    wheels.part(new THREE.CylinderGeometry(r, r, d, 40).rotateZ(Math.PI / 2), c, x, 0, 0);
  tyre(0.34, 0.22, 0x333737);
  tyre(0.248, 0.233, ivory);
  tyre(0.201, 0.24, deep);
  tyre(0.134, 0.25, chrome);
  for (let i = 0; i < 5; i++)
    wheels.oval(
      0.13,
      0.095 * Math.sin((i * Math.PI * 2) / 5),
      0.095 * Math.cos((i * Math.PI * 2) / 5),
      0.023,
      0.035,
      0.035,
      ivory,
    );
  for (const side of [-1,1]) {
    wheels.part(new THREE.TorusGeometry(.286,.009,7,36).rotateY(Math.PI/2),iron,side*.109,0,0);
    wheels.part(new THREE.TorusGeometry(.245,.009,7,36).rotateY(Math.PI/2),chrome,side*.116,0,0);
  }
  const hub = wheels.finish('fish-truck-wheel', paint);
  shadeRelief(hub.geometry);
  const tyres = new THREE.InstancedMesh(hub.geometry, paint, 4);
  tyres.name = 'fish-truck-wheels';
  detail.add(tyres);
  const effects = truckGlassAndLights(night);
  detail.add(effects.mesh);
  // At district distances the silhouette, cream box and teal cab fit in one batch.
  const far = workshop();
  far.box(0, 1.59, -0.73, 1.94, 1.65, 2.83, ivory);
  far.box(0, 0.72, -0.02, 1.84, 0.44, 4.28, green);
  far.box(0, 1.55, 1.19, 1.64, 0.91, 1.12, deep);
  far.box(0, 1.06, 1.67, 1.73, 0.51, 1.22, green);
  far.box(0, 2.02, 1.19, 1.8, 0.13, 1.2, ivory);
  for (const side of [-1, 1]) {
    far.box(side * 0.976, 1.12, -0.73, 0.016, 0.08, 2.66, rust);
    for (const end of [-1, 1])
      far.part(
        new THREE.CylinderGeometry(0.34, 0.34, 0.23, 10).rotateZ(Math.PI / 2),
        iron,
        side * 0.79,
        0.34,
        end * 1.22,
      );
  }
  const distant = far.finish('fish-truck-distant', paint);
  root.add(distant);
  distant.visible = false;
  for (const object of [detail,distant]) object.traverse(node=>{
    if(!(node instanceof THREE.Mesh)||node===tyres)return;
    node.updateMatrix();
    const source=node.geometry;
    node.geometry=formPanels(source,courierProfile,object===detail?.007:.029,node.matrix);
    source.dispose();
  });
  const run = deliveryRun(island),
    matrix = new THREE.Matrix4(),
    steering = new THREE.Matrix4(),
    spin = new THREE.Matrix4();
  const footing = (p: { x: number; y: number; z: number }) =>
    diningFloor(island, p) ?? Math.max(pavedAt(p.x, p.z), terrainSurfaceHeight(island, p.x, p.z));
  const work = buildCourierWork(run, scale, detail, paint, illuminate, footing);
  const ground = (x: number, z: number) => {
    const y = pavedAt(x, z);
    return Number.isFinite(y) ? y : run.ground(x, z);
  };
  const wheel = new THREE.Vector3(),
    up = new THREE.Vector3();
  let clock: number | null = 0;
  let boxed = false;
  function update(time: number | null, ready = boxed) {
    boxed = ready;
    clock = time;
    root.visible = time !== null;
    work.world.visible = time !== null;
    if (time === null) return;
    const pose = run.at(time);
    Object.assign(pose, axleFooting(ground, pose.x, pose.z, pose.yaw, .79 * scale, -1.22 * scale, 1.22 * scale));
    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
    const stop = work.update(time, pose, boxed);
    cabDoor.rotation.y = (stop?.cab ?? 0) * 1.32;
    cargoDoors[0]!.rotation.y = (stop?.hatch ?? 0) * 1.78;
    cargoDoors[1]!.rotation.y = -cargoDoors[0]!.rotation.y;
    if (!detail.visible) return;
    effects.seat(pose, scale, root.quaternion, ground);
    spin.makeRotationX(pose.distance / (0.34 * scale));
    up.set(0, 1, 0).applyQuaternion(root.quaternion);
    let i = 0;
    for (const end of [-1, 1])
      for (const side of [-1, 1]) {
        const steer = end === 1 ? THREE.MathUtils.clamp(Math.atan(2.44 * scale * pose.curvature), -.41, .41) : 0;
        matrix.makeRotationY(side === 1 ? 0 : Math.PI).premultiply(spin);
        matrix.premultiply(steering.makeRotationY(steer));
        wheel.set(side * 0.79, 0, end * 1.22).applyQuaternion(root.quaternion);
        const ride =
          (ground(pose.x + wheel.x * scale, pose.z + wheel.z * scale) - pose.y - wheel.y * scale) /
          (scale * up.y);
        matrix.setPosition(side * 0.79, 0.34 + THREE.MathUtils.clamp(ride, -.12, .12), end * 1.22);
        tyres.setMatrixAt(i++, matrix);
      }
    tyres.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {
    root,
    service: work.world,
    courier: work.cat,
    period: run.period,
    dispose: work.dispose,
    update,
    updateCulling(eye: THREE.Vector3) {
      work.cull(eye);
      const wasNear = detail.visible;
      detail.visible = eye.distanceToSquared(root.position) < (WORLD_LOD.detailedDistance * scale) ** 2;
      distant.visible = !detail.visible;
      if (detail.visible && !wasNear) update(clock);
    },
  };
}
