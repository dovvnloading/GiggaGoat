import * as T from 'three';
import { describe, expect, it } from 'vitest';
import type { Game } from '../../core/Game';
import { CrabRig } from '../Crab';
import { livingMaterial } from '../finish';
import { CrabCove, type CoveCue } from './CrabCove';
import type { CoveSite } from './place';

const site: CoveSite = { tree: { x: 0, y: 1, z: 0 }, stand: { x: 0, y: 0, z: -9 }, bed: { x: 0, y: -2.5, z: -18 }, heading: 0, scale: 1 };
function beach(): { cove: CrabCove; heard: CoveCue['type'][] } {
  let solid = true;
  const collider = { isEnabled: () => solid, setEnabled: (v: boolean) => { solid = v; } };
  const game = { physics: { time: 0, raw: { createCollider: () => collider } }, travel: { block: () => undefined }, island: { seaLevel: 0 },
    goat: { size: 1, torso: { linvel: () => ({ x: 0, y: 0, z: 0 }), setLinvel: () => undefined } } } as unknown as Game;
  const cove = new CrabCove(game, site), heard: CoveCue['type'][] = [];
  cove.listeners.add(cue => heard.push(cue.type));
  return { cove, heard };
}
const run = (cove: CrabCove, seconds: number, z: number, busy = false): void => { for (let i = 0; i < seconds * 60; i++) cove.tick({ x: 0, y: 1, z }, 1 / 60, busy); };

describe('King Clawd’s cove', () => {
  it('comes ashore only after the coconut tree has been headbutted', () => {
    const { cove, heard } = beach();
    run(cove, 10, 2);
    expect(cove.rise).toBe(0);
    expect(cove.noteHeadbutt({ x: 6, y: 1, z: 2 }, { x: 0, z: -1 }, 1.6)).toBe(false);
    expect(cove.noteHeadbutt({ x: 0, y: 1, z: 1.4 }, { x: 0, z: -1 }, 1.6)).toBe(true);
    run(cove, 8, 2);
    expect(cove.up).toBe(true);
    expect(heard).toEqual(['bonk', 'rise', 'land']);
  });
  it('leaves when nobody is about, but never in the middle of his job', () => {
    const { cove } = beach();
    cove.noteHeadbutt({ x: 0, y: 1, z: 1.4 }, { x: 0, z: -1 }, 1.6);
    run(cove, 8, 2, true);
    run(cove, 8, 90, true);
    expect(cove.up).toBe(true);
    run(cove, 8, 90);
    expect(cove.rise).toBe(0);
  });
  it.each([true, false])('keeps every foot on the ground while standing (king: %s)', king => {
    const rig = new CrabRig(livingMaterial(), king), foot = new T.Vector3();
    rig.pose(0, 1 / 60, { walk: 0 });
    rig.root.updateMatrixWorld(true);
    const shins: T.Object3D[] = [];
    rig.root.traverse(node => { if (node.name === 'shin') shins.push(node); });
    expect(shins).toHaveLength(8);
    for (const shin of shins) expect(Math.abs(foot.set(0, 0, 1.16).applyMatrix4(shin.matrixWorld).y)).toBeLessThan(.03);
    rig.dispose();
  });
});
