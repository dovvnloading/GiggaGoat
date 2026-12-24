import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';

/* How the island's real people hold themselves. Everything is worked out in the body's own space, one unit tall and facing +z:
 * the feet are planted and the legs reach for them, the spine carries the weight from hip to hip, the head stays level,
 * and every joint follows its target on a spring so that hands trail elbows and elbows trail shoulders. */

export type PersonId = 'beth' | 'erin' | 'matt' | 'max' | 'noni' | 'sailor' | 'skyler';
export const isPerson = (id: string): id is PersonId => id in PEOPLE;

const BODY = ['x', 'y', 'z', 'hipPitch', 'hipYaw', 'hipRoll', 'pitch', 'yaw', 'roll', 'nod', 'look', 'tilt'] as const;
const ARM = ['Shrug', 'Swing', 'Out', 'Turn', 'Bend', 'Roll', 'Flex', 'Cock', 'Curl'] as const;
type BodyChannel = (typeof BODY)[number];
type ArmChannel = `${'l' | 'r'}${(typeof ARM)[number]}`;
type Channel = BodyChannel | ArmChannel;
/** Arms: swing forward, out from the side, turn in across the body, bend the elbow, roll the palm down (minus: up), flex the wrist
 * towards the palm, cock it towards the thumb, curl the fingers. Radians, all measured from an arm hanging straight down. */
type Pose = Record<Channel, number>;
type Partway = Partial<Pose>;
const CHANNELS = [...BODY, ...ARM.map(a => ('l' + a) as Channel), ...ARM.map(a => ('r' + a) as Channel)] as Channel[];
/** How quickly each part of the arm answers, shoulder first. */
const SPEED: Record<string, number> = { Shrug: 9, Swing: 9.5, Out: 9.5, Turn: 9, Bend: 8.2, Roll: 8, Flex: 7, Cock: 7, Curl: 8 };

type Spot = readonly [x: number, y: number, z: number];
/** A hand that has to arrive somewhere on the body: `at` is where the wrist goes in the rest pose, carried along by `on`. */
interface Reach { side: 'l' | 'r'; on: 'head' | 'chest' | 'hips'; at: Spot; from: number; to: number; out?: number }
interface Action { time: number; keys: readonly (readonly [at: number, pose: Partway])[]; reach?: readonly Reach[] }

const flip = (pose: Partway): Partway => Object.fromEntries(Object.entries(pose).map(([k, v]) =>
  /^[lr][A-Z]/.test(k) ? [(k[0] === 'l' ? 'r' : 'l') + k.slice(1), v] : [k, ['x', 'hipYaw', 'hipRoll', 'yaw', 'roll', 'look', 'tilt'].includes(k) ? -v! : v]));
/** The same thing with the other hand. */
const mirror = (a: Action): Action => ({ time: a.time, keys: a.keys.map(([t, p]) => [t, flip(p)] as const),
  reach: a.reach?.map(r => ({ ...r, side: r.side === 'l' ? 'r' : 'l', at: [-r.at[0], r.at[1], r.at[2]] })) });

// ---- Talking with the hands. Written for the right hand.
const offer: Action = { time: 2.3, keys: [[0, {}], [.45, { rSwing: .42, rOut: .2, rTurn: -.12, rBend: 1.12, rRoll: -.95, rFlex: -.12, rCurl: .22, nod: .05, yaw: .05 }],
  [.8, { rSwing: .36, rOut: .24, rTurn: -.2, rBend: 1.02, rRoll: -1.1, rFlex: -.2, rCurl: .18, nod: -.03 }], [1.5, { rSwing: .4, rOut: .24, rTurn: -.22, rBend: 1.08, rRoll: -1.1, rFlex: -.16, rCurl: .2, tilt: .05 }], [2.3, {}]] };
const both: Action = { time: 2.6, keys: [[0, {}], [.5, { rSwing: .3, rOut: .28, rTurn: -.08, rBend: 1.15, rRoll: -1.05, rFlex: -.15, rCurl: .2, lSwing: .26, lOut: .3, lTurn: -.12, lBend: 1.08, lRoll: -1, lFlex: -.12, lCurl: .22, rShrug: .1, lShrug: .1, nod: -.04 }],
  [1, { rSwing: .24, rOut: .36, rTurn: -.16, rBend: 1.08, rRoll: -1.15, rFlex: -.22, rCurl: .15, lSwing: .22, lOut: .37, lTurn: -.14, lBend: 1.04, lRoll: -1.1, lFlex: -.2, lCurl: .18, rShrug: .17, lShrug: .17, tilt: .07 }],
  [1.7, { rSwing: .26, rOut: .32, rTurn: -.13, rBend: 1.08, rRoll: -1.1, rCurl: .2, lSwing: .24, lOut: .32, lTurn: -.1, lBend: 1, lRoll: -1, lCurl: .22, nod: .05 }], [2.6, {}]] };
const chop: Action = { time: 2.4, keys: [[0, {}], [.4, { rSwing: .3, rOut: .16, rTurn: .12, rBend: 1.5, rRoll: -.25, rFlex: .05, rCurl: .3 }], [.65, { rSwing: .32, rOut: .16, rTurn: .14, rBend: 1.14, rRoll: -.2, rFlex: 0, rCurl: .26, nod: .09 }],
  [.95, { rSwing: .3, rOut: .18, rTurn: .05, rBend: 1.42, rRoll: -.25, rCurl: .3 }], [1.2, { rSwing: .34, rOut: .2, rTurn: -.02, rBend: 1.1, rRoll: -.2, rCurl: .25, nod: .1 }], [1.6, { rSwing: .3, rOut: .2, rTurn: 0, rBend: 1.2, rRoll: -.4, rCurl: .3 }], [2.4, {}]] };
const aside: Action = { time: 2.2, keys: [[0, {}], [.45, { rSwing: .35, rOut: .5, rTurn: -.35, rBend: 1.25, rRoll: -.7, rCurl: .45, look: -.28, yaw: -.08 }], [1.1, { rSwing: .3, rOut: .62, rTurn: -.55, rBend: 1, rRoll: -.8, rFlex: -.2, rCurl: .3, look: -.22, yaw: -.1 }], [1.5, { rSwing: .3, rOut: .4, rTurn: -.3, rBend: 1.1, rRoll: -.7, rCurl: .3, nod: .06 }], [2.2, {}]] };
const heart: Action = { time: 2.4, keys: [[0, {}], [.5, { rRoll: .1, rFlex: .1, rCurl: .25, tilt: .06, nod: .05 }], [1.6, { rRoll: .1, rFlex: .1, rCurl: .25, tilt: .05 }], [2.4, {}]], reach: [{ side: 'r', on: 'chest', at: [-.075, .705, .125], from: 0, to: 2.4, out: .55 }] };
const pinch: Action = { time: 2.4, keys: [[0, {}], [.45, { rSwing: .45, rOut: .22, rTurn: .05, rBend: 1.72, rRoll: .2, rFlex: .15, rCurl: .85, nod: .04 }], [.8, { rSwing: .52, rOut: .22, rTurn: 0, rBend: 1.5, rRoll: .3, rFlex: .1, rCurl: .9, nod: .1 }],
  [1.1, { rSwing: .45, rOut: .24, rTurn: -.05, rBend: 1.7, rRoll: .2, rFlex: .12, rCurl: .85 }], [1.45, { rSwing: .52, rOut: .24, rTurn: -.08, rBend: 1.45, rRoll: .1, rCurl: .8, nod: .08 }], [2.4, {}]] };
