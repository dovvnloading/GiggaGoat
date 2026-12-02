import { describe, expect, it } from 'vitest';
import { Group, Mesh, Vector3 } from 'three';
import { WEARABLE_MARKS, type WearableMark } from '../vfx/WearableParticleAtlas';
import { WearableParticles } from './WearableParticles';
import type { StuntGear } from './StuntGear';

function rig(backId?: string, headId?: string, neckId?: string) {
  const root = new Group(), body = new Group(), camera = new Vector3(1, 3, 6);
  const mount = (name?: string) => {
    if (!name) return;
    const m = new Mesh(); m.name = name; body.add(m); return m;
  };
  const back = mount(backId), head = mount(headId), neck = mount(neckId);
  const state: Pick<StuntGear, 'jetAt' | 'blowingAt' | 'windmilling' | 'diving' | 'impact' | 'bubble'> =
    {jetAt: -Infinity, blowingAt: -Infinity, windmilling: false, diving: false};
  const fx = new WearableParticles(root);
  const tick = (time: number, sparse = false, visible = true, warmth = 0) =>
    fx.update(time, camera, visible, sparse, state, back, head, neck, warmth);
  function centers(mark: WearableMark): Vector3[] {
    const mesh = root.getObjectByName('wearable-particles') as Mesh | undefined;
    if (!mesh?.visible) return [];
    const pos = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv'), points: Vector3[] = [];
    for (let i = 0; i < pos.count; i += 4) {
      const tile = (1 - uv.getY(i + 2)) * 8 + uv.getX(i) * 4;
      if (WEARABLE_MARKS[tile] !== mark) continue;
      const a = new Vector3().fromBufferAttribute(pos,i), b = new Vector3().fromBufferAttribute(pos,i+2);
      if (a.distanceToSquared(b) > .000001) points.push(a.lerp(b, .5).add(mesh.position));
    }
    return points;
  }
  return {root, body, back, head, neck, tick, fx, state, centers};
}

describe('worn particle effects', () => {
  it('fires both fitted rocket bells once and leaves the exhaust behind the moving goat', () => {
    const r = rig('soda-jumper');
    r.body.position.set(12, 2, -4); r.body.rotation.y = Math.PI / 2;
    r.tick(4); expect(r.root.children).toHaveLength(0);
    r.state.jetAt = 4.1; r.tick(4.1); r.tick(4.1);
    const beads = r.centers('fizz');
    expect(beads).toHaveLength(2); expect(r.centers('cinder')).toHaveLength(2);
    expect(Math.abs(beads[0]!.z - beads[1]!.z)).toBeCloseTo(.562);
    r.body.position.x += 2; r.tick(4.12);
    expect(r.centers('fizz')[0]!.distanceTo(beads[0]!)).toBeLessThan(.13);
    r.back!.visible = false; r.tick(4.13);
    expect(r.root.children[0]?.visible).toBe(false);
    r.back!.visible = true; r.tick(4.2);
    expect(r.centers('fizz')).toHaveLength(0);
    r.fx.dispose(); expect(r.root.children).toHaveLength(0);
  });

  it('releases soap from the two pipe mouths and breaks film at the captured prop', () => {
    const r = rig('bubble-organ');
    r.tick(0); r.state.blowingAt = .1; r.tick(.1);
    const bubbles = r.centers('soap');
    expect(bubbles).toHaveLength(2); expect(Math.abs(bubbles[0]!.y - bubbles[1]!.y)).toBeCloseTo(.09);
    r.state.bubble = {handle:2, position:{x:2, y:1.4, z:-1}, radius:.6, until:.8};
    r.tick(.5); r.state.bubble = undefined; r.tick(.81);
    expect(r.centers('pop').some(p => p.distanceTo(new Vector3(2, 1.4, -1)) < .001)).toBe(true);
    expect(r.centers('glint').length).toBeGreaterThan(2);
    let littlePops = 0;
    for (let i = 0; i < 45; i++) { r.tick(.84+i*.03); littlePops += r.centers('pop').filter(p => p.x < 1.5).length; }
    expect(littlePops).toBeGreaterThan(0);
    r.fx.dispose();
  });

  it('arms mail trails on the dive and issues one postmarked burst per actual impact', () => {
    const r = rig('meteor-mail');
    r.tick(0); r.state.diving = true; r.tick(.1);
    expect(r.centers('cinder')).toHaveLength(2); expect(r.centers('post')).toHaveLength(0);
    r.state.diving = false; r.state.impact = {at:.2, position:{x:0,y:.1,z:0}, radius:6.5};
    r.tick(.2); r.tick(.22); expect(r.centers('post')).toHaveLength(8);
    r.tick(.6); expect(r.centers('post').some(p => p.y > .65)).toBe(true);
    r.tick(1.3); expect(r.centers('post')).toHaveLength(0);
    r.tick(.1); expect(r.centers('post')).toHaveLength(0);
    r.fx.dispose();
  });

  it('runs three sockets in one capped batch and spends fewer marks on Low', () => {
    const sample = (low: boolean, warmth: number) => {
      const r = rig('honey-panniers','pinwheel-cap','lamp-charm');
      r.state.windmilling = true;
      for (let i=0; i<=60; i++) r.tick(i/60,low,true,warmth);
      expect(r.root.children).toHaveLength(1);
      expect((r.root.children[0] as Mesh).geometry.index!.count / 3).toBeLessThanOrEqual(144);
      const counts = [r.centers('steam').length,r.centers('wind').length,r.centers('glint').length];
      r.tick(1.01,low,false,warmth); expect(r.root.children[0]!.visible).toBe(false);
      r.fx.dispose(); return counts;
    };
    const high=sample(false,1), low=sample(true,1), far=sample(false,0);
    expect(high.every(n=>n>0)).toBe(true);
    expect(low[0]!).toBeLessThan(high[0]!); expect(low[1]!).toBeLessThan(high[1]!);
    expect(far[2]!).toBeLessThan(high[2]!);
  });

  it('clears old trails across a teleport and ignores a boost from a previous clock', () => {
    const r=rig('soda-jumper'); r.tick(1); r.state.jetAt=1.1; r.tick(1.1);
    r.body.position.x=100; r.tick(1.12); expect(r.centers('fizz')).toHaveLength(0);
    r.tick(1.24); expect(r.centers('fizz')).toHaveLength(0);
    r.tick(.2); expect(r.centers('fizz')).toHaveLength(0);
    r.fx.dispose();
  });
});
