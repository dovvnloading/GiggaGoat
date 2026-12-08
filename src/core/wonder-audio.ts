import type { AudioCue } from '../audio/events';
import type { SoundId } from '../audio/logic';
import type { WonderCue } from './WinterlightWonders';

/** Pentatonic steps above C5, so tallies and gates always climb in tune. */
const RISING = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;
const rising = (index: number | undefined): number => RISING[Math.max(0, Math.min(RISING.length - 1, Math.round(index ?? 0)))]!;

/** The sounds for one Winterlight Wonders moment. Tuned bells carry their note in
 * `combo` (semitones above C5) and a size of 1, so the goat's size never detunes a carol. */
export function wonderSounds(cue: WonderCue): AudioCue[] {
  const s = (sound: SoundId, intensity: number, extra: Partial<AudioCue> = {}): AudioCue =>
    ({ sound, intensity, position: cue.position, size: 1, ...extra });
  switch (cue.type) {
    case 'note': return [s('wonder-handbell', .9, { combo: cue.note ?? 0 })];
    case 'demo': return [s('wonder-handbell', .78, { combo: cue.note ?? 0 })];
    case 'bell': return [s('wonder-handbell', .95, { combo: cue.note ?? 12 }), s('wonder-sparkle', .35, { combo: 12, delay: .1 })];
    case 'hint-bell': return [s('wonder-handbell', .3, { combo: cue.note ?? 12 })];
    case 'turn-ready': return [s('wonder-sparkle', .3, { combo: 7 })];
    case 'round': return [s('wonder-sparkle', .75)];
    case 'wrong': return [s(cue.id === 'frost-oracle' ? 'wonder-ice-crack' : 'wonder-wrong', .75)];
    case 'fail': return [s('wonder-wrong', .6)];
    case 'solve': return [s('wonder-fanfare', 1)];
    case 'replay': return [s('wonder-sparkle', .8), s('wonder-sleighbells', .5)];
    case 'gift': return [s('wonder-gift', .95)];
    case 'catch': return cue.id === 'gingerbread-runaways'
      ? [s('wonder-catch', .85, { combo: cue.note ?? 1 }), s('wonder-giggle', .5, { delay: .14 })]
      : [s('wonder-catch', .85, { combo: cue.note ?? 1 })];
    case 'giggle': return [s('wonder-giggle', .65)];
    case 'release': return [s('wonder-whoosh', .55)];
    case 'land': return [s('wonder-poof', .7)];
    case 'push': return cue.note
      ? [s('wonder-scrape', .8), s('wonder-handbell', .75, { combo: 12, delay: .22 }), s('wonder-sparkle', .45, { delay: .26 })]
      : [s('wonder-scrape', .8)];
    case 'bump': return [s('wonder-knock', .6)];
    case 'flip': return [s('wonder-lantern-flip', .8, { combo: cue.note ?? 0 })];
    case 'turn': return [s('wonder-ice-turn', .8, { combo: cue.note ?? 0 })];
    case 'gate': return [s('wonder-handbell', .85, { combo: rising(cue.note) }), s('wonder-sleighbells', .45)];
    case 'count': return [s('wonder-handbell', .7, { combo: 7 })];
    case 'go': return [s('wonder-handbell', .9, { combo: 19 }), s('wonder-sleighbells', .85)];
    case 'settle': return [s('wonder-handbell', .75, { combo: [0, 4, 7, 12][Math.max(0, Math.min(3, (cue.note ?? 1) - 1))]! }), s('wonder-snort', .4, { delay: .3 })];
    case 'snort': return [s('wonder-snort', .7)];
    case 'answer': return [s('wonder-handbell', .9, { combo: [12, 16, 19][Math.max(0, Math.min(2, (cue.note ?? 1) - 1))]! }), s('wonder-sparkle', .6, { delay: .08 })];
    case 'reset':
      if (cue.id === 'reindeer-roundup') return [s('wonder-handbell', 1, { combo: -12 }), s('wonder-handbell', .8, { combo: -5, delay: .42 })];
      if (cue.id === 'dock-shuffle') return [s('wonder-knock', .6), s('wonder-poof', .6, { delay: .1 })];
      return [s('wonder-sparkle', .45, { combo: -5 })];
    case 'start':
      switch (cue.id) {
        case 'carol-bells': return [s('wonder-handbell', .8, { combo: 7 }), s('wonder-handbell', .8, { combo: 12, delay: .3 })];
        case 'gingerbread-runaways': return [s('wonder-giggle', .8), s('wonder-giggle', .6, { delay: .35 })];
        case 'sleigh-drop': return [s('wonder-sleighbells', 1), s('wonder-whoosh', .7, { delay: .2 })];
        case 'bell-slalom': return [s('wonder-sleighbells', .6)];
        case 'frost-oracle': return [s('wonder-oracle', 1)];
        default: return [s('wonder-sparkle', .45)];
      }
    case 'treat':
      switch (cue.treat) {
        case 'gingerbread-cookie': return [s('wonder-crunch', .8), s('wonder-giggle', .6, { delay: .6 }), s('wonder-giggle', .5, { delay: 1.1 })];
        case 'fireworks-crate': return [s('wonder-crackle', .5)];
        case 'snow-globe-shaker': return [s('wonder-sleighbells', .4), s('wonder-unwrap', .8), s('wonder-poof', .5, { delay: .2 })];
        case 'christmas-crackers': return [s('wonder-cracker', 1)];
        case 'sky-lanterns': return [s('wonder-sky-lantern', .9)];
        case 'reindeer-whistle': return [s('wonder-whistle', .9), s('wonder-sleighbells', .5, { delay: .8 })];
        case 'wishing-star': return [s('wonder-unwrap', .7)];
        default: return [s('wonder-unwrap', .7)];
      }
    default: {
      const impossible: never = cue.type;
      return impossible;
    }
  }
}