const weigh: Action = { time: 2.8, keys: [[0, {}], [.5, { rSwing: .3, rOut: .22, rBend: 1.35, rRoll: -1, rCurl: .3, lSwing: .2, lOut: .2, lBend: .95, lRoll: -.9, lCurl: .3, tilt: -.06, roll: -.03 }],
  [1.15, { rSwing: .2, rOut: .22, rBend: .98, rRoll: -.95, rCurl: .3, lSwing: .3, lOut: .22, lBend: 1.36, lRoll: -1, lCurl: .28, tilt: .07, roll: .03 }], [1.9, { rSwing: .28, rOut: .26, rBend: 1.2, rRoll: -1.05, rCurl: .2, lSwing: .28, lOut: .28, lBend: 1.2, lRoll: -1.05, lCurl: .2, nod: .06 }], [2.8, {}]] };

// ---- Little things people do while nothing is happening.
const onHip = (time: number, at: Spot): Action => ({ time, keys: [[0, {}], [.9, { rRoll: .75, rFlex: .55, rCurl: .55, roll: -.02 }], [time - .9, { rRoll: .75, rFlex: .55, rCurl: .55, roll: -.02 }], [time, {}]], reach: [{ side: 'r', on: 'hips', at, from: 0, to: time, out: 1.6 }] });
const lookRound: Action = { time: 4.4, keys: [[0, {}], [.7, { look: .55, yaw: .1, nod: -.03 }], [1.7, { look: .5, yaw: .1 }], [2.5, { look: -.48, yaw: -.1, nod: .02 }], [3.6, { look: -.42, yaw: -.08 }], [4.4, {}]] };
const rollShoulders: Action = { time: 2.4, keys: [[0, {}], [.5, { rShrug: .2, lShrug: .2, pitch: .03 }], [.95, { rShrug: .14, lShrug: .14, pitch: -.06, rSwing: -.12, lSwing: -.12, tilt: .08 }], [1.6, { rShrug: -.04, lShrug: -.04, pitch: -.02, tilt: -.07 }], [2.4, {}]] };
const checkHands: Action = { time: 3.4, keys: [[0, {}], [.7, { rSwing: .3, rOut: .12, rTurn: .3, rBend: 1.5, rRoll: -.5, rCurl: .55, nod: .28, look: -.1 }], [1.5, { rSwing: .3, rOut: .12, rTurn: .3, rBend: 1.55, rRoll: .5, rCurl: .25, nod: .3, look: -.1 }], [2.5, { rSwing: .3, rOut: .12, rTurn: .25, rBend: 1.4, rRoll: .2, rCurl: .45, nod: .22 }], [3.4, {}]] };
const rubHands: Action = { time: 3.2, keys: [[0, {}], [.6, { rRoll: -.3, rCurl: .3, lRoll: -.2, lCurl: .35, nod: .16 }], [2.5, { rRoll: -.3, rCurl: .3, lRoll: -.2, lCurl: .35, nod: .1 }], [3.2, {}]],
  reach: [{ side: 'r', on: 'chest', at: [-.045, .6, .155], from: 0, to: 3.2, out: .6 }, { side: 'l', on: 'chest', at: [.05, .59, .15], from: 0, to: 3.2, out: .6 }] };
const toFace = (time: number, at: Spot, pose: Partway): Action => ({ time, keys: [[0, {}], [.6, { nod: .06, ...pose }], [time - .7, { nod: .03, ...pose }], [time, {}]], reach: [{ side: 'r', on: 'head', at, from: 0, to: time, out: .5 }] });
const rockHeels: Action = { time: 3.6, keys: [[0, {}], [.6, { z: .012, pitch: -.02, rSwing: -.2, lSwing: -.2 }], [1.3, { z: -.012, pitch: .03, rSwing: -.24, lSwing: -.24, look: .2 }], [2.1, { z: .012, pitch: -.02, rSwing: -.2, lSwing: -.2, look: .15 }], [2.8, { z: -.01, pitch: .02, rSwing: -.2, lSwing: -.2, look: -.1 }], [3.6, {}]] };

// ---- Busy with their own thing.
const pump: Action = { time: 1.1, keys: [[0, { rSwing: 1.9, rOut: .35, rBend: 1.5, rRoll: .3, rCurl: 1.5 }], [.28, { rSwing: 2.55, rOut: .3, rBend: .55, rRoll: .3, rCurl: 1.5, nod: -.06, yaw: .06 }], [.55, { rSwing: 1.9, rOut: .35, rBend: 1.5, rRoll: .3, rCurl: 1.5, nod: .1 }], [.83, { rSwing: 2.55, rOut: .3, rBend: .55, rRoll: .3, rCurl: 1.5, nod: -.06, yaw: .06 }], [1.1, { rSwing: 1.9, rOut: .35, rBend: 1.5, rRoll: .3, rCurl: 1.5, nod: .1 }]] };
const airGuitar: Action = { time: 2.2, keys: [0, .275, .55, .825, 1.1, 1.375, 1.65, 1.925, 2.2].map((t, i) => [t, { lSwing: .5, lOut: .55, lTurn: -.2, lBend: 1.45 + (i % 4 ? 0 : .15), lRoll: -.9, lCurl: .95, rSwing: .1, rOut: .32, rTurn: .5, rBend: 1.3 + (i % 2 ? .16 : -.12), rRoll: .15, rFlex: i % 2 ? .3 : -.1, rCurl: .8, pitch: .07, roll: .05, nod: i % 2 ? .16 : 0 }] as const) };
const armsUp: Action = { time: 2.2, keys: [0, .55, 1.1, 1.65, 2.2].map((t, i) => [t, { lSwing: 1.5, lOut: .75, lBend: 1.35 + (i % 2 ? .3 : 0), lRoll: .4, lCurl: .4, rSwing: 1.5, rOut: .75, rBend: 1.65 - (i % 2 ? .3 : 0), rRoll: .4, rCurl: .4, roll: i % 2 ? .07 : -.07, tilt: i % 2 ? .09 : -.09 }] as const) };
const snapAlong: Action = { time: 2.2, keys: [0, .275, .55, .825, 1.1, 1.375, 1.65, 1.925, 2.2].map((t, i) => [t, { rSwing: .4, rOut: .28, rBend: 1.5, rRoll: -.1, rFlex: i % 2 ? .25 : -.1, rCurl: i % 2 ? 1.1 : .5, lSwing: .15, lOut: .2, lBend: .85, lRoll: 0, lCurl: .5, roll: i % 4 < 2 ? .04 : -.04 }] as const) };
const present: Action = { time: 3, keys: [[0, {}], [.6, { rSwing: .62, rOut: .16, rBend: 1.05, rRoll: -1.25, rFlex: -.15, rCurl: .2, lSwing: .62, lOut: .16, lBend: 1.05, lRoll: -1.25, lFlex: -.15, lCurl: .2, nod: .12 }], [1.3, { rSwing: .78, rOut: .24, rBend: .85, rRoll: -1.25, rFlex: -.2, rCurl: .15, lSwing: .78, lOut: .24, lBend: .85, lRoll: -1.25, lFlex: -.2, lCurl: .15, pitch: .06, nod: .02 }], [2.2, { rSwing: .7, rOut: .2, rBend: .95, rRoll: -1.2, rCurl: .2, lSwing: .7, lOut: .2, lBend: .95, lRoll: -1.2, lCurl: .2, nod: .08 }], [3, {}]] };
const readGauge: Action = { time: 4, keys: [[0, {}], [.7, { rRoll: -.2, rFlex: .35, rCurl: .8, pitch: .14, nod: .06, tilt: .08 }], [2.4, { rRoll: -.2, rFlex: .35, rCurl: .8, pitch: .16, nod: .1, tilt: -.05 }], [3, { pitch: .05 }], [4, {}]], reach: [{ side: 'r', on: 'head', at: [-.045, .8, .115], from: 0, to: 3.2, out: .35 }] };
const pointAt: Action = { time: 2.2, keys: [[0, {}], [.45, { rSwing: 1.05, rOut: .14, rTurn: .05, rBend: .35, rRoll: .55, rCurl: .7, pitch: .08, nod: .04 }], [.85, { rSwing: 1.18, rOut: .14, rBend: .22, rRoll: .55, rCurl: .7, pitch: .1, nod: .1 }], [1.25, { rSwing: 1.05, rOut: .14, rBend: .35, rRoll: .55, rCurl: .7, pitch: .08 }], [2.2, {}]] };

