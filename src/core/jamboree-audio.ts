import type { AudioCue } from '../audio/events';
import type { SoundId } from '../audio/logic';
import type { JamboreeCue } from './WinterlightJamboree';

/** Pentatonic steps above C5, so every tally climbs in tune however long it runs. */
const RISING = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;
const rising = (index: number | undefined): number => RISING[Math.max(0, Math.round(index ?? 0)) % RISING.length]!;

/** The sounds for one Jamboree moment. Bells carry their note in `combo` (semitones above C5)
 * and a size of 1, so a giant goat never detunes the party. */
export function jamboreeSounds(cue: JamboreeCue): AudioCue[] {
  const s = (sound: SoundId, intensity: number, extra: Partial<AudioCue> = {}): AudioCue =>
    ({ sound, intensity, position: cue.position, size: 1, ...extra });
  const note = cue.note ?? 0;
  switch (cue.type) {
    case 'open': return [s('wonder-fanfare', 1), s('wonder-sleighbells', .9, { delay: .25 }),
      s('wonder-giggle', .7, { delay: 1.1 }), s('wonder-giggle', .6, { delay: 1.7 })];
    case 'sweet': return cue.kind === 'cane'
      ? [s('wonder-handbell', .8, { combo: 12 }), s('wonder-handbell', .7, { combo: 16, delay: .12 }), s('wonder-sparkle', .45, { delay: .16 })]
      : [s('winterlight-pickup', .5), s('wonder-handbell', .6, { combo: rising(note) })];
    case 'stocking': return [s('wonder-unwrap', .85), s('wonder-sleighbells', .55, { delay: .1 }), s('wonder-gift', .8, { delay: .2 })];
    case 'set': return [s('wonder-fanfare', .9)];
    case 'shower': return [s('wonder-shooting-star', .8), s('wonder-sleighbells', .8, { delay: .2 })];
    case 'shower-catch': return [s('wonder-catch', .7, { combo: Math.max(1, note) })];
    case 'conga': return [s('wonder-giggle', .8), s('wonder-music-box', .8, { delay: .15 }), s('wonder-giggle', .6, { delay: .5 })];
    case 'conga-boop': return [s('wonder-catch', .85, { combo: Math.max(1, note) }), s('wonder-giggle', .5, { delay: .12 })];
    case 'conga-clear': return [s('wonder-fanfare', .9), s('wonder-sleighbells', .7, { delay: .2 })];
    case 'cane-sprout': return [s('wonder-poof', .8), s('wonder-shooting-star', .8, { delay: .1 }), s('wonder-sparkle', .7, { delay: .45 })];
    case 'cane-shake': return [s('wonder-sleighbells', .8), s('wonder-handbell', .85, { combo: [0, 4, 7][Math.max(0, Math.min(2, note - 1))]!, delay: .05 })];
    case 'critter': return [s('wonder-poof', .7), s('wonder-gift', .9, { delay: .12 }), s('wonder-fanfare', .9, { delay: .55 })];
    case 'round': return [s('wonder-sparkle', .6)];
    case 'stamp': return [s('wonder-handbell', .85, { combo: 12, delay: .1 }), s('wonder-handbell', .85, { combo: 16, delay: .24 }),
      s('wonder-handbell', .9, { combo: 19, delay: .38 }), s('wonder-sleighbells', .6, { delay: .4 })];
    case 'gold': return [s('wonder-fanfare', 1, { delay: .5 })];
    case 'champion': return [s('wonder-fanfare', 1, { delay: .9 }), s('wonder-sleighbells', 1, { delay: .9 }), s('wonder-giggle', .7, { delay: 1.6 })];
    case 'host': return [s('wonder-snort', .6), s('wonder-sleighbells', .5, { delay: .18 })];
    case 'game':
      switch (cue.cue) {
        case 'start': return [s('wonder-sleighbells', .65), s('wonder-handbell', .7, { combo: 7, delay: .1 })];
        case 'roll': return [s('wonder-whoosh', .6)];
        case 'pin': return [s('wonder-knock', .7), s('wonder-handbell', .6, { combo: rising(note - 1), delay: .03 })];
        case 'strike': return [s('wonder-cracker', .8), s('wonder-giggle', .6, { delay: .3 })];
        case 'gutter': return [s('wonder-poof', .5)];
        case 'pop': return note ? [s('wonder-poof', .5), s('wonder-sparkle', .6, { combo: 12, delay: .05 })] : [s('wonder-poof', .45)];
        case 'boop': return [s('wonder-catch', .85, { combo: Math.max(1, note) }), s('wonder-giggle', .5, { delay: .1 })];
        case 'duck': return [s('wonder-whoosh', .3)];
        case 'hop': return [s('wonder-handbell', .8, { combo: rising(note - 1) })];
        case 'bonk': return [s('wonder-knock', .75), s('wonder-snort', .45, { delay: .12 })];
        case 'turn': return [s('wonder-whistle', .6)];
        case 'bop': return [s('wonder-knock', .7), s('wonder-handbell', .7, { combo: rising(note - 1), delay: .04 })];
        case 'burst': return [s('wonder-cracker', 1), s('wonder-giggle', .7, { delay: .35 })];
        case 'gobble': return [s('wonder-catch', .7, { combo: Math.max(1, note) })];
        case 'dot': return [s('wonder-handbell', .8, { combo: rising(note) })];
        case 'doodle': return [s('wonder-shooting-star', .9), s('wonder-sparkle', .7, { delay: .3 })];
        default: return [];
      }
    default: {
      const impossible: never = cue.type;
      return impossible;
    }
  }
}
