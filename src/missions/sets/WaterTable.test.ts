import { Group, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { Kit } from '../things/kit';
import { WaterTable } from './WaterTable';

it('puts every cup back for another go, even the ones that had already vanished', () => {
  const kit = { mesh: (_: string, __: unknown, parent: Group) => { const m = new Mesh(); parent.add(m); return m; }, loose: () => {} } as unknown as Kit;
  const table = new WaterTable(kit), away = new Vector3(0, 0, 30), still = new Vector3(), step = (seconds: number): void => { for (let i = 0; i < seconds * 60; i++) table.update(1 / 60, away, still, true); };
  const cups = table.root.children.filter(c => c.children.length === 2), shown = (): number => cups.filter(c => c.visible && c.scale.x === 1 && c.children[1]!.visible).length;
  step(1); expect(shown()).toBe(cups.length); expect(cups.length).toBeGreaterThan(10);
  expect(table.update(1 / 60, new Vector3(0, 0, .8), new Vector3(0, 0, -6), true)).toBeGreaterThan(0);
  step(12); expect(shown()).toBeLessThan(cups.length); expect(cups.some(c => !c.visible)).toBe(true);
  table.reset(); step(1); expect(shown()).toBe(cups.length);
});