interface Person {
  /** How far their clothes hold the arms off the sides, and how the arms hang. */
  out: number; turn: number; bend: number; curl: number; roll?: number;
  /** Half the gap between the feet, how far the toes turn out, how much weight goes onto one hip. */
  feet: number; toes: number; sway: number;
  /** Walking: arm swing, hip sway and spring in the step. */
  arms: number; hips: number; spring: number;
  /** The furthest an elbow folds. Thick padding stops an arm long before bone would. */
  fold?: number; /** How far a padded sleeve lets the upper arm go forward and up. */ lift?: number;
  slouch: number; tempo: number; groove: number; wave: 'big' | 'small' | 'easy' | 'padded';
  idle: readonly Action[]; talk: readonly Action[]; work: readonly Action[];
}
const PEOPLE: Record<PersonId, Person> = {
  skyler: { out: .13, turn: .2, bend: .16, curl: .42, feet: .066, toes: .2, sway: .75, arms: .9, hips: .7, spring: .8, slouch: 0, tempo: .9, groove: .6, wave: 'easy',
    idle: [toFace(2.4, [-.088, .842, .062], { rRoll: .1, rFlex: .05, rCurl: .5 }), lookRound, rollShoulders, mirror(checkHands)], talk: [offer, chop, mirror(offer), both, heart], work: [snapAlong, pointAt] },
  beth: { out: .15, turn: .16, bend: .2, curl: .4, feet: .05, toes: .16, sway: 1.25, arms: .75, hips: 1.35, spring: .7, slouch: -.015, tempo: .85, groove: .8, wave: 'small',
    idle: [onHip(6.5, [-.105, .56, .02]), mirror(toFace(2.6, [-.092, .85, .045], { rRoll: .2, rFlex: -.05, rCurl: .45, tilt: .1 })), lookRound, checkHands], talk: [offer, aside, mirror(chop), weigh, heart], work: [snapAlong, armsUp] },
  noni: { out: .12, turn: .14, bend: .24, curl: .5, feet: .068, toes: .22, sway: 1.1, arms: 1, hips: 1.1, spring: 1, slouch: 0, tempo: 1.1, groove: 1.2, wave: 'big',
    idle: [mirror(onHip(5.5, [-.115, .565, .015])), rollShoulders, lookRound, checkHands], talk: [both, chop, pinch, mirror(aside), offer], work: [pump, airGuitar, mirror(pump), airGuitar] },
  sailor: { out: .13, turn: .12, bend: .18, curl: .38, feet: .056, toes: .1, sway: .8, arms: 1.15, hips: .6, spring: 1.5, slouch: 0, tempo: 1.3, groove: 1.3, wave: 'big',
    idle: [rockHeels, lookRound, mirror(checkHands), rockHeels, mirror(toFace(2.2, [-.09, .84, .04], { rRoll: .2, rCurl: .5, tilt: .1 }))], talk: [both, offer, mirror(offer), weigh, pinch], work: [armsUp, pump, armsUp, mirror(pump)] },
  matt: { out: .14, turn: .26, bend: .3, curl: .55, feet: .064, toes: .14, sway: .7, arms: .8, hips: .6, spring: .9, slouch: .05, tempo: 1.2, groove: .2, wave: 'easy',
    idle: [toFace(3.4, [-.04, .795, .112], { rRoll: -.2, rFlex: .35, rCurl: .8, tilt: .08, pitch: .04 }), rubHands, lookRound, checkHands], talk: [pinch, both, chop, weigh, mirror(pinch)], work: [readGauge, pointAt, rubHands] },
  max: { fold: 1.75, lift: .95, out: .3, turn: .1, bend: .2, curl: .5, feet: .092, toes: .24, sway: .9, arms: 1.1, hips: .9, spring: 1.1, slouch: 0, tempo: 1.1, groove: 1.1, wave: 'padded',
    idle: [rollShoulders, lookRound, rollShoulders, checkHands], talk: [both, mirror(chop), offer, aside, pinch], work: [pump, mirror(pump), airGuitar] },
  erin: { out: .14, turn: .18, bend: .24, curl: .42, feet: .056, toes: .16, sway: .95, arms: .85, hips: 1, spring: .9, slouch: .01, tempo: 1, groove: .4, wave: 'easy',
    idle: [rubHands, onHip(5, [-.108, .56, .02]), lookRound, rubHands], talk: [both, offer, weigh, mirror(offer), heart], work: [present, pinch, present] },
};

