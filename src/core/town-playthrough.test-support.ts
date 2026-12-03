import type { Game, PlayerIntent } from './Game';
import { townWorld, type TownSite } from './TownSites';
import { terrainFaceHeight } from '../world/terrain';

/** Places a fresh goat at the approach, then uses only the normal player inputs. */
export function playTownSecret(g: Game, s: TownSite, step: (intent: PlayerIntent) => void = i => g.step(i)): void {
  const id = s.entry[0],
    forward = -s.yaw,
    right = Math.PI / 2 - s.yaw;
  let yaw = forward;
  function tick(n: number, buttons: PlayerIntent = {}) {
    for (let i = 0; i < n; i++) step({ cameraYaw: yaw, ...buttons });
  }
  function walk(x: number, z: number, buttons: PlayerIntent = {}, radius = 0.3, slow = 1) {
    const target = townWorld(s, x, z);
    for (let i = 0; i < 210; i++) {
      const p = g.goat.torso.translation(),
        vel = g.goat.torso.linvel(),
        dx = target.x - p.x,
        dz = target.z - p.z;
      if (Math.hypot(dx, dz) < radius * s.scale && Math.hypot(vel.x, vel.z) < 2) return;
      const mx = dx - vel.x * 0.14,
        mz = dz - vel.z * 0.14,
        f = Math.max(0.64, Math.hypot(mx, mz));
      step({
        ...buttons,
        cameraYaw: yaw,
        moveX: ((mx * Math.cos(yaw) + mz * Math.sin(yaw)) / f) * slow,
        moveZ: ((mx * Math.sin(yaw) - mz * Math.cos(yaw)) / f) * slow,
      });
    }
    throw Error('Could not walk to ' + id + ' ' + x + ',' + z + ' · ' + JSON.stringify(g.town.play));
  }
  const at = townWorld(s, 0, 2.95);
  g.teleport({ ...at, y: terrainFaceHeight(g.island, at.x, at.z) }, -forward);
  tick(27);
  const knock = () => {
    tick(9, { chargeHeadbutt: true });
    tick(2);
  };
  switch (id) {
    case 'pumpkin':
      walk(-2.7, 0.02);
      yaw = right;
      knock();
      tick(84);
      break;
    case 'sock':
      walk(-1.6, 0.6);
      tick(2, { tongue: true });
      walk(-1.6, 2.25, { tongue: true });
      tick(64);
      break;
    case 'tractor':
      walk(0, 0.92);
      knock();
      tick(9);
      knock();
      tick(9);
      knock();
      break;
    case 'egg':
      walk(-2, 0.6);
      tick(2, { tongue: true });
      walk(2, 0.62);
      tick(12);
      break;
    case 'sunflower':
      walk(-1.8, 0.55);
      for (const x of [-1.5, 0, 1.5]) {
        walk(x, 0.51, { tongue: true });
        tick(27, { tongue: true });
      }
      break;
    case 'scarecrow':
      walk(0, 1.5);
      yaw = forward + Math.PI;
      tick(163);
      yaw = forward;
      tick(7);
      break;
    case 'striker':
      walk(0, 0.76);
      tick(7, { jump: true });
      tick(93);
      break;
    case 'churn':
      for (let i = 0; i <= 25; i++) {
        const t = (i * 2 * Math.PI) / 24;
        walk(1.65 * Math.cos(t), 1.65 * Math.sin(t), {}, 0.24);
      }
      break;
    case 'apple':
      walk(-1.8, 0.7);
      knock();
      walk(1.12, 0.35);
      tick(81);
      break;
    case 'regatta':
      for (const x of [-1.5, 0, 1.5]) walk(x, 0.7);
      tick(8);
      break;
    case 'echo':
      walk(-2, 0.55);
      tick(2, { bleat: true });
      walk(2, 0.55);
      tick(28);
      break;
    case 'pedals':
      walk(0, 1.57);
      tick(150);
      for (const i of [0, 2, 1]) {
        const x = (i - 1) * 1.5;
        walk(x, 1.48);
        walk(x, 0.72);
        walk(x, 1.56);
      }
      break;
    case 'biscuit':
      walk(-1.5, 0.52);
      knock();
      walk(0.92, 0.77);
      tick(108);
      break;
    case 'photo':
      walk(0, 1.44);
      tick(140);
      break;
    case 'hydrant':
      walk(-1.6, 0.45);
      tick(2, { tongue: true });
      walk(1.3, 0.16);
      tick(96);
      break;
    case 'magnet':
      walk(0, 0.84);
      tick(20, { tongue: true });
      tick(3);
      break;
    case 'saturn':
      walk(0, 2.14);
      yaw = forward;
      tick(58);
      break;
    case 'foley':
      walk(-1.65, 0.52);
      knock();
      walk(1.6, 0.54);
      tick(3, { bleat: true });
      break;
    case 'zip':
      walk(-2.2, 0.48);
      tick(160, { tongue: true });
      break;
    case 'ducks':
      walk(-1.9, 0.57);
      tick(3, { bleat: true });
      for (let x = -1.4; x < 2.6; x += 0.65) {
        walk(x, 0.33, {}, 0.28, 0.4);
        tick(12);
      }
      tick(30);
      break;
  }
}
