import type { ThingModel } from '../catalogue';
import type { Kit } from '../things/kit';

/* Some sets carry on with a thing after it is caught: a crab walks home, a hen is carried back. While a set looks after a kind of thing, the thing itself
 * leaves at once instead of hopping into the player's pack. */
const kinds = new WeakMap<Kit, Set<ThingModel>>();
export const tend = (kit: Kit, model: ThingModel): void => { const s = kinds.get(kit) ?? new Set(); s.add(model); kinds.set(kit, s); };
export const untend = (kit: Kit, model: ThingModel): void => { kinds.get(kit)?.delete(model); };
export const tended = (kit: Kit, model: ThingModel): boolean => kinds.get(kit)?.has(model) ?? false;
