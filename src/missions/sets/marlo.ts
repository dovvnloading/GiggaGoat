import * as T from 'three';
import type { MakeSet } from './set';

/** Every cork comes out with a proper pop. The verse itself is shown by the words on screen, from poem.ts. */
export const make: MakeSet = tools => ({ root: new T.Group(), cue(cue) { if (cue.type === 'item') tools.sound('soda-pop', cue.position, .8); }, update: f => f.over < 0 });
