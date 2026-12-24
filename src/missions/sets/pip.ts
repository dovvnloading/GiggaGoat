import * as T from 'three';
import type { GiverId } from '../catalogue';
import { bun } from '../things/table';
import { ink, type Kit } from '../things/kit';
import { Bearer } from './Bearer';
import { bitten } from './Bites';
import { Diner, type Meal } from './Diner';
import { Service } from './served';
import type { MakeSet } from './set';

const crumb = ink(0xfff0cf), BITES = [[.2, .1, .03, .105], [.115, .16, .02, .1], [.03, .12, .03, .13]] as const;
/** One hot roll that gets smaller bite by bite. */
function roll(kit: Kit, bites: T.BufferGeometry[]): Meal {
  const root = new T.Group(), seat = new T.Group(); root.add(seat); seat.rotation.y = Math.PI / 2; seat.scale.setScalar(.78); const stages = [kit.shape('honey roll', bun), ...bites].map(g => { const m = new T.Mesh(g, kit.paint); m.castShadow = true; seat.add(m); return m; });
  return { root, style: 'hand', bites: 3, show(n) { stages.forEach((m, i) => { m.visible = i === n; }); } };
}
/** Pip's customers each take a roll off the plate and eat it on the spot. */
export const make: MakeSet = tools => {
  const root = new T.Group(), whole = tools.kit.shape('honey roll', bun), bites = [1, 2].map(n => bitten(whole, BITES.slice(0, n), crumb)), bearer = new Bearer('both');
  const diners = (['vesper', 'gingham-mouse', 'boardwalk-listener'] as GiverId[]).map(id => new Diner(tools, id, roll(tools.kit, bites), { crumbs: 0xf2c884 })), service = new Service(diners); for (const d of diners) root.add(d.root);
  return { root, update(f) { bearer.update(f, f.step?.things); const busy = service.update(f); return f.over < 0 || busy; }, dispose() { for (const g of bites) g.dispose(); } };
};
