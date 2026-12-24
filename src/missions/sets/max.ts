import { rearWheels } from '../../core/MidwayRides';
import { RoadDust } from './RoadDust';
import type { MakeSet } from './set';

/** Fury Goat Road: while the clock runs, whatever is being driven throws up dust and sparks. The last ten seconds throw more. */
export const make: MakeSet = ({ kit, k, game }) => {
  const dust = new RoadDust(kit); dust.root.name = 'wild road';
  return { root: dust.root, update(f) {
    const { active, craft } = game.travel, { step } = f, on = step?.objective.kind === 'drive' && step.left !== undefined && f.over < 0;
    dust.update(f.dt, on && active ? craft[active] : undefined, active ? rearWheels(active) : [.8, 1.2], k, step?.left !== undefined && step.left < 10 ? 1 : .25, f.reducedMotion, f.night); return f.over < 0;
  } };
};