const WAVES: Record<Person['wave'], Action> = {
  big: { time: 2.3, keys: [[0, {}], [.4, { rSwing: .85, rOut: .95, rTurn: -.45, rBend: 1.6, rRoll: .55, rFlex: 0, rCurl: .1, tilt: -.05, rShrug: .1 }], ...[.62, .84, 1.06, 1.28, 1.5].map((t, i) => [t, { rSwing: .85, rOut: .95, rTurn: i % 2 ? -.72 : -.18, rBend: 1.55, rRoll: .55, rFlex: i % 2 ? -.18 : .2, rCurl: .1, tilt: -.05, rShrug: .1 }] as const), [2.3, {}]] },
  padded: { time: 2.4, keys: [[0, {}], [.5, { rSwing: 1.1, rOut: .5, rTurn: -.3, rBend: 2.6, rRoll: .7, rCurl: .1, tilt: -.05, yaw: .06 }], ...[.72, .96, 1.2, 1.44].map((t, i) => [t, { rSwing: 1.1, rOut: .52, rTurn: i % 2 ? -.55 : -.1, rBend: 2.5, rRoll: .7, rFlex: i % 2 ? -.2 : .25, rCurl: .1, tilt: -.05, yaw: .06 }] as const), [2.4, {}]] },
  easy: { time: 2, keys: [[0, {}], [.42, { rSwing: .75, rOut: .4, rTurn: -.35, rBend: 1.85, rRoll: .8, rCurl: .16, nod: .06 }], ...[.64, .86, 1.08].map((t, i) => [t, { rSwing: .75, rOut: .42, rTurn: i % 2 ? -.5 : -.2, rBend: 1.82, rRoll: .8, rFlex: i % 2 ? -.12 : .14, rCurl: .16 }] as const), [1.3, { rSwing: .6, rOut: .35, rTurn: -.3, rBend: 1.6, rRoll: .5, rCurl: .3, nod: .1 }], [2, {}]] },
  small: { time: 2, keys: [[0, {}], [.45, { rSwing: .5, rOut: .24, rTurn: -.15, rBend: 2, rRoll: .85, rCurl: .1, tilt: .09 }], [.7, { rSwing: .5, rOut: .24, rTurn: -.15, rBend: 2, rRoll: .85, rCurl: .95, tilt: .09 }], [.92, { rSwing: .5, rOut: .24, rTurn: -.15, rBend: 2, rRoll: .85, rCurl: .1, tilt: .09 }], [1.14, { rSwing: .5, rOut: .24, rTurn: -.15, rBend: 2, rRoll: .85, rCurl: .95, tilt: .08 }], [1.36, { rSwing: .5, rOut: .24, rTurn: -.15, rBend: 1.95, rRoll: .85, rCurl: .15, tilt: .08 }], [2, {}]] },
};

export interface Mood {
  time: number;
  /** Which way the body faces, and how far it moved since the last picture, in its own heights. */
  heading: number; moved: number; walk: number;
  near: boolean; talking: boolean; work: boolean; greetedAt: number;
  /** Where the player is from here: round from the way they face, and below eye level. */
  toward?: { yaw: number; pitch: number };
}

const smooth = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
const ease = (a: number, b: number, v: number): number => smooth((v - a) / (b - a));
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const wrap = (v: number): number => Math.atan2(Math.sin(v), Math.cos(v));
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const about = (axis: Vector3, angle: number, out = new Quaternion()): Quaternion => out.setFromAxisAngle(axis, angle);
/** Tips side to side, then forward, then turns. */
const turned = (pitch: number, yaw: number, roll: number, out: Quaternion): Quaternion => about(Y, yaw, out).multiply(about(X, pitch, spare)).multiply(about(Z, roll, spare));
const spare = new Quaternion();
const frame = (() => { const m = new Matrix4(), x = new Vector3(), y = new Vector3(), z = new Vector3();
  /** The turn that has −y running along `down` and +z on the side of `front`. */
  return (down: Vector3, front: Vector3, out: Quaternion): Quaternion => { y.copy(down).normalize().negate(); z.copy(front).addScaledVector(y, -front.dot(y)).normalize(); x.crossVectors(y, z); return out.setFromRotationMatrix(m.makeBasis(x, y, z)); }; })();

/** The turn that has −y running along `down` and +x along `across`. */
const frameAcross = (() => { const m = new Matrix4(), y = new Vector3(), x = new Vector3(), z = new Vector3();
  return (down: Vector3, across: Vector3, out: Quaternion): Quaternion => { y.copy(down).normalize().negate(); x.copy(across).addScaledVector(y, -across.dot(y)).normalize(); z.crossVectors(x, y); return out.setFromRotationMatrix(m.makeBasis(x, y, z)); }; })();
/** A closed hand on a rim: how far round the wheel, how far over the rim the palm sits, and the bend of the fingers. Lengths are in palms. */
export const GRIP = { at: 1.4, round: .68, thick: 0, reach: .87, fingers: 1.62, tips: 1.55, thumb: { bend: -.4, turn: .9, spread: -.4 } };

interface Side { s: 1 | -1; k: 'l' | 'r';
  collar: Object3D; arm: Object3D; forearm: Object3D; hand: Object3D; fingers: Object3D; tips: Object3D; thumb: Object3D; thigh: Object3D; shin: Object3D; foot: Object3D; toe: Object3D;
  hang: Quaternion; back: Quaternion; upper: number; lower: number; already: number;
  thighRest: Quaternion; shinRest: Quaternion; thighLong: number; shinLong: number; ankle: Vector3; ball: Vector3;
  /** Which way the planted foot points in the world, and the step it is taking to catch up. */
  yaw: number; step: number; from: number }

/** A hem, a hood or a coat tail: a weight on a soft spring that is towed along by the joint it hangs from. */
interface Loose { bone: Object3D; parent: Object3D; down: Vector3; at: Vector3; go: Vector3; stiff: number; damp: number }

export class PersonMotion {
  private readonly who: Person;
  private readonly hips: Object3D; private readonly spine: Object3D; private readonly chest: Object3D; private readonly neck: Object3D; private readonly head: Object3D;
  private readonly rest = new Map<Object3D, Vector3>();
  private readonly sides: readonly [Side, Side];
  private readonly now = {} as Pose; private readonly speed = {} as Pose; private readonly want = {} as Pose;
  private last = -Infinity; private seed: number; private phase = 0; private lean = 0; private leanSpeed = 0; private leanTo = .8; private leanAt = 0;
  private glance = { yaw: 0, pitch: 0, at: 0 }; private action?: Action; private started = 0; private next = 0; private turn = 0; private mode = '';
  private readonly loose: Loose[] = [];
  private readonly spots: { reach: Reach; amount: number }[] = [];
  /** Hands closed round something: where the wrist is, which way the fingers point and which way the palm faces, in the body's space. */
  private readonly grips: Partial<Record<'l' | 'r', { along: Vector3; palm: Vector3 }>> = {};

