import * as THREE from 'three';
import { workshop, signTexture } from './copper-claw-art';
import { loadClawStaff } from './claw-staff';
import { WORLD_LOD } from './lod';
import type { CourierShift } from './courier-shift';
import type { deliveryRun, DeliveryPose } from './delivery-run';
import type { Vec3 } from './types';

function marketShelf(scale: number, shift: CourierShift, yaw: number, paint: THREE.Material) {
  const s = workshop(),
    wood = 0xac8058,
    teal = 0x326365,
    ivory = 0xf0ddba;
  s.box(0, -0.055, 0, 1.34, 0.11, 0.66, wood);
  for (const x of [-0.55, 0.55]) for (const z of [-0.25, 0.25]) s.box(x, -0.56, z, 0.078, 1.06, 0.078, teal);
  for (const x of [-0.56, 0.56]) s.box(x, 0.49, -0.27, 0.065, 1.05, 0.065, teal);
  for (let i = 0; i < 7; i++) {
    const c = i % 2 ? ivory : teal;
    s.box((i - 3) * 0.21, 0.99, 0, 0.21, 0.055, 0.82, c, 0.09);
    s.box((i - 3) * 0.21, 0.92, 0.4, 0.21, 0.12, 0.045, c);
  }
  const shelf = s.finish('market-order-shelf', paint);
  shelf.position.copy(shift.market);
  shelf.scale.setScalar(scale);
  shelf.rotation.y = yaw + Math.PI / 2;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#234949';
      ctx.fillRect(0, 0, 384, 84);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8e5ba';
      ctx.font = 'bold 40px Georgia';
      ctx.fillText('MARKET ORDERS', 192, 55);
      const map = signTexture(ctx),
        mat = new THREE.MeshBasicMaterial({ map });
      mat.addEventListener('dispose', () => map.dispose());
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.09, 0.24), mat);
      sign.position.set(0, 0.86, 0.43);
      shelf.add(sign);
    }
  }
  return shelf;
}

