import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { TalkShot, type Pair } from './TalkShot';

const speaker = { x: 0, y: 0, z: 0 };
/** Where the picture is taken from, for a player `angle` round from somebody who may be looking along +z. */
const place = (angle: number, extra: Partial<Pair> = {}): PerspectiveCamera => {
  const player = { x: Math.sin(angle) * 1.8, y: 0, z: Math.cos(angle) * 1.8 }, camera = new PerspectiveCamera(55, 16 / 9);
  camera.position.set(player.x * 4 + .3, 3, player.z * 4 + .2);
  new TalkShot().update(camera, { player, playerHeight: 1.5, speaker, speakerHeight: 1.6, ...extra }, 'someone', .55, 1, () => 0, true);
  return camera;
};

describe('the chat shot', () => {
  it('shows the face of somebody who stays in their seat, from wherever the player walks up', () => {
    for (let i = 0; i < 12; i++) {
      const { position: at } = place(i * Math.PI / 6, { face: 0 });
      expect(at.z / Math.hypot(at.x, at.z), 'from ' + i * 30 + ' degrees').toBeGreaterThan(.1);
    }
  });
  it('goes to the other side when a wall is in the way', () => {
    const open = place(Math.PI / 2).position, side = Math.sign(open.z);
    const moved = place(Math.PI / 2, { blocked: from => Math.sign(from.z) === side }).position;
    expect(Math.sign(moved.z)).toBe(-side);
  });
});