  /** Undefined for a figure without the full set of joints. */
  static of(id: string, scene: Object3D): PersonMotion | undefined {
    if (!isPerson(id) || !scene.getObjectByName('spine') || !scene.getObjectByName('handL') || !scene.getObjectByName('footL')) return undefined;
    return new PersonMotion(id, scene);
  }
  private constructor(id: PersonId, scene: Object3D) {
    const get = (name: string): Object3D => { const o = scene.getObjectByName(name); if (!o) throw Error(id + ' has no ' + name); return o; };
    this.who = PEOPLE[id]; this.seed = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
    this.hips = get('hips'); this.spine = get('spine'); this.chest = get('chest'); this.neck = get('neck'); this.head = get('head');
    // Where every joint is in the rest pose, in the body's space.
    const place = (o: Object3D): Vector3 => { const known = this.rest.get(o); if (known) return known; const at = o.position.clone(); if (o !== this.hips) at.add(place(o.parent!)); this.rest.set(o, at); return at; };
    [this.hips, this.spine, this.chest, this.neck, this.head].forEach(place);
    const side = (s: 1 | -1): Side => {
      const c = s > 0 ? 'L' : 'R', collar = get('collar' + c), arm = get('arm' + c), forearm = get('forearm' + c), hand = get('hand' + c), thigh = get('thigh' + c), shin = get('shin' + c), foot = get('foot' + c), toe = get('toe' + c);
      [collar, arm, thigh].forEach(place); const hang = new Quaternion().setFromUnitVectors(forearm.position.clone().normalize(), new Vector3(0, -1, 0)), low = hand.position.clone().applyQuaternion(hang), ankle = place(foot).clone(), ball = place(toe).clone();
      // Stand easy: the originals pose with their feet well apart.
      ankle.x = s * this.who.feet; ball.set(ankle.x, .004, ball.z);
      return { s, k: s > 0 ? 'l' : 'r', collar, arm, forearm, hand, fingers: get('fingers' + c), tips: get('tips' + c), thumb: get('thumb' + c), thigh, shin, foot, toe,
        hang, back: hang.clone().invert(), upper: forearm.position.length(), lower: hand.position.length(), already: Math.atan2(low.z, -low.y),
        thighRest: frame(shin.position, Z, new Quaternion()).invert(), shinRest: frame(foot.position, Z, new Quaternion()).invert(), thighLong: shin.position.length(), shinLong: foot.position.length(), ankle, ball, yaw: NaN, step: 1, from: 0 };
    };
    this.sides = [side(1), side(-1)];
    // How far each one hangs, taken from where its cloth ends in the rest pose.
    scene.traverse(o => { if (!o.name.startsWith('sway_')) return; const kind = o.name.slice(5).replace(/[LR]$/, ''), s = o.name.endsWith('L') ? 1 : -1;
      const down = kind === 'hood' ? new Vector3(0, .07, -.055) : kind === 'hem' ? new Vector3(s * .015, -.155, 0) : kind === 'sleeve' ? o.parent!.children.find(c => c.name.startsWith('hand'))!.position.clone().multiplyScalar(.85) : new Vector3(s * .035, -.24, -.025);
      this.loose.push({ bone: o, parent: o.parent!, down, at: new Vector3(NaN, 0, 0), go: new Vector3(), stiff: kind === 'tail' ? 70 : kind === 'hem' ? 130 : 190, damp: kind === 'tail' ? 5.5 : 7 }); });
    for (const c of CHANNELS) this.now[c] = this.speed[c] = this.want[c] = 0;
  }
  private random(): number { this.seed = Math.imul(this.seed ^ this.seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0; let t = this.seed; t = Math.imul(t ^ t >>> 12, 0x297a2d39); return ((t ^ t >>> 15) >>> 0) / 4294967296; }

  /** An arm at rest. */
  private hang(want: Pose): void {
    const { who } = this; for (const c of CHANNELS) want[c] = 0;
    for (const k of ['l', 'r'] as const) { want[`${k}Out`] = who.out; want[`${k}Turn`] = who.turn; want[`${k}Bend`] = who.bend; want[`${k}Roll`] = who.roll ?? .3; want[`${k}Curl`] = who.curl; want[`${k}Flex`] = .06; }
  }
  /** Lays an action over the resting pose. Arms go to where the action says; the body adds to what it was doing. */
  private lay(action: Action, t: number, amount: number): void {
    const { want } = this, { keys } = action; let i = 0; while (i < keys.length - 2 && t >= keys[i + 1]![0]) i++;
    const [t0, a] = keys[i]!, [t1, b] = keys[i + 1]!, u = smooth((t - t0) / (t1 - t0));
    for (const c of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<Channel>) {
      const from = a[c], to = b[c], weight = (from === undefined ? u : to === undefined ? 1 - u : 1) * amount, value = from === undefined ? to! : to === undefined ? from : from + (to - from) * u;
      if (/^[lr][A-Z]/.test(c) && !c.endsWith('Shrug')) want[c] += (value - want[c]) * weight; else want[c] += value * weight;
    }
    for (const reach of action.reach ?? []) { const w = ease(reach.from, reach.from + .75, t) * (1 - ease(reach.to - .8, reach.to, t)) * amount; if (w > .001) this.spots.push({ reach, amount: w }); }
  }

  update(mood: Mood): void {
    const { time, walk } = mood, { who, want, now, speed } = this, fresh = !(time - this.last < .5 && time >= this.last), dt = fresh ? 0 : time - this.last; this.last = time; this.spots.length = 0;
    if (fresh) { this.leanAt = time + 2 + 4 * this.random(); this.next = time + 1 + 5 * this.random(); this.action = undefined; for (const s of this.sides) { s.yaw = mood.heading; s.step = 1; } }
    this.hang(want); const still = 1 - walk, busy = mood.talking || mood.near;

    // Breathing, and weight that settles on one leg and now and then moves to the other.
    const breath = Math.sin(time * 1.75 * who.tempo + who.feet * 90), drift = Math.sin(time * .83 + who.out * 40) * .6 + Math.sin(time * .47 + who.toes * 30) * .4;
    if (time >= this.leanAt) { this.leanTo = -Math.sign(this.leanTo) * (.65 + .35 * this.random()); this.leanAt = time + (busy ? 3.5 : 5.5) + 6 * this.random(); }
    const lean = (this.lean) * who.sway * still;
    want.pitch += who.slouch - .012 * breath; want.x += .021 * lean + .0025 * drift * still; want.z += .003 * Math.sin(time * .61 + 1) * still; want.y -= (.005 + .005 * Math.abs(lean)); want.hipRoll += .06 * lean; want.hipYaw -= .05 * lean; want.roll -= .085 * lean; want.yaw += .03 * lean + .015 * drift; want.tilt += .02 * lean;
    want.lShrug += .014 * breath; want.rShrug += .014 * breath; want.lOut += .012 * breath; want.rOut += .012 * breath;
    // The arm on the relaxed side hangs a little looser.
    want.lSwing += .03 + .05 * lean + .02 * drift; want.rSwing += .03 - .05 * lean - .02 * drift; want.lBend += .05 * lean; want.rBend -= .05 * lean; want.lOut -= .03 * lean; want.rOut += .03 * lean;

    // Eyes on the player when there is one; otherwise the world is worth a look.
    if (time >= this.glance.at) { const wide = busy ? .13 : .5; this.glance = { yaw: (this.random() * 2 - 1) * wide, pitch: (this.random() * 2 - 1) * (busy ? .04 : .1), at: time + (busy ? 1.2 : 1.8) + 3.5 * this.random() }; }
    const at = busy && mood.toward ? mood.toward : undefined; want.look += this.glance.yaw * (at ? .8 : 1) * (.4 + .6 * still); want.nod += this.glance.pitch;
    if (at) { const yaw = clamp(wrap(at.yaw), -.95, .95); want.look += yaw * .85; want.yaw += yaw * .15; want.nod += clamp(at.pitch, -.4, .55) * .7; }

    // One thing at a time: a wave, then talk, work, or something idle.
    const hello = time - mood.greetedAt, wave = WAVES[who.wave];
    const mode = mood.talking ? 'talk' : mood.work ? 'work' : mood.near ? 'near' : 'idle';
    if (mode !== this.mode) { this.mode = mode; this.action = undefined; this.next = time + (mode === 'talk' ? .35 : mode === 'work' ? .1 : 1.5 + 3 * this.random()); }
    if (hello >= 0 && hello < wave.time) { this.lay(wave, hello, 1); this.action = undefined; this.next = Math.max(this.next, time + 1.2); }
    else {
      if (this.action && time - this.started >= this.action.time) { this.action = undefined; this.next = time + (mode === 'talk' ? .15 + .9 * this.random() : mode === 'work' ? .05 : mode === 'near' ? 2 + 3 * this.random() : 3.5 + 6 * this.random()); }
      if (!this.action && time >= this.next && walk < .2) { const list = mode === 'talk' || mode === 'near' ? who.talk : mode === 'work' ? who.work : who.idle; this.action = list[this.turn++ % list.length]!; this.started = time; }
      if (this.action) this.lay(this.action, time - this.started, still);
    }

    // Springs. Off screen, or after a jump, go straight there.
    if (fresh) { for (const c of CHANNELS) { now[c] = want[c]; speed[c] = 0; } this.lean = this.leanTo; this.leanSpeed = 0; }
    else for (let left = dt; left > 1e-6;) {
      const h = Math.min(left, 1 / 90); left -= h; this.leanSpeed += ((this.leanTo - this.lean) * 5.5 - this.leanSpeed * 4.4) * h; this.lean += this.leanSpeed * h;
      for (const c of CHANNELS) { const w = SPEED[c.slice(1)] ?? 7, damp = c.length > 3 && /^[lr][A-Z]/.test(c) ? 1.56 : 1.9; speed[c] += ((want[c] - now[c]) * w * w - speed[c] * damp * w) * h; now[c] += speed[c] * h; }
    }
    this.pose(mood, dt);
  }

  /** In the car: at the wheel, or alongside with hands in the lap. `reach` turns the car's metres into body heights, measured from the hip point of the seat. */
  sit(seat: { time: number; driving: boolean; steer: number; answered: number; wheel: { at: Vector3; tilt: number; radius: number; tube: number }; reach: number }): void {
    const { time, driving, steer: bend, answered } = seat, { who, want, now, speed } = this, fresh = !(time - this.last < .5 && time >= this.last), dt = fresh ? 0 : time - this.last; this.last = time; this.spots.length = 0; this.grips.l = this.grips.r = undefined; this.hang(want);
    const breath = Math.sin(time * 1.9 + who.feet * 90), hello = answered >= 0 && answered < 2 ? smooth(answered / .3) * (1 - smooth((answered - 1.5) / .5)) : 0, steer = clamp(bend * .6, -.3, .3), chat = ease(.55, .9, Math.sin(time * .37)) * (1 - hello);
    want.pitch = -.045 + .01 * breath; want.lShrug += .012 * breath; want.rShrug += .012 * breath; want.nod = .02 + .06 * hello + .015 * Math.sin(time * 5.1) * chat; want.look = (driving ? 1 : -1) * .5 * chat + steer * .4; want.roll = -steer * .12; want.tilt = steer * .1;
    const rest = this.rest.get(this.hips)!;
    if (driving) for (const s of [1, -1] as const) {
      // Hands at a quarter to three, closed round the rim and turning with it.
      const { at: hub, tilt, radius, tube } = seat.wheel, angle = s * GRIP.at + bend, k = s > 0 ? 'l' : 'r', hand = this.sides[s > 0 ? 0 : 1].fingers.position.length();
      const out = new Vector3(Math.sin(angle), Math.cos(angle), 0).applyAxisAngle(X, tilt), away = new Vector3(0, 0, 1).applyAxisAngle(X, tilt);
      const palm = out.clone().multiplyScalar(-Math.cos(GRIP.round)).addScaledVector(away, Math.sin(GRIP.round)), along = away.clone().multiplyScalar(Math.cos(GRIP.round)).addScaledVector(out, Math.sin(GRIP.round));
      const at = hub.clone().addScaledVector(out, radius).multiplyScalar(seat.reach).addScaledVector(palm, -(tube * seat.reach + GRIP.thick * hand)).addScaledVector(along, -GRIP.reach * hand).add(rest);
      this.grips[k] = { along, palm }; this.spots.push({ reach: { side: k, on: 'hips', at: [at.x, at.y, at.z], from: 0, to: 1, out: .75 }, amount: 1 });
    } else {
      this.spots.push({ reach: { side: 'r', on: 'hips', at: [-.062, .572, .118], from: 0, to: 1, out: .7 }, amount: 1 }, { reach: { side: 'l', on: 'hips', at: [.072, .572, .125], from: 0, to: 1, out: .7 }, amount: 1 - hello }); want.rRoll = .9; want.lRoll = .9; want.rCurl = .5;
      if (hello > 0) { want.lSwing = .75; want.lOut = .55; want.lTurn = -.35 + .16 * Math.sin(answered * 14); want.lBend = 1.8; want.lRoll = .8; want.lFlex = .15 * Math.cos(answered * 14); want.lCurl = .14; }
    }
    for (const c of CHANNELS) if (fresh) { now[c] = want[c]; speed[c] = 0; } else for (let left = dt; left > 1e-6;) { const h = Math.min(left, 1 / 90); left -= h; speed[c] += ((want[c] - now[c]) * 81 - speed[c] * 16) * h; now[c] += speed[c] * h; }
    this.mode = ''; for (const s of this.sides) s.yaw = NaN; this.pose({ time, heading: 0, moved: 0, walk: 0, near: false, talking: false, work: false, greetedAt: -Infinity }, dt, true, driving);
  }

  private readonly p = {} as Pose;
  private readonly q = { hips: new Quaternion(), spine: new Quaternion(), chest: new Quaternion(), look: new Quaternion(), a: new Quaternion(), b: new Quaternion(), c: new Quaternion(), d: new Quaternion(), e: new Quaternion() };
  private readonly v = { hips: new Vector3(), spine: new Vector3(), chest: new Vector3(), neck: new Vector3(), head: new Vector3(), a: new Vector3(), b: new Vector3(), c: new Vector3(), d: new Vector3(), e: new Vector3() };

  private pose(mood: Mood, dt: number, seated = false, driving = false): void {
    const { who, p, q, v } = this, { walk } = mood; Object.assign(p, this.now); const beat = mood.time * Math.PI * 2 * 1.82;
    // Music gets into the knees first.
    if (mood.work && who.groove > .3) { const g = who.groove * (1 - walk); p.y -= .011 * g * (.5 - .5 * Math.cos(beat)); p.nod += .07 * g * Math.sin(beat - .5); p.x += .012 * g * Math.sin(beat / 2); p.hipRoll += .04 * g * Math.sin(beat / 2); p.roll -= .05 * g * Math.sin(beat / 2 - .3); }

    // ---- The walk. The step is as long as the ground really covered, so a planted foot never slides.
    const pace = dt > 0 ? mood.moved / dt : 0; this.stride += (clamp(.24 + .85 * pace, .3, .86) - this.stride) * Math.min(1, dt * 5); this.phase = (this.phase + mood.moved / this.stride) % 1;
    const size = Math.min(1, this.stride / .62), stance = .62, half = this.stride * stance / 2, w = smooth(walk), round = this.phase * Math.PI * 2, stay = 1 - w;
    p.y += w * who.spring * .007 * size * Math.cos(round * 2 + 2.4); p.x += w * .011 * Math.sin(round) * (.6 + .4 * who.hips); p.z += w * .004;
    p.hipYaw += w * -.1 * size * who.hips * Math.cos(round); p.hipRoll += w * .045 * who.hips * Math.sin(round); p.yaw += w * .17 * size * Math.cos(round - .25); p.roll -= w * .05 * who.hips * Math.sin(round - .2); p.pitch += w * (.03 + .008 * Math.cos(round * 2)); p.nod += w * .012 * Math.cos(round * 2 - .8);
    const swing = .36 * size * who.arms * w; p.lSwing += w * .05 - swing * Math.cos(round - .15); p.rSwing += w * .05 + swing * Math.cos(round - .15);
    p.lBend += w * .16 - swing * .55 * Math.cos(round - .75); p.rBend += w * .16 + swing * .55 * Math.cos(round - .75); p.lFlex -= swing * .3 * Math.cos(round - 1.3); p.rFlex += swing * .3 * Math.cos(round - 1.3); p.lTurn += w * .1; p.rTurn += w * .1; p.lCurl += w * .15; p.rCurl += w * .15; p.lRoll += w * .15; p.rRoll += w * .15;

    // ---- Feet: on the ground where they were put, until the body has turned too far for them.
    const [L, R] = this.sides; const feet: { ankle: Vector3; pitch: number; yaw: number }[] = []; let top = Infinity;
    if (!seated) for (const [i, leg] of this.sides.entries()) {
      if (Number.isNaN(leg.yaw)) leg.yaw = mood.heading; const other = i ? L : R;
      if (leg.step >= 1) { const off = Math.abs(wrap(mood.heading - leg.yaw)); if (w > .5) leg.yaw = mood.heading; else if (off > .3 && other.step >= 1 && off >= Math.abs(wrap(mood.heading - other.yaw)) - .01) { leg.step = 0; leg.from = leg.yaw; } }
      let lift = 0; if (leg.step < 1) { leg.step = Math.min(1, leg.step + dt / .26); leg.yaw = leg.from + wrap(mood.heading - leg.from) * smooth(leg.step); lift = Math.sin(leg.step * Math.PI) * .03; }
      const rel = wrap(leg.yaw - mood.heading), free = clamp(-this.lean * leg.s, 0, 1) * who.sway * stay, toes = who.toes * leg.s * (stay + .45 * w) + leg.s * .12 * free;
      // Standing.
      const ankle = leg.ankle.clone(); ankle.z += free * .016 + leg.s * .006; ankle.x += leg.s * .004 * free; ankle.y += lift; ankle.applyAxisAngle(Y, rel); let pitch = lift * 5, yaw = rel + toes;
      // Walking.
      const f = (this.phase + (i ? .5 : 0)) % 1; let z: number, up = 0, tip: number;
      if (f < stance) { const u = f / stance; z = half - 2 * half * u; tip = -.3 * size * (1 - ease(0, .16, u)) + .62 * size * ease(.62, 1, u) ** 1.4; }
      else { const u = (f - stance) / (1 - stance); const go = -2 * half * (1 - stance) / stance; z = half * (2 * u * u * (3 - 2 * u) - 1) + go * u * (1 - u) * (1 - 2 * u); /* leaves and meets the ground at the ground's own speed */ up = .036 * size * Math.sin(u * Math.PI) ** 1.2; tip = (.62 + .2 * Math.sin(Math.min(1, u * 2.4) * Math.PI)) * size * (1 - ease(.12, .62, u)) - .3 * size * ease(.55, 1, u); }
      const x = leg.s * Math.min(Math.abs(leg.ankle.x), .034 + .3 * Math.abs(leg.ankle.x)); ankle.lerp(v.a.set(x, leg.ankle.y + up, leg.ankle.z + z + .012), w); pitch += (tip - pitch) * w; yaw += (toes * 1 - yaw) * w;
      // Roll over the ball of the foot going up, over the heel coming down.
      const pivot = v.b.set(0, -leg.ankle.y, pitch > 0 ? leg.ball.z - leg.ankle.z : -.028), turn = v.c.copy(pivot).negate().applyAxisAngle(X, pitch).add(pivot).applyAxisAngle(Y, yaw); ankle.add(turn);
      feet.push({ ankle, pitch, yaw }); const hip = v.d.copy(this.rest.get(leg.thigh)!).sub(this.rest.get(this.hips)!), flat = Math.hypot(hip.x + p.x - ankle.x, hip.z + p.z - ankle.z), reach = (leg.thighLong + leg.shinLong) * .994;
      top = Math.min(top, ankle.y + Math.sqrt(Math.max(.01, reach * reach - flat * flat)) - this.rest.get(leg.thigh)!.y + Math.min(0, leg.s * Math.sin(p.hipRoll) * -hip.x * leg.s));
    }

    // ---- Trunk and head.
    turned(p.hipPitch, p.hipYaw, p.hipRoll, q.hips); this.hips.quaternion.copy(q.hips); this.hips.position.copy(this.rest.get(this.hips)!); this.hips.position.x += p.x; this.hips.position.y += Math.min(p.y, top); this.hips.position.z += p.z; v.hips.copy(this.hips.position);
    turned(p.pitch * .45, p.yaw * .4, p.roll * .45, this.spine.quaternion); turned(p.pitch * .55, p.yaw * .6, p.roll * .55, this.chest.quaternion);
    const next = (o: Object3D, from: Vector3, turn: Quaternion, out: Vector3): Vector3 => { const { x, y, z } = from; out.copy(o.position).applyQuaternion(turn); out.x += x; out.y += y; out.z += z; return out; };
    next(this.spine, v.hips, q.hips, v.spine); q.spine.copy(q.hips).multiply(this.spine.quaternion); next(this.chest, v.spine, q.spine, v.chest); q.chest.copy(q.spine).multiply(this.chest.quaternion);
    // People keep their heads level while the body moves under them.
    q.look.identity().slerp(q.chest, .22).multiply(turned(p.nod, p.look, p.tilt, q.a)); q.b.copy(q.chest).invert().multiply(q.look); this.neck.quaternion.identity().slerp(q.b, .42); this.head.quaternion.copy(this.neck.quaternion).invert().multiply(q.b); next(this.neck, v.chest, q.chest, v.neck); q.c.copy(q.chest).multiply(this.neck.quaternion); next(this.head, v.neck, q.c, v.head);

    // ---- Arms.
    for (const a of this.sides) {
      const { s, k } = a, top = who.lift ?? 9, out = p[`${k}Out`], fore = top * Math.tanh(p[`${k}Swing`] / top), raise = .3 * Math.max(0, out - .45) + .2 * Math.max(0, fore - .8); about(Z, s * (p[`${k}Shrug`] + raise), a.collar.quaternion);
      about(X, -fore, a.arm.quaternion).multiply(about(Z, s * out, spare)).multiply(about(Y, -s * p[`${k}Turn`], spare)).multiply(a.hang);
      const fold = who.fold ?? 9, bend = Math.max(-.1, fold * Math.tanh(p[`${k}Bend`] / fold)), roll = -s * p[`${k}Roll`] * .5; const elbow = (angle: number, to: Quaternion): Quaternion => to.copy(a.back).multiply(about(X, -angle, spare)).multiply(about(Y, roll, spare)).multiply(a.hang); elbow(bend, a.forearm.quaternion);
      const spot = this.spots.find(o => o.reach.side === k);
      if (spot) {
        const { on, at, out: wide = .5 } = spot.reach, base = on === 'head' ? this.head : on === 'chest' ? this.chest : this.hips, target = v.a.set(...at).sub(this.rest.get(base)!).applyQuaternion(on === 'head' ? q.look : on === 'chest' ? q.chest : q.hips).add(v[on]);
        q.d.copy(q.chest).multiply(a.collar.quaternion); const shoulder = next(a.arm, next(a.collar, v.chest, q.chest, v.b), q.d, v.b), line = target.sub(shoulder), far = clamp(line.length(), Math.abs(a.upper - a.lower) + .01, (a.upper + a.lower) * .995); line.normalize();
        const hint = v.c.set(s * wide, -1, -.35); hint.addScaledVector(line, -hint.dot(line)).normalize(); const cos = clamp((a.upper ** 2 + far ** 2 - a.lower ** 2) / (2 * a.upper * far), -1, 1);
        const upper = v.d.copy(line).multiplyScalar(cos * a.upper).addScaledVector(hint, Math.sqrt(1 - cos * cos) * a.upper), lower = v.e.copy(line).multiplyScalar(far).sub(upper), angle = upper.angleTo(lower) - a.already;
        frame(upper, lower, q.e); q.e.premultiply(q.d.invert()).multiply(a.hang); a.arm.quaternion.slerp(q.e, spot.amount); a.forearm.quaternion.slerp(elbow(angle, q.a), spot.amount);
      }
      const bit = (to: Quaternion, z: number, x = 0, y = 0): Quaternion => { to.copy(a.back); if (y) to.multiply(about(Y, y, spare)); if (x) to.multiply(about(X, x, spare)); return to.multiply(about(Z, -s * z, spare)).multiply(a.hang); }, curl = p[`${k}Curl`];
      bit(a.hand.quaternion, p[`${k}Flex`], -p[`${k}Cock`], roll); bit(a.fingers.quaternion, curl * .85); bit(a.tips.quaternion, curl * .95); bit(a.thumb.quaternion, curl * .3, curl * .16);
      const grip = this.grips[k];
      if (grip) {
        // The hand is set by what it holds; the forearm takes up half the twist so the wrist never wrings.
        const held = q.a.copy(q.chest).multiply(a.collar.quaternion).multiply(a.arm.quaternion).multiply(a.forearm.quaternion), wanted = frameAcross(grip.along, v.a.copy(grip.palm).multiplyScalar(-s), q.b).multiply(a.hang);
        const off = q.c.copy(a.hang).multiply(q.d.copy(held).invert()).multiply(wanted).multiply(a.back), twist = about(Y, wrap(2 * Math.atan2(off.y, off.w)) * .5, q.e); a.forearm.quaternion.multiply(a.back).multiply(twist).multiply(a.hang); held.multiply(a.back).multiply(twist).multiply(a.hang);
        a.hand.quaternion.copy(held.invert()).multiply(wanted); bit(a.fingers.quaternion, GRIP.fingers); bit(a.tips.quaternion, GRIP.tips); bit(a.thumb.quaternion, GRIP.thumb.bend, GRIP.thumb.turn, s * GRIP.thumb.spread);
      }
    }

    // ---- Padding and coat tails arrive late and settle.
    const inBody = (o: Object3D, turn: Quaternion, at: Vector3): void => { if (o === this.hips) { turn.copy(o.quaternion); at.copy(o.position); return; } inBody(o.parent!, turn, at); at.add(v.e.copy(o.position).applyQuaternion(turn)); turn.multiply(o.quaternion); };
    for (const l of this.loose) {
      if (seated && l.bone.name.startsWith('sway_tail')) { about(X, -1.5, l.bone.quaternion); l.at.x = NaN; continue; }
      inBody(l.parent, q.a, v.a); v.a.add(v.b.copy(l.bone.position).applyQuaternion(q.a)); const long = l.down.length(), goal = v.c.copy(l.down).applyQuaternion(q.a).add(v.a);
      if (Number.isNaN(l.at.x) || dt <= 0) { l.at.copy(goal); l.go.set(0, 0, 0); } else l.at.z -= mood.moved * .55;
      for (let left = dt; left > 1e-6;) { const h = Math.min(left, 1 / 90); left -= h; l.go.addScaledVector(v.d.copy(goal).sub(l.at), l.stiff * h).multiplyScalar(Math.exp(-l.damp * h)); l.at.addScaledVector(l.go, h); }
      // It can only swing so far, and never stretches.
      v.d.copy(l.at).sub(goal); if (v.d.length() > long * .4) l.at.copy(goal).add(v.d.setLength(long * .4)); v.d.copy(l.at).sub(v.a).applyQuaternion(q.a.invert()).normalize(); l.bone.quaternion.setFromUnitVectors(v.b.copy(l.down).normalize(), v.d);
    }

    // The low seat needs a forward footwell pose, with the feet up on the pedals.
    if (seated) { for (const { s, thigh, shin, foot, toe } of this.sides) { turned(driving ? -1.86 : -1.98, 0, s * -.035, thigh.quaternion); about(X, .62, shin.quaternion); about(X, .5, foot.quaternion); toe.quaternion.identity(); } return; }
    // ---- Legs reach for the feet.
    for (const [i, leg] of this.sides.entries()) {
      const { ankle, pitch, yaw } = feet[i]!, hip = next(leg.thigh, v.hips, q.hips, v.a), line = v.b.copy(ankle).sub(hip), far = clamp(line.length(), .05, (leg.thighLong + leg.shinLong) * .9985); line.normalize();
      const front = v.c.set(Math.sin(yaw * .7) + leg.s * .02, 0, Math.cos(yaw * .7)); front.addScaledVector(line, -front.dot(line)).normalize(); const cos = clamp((leg.thighLong ** 2 + far ** 2 - leg.shinLong ** 2) / (2 * leg.thighLong * far), -1, 1);
      const upper = v.d.copy(line).multiplyScalar(cos * leg.thighLong).addScaledVector(front, Math.sqrt(1 - cos * cos) * leg.thighLong), lower = v.e.copy(line).multiplyScalar(far).sub(upper);
      frame(upper, front, q.a).multiply(leg.thighRest); frame(lower, front, q.b).multiply(leg.shinRest); leg.thigh.quaternion.copy(q.d.copy(q.hips).invert()).multiply(q.a); leg.shin.quaternion.copy(q.a).invert().multiply(q.b);
      about(Y, yaw, q.c).multiply(about(X, pitch, spare)); leg.foot.quaternion.copy(q.b).invert().multiply(q.c); about(X, -Math.max(0, pitch) * .85, leg.toe.quaternion);
    }
  }
  private stride = .5;
}
