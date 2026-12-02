import * as THREE from 'three';
import { workshop } from './copper-claw-art';
import type { loadClawStaff } from './claw-staff';
import { LOBSTER_COOK_SECONDS as cookTime, type Dinner } from './copper-claw';

const clamp = THREE.MathUtils.clamp;
const blend = (time: number, start: number, end: number) => THREE.MathUtils.smoothstep(time, start, end);
type Ticket = Dinner | 'takeout';

export function startGalley(
  group: THREE.Group,
  chef: ReturnType<typeof loadClawStaff>,
  lobster: THREE.Mesh,
  meals: Record<Dinner, THREE.Mesh>,
  paint: THREE.Material,
) {
  const bench = workshop();
  bench.box(-4.72, 1.32, 6.15, 0.74, 0.06, 1.37, 0xbd9060);
  for (const z of [5.62, 6.68]) bench.box(-4.72, 1.352, z, 0.73, 0.008, 0.024, 0x916943);
  for (let i = 0; i < 8; i++)
    bench.oval(
      -4.71 + 0.1 * Math.sin(i * 4),
      1.369,
      5.75 + 0.083 * Math.cos(i),
      0.055,
      0.032,
      0.1,
      0x729148,
      i,
    );
  for (const x of [-6.02, -5.88]) bench.box(x, 1.672, 5.9, 0.046, 0.104, 0.061, 0x765333);
  group.add(bench.finish('galley-herb-board', paint));
  const steel = workshop();
  steel.box(-0.035, 0, 0, 0.14, 0.033, 0.045, 0x694737);
  steel.box(0.106, -0.028, 0, 0.19, 0.081, 0.016, 0xc3c6b7);
  const knife = steel.finish('galley-herb-knife', paint);
  const copper = workshop();
  copper.cone(0, 0, 0, 0.25, 0.402, 0.071, 0xd69958, 18);
  copper.cone(0, 0.066, 0, 0.056, 0.064, 0.067, 0x324549);
  const lid = copper.finish('galley-pot-lid', paint);
  group.add(knife, lid);
  const raw = new THREE.MeshLambertMaterial({ color: 0x576955 });
  const cooked = lobster.material;
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xffebcc,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), steamMat, 4);
  steam.name = 'galley-steam';
  steam.position.set(-5.95, 1.75, 5.52);
  steam.visible = false;
  // The puffs rise 0.55 m above the stockpot and drift at most 0.15 m sideways.
  steam.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.275, 0), 0.42);
  group.add(steam);
  const puff = new THREE.Object3D();
  const board = new THREE.Vector3(-4.65, 1.359, 6.24),
    pot = new THREE.Vector3(-5.95, 1.449, 5.52);
  const staging = new THREE.Vector3(-4.68, 1.332, 6.88),
    pass = new THREE.Vector3();
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    palms = new THREE.Vector3();
  const restKnife = new THREE.Vector3(-4.72, 1.409, 5.66);
  const takeoutPlate = meals.lobster.clone();
  takeoutPlate.name = 'galley-takeaway-plate';
  group.add(takeoutPlate);
  // Keep a served player's supper on the front counter while the next takeaway is cooking.
  const servedShell = lobster.clone();
  servedShell.name = 'galley-served-lobster';
  servedShell.visible = false;
  group.add(servedShell);
  const orders: Dinner[] = [];
  let active: Ticket | undefined,
    started = 0,
    clock = 0,
    previousLap = Infinity;
  let deliveryDue = false,
    boxed = false,
    served: Dinner | undefined;
  function next(time: number) {
    if (deliveryDue) {
      active = 'takeout';
      deliveryDue = false;
    } else active = orders.shift();
    started = time;
    if (active && active !== 'takeout') {
      served = undefined;
      servedShell.visible = false;
    }
  }
  function update(time: number, lap: number | null) {
    clock = time;
    if (lap !== null && lap < previousLap) {
      deliveryDue = true;
      boxed = false;
    }
    previousLap = lap ?? previousLap;
    if (!active) next(time);
    while (active && time - started >= cookTime) {
      if (active === 'takeout') boxed = true;
      else {
        served = active;
        servedShell.visible = true;
        servedShell.position.set(-4.01 + (served === 'steak' ? 0.13 : 0), 1.332, 6.17);
      }
      next(started + cookTime);
    }
    const t = active ? clamp(time - started, 0, cookTime) : 0;
    const job = active === 'takeout' ? takeoutPlate : meals[active ?? 'lobster'];
    const atPass = active === 'takeout' ? 7.46 : 6.17;
    pass.set(active === 'takeout' ? -3.82 : -4.01, 1.332, atPass);
    takeoutPlate.visible = false;
    meals.lobster.visible = served === 'lobster';
    meals.steak.visible = served === 'steak';
    if (served) meals[served].position.set(-4.01, 1.332, 6.17);
    const turn = blend(t, 3.7, 5.1) - blend(t, 8.3, 10.1);
    chef.group.rotation.y = Math.PI / 2 + turn * Math.PI;
    const sliding = blend(t, 10.5, 12.05) - blend(t, 12.24, cookTime);
    const leaveStove = blend(t, 8.6, 10.3) - blend(t, 12.24, cookTime);
    chef.group.position.z = 6.22 - 0.7 * turn + 0.66 * leaveStove + (atPass - 6.88) * sliding * 0.76;
    chef.group.rotation.z = -0.08 * sliding;
    chef.group.position.x = -5.38 + 0.19 * turn + 0.26 * sliding;
    const chopping = active && t < 2.95 ? 0.5 - 0.5 * Math.cos(Math.min(t, 2.8) * Math.PI * 3.6) : 0;
    chef.pose('Knife', chopping);
    chef.pose('Steady', 0.12 * chopping);
    const gather = blend(t, 2.8, 3.55) - blend(t, 5.35, 5.92) + blend(t, 7.37, 8.12) - blend(t, 11.55, 12.75);
    chef.pose('Gather', gather);
    chef.paw(1, a);
    chef.paw(-1, b);
    palms.copy(a).lerp(b, 0.5);
    palms.y -= 0.1;
    const knifeGrip = active ? blend(t, 0, 0.32) - blend(t, 2.65, 3.13) : 0;
    knife.position.copy(restKnife).lerp(a, knifeGrip);
    knife.rotation.set(0, -0.7, chopping * 0.31, 'YXZ');
    lobster.visible = !!active;
    lobster.material = t < 6.7 ? raw : cooked;
    // Lift the same shell off the board, lower it into the stockpot, then place it on the waiting dish.
    lobster.position.copy(board).lerp(palms, blend(t, 2.88, 3.64));
    lobster.position.lerp(pot, blend(t, 4.97, 5.52) * (1 - blend(t, 7.97, 8.5)));
    lobster.position.lerp(staging, blend(t, 9.87, 10.66));
    if (active === 'steak') lobster.position.x += 0.13 * blend(t, 9.87, 10.66);
    const slide = blend(t, 10.97, 12.73);
    if (active && t >= 8.05) {
      job.visible = true;
      job.position.copy(staging).lerp(pass, slide);
      lobster.position.addScaledVector(b.subVectors(pass, staging), slide);
    }
    // Raise and park the lid to one side before the shell crosses the rim.
    const opened = blend(t, 2.79, 4.2) - blend(t, 5.52, 6.12) + blend(t, 7.15, 7.94) - blend(t, 8.6, 9.22);
    const lidAngle = 1.74 * opened;
    lid.position.set(-5.95, 1.707 + 0.38 * Math.sin(lidAngle), 5.9 - 0.38 * Math.cos(lidAngle));
    lid.rotation.x = lidAngle;
    steam.visible = !!active && t > 5.15 && t < 8.95;
    if (steam.visible) {
      for (let i = 0; i < 4; i++) {
        const u = (t * 0.91 + i / 4) % 1;
        puff.position.set(0.15 * Math.sin(i * 2 + u * 3), u * 0.55, 0.13 * Math.cos(i * 2 + u * 2));
        puff.scale.setScalar(0.022 + 0.045 * Math.sin(Math.PI * u));
        puff.updateMatrix();
        steam.setMatrixAt(i, puff.matrix);
      }
      steam.instanceMatrix.needsUpdate = true;
    }
    return boxed;
  }
  return {
    update,
    dispose() {
      lobster.material = cooked;
      raw.dispose();
      steam.dispose();
    },
    serve(dish: Dinner) {
      orders.push(dish);
      if (!active) next(clock);
    },
  };
}
