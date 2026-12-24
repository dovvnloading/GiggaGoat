import * as T from 'three';
import { homeBays } from '../GoatHome';
import type { MakeSet } from './set';

const SHOW = 1.5;
/** The dust sheet comes off the hot rod by itself when the job is paid. This is the gold that comes off with it. */
export const make: MakeSet = tools => {
  const { game, glints, kit, k } = tools, root = new T.Group(); let since = -1, spill = 0;
  return { root, update(f) {
    if (f.over < 0) return true; const home = game.home; if (!f.paid || !home) return false;
    if (since < 0) { const bay = homeBays(home.site).hotrod; root.position.set(bay.x, home.at(bay.x, bay.z)?.y ?? home.floor, bay.z); root.rotation.y = -bay.heading; root.scale.setScalar(k); root.updateMatrixWorld(true); since = 0; for (let i = 0; i < (f.reducedMotion ? 6 : 18); i++) { const a = i / 18 * Math.PI * 2; kit.puff(root, Math.sin(a) * 1.3, .15, Math.cos(a) * 2.1, Math.sin(a) * 1.1, .4, Math.cos(a) * 1.1, { size: .5, grow: 1.6, life: 1.1, alpha: .35, colour: 0xcbbba0 }); } }
    since += f.dt; spill += f.dt * (f.reducedMotion ? 25 : 95); const t = Math.min(1, since / .9);
    // They fall off the trailing edge of the sheet as it goes, then a last few settle on the paint.
    for (; spill > 1; spill--) { if (since > 1.1) continue; const x = (Math.random() - .5) * 2.1, z = -1.9 + 3.6 * t + (Math.random() - .5) * .5, p = root.localToWorld(new T.Vector3(x, 1 + .5 * Math.sin(t * Math.PI), z)); glints.emit({ x: p.x, y: p.y, z: p.z, vx: x * .9 * k, vy: (1.2 + 2 * Math.random()) * k, vz: (Math.random() - .5) * 1.4 * k, life: .8 + .7 * Math.random(), size: (.05 + .07 * Math.random()) * k, colour: Math.random() < .7 ? 0xffd45e : 0xfff3c4, gravity: 3.2 * k }); }
    return since < SHOW;
  } };
};
