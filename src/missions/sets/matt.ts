import * as T from 'three';
import type { Craft } from '../../core/IslandTravel';
import type { MidwayDrive } from '../../core/MidwayRides';
import type { Vec3 } from '../../world/types';
import { CARS } from '../cars';
import type { Thing } from '../Missions';
import { PI, damp, max, min, sin, smoothstep } from '../things/kit';
import { Bolts } from './Bolts';
import { Bristle } from './Bristle';
import { Halos } from './Halos';
import type { MakeSet, SetFrame } from './set';

const BLUE = new T.Color(0x7ad4ff);
/** Lightning leaps from one charged aerial to the next. Once all three hum it finds the saucer, which wakes up, hovers and flies itself home when the job is paid. */
export const make: MakeSet = tools => {
  const { k, job, where, room, sound, kit } = tools, root = new T.Group(), bolts = new Bolts(7), bristle = new Bristle(), halos = new Halos(5), aerials: Thing[] = [], seen = new Set<Thing>(), spot = new T.Object3D(); root.name = 'perfectly safe science'; root.add(bolts.mesh, bristle.mesh, halos.points); kit.root.add(spot);
  const giver = job.giver && where(job.giver), pad = giver && room(giver, 1.9, 4, 11), drive = { steer: 0, pulse: 0 } as MidwayDrive, craft = { speed: 0, lift: 0 } as unknown as Craft, last = new T.Vector3(); let ship: ReturnType<(typeof CARS)['saucer']> | undefined, charge = 0, hum = 0, woke = 0, high = 0, power = 1, crackle = 0;
  /** The feed horn at the middle of the dish. */
  const horn = (t: Thing): Vec3 => ({ x: t.position.x, y: t.position.y + 1.62 * k, z: t.position.z });
  return { root, update(f: SetFrame): boolean {
    const { time, dt } = f, calm = f.reducedMotion;
    // The saucer sits quietly beside Matt from the start, built a moment after everything else.
    if (pad && !ship && f.age > .4) { ship = CARS.saucer(); ship.rig.scale.setScalar(k); ship.rig.position.set(pad.x, pad.y, pad.z); ship.rig.rotation.y = -Math.atan2(giver!.x - pad.x, -(giver!.z - pad.z)); ship.rig.name = 'saucer on test'; root.add(ship.rig); }
    for (const t of f.step?.things ?? []) if (t.model === 'antenna') seen.add(t);
    for (const t of seen) if (t.state === 'done' && !aerials.includes(t)) { aerials.push(t); bristle.jolt(f.goat, f.isRoman); charge = 1; sound('wonder-crackle', t.position, .8); }
    if (f.over > 0) power = 1 - smoothstep(f.over, f.paid ? 1.2 : .2, f.paid ? 2 : .8);
    charge = max(0, charge - dt / 1.2); bristle.update(dt, time, k * f.size, calm); const body = { x: f.player.x, y: f.player.y + .8 * k * f.size, z: f.player.z };
    if (f.ready && ship) woke += dt;
    if (aerials.length && power > .3 && (hum -= dt) < 0) { hum = 1.9; sound('coil-hum', aerials[Math.floor(time / 1.9) % aerials.length]!.position, .35 + .12 * aerials.length); }
    bolts.begin(time, calm); const beat = (i: number): number => calm ? .55 : (.55 + .45 * max(0, sin(time * 5.1 + i * 2.1) + sin(time * 7.7 + i))) * power, wide = .3 * k, eye = f.camera;
    for (let i = 0; i + 1 < aerials.length; i++) { const now = min(1, 1.5 * (1 - charge) + .4 + (i + 2 < aerials.length ? 1 : 0)); bolts.add(horn(aerials[i]!), horn(aerials[i + 1]!), wide, beat(i) * now * power, eye, time, calm); }
    // The aerial that was just charged gives whoever did it a tickle.
    if (charge > .45 && aerials.length) bolts.add(horn(aerials.at(-1)!), body, wide * .7, charge * power, eye, time, calm);
    if (ship && aerials.length && woke > .5) { const p = ship.rig.position, near = [...aerials].sort((a, b) => Math.hypot(a.position.x - p.x, a.position.z - p.z) - Math.hypot(b.position.x - p.x, b.position.z - p.z)); near.forEach((t, i) => { if (woke > .5 + i * .35) bolts.add(horn(t), { x: p.x + sin(i * 2.1) * 1.1 * k, y: p.y + .6 * k, z: p.z + sin(i * 2.1 + PI / 2) * 1.1 * k }, wide * 1.1, beat(i + 3) * power, eye, time, calm); }); }
    bolts.end(); bolts.mesh.visible = power > .01; aerials.forEach((t, i) => { const h = horn(t); if (i < 3) halos.set(i, h.x, h.y, h.z, 1.5 * k, BLUE, .4 * beat(i) * power); });
    if (ship && pad) {
      const { rig } = ship, away = f.over > 0 && f.paid ? max(0, f.over - 1) : 0, on = woke > .9 || away > 0; high = damp(high, on ? 1.15 : 0, on ? 1.6 : 3, dt); drive.pulse = damp(drive.pulse, on ? 1 : 0, 2.5, dt); craft.lift = high * .35;
      const fly = away * away, yaw = rig.rotation.y; last.copy(rig.position); rig.position.set(pad.x - sin(yaw) * fly * 2.6 * k, pad.y + (high + (on ? .07 * sin(time * 1.9) : 0) + fly * 2.2) * k, pad.z - Math.cos(yaw) * fly * 2.6 * k); craft.speed = away ? 6 : 0; drive.steer = away ? .4 * sin(time * 2) : 0; rig.rotation.x = -min(.35, away * .3); rig.rotation.z = .03 * sin(time * 1.3) * high + min(.3, away * .2) * sin(away * 2);
      ship.move(drive, craft, time, on); if (away > 1.7) { rig.scale.setScalar(k * max(.001, 1 - (away - 1.7) / 1.3)); } else if (f.over > 0 && !f.paid) rig.scale.setScalar(k * max(.001, 1 - f.over / 1.2));
      if (on && (crackle -= dt) < 0) { crackle = calm ? .5 : .12; spot.position.copy(rig.position); spot.scale.setScalar(k); const a = Math.random() * 6.283; kit.loose('glint', spot, sin(a) * 1.5, .5, Math.cos(a) * 1.5, sin(a) * .8, .5, Math.cos(a) * .8, { size: .06, colour: Math.random() < .5 ? 0x9fe8ff : 0xffffff, life: .6, gravity: 3, twinkle: calm ? 0 : 11 }); }
      if (away > .02 && away - dt <= .02) sound('wonder-whoosh', pad, 1);
    }
    return f.over < (f.paid && ship ? 4.1 : 1.5);
  }, dispose(): void { bolts.dispose(); bristle.dispose(); halos.dispose(); spot.removeFromParent(); ship?.rig.traverse(o => { if (o instanceof T.Mesh) (o.geometry as T.BufferGeometry).dispose(); }); } };
};
