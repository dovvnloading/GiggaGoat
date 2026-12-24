import * as T from 'three';
import type { GiverId } from '../catalogue';
import { chowder, grilledFish, plateOfTheHouse, prawns } from '../things/table';
import type { Kit } from '../things/kit';
import { Bearer } from './Bearer';
import { Diner, type Meal } from './Diner';
import { scoreCard } from './ScoreCard';
import { Service } from './served';
import type { MakeSet } from './set';

const SIZE = .62;
const plated = (kit: Kit): { root: T.Group; food: T.Group } => { const root = new T.Group(), seat = new T.Group(), food = new T.Group(); root.add(seat); seat.scale.setScalar(SIZE); plateOfTheHouse(kit, seat); seat.add(food); return { root, food }; };
/** Marlo does not chew. The fish goes up, turns over once and goes down whole. */
function fish(kit: Kit): Meal {
  const { root, food } = plated(kit); kit.mesh('grilled fish', grilledFish, food);
  return { root, style: 'plate', bites: 1, show(n, since) { const t = Math.min(1, since / .55), up = n > 0; food.visible = !up || since < .55; food.position.set(0, up ? Math.sin(t * Math.PI * .8) * 1.25 : 0, up ? t * -.35 : 0); food.rotation.set(up ? t * 7.4 : 0, up ? t * 1.4 : 0, 0); food.scale.setScalar(up ? 1 - .45 * t : 1); } };
}
/** The Lemonade Kid takes the tower apart from the top, a prawn at a time. */
function tower(kit: Kit): Meal { const { root, food } = plated(kit); kit.mesh('prawns', prawns, food); return { root, style: 'plate', bites: 4, show(n) { const left = 1 - n / 4; food.visible = n < 4; food.scale.set(.75 + .25 * left, Math.max(.01, left), .75 + .25 * left); } }; }
/** The Paddle Guide does not wait for a spoon. */
function bowl(kit: Kit): Meal { const root = new T.Group(), seat = new T.Group(); root.add(seat); seat.scale.setScalar(.84); seat.position.y = -.09; kit.mesh('chowder', chowder, seat); return { root, style: 'bowl', bites: 3, show() { /* The bowl goes back down empty enough. */ } }; }

const ORDER: [GiverId, (kit: Kit) => Meal, number, number][] = [['marlo', fish, 8, 0xd8f4ff], ['bell-collar-kitten', tower, 9, 0xff8f6a], ['paddle-club-regular', bowl, 10, 0xfff0cf]];
/** The Copper Claw's hardest customers: each one eats in front of you and holds up a score out of ten. */
export const make: MakeSet = tools => {
  const root = new T.Group(), bearer = new Bearer('waiter'), diners = ORDER.map(([id, meal, score, crumbs]) => new Diner(tools, id, meal(tools.kit), { sign: scoreCard(tools.kit, score), crumbs })), service = new Service(diners); for (const d of diners) root.add(d.root);
  return { root, update(f) { bearer.update(f, f.step?.things); const busy = service.update(f); return f.over < 0 || busy; } };
};