export function buildCourierWork(
  run: ReturnType<typeof deliveryRun>,
  scale: number,
  detail: THREE.Group,
  paint: THREE.Material,
  illuminate: (model: THREE.Object3D) => void,
  footing: (p: Vec3) => number,
) {
  const world = new THREE.Group(),
    cat = loadClawStaff('courier-tabby', illuminate);
  const box = workshop();
  box.box(0, 0.135, 0, 0.51, 0.27, 0.36, 0xb78c60);
  box.box(0, 0.28, 0, 0.54, 0.045, 0.39, 0xf0d6a8);
  box.box(0, 0.286, 0, 0.085, 0.053, 0.393, 0x35716e);
  box.box(0.14, 0.306, -0.04, 0.109, 0.008, 0.14, 0xfff2ce, 0, 0.18);
  const parcel = box.finish('copper-claw-takeout', paint);
  parcel.scale.setScalar(scale);
  const marketPose = run.at(run.marketArrival);
  const shelf = marketShelf(scale, run.dropoff, marketPose.yaw, paint);
  shelf.position.y = footing(shelf.position) + 0.87 * scale;
  const shadowGeometry = new THREE.CircleGeometry(0.34 * scale, 16).rotateX(-Math.PI / 2);
  const vertices = shadowGeometry.getAttribute('position').count;
  const tint = new Float32Array(vertices * 4).fill(1);
  for (let i = 1; i < vertices; i++) tint[i * 4 + 3] = 0;
  shadowGeometry.setAttribute('color', new THREE.BufferAttribute(tint, 4));
  const contact = new THREE.Mesh(
    shadowGeometry,
    new THREE.MeshBasicMaterial({
      color: 0x392e2a,
      vertexColors: true,
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  contact.scale.z = 0.73;
  world.add(parcel, shelf, contact);
  const paws = new THREE.Vector3(),
    other = new THREE.Vector3();
  const from = new THREE.Vector3(),
    to = new THREE.Vector3();
  function seat() {
    if (cat.group.parent !== detail) detail.add(cat.group);
    cat.group.position.set(-0.39, 0.66, 1.08);
    cat.group.rotation.set(0, 0, 0);
    cat.group.scale.set(1.08, 1.28, 1.2);
  }
  function update(time: number | null, p: DeliveryPose, boxed: boolean) {
    world.visible = time !== null;
    if (time === null) return;
    const t = ((time % run.period) + run.period) % run.period;
    const market = t >= run.marketArrival;
    const plan = market ? run.dropoff : run.pickup;
    const seconds = market ? t - run.marketArrival : t;
    const frame = seconds <= plan.duration ? plan.at(seconds) : undefined;
    const stand = frame?.stand ?? 0;
    contact.visible = stand === 1;
    cat.pose('Stand', stand);
    const stride = frame ? Math.sin((frame.distance * Math.PI) / 0.64) * frame.walking : 0;
    cat.pose('StepL', Math.max(0, stride));
    cat.pose('StepR', Math.max(0, -stride));
    // Reach up to the high restaurant pass before lifting the parcel, and lower it only once clear.
    const byPass =
      frame && !market && frame.stand === 1
        ? 1 -
          THREE.MathUtils.smoothstep(
            Math.hypot(frame.foot.x - plan.pass.x, frame.foot.z - plan.pass.z) / scale,
            0.66,
            1.5,
          )
        : 0;
    cat.pose('Carry', Math.max(frame?.carry ?? 0, byPass));
    cat.pose('Reach', byPass);
    if (frame && stand > 0) {
      if (cat.group.parent !== world) world.add(cat.group);
      cat.group.position.copy(frame.foot);
      cat.group.rotation.set(p.pitch * (1 - stand), frame.foot.yaw, p.roll * (1 - stand), 'YXZ');
      cat.group.scale.set(1.08 + 0.5 * stand, 1.28 + 0.3 * stand, 1.2 + 0.38 * stand).multiplyScalar(scale);
      const planted = THREE.MathUtils.smoothstep(stand, 0.42, 1);
      if (planted)
        cat.group.position.y = THREE.MathUtils.lerp(
          frame.foot.y,
          footing(frame.foot) - cat.soleHeight(),
          planted,
        );
      if (contact.visible)
        contact.position.set(frame.foot.x, footing(frame.foot) + 0.009 * scale, frame.foot.z);
    } else seat();
    if (!frame) {
      parcel.visible = market;
      if (market) {
        parcel.position.copy(shelf.position);
        parcel.rotation.y = shelf.rotation.y;
      }
      return;
    }
    parcel.visible = frame.from !== 'cargo' || frame.to !== 'cargo' || frame.hatch > 0;
    if (!boxed && frame.from === 'pass' && frame.to === 'pass') parcel.visible = false;
    if (parcel.visible) {
      cat.paw(-1, paws);
      cat.paw(1, other);
      paws.lerp(other, 0.5);
      paws.y -= 0.14 * scale;
      if (cat.group.parent === detail) detail.localToWorld(paws);
      from.copy(frame.from === 'paws' ? paws : plan[frame.from]);
      to.copy(frame.to === 'paws' ? paws : plan[frame.to]);
      if (frame.from === 'market') from.copy(shelf.position);
      if (frame.to === 'market') to.copy(shelf.position);
      parcel.position.lerpVectors(from, to, frame.mix);
      parcel.rotation.y =
        frame.from === 'paws' || frame.to === 'paws'
          ? frame.foot.yaw
          : frame.to === 'market'
            ? shelf.rotation.y
            : frame.to === 'pass'
              ? -Math.PI / 2
              : p.yaw;
    }
    return frame;
  }
  return {
    world,
    cat: cat.group,
    update,
    dispose: cat.dispose,
    cull(eye: THREE.Vector3) {
      if (cat.group.parent === world)
        cat.group.visible = eye.distanceToSquared(cat.group.position) < (65 * scale) ** 2;
      else cat.group.visible = true;
      // Distance to the person is independent of the parked vehicle at the far end of the pier.
      shelf.visible = eye.distanceToSquared(shelf.position) < (WORLD_LOD.detailedDistance * scale) ** 2;
    },
  };
}
