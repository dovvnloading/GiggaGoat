import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { copperClaw } from './copper-claw';
import { generateIsland } from './island';
import { islandGuests } from './island-guests';
import { segmentProjection, terrainSurfaceHeight } from './terrain';

const island = generateIsland();
const cast = islandGuests(island);

it('seats three parties on real Copper Claw benches and keeps the public approach clear', () => {
  const { origin, scale, solids } = copperClaw(island);
  const restaurant = cast.filter(g => g.location === 'The Copper Claw');
  const seats = solids.filter(s => s.name === 'seat');
  const occupied = new Set<number>();
  expect(restaurant.length).toBeGreaterThanOrEqual(8);
  for (const guest of restaurant) {
    const x = (guest.position.x - origin.x) / scale, z = (guest.position.z - origin.z) / scale;
    expect(Math.abs(x)).toBeGreaterThan(2);
    if (guest.position.y < origin.y + .3 * scale) continue;
    const seat = seats.findIndex(s => Math.abs(s.x - x) < s.w / 2 && Math.abs(s.z - z) < s.d / 2);
    expect(seat, guest.id).toBeGreaterThanOrEqual(0);
    expect(guest.position.y).toBeCloseTo(origin.y + .56 * scale);
    occupied.add(seat);
  }
  expect(occupied.size).toBe(6);
});

it('places twelve other guests at distinct district sets and keeps their walks on the surveyed approach', () => {
  const locals = cast.filter(g => g.location !== 'The Copper Claw');
  expect(new Set(locals.map(g => g.location)).size).toBeGreaterThanOrEqual(12);
  expect(locals.filter(g => g.walkTo).length).toBeGreaterThanOrEqual(3);
  for (const g of locals) {
    const approach = island.districtSets!.find(s => s.name === g.location)!.approach;
    expect(Math.hypot(g.position.x - approach.to.x, g.position.z - approach.to.z)).toBeLessThan(.7);
    expect(g.position.y).toBeCloseTo(terrainSurfaceHeight(island, g.position.x, g.position.z));
    if (g.walkTo) expect(segmentProjection(g.walkTo, approach.from, approach.to).distance).toBeLessThan(.001);
  }
});

it('ships a distinct, weighted and animated Community mesh within the reviewed triangle budget for each guest', () => {
  const sources = new Set<string>();
  expect(cast.length).toBeGreaterThanOrEqual(20);
  expect(new Set(cast.map(g => g.id)).size).toBe(cast.length);
  for (const guest of cast) {
    const file = readFileSync('public/assets/characters/guests/' + guest.id + '.glb');
    expect(file.toString('ascii', 0, 4)).toBe('glTF');
    const json = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
    const primitive = json.meshes[0].primitives[0], joints = json.skins[0].joints;
    const triangles = json.accessors[primitive.indices].count / 3;
    expect(triangles).toBe(json.asset.extras.triangles);
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThanOrEqual(10000);
    expect(json.asset.extras.license).toBe('CC0');
    sources.add(json.asset.extras.source);
    expect(joints.length).toBeGreaterThanOrEqual(18);
    const count = json.accessors[primitive.attributes.POSITION].count;
    for (const attr of ['WEIGHTS_0', 'JOINTS_0']) expect(json.accessors[primitive.attributes[attr]].count).toBe(count);
    const binStart = 28 + file.readUInt32LE(12);
    const weights = json.accessors[primitive.attributes.WEIGHTS_0];
    const jointIndices = json.accessors[primitive.attributes.JOINTS_0];
    const weightsStart = binStart + json.bufferViews[weights.bufferView].byteOffset;
    const jointsStart = binStart + json.bufferViews[jointIndices.bufferView].byteOffset;
    expect(weights.componentType).toBe(5126);
    expect(jointIndices.componentType).toBe(5121);
    let invalid = 0;
    for (let vertex = 0; vertex < count; vertex++) {
      let sum = 0;
      for (let slot = 0; slot < 4; slot++) {
        const i = vertex * 4 + slot;
        const weight = file.readFloatLE(weightsStart + 4*i);
        if (!Number.isFinite(weight) || weight < 0 || file[jointsStart+i]! >= joints.length) invalid++;
        sum += weight;
      }
      if (Math.abs(sum - 1) > .0001) invalid++;
    }
    expect(invalid, guest.id).toBe(0);
    for (const clip of json.animations) {
      expect(clip.channels.filter((c: { target: { node: number; path: string } }) =>
        c.target.path === 'rotation' && joints.includes(c.target.node)).length).toBeGreaterThan(4);
    }
    expect(json.animations.length).toBeGreaterThan(0);
    if (guest.walkTo) expect(json.animations.map((clip: { name: string }) => clip.name)).toContain('Walk');
  }
  expect(sources.size).toBe(cast.length);
});
