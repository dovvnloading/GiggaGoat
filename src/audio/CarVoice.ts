import { engineLoop, extraLoop, type CarSound } from './car-loops';

export interface CarMotion { kind: CarSound; speed: number; lift: number; /** 0–1 while the car's trick is running. */ boost: number }
/** Pitch of the loop standing still and at 20 m/s, how muffled it is at both, and its loudness. */
const TUNE: Record<CarSound, { rate: readonly [number, number]; open: readonly [number, number]; loud: readonly [number, number]; extra: number }> = {
  hotrod: { rate: [.85, 2.5], open: [420, 2100], loud: [.1, .15], extra: .16 },
  banana: { rate: [.7, 2.5], open: [900, 2800], loud: [.06, .1], extra: .07 },
  icecream: { rate: [.8, 2.1], open: [700, 1500], loud: [.07, .1], extra: .085 },
  monster: { rate: [.8, 2.2], open: [380, 1500], loud: [.13, .18], extra: .12 },
  saucer: { rate: [.8, 1.7], open: [1400, 3600], loud: [.045, .07], extra: .04 },
  limo: { rate: [.8, 1.8], open: [320, 600], loud: [.06, .09], extra: .09 },
};
/** Engines have nothing up high, so half the usual rate sounds the same and is ready twice as fast. */
const LOOP_RATE = 22050;
interface Playing { kind: CarSound; engine: AudioBufferSourceNode; extra: AudioBufferSourceNode; filter: BiquadFilterNode; colour: BiquadFilterNode; gain: GainNode; side: GainNode }

/** The car the player is sitting in: an engine note that follows the speed, and the thing that makes that car itself. */
export class CarVoice {
  private now?: Playing; private readonly loops = new Map<string, AudioBuffer>();
  constructor(private readonly context: BaseAudioContext, private readonly out: AudioNode) {}
  private loop(name: string, make: () => Float32Array<ArrayBuffer>): AudioBuffer { let b = this.loops.get(name); if (!b) { const data = make(); b = this.context.createBuffer(1, data.length, LOOP_RATE); b.copyToChannel(data, 0); this.loops.set(name, b); } return b; }
  private start(kind: CarSound): Playing {
    const c = this.context, rate = LOOP_RATE, source = (b: AudioBuffer): AudioBufferSourceNode => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s; };
    const engine = source(this.loop(kind, () => engineLoop(kind, rate))), extra = source(this.loop(kind + ' extra', () => extraLoop(kind, rate))), filter = c.createBiquadFilter(), colour = c.createBiquadFilter(), gain = c.createGain(), side = c.createGain();
    filter.type = colour.type = 'lowpass'; colour.frequency.value = kind === 'limo' ? 700 : kind === 'icecream' ? 5200 : 2600; gain.gain.value = side.gain.value = 0;
    engine.connect(filter); filter.connect(gain); gain.connect(this.out); extra.connect(colour); colour.connect(side); side.connect(this.out); engine.start(); extra.start(); return { kind, engine, extra, filter, colour, gain, side };
  }
  update(car: CarMotion): void {
    if (this.now?.kind !== car.kind) { this.stop(); this.now = this.start(car.kind); }
    const v = this.now!, t = this.context.currentTime, tune = TUNE[car.kind], go = Math.min(1.35, Math.abs(car.speed) / 20), mix = (r: readonly [number, number]): number => r[0] + (r[1] - r[0]) * go, set = (p: AudioParam, to: number, ease: number): void => { p.setTargetAtTime(to, t, ease); };
    const revs = car.kind === 'saucer' ? .035 * car.lift : car.kind === 'monster' && car.lift > .5 ? .5 : 0; set(v.engine.playbackRate, Math.max(.4, mix(tune.rate) * (1 + .16 * car.boost) + revs), .09); set(v.filter.frequency, mix(tune.open) * (1 + car.boost), .12); set(v.gain.gain, mix(tune.loud), .1);
    // The van sings and the limo thumps the whole time. On the others the extra is the rush of the trick.
    set(v.side.gain, tune.extra * (car.kind === 'icecream' ? 1 : car.kind === 'limo' ? .55 + .45 * car.boost : car.boost), car.boost ? .04 : .2); if (car.kind === 'limo') set(v.colour.frequency, 260 + 2400 * car.boost, .1); if (car.kind === 'saucer') set(v.extra.playbackRate, 1.6 + .1 * car.lift, .1);
  }
  stop(): void {
    const v = this.now; if (!v) return; this.now = undefined; const t = this.context.currentTime; v.gain.gain.setTargetAtTime(0, t, .03); v.side.gain.setTargetAtTime(0, t, .05);
    v.extra.onended = () => { for (const n of [v.engine, v.extra, v.filter, v.colour, v.gain, v.side]) n.disconnect(); }; v.engine.stop(t + .3); v.extra.stop(t + .3);
  }
}
