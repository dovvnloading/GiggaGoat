import type { RideModel } from '../../core/MidwayModels';
import type { CarId } from '../catalogue';
import { banana } from './banana';
import { hotrod } from './hotrod';
import { icecream } from './icecream';
import { limo } from './limo';
import { monster } from './monster';
import { saucer } from './saucer';

/** The six cars parked at the goat's house. Each one is a joke you can drive. */
export const CARS: Record<CarId, () => RideModel> = { hotrod, banana, icecream, monster, saucer, limo };
