import { Reaction, type Taste } from './Reaction';
import type { MakeSet } from './set';

/** In the order the fish lie: mackerel, sea bream, flounder (the freshest), puffer, and a boot. */
const TASTES: readonly Taste[] = ['odd', 'bad', 'lovely', 'bad', 'worst'];
/** Sir Flaps wants to know which fish is fresh. The player's face tells him. */
export const make: MakeSet = tools => {
  const face = new Reaction(tools.kit), seen = new WeakSet<object>(); let things: readonly { readonly state: string }[] = [];
  return { root: face.root, update(f) { if (f.step) things = f.step.things; things.forEach((t, i) => { if (t.state === 'done' && !seen.has(t)) { seen.add(t); face.play(TASTES[i % TASTES.length]!); } }); face.update(f); return f.over < 0 || face.root.visible; } };
};
