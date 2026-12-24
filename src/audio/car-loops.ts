/** Engine notes for the six garage cars, worked out sample by sample so they loop without a click and need no files. */
export type CarSound = 'hotrod' | 'banana' | 'icecream' | 'monster' | 'saucer' | 'limo';
export const CAR_SOUNDS: readonly CarSound[] = ['hotrod', 'banana', 'icecream', 'monster', 'saucer', 'limo'];
export const isCarSound = (kind: string): kind is CarSound => (CAR_SOUNDS as readonly string[]).includes(kind);

const { sin, PI, exp, tanh, max, floor } = Math, TAU = PI * 2;
/** One loop lasts exactly a second, so every whole number of hertz joins up with itself. */
const second = (rate: number, wave: (t: number, i: number) => number): Float32Array<ArrayBuffer> => { const out = new Float32Array(rate); for (let i = 0; i < rate; i++) out[i] = wave(i / rate, i); return out; };
const saw = (t: number, f: number): number => 2 * ((t * f) % 1) - 1;
const soft = (t: number, f: number, most: number): number => { let s = 0; for (let n = 1; n <= most; n++) s += sin(TAU * f * n * t) / n; return s * .6; };
/** One firing stroke: a sharp knock that dies away inside its own slice of the turn. */
const bang = (t: number, times: number, body: number, fade: number): number => { const u = (t * times) % 1; return exp(-u * fade) * sin(TAU * body * u / times); };

const NOTE: Record<CarSound, (t: number) => number> = {
  // A big V8 that lopes: eight uneven bangs over a growl.
  hotrod: t => tanh(1.9 * ((.62 + .38 * sin(TAU * 8 * t)) * bang(t, 32, 74, 3.2) * 1.25 + .5 * soft(t, 32, 9) * (.7 + .3 * sin(TAU * 16 * t)) + .3 * soft(t, 64, 5))) * .72,
  // A tiny two-stroke with a rubbery squeak in it.
  banana: t => tanh(1.5 * (bang(t, 24, 210, 5.5) + .4 * bang(t + .5 / 24, 24, 330, 9) + .13 * soft(t, 96, 4) + .1 * sin(TAU * 620 * t + 5 * sin(TAU * 12 * t)) * max(0, sin(TAU * 24 * t)))) * .62,
  // A gentle old milk float: hum, tappets, a little rattle.
  icecream: t => .34 * soft(t, 48, 4) + .22 * sin(TAU * 96 * t) + .26 * bang(t, 16, 420, 15) + .1 * bang(t + .03, 16, 900, 26),
  // A diesel the size of a shed.
  monster: t => tanh(2.4 * (.75 * bang(t, 14, 52, 2.1) + .45 * soft(t, 28, 12) + .34 * saw(t, 56) * (.5 + .5 * sin(TAU * 14 * t)) * .6 + .16 * bang(t, 14, 640, 13))) * .8,
  // Not an engine at all: a wobbling choir of glass.
  saucer: t => .34 * sin(TAU * 176 * t + 1.6 * sin(TAU * 6 * t)) + .24 * sin(TAU * 264 * t + 1.1 * sin(TAU * 5 * t)) + .13 * sin(TAU * 528 * t + 2.4 * sin(TAU * 7 * t)) * (.6 + .4 * sin(TAU * 3 * t)) + .1 * sin(TAU * 88 * t),
  // You are not meant to hear the engine of a limo.
  limo: t => .42 * sin(TAU * 58 * t) + .2 * sin(TAU * 116 * t + .4 * sin(TAU * 2 * t)) + .08 * soft(t, 174, 3),
};
export const engineLoop = (kind: CarSound, rate: number): Float32Array<ArrayBuffer> => second(rate, NOTE[kind]);

/** The van's own jingle, in eighth notes; 0 is a rest. Written for this game. */
const JINGLE = [76, 79, 84, 79, 81, 79, 76, 0, 77, 81, 86, 81, 79, 0, 0, 0, 76, 79, 84, 79, 81, 83, 84, 0, 86, 83, 79, 83, 84, 0, 0, 0], BASS = [48, 53, 48, 43], STEP = .19;
/** Chimes over a slow oom-pah, then a breath before it comes round again. */
function jingle(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(floor(rate * (JINGLE.length * STEP + 1.4))), ring = (at: number, note: number, loud: number, life: number, bell: boolean): void => { const f = 440 * 2 ** ((note - 69) / 12), from = floor(at * rate), n = floor(life * 5 * rate); for (let i = 0; i < n && from + i < out.length; i++) { const t = i / rate, e = exp(-t / life) * Math.min(1, t * 400); out[from + i]! += loud * e * (sin(TAU * f * t) + (bell ? .32 * sin(TAU * f * 3.01 * t) * exp(-t * 9) + .16 * sin(TAU * f * 5.4 * t) * exp(-t * 18) : .2 * sin(TAU * f * 2 * t))); } };
  JINGLE.forEach((note, i) => { if (note) ring(i * STEP, note, .34, .3, true); }); BASS.forEach((note, bar) => { for (let b = 0; b < 4; b++) ring((bar * 8 + b * 2) * STEP, note + (b % 2 ? 12 : 0), .13, .13, false); });
  // The last chimes die away in the breath at the end, so the loop starts from silence.
  const tail = floor(rate * .05); for (let i = 0; i < tail; i++) out[out.length - 1 - i]! *= i / tail; return out;
}
/** Two bars of somebody else's party, heard through a limo door. */
function party(rate: number): Float32Array<ArrayBuffer> {
  const beat = 60 / 120, out = new Float32Array(floor(rate * beat * 8)); let seed = 91, low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, b = t % beat, n = floor(t / beat), half = (t + beat / 2) % beat; seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const hiss = seed / 2147483648 - 1; low += (hiss - low) * .5;
    const kick = exp(-b * 13) * sin(TAU * (48 * b + 5 * (1 - exp(-b * 30)))), step = [0, 0, 3, 5, 0, 0, 7, 5][n]!, off = t % (beat / 2), bass = exp(-off * 7) * soft(off, 55 * 2 ** (step / 12), 5) * Math.min(1, off * 300), hat = exp(-half * 42) * (hiss - low), clap = n % 2 ? exp(-b * 24) * low : 0;
    out[i] = tanh(.85 * kick + .4 * bass + .2 * hat + .3 * clap) * Math.min(1, (out.length - i) / 200);
  }
  return out;
}
/** Nitro, turbo and slippery peel: the same rush of air, looped. */
function rush(rate: number): Float32Array<ArrayBuffer> { const n = rate, out = new Float32Array(n), raw = new Float32Array(n); let seed = 4711, low = 0; for (let i = 0; i < n; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; low += (seed / 2147483648 - 1 - low) * .32; raw[i] = low; } const blend = floor(rate * .12); for (let i = 0; i < n; i++) { const k = i < blend ? i / blend : 1; out[i] = raw[i]! * Math.sqrt(k) + (i < blend ? raw[n - blend + i]! * Math.sqrt(1 - k) : 0); } const keep = out.subarray(0, n - blend), made = new Float32Array(keep.length); made.set(keep); return made; }
/** What plays on top of the engine. */
export const extraLoop = (kind: CarSound, rate: number): Float32Array<ArrayBuffer> => kind === 'icecream' ? jingle(rate) : kind === 'limo' ? party(rate) : rush(rate);
