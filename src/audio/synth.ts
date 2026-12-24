import { AudioRandom, clamp, goatPitch } from './logic';
import type { GoatVoice, SoundId } from './logic';

export interface SfxOptions {
  surface?: import('./logic').Surface;
  when?: number; intensity?: number; size?: number; pitch?: number;
  voice?: GoatVoice; combo?: number;
}
export interface SoundRender {
  /** Real running oscillators / buffer sources, for lifecycle and stealing. */
  sources: AudioScheduledSourceNode[];
  duration: number;
}
/**
 * Shared two-second noise table, never a decoded asset. A few oscillators and
 * filtered bursts per effect, with WebAudio sample-accurate envelopes.
 */
export class ProceduralSynth {
  readonly noiseBuffer: AudioBuffer;
  constructor(readonly context: AudioContext, readonly random: AudioRandom) {
    const length = Math.ceil(context.sampleRate * 2);
    this.noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      brown = (brown + (random.next() * 2 - 1) * .14) * .985;
      data[i] = clamp(brown * 2 + (random.next() * 2 - 1) * .26, -1, 1);
    }
  }

  /** One enveloped oscillator. Returned source is fully scheduled and self-cleaning. */
  tone(out: AudioNode, at: number, hz: number, duration: number, amp: number,
    wave: OscillatorType = 'sine', endHz = hz, attack = .006): OscillatorNode {
    const ctx = this.context;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const length = Math.max(.018, duration);
    const start = Math.max(ctx.currentTime, at);
    const a = Math.min(Math.max(.001, attack), length * .35);
    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(20, hz), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), start + length);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(Math.max(0, amp), start + a);
    env.gain.exponentialRampToValueAtTime(.0001, start + length);
    osc.connect(env); env.connect(out);
    osc.onended = () => { osc.disconnect(); env.disconnect(); };
    osc.start(start);
    osc.stop(start + length + .005);
    return osc;
  }

  /** Filtered (not white-noise-at-full-volume) contact/swoosh texture. */
  noise(out: AudioNode, at: number, duration: number, amp: number,
    cutoff: number, type: BiquadFilterType = 'bandpass', q = .65): AudioBufferSourceNode {
    const ctx = this.context;
    const start = Math.max(ctx.currentTime, at);
    const length = Math.min(1.6, Math.max(.018, duration));
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(Math.max(90, Math.min(cutoff, ctx.sampleRate * .43)), start);
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(.0001, start);
    env.gain.linearRampToValueAtTime(Math.max(.0002, amp), start + Math.min(.015, length / 4));
    env.gain.exponentialRampToValueAtTime(.0001, start + length);
    source.connect(filter); filter.connect(env); env.connect(out);
    source.onended = () => {
      source.disconnect(); filter.disconnect(); env.disconnect();
    };
    const available = Math.max(0, 2 - length - .01);
    source.start(start, this.random.range(0, available), length);
    return source;
  }

  play(id: SoundId, out: AudioNode, options: SfxOptions = {}): SoundRender {
    const at = Math.max(this.context.currentTime, options.when ?? this.context.currentTime);
    const rng = this.random;
    const pitch = clamp((options.pitch ?? 1) * goatPitch(options.size ?? 1), .42, 2.2);
    const intensity = clamp(options.intensity ?? .7);
    const power = .66 + intensity * .58;
    const sources: AudioScheduledSourceNode[] = [];
    let length = .12;
    const t = (offset: number, hz: number, duration: number, gain: number,
      wave: OscillatorType = 'sine', end = hz, attack = .004): void => {
      sources.push(this.tone(out, at + offset, hz * pitch, duration, gain * power,
        wave, end * pitch, attack));
      length = Math.max(length, offset + duration);
    };
    const n = (offset: number, duration: number, gain: number, cutoff: number,
      filter: BiquadFilterType = 'bandpass', q?: number): void => {
      sources.push(this.noise(out, at + offset, duration, gain * power, cutoff,
        filter, q));
      length = Math.max(length, offset + duration);
    };
    const arpeggio = (degrees: readonly number[], root: number, beat: number,
      wave: OscillatorType = 'triangle', gain = .22): void => {
      degrees.forEach((note, i) => {
        const f = root * Math.pow(2, note / 12);
        t(i * beat, f, beat * 1.65, gain * (1 - i * .05), wave, f * .985);
        t(i * beat, f * 2, beat * .9, gain * .19, 'sine');
      });
    };
    /** An English handbell: struck fundamental, its tuned twelfth, a slow beating
     * shimmer and a few short inharmonic partials over a soft clapper tick. */
    const handbell = (offset: number, hz: number, duration: number, gain: number): void => {
      n(offset, .022, gain * .22, 5600, 'highpass');
      t(offset, hz, duration, gain, 'sine', hz * .9993, .002);
      t(offset, hz * 1.0032, duration * .85, gain * .32, 'sine', hz * 1.0032, .002);
      t(offset, hz * 3.002, duration * .42, gain * .3, 'sine', hz * 3, .002);
      t(offset, hz * 2.37, duration * .16, gain * .09, 'sine');
      t(offset, hz * 4.18, duration * .11, gain * .06, 'sine');
      t(offset, hz * .5, duration * .7, gain * .05, 'sine');
    };
    /** Sleigh bells shaken in rhythm: each shake rings a few tiny crotal bells at once. */
    const jingle = (offset: number, duration: number, gain: number, rate = .118): void => {
      for (let shake = 0; offset + shake * rate < offset + duration; shake++) {
        const at = offset + shake * rate + rng.range(-.012, .012), accent = shake % 2 ? .7 : 1;
        n(at, .05, gain * .55 * accent, 7600, 'highpass');
        for (let b = 0; b < 3; b++) {
          const f = rng.range(2700, 5200);
          t(at + rng.range(0, .018), f, rng.range(.07, .13), gain * .26 * accent, 'sine', f * .995, .001);
        }
      }
    };
    const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;
    const degree = (index: number): number => PENTATONIC[Math.max(0, Math.min(PENTATONIC.length - 1, Math.round(index)))]!;
    switch (id) {
      case 'roman-whistle': {
        // A breath, an upward scoop and a falling answer on the magic whistle.
        const root=rng.range(1005,1055);
        n(0,.115,.062,3100,'highpass');
        t(.018,root*.77,.12,.092,'sine',root*1.08,.03);
        t(.103,root,.25,.126,'sine',root*1.34,.035);
        t(.106,root*2,.19,.012,'sine',root*2.68,.019);
        n(.11,.26,.033,root*1.35,'bandpass',6);
        t(.314,root*1.33,.19,.09,'sine',root*.94,.021);
        break;
      }
      case 'roman-hiccup':
        n(0,.074,.095,1600);
        t(.035,310,.098,.16,'triangle',628,.012);
        t(.04,655,.082,.057,'sine',1180);
        t(.121,395,.095,.075,'sine',212);
        break;
      case 'roman-leap':
      case 'roman-land':
      case 'roman-climb':
      case 'footstep-sneaker': {
        // Rubber heel followed by a softer toe patch. Ground changes the
        // scrape and resonance, never the recorded hoof bank.
        const ground=options.surface??'grass';
        const land=id==='roman-land', leap=id==='roman-leap', wall=id==='roman-climb';
        const weight=land?1.65:wall?.68:leap?.86:1;
        const scuff=wall?2360:({grass:2850,sand:3900,rock:1450,metal:2110,wood:1260,water:3200})[ground];
        const roll=leap?.012:rng.range(.027,.046);
        t(0,land?110:144,.103,.132*weight,'sine',55);
        n(0,.088,.23*weight,460,'lowpass');
        n(roll,leap||wall?.155:.097,.103*weight,scuff*rng.range(.91,1.07));
        if(ground==='water'){
          n(.016,.19,.22,1680);
          t(.046,450,.079,.05,'sine',870);
        }else if(ground==='metal'||ground==='wood'){
          const f=ground==='metal'?714:248;
          t(.012,f,.123,.033*weight,'sine',f*.98);
        }else if(ground==='grass'||ground==='sand')n(.02,.143,.054,4300,'highpass');
        if(leap||land)n(.045,.22,.085,820);
        if(land)t(.048,123,.149,.11,'sine',52);
        break;
      }
      case 'roman-brace':
        n(0,.32,.15,810); n(.107,.21,.066,2860);t(.01,125,.29,.065,'sine',173,.078);break;
      case 'roman-tumble':
        n(0,.21,.31,580,'lowpass');n(.046,.28,.12,1740);t(.037,115,.183,.152,'sine',46);break;
      case 'roman-cast':
        n(0,.163,.174,2750);t(.002,373,.071,.064,'triangle',843);break;
      case 'roman-catch':
        n(0,.074,.14,1170);t(0,944,.072,.081,'triangle',484);t(.019,1580,.078,.029);break;
      case 'roman-reel':
        for(let i=0;i<5;i++){n(i*.039,.035,.078,2460);t(i*.039,636,.032,.031,'sine',376);}
        break;
      case 'roman-release':
        n(0,.093,.16,3600);t(0,774,.147,.086,'sine',207);break;
      case 'roman-bite':
        n(0,.062,.16,2700);n(.052,.088,.14,1350);n(.123,.061,.067,3500);break;
      case 'bleat': {
        const character = options.voice ?? rng.pick(['hero', 'raspy', 'goofy', 'robot'] as const);
        const root = (character === 'goofy' ? 270 : character === 'raspy' ? 165 :
          character === 'robot' ? 190 : 215) * rng.range(.91, 1.1);
        const intervals = character === 'robot' ? [0, 0, 2, -2] :
          character === 'raspy' ? [0, -2, 2, -3] : [0, 2, 1, -4];
        const wave: OscillatorType = character === 'robot' ? 'square' :
          character === 'raspy' ? 'sawtooth' : 'triangle';
        intervals.forEach((semitones, i) => {
          const f = root * Math.pow(2, semitones / 12);
          t(i * .1, f, .14 + rng.range(0, .045), .15, wave, f * (i === 3 ? .75 : 1.09), .018);
        });
        t(.035, root / 2, .42, .09, 'sawtooth', root * .42);
        n(0, .11, .035, 1350, 'highpass');
        length = .52;
        break;
      }
      case 'headbutt-charge':
        t(0, 100, .5, .14, 'sawtooth', 290, .09);
        t(.07, 65, .42, .13, 'triangle', 195);
        n(.18, .33, .12, 1550);
        break;
      case 'headbutt-impact':
        t(0, 170, .34 + intensity * .18, .34, 'sine', 42);
        t(.012, 280, .12, .16, 'triangle', 77);
        n(0, .23, .4, 550, 'lowpass');
        n(.012, .09, .19, 2600, 'highpass');
        break;
      case 'tongue-shoot':
        t(0, 320, .17, .13, 'triangle', 810);
        n(0, .14, .16, 1800);
        break;
      case 'tongue-stick':
        t(0, 440, .21, .22, 'sine', 130);
        t(.045, 510, .11, .12, 'triangle', 220);
        n(0, .055, .16, 940, 'lowpass');
        break;
      case 'tongue-reel':
        t(0, 155, .12, .085, 'sawtooth', 240);
        t(.055, 265, .095, .065, 'triangle', 190);
        break;
      case 'tongue-snap':
        t(0, 490, .13, .25, 'triangle', 95);
        n(0, .16, .27, 2900, 'highpass');
        break;
      case 'footstep-resident':
        // A soft shoe contact; residents never reuse the goat's hard hoof recording.
        n(0, .075, .07, 1100, 'lowpass');
        t(.005, 155, .055, .025, 'sine', 95);
        break;
      case 'ambient-resident':
        // Nonverbal breath/clothing response, with no synthetic words or goat bleat.
        n(0, .20, .04, 720, 'bandpass');
        n(.14, .12, .025, 1150, 'bandpass');
        break;
      case 'market-rustle':
        n(0, .24, .13, 1200, 'bandpass');
        t(.015, 140, .11, .08, 'triangle', 70);
        n(.17, .17, .06, 650, 'lowpass');
        break;
      case 'ambient-fountain':
        n(0, 1.35, .055, 1300, 'lowpass');
        n(.22, .7, .025, 2300, 'bandpass');
        break;
      case 'footstep-grass':
        n(0, .095, .17, 520, 'lowpass');
        n(.014, .07, .075, 2200, 'highpass');
        break;
      case 'footstep-sand':
        n(0, .17, .14, 780, 'lowpass');
        n(.035, .1, .055, 1450);
        break;
      case 'footstep-wood':
        t(0, 195, .11, .18, 'triangle', 110);
        n(0, .065, .11, 1350);
        break;
      case 'footstep-rock':
        n(0, .074, .17, 2800, 'highpass');
        t(0, 280, .075, .1, 'triangle', 200);
        break;
      case 'footstep-metal':
        t(0, 610, .28, .11, 'sine', 580);
        t(.005, 920, .22, .09, 'sine', 870);
        n(0, .045, .12, 4800, 'highpass');
        break;
      case 'footstep-water':
        t(0, 325, .15, .12, 'sine', 180);
        n(0, .14, .16, 1300, 'lowpass');
        break;
      case 'jump':
        t(0, 190, .24, .24, 'triangle', 440);
        t(.028, 370, .12, .08, 'sine', 620);
        break;
      case 'flip-whoosh':
        n(0, .42, .26, 1200, 'bandpass', .36);
        t(.08, 290, .3, .11, 'sine', 560);
        break;
      case 'landing':
        t(0, 132, .26, .23, 'sine', 54);
        n(0, .19, .21, 780, 'lowpass');
        break;
      case 'ragdoll-flop':
        t(0, 150, .28, .31, 'triangle', 52);
        n(.008, .13, .29, 720, 'lowpass');
        t(.13, 185, .2, .12, 'sine', 62);
        break;
      case 'climb':
        n(0, .11, .15, 1350);
        n(.065, .115, .095, 460, 'lowpass');
        break;
      case 'splash':
        n(0, .65 + intensity * .3, .36, 750 + intensity * 1400, 'lowpass');
        n(.032, .38, .25, 2400, 'highpass');
        t(.035, 180, .25, .12, 'sine', 63);
        [0, 1, 2].forEach(i => {
          const f = rng.range(220, 690);
          t(.12 + i * .075, f, .15, .1, 'sine', f * .6);
        });
        break;
      case 'crate-break':
      case 'prop-break':
        t(0, id === 'crate-break' ? 190 : 130, .29, .23, 'triangle', 55);
        n(0, .33, .35, id === 'crate-break' ? 1750 : 900, 'bandpass', .5);
        [0, 1, 2].forEach(i => n(.045 + i * .06, .115, .12, rng.range(700, 3100)));
        break;
      case 'domino':
        t(0, rng.range(240, 340), .1, .2, 'triangle', 160);
        n(0, .08, .15, 1800);
        break;
      case 'soda-pop':
        t(0, 330, .09, .3, 'sine', 95);
        n(.03, .62, .2, 4600, 'highpass');
        [0, 1, 2, 3].forEach(i => {
          const f = rng.range(700, 1400);
          t(.11 + i * .09, f, .06, .07, 'sine', f * 1.3);
        });
        break;
      case 'trampoline':
        t(0, 130, .6, .3, 'sine', 580);
        t(.055, 180, .43, .17, 'triangle', 370);
        break;
      case 'launch-pad':
        t(0, 95, .85, .35, 'sawtooth', 650, .035);
        t(.08, 55, .7, .21, 'sine', 290);
        n(0, .67, .29, 2400);
        break;
      case 'build-place':
        t(0, 145, .22, .2, 'triangle', 85);
        n(0, .1, .17, 1400);
        break;
      case 'toy-gas':
        for (let i=0;i<7;i++) t(i*.045,106-i*6,.074,.22,'sawtooth',54-i*2);
        n(.05,.24,.11,320,'lowpass'); break;
      case 'toy-glob':
        t(0,410,.11,.25,'triangle',95); t(.065,142,.095,.16,'sine',230); break;
      case 'toy-brew':
        n(0,.26,.17,4900,'highpass');
        arpeggio([0,7,12,16],310,.068,'sine',.15); break;
      case 'toy-sock':
        t(0,140,.42,.18,'triangle',320); t(.10,147,.33,.12,'sine',323); break;
      case 'toy-pogo':
        t(0,165,.23,.23,'triangle',470); t(.09,460,.19,.15,'sine',240); break;
      case 'toy-duck':
        t(0,640,.105,.17,'sawtooth',340); t(.125,550,.13,.14,'triangle',280); break;
      case 'toy-foam':
        // A rising burp, a fizzy hiss, then three bubbly plops.
        t(0,92,.3,.24,'sawtooth',215); n(.04,.5,.15,3600,'highpass');
        for (let i=0;i<3;i++) t(.2+i*.09,300+i*95,.08,.13,'sine',620+i*110);
        break;
      case 'toy-chicken':
        // A rubber squawk: two pinched honks and a wheeze on the way out.
        t(0,520,.12,.2,'sawtooth',980); t(.12,1040,.2,.18,'sawtooth',430); n(.1,.22,.05,2600,'bandpass',3); break;
      case 'toy-boombox':
        t(0,150,.24,.34,'sine',46); n(0,.05,.12,2400,'lowpass'); t(.24,98,.2,.16,'square',98); n(.24,.06,.1,6200,'highpass'); break;
      case 'toy-balloons':
        for (let i=0;i<3;i++) t(i*.07,360+i*120,.1,.12,'sine',620+i*150);
        n(.05,.3,.05,3200,'bandpass',5); break;
      case 'toy-confetti':
        t(0,170,.18,.32,'triangle',52); n(0,.16,.24,1500,'lowpass'); n(.07,.5,.09,6400,'highpass');
        arpeggio([0,4,7,12],620,.05,'sine',.09); break;
      case 'rhino-kid':
        // A squeaky two-note toot from a very small rhino.
        t(0,520,.09,.2,'square',760); t(.1,690,.15,.18,'triangle',930); break;
      case 'rhino-cheer':
        // A big rhino's bellow: a low brassy swell, a snort, then three happy honks.
        t(0,82,.62,.3,'sawtooth',148); t(.02,123,.55,.16,'square',196); n(.5,.2,.16,700,'lowpass');
        for (let i=0;i<3;i++) t(.72+i*.17,165+i*28,.14,.24,'sawtooth',235+i*34);
        break;
      case 'graze':
        n(0, .09, .13, 1850); n(.07, .06, .08, 2300);
        break;
      case 'checkpoint':
        t(0, 660, .11, .15, 'sine'); t(.07, 880, .20, .1, 'sine');
        break;
      case 'winterlight-pickup':
        // A soft powder crunch followed by two glass-bell partials.
        n(0, .15, .10, 1900, 'lowpass');
        t(.025, 1046.5, .40, .11); t(.10, 1568, .55, .075);
        t(.025, 2868, .17, .025);
        break;
      case 'winterlight-build':
      case 'winterlight-finale':
      case 'winterlight-chimes': {
        // Original major-pentatonic celesta phrases. No audio downloads or
        // separate context: these obey the normal spatial/effects volume bus.
        const finale = id === 'winterlight-finale', ambient = id === 'winterlight-chimes';
        const notes = finale ? [0, 7, 12, 16, 19, 24, 19, 24] : ambient ? [12, 7, 16, 12] : [0, 4, 7, 12];
        const beat = ambient ? .34 : finale ? .20 : .14;
        notes.forEach((note, i) => {
          const hz = 523.25 * 2 ** (note / 12), gain = ambient ? .045 : finale ? .105 : .09;
          t(i * beat, hz, ambient ? 1.1 : .8, gain);
          t(i * beat, hz * 2.756, .28, gain * .22);
          t(i * beat, hz * 4.03, .13, gain * .07);
        });
        if (finale) { t(.8, 261.63, 1.8, .10, 'triangle'); t(1, 392, 1.6, .07); }
        break;
      }
      case 'build-snap':
        t(0, 540, .15, .17, 'triangle', 310);
        t(.065, 680, .13, .12, 'sine');
        break;
      case 'build-collapse':
        t(0, 145, .62, .36, 'sine', 43);
        n(0, .73, .34, 580, 'lowpass');
        n(.16, .4, .19, 1700);
        break;
      case 'combo': {
        const count = Math.min(12, Math.max(1, options.combo ?? 2));
        const root = 270 * Math.pow(2, Math.min(12, count - 1) / 24);
        arpeggio([0, 3 + (count > 5 ? 1 : 0), 7, 12], root, .088, 'triangle', .16);
        break;
      }
      case 'gigga-grow':
        t(0, 70, 1.22, .3, 'sawtooth', 450, .065);
        t(.04, 49, 1.28, .31, 'sine', 90);
        n(.08, 1.15, .23, 1120);
        arpeggio([0, 4, 7, 12, 16], 165, .19, 'triangle', .15);
        break;
      case 'gigga-shrink':
        t(0, 520, 1.05, .28, 'sawtooth', 82, .05);
        t(.11, 260, .95, .2, 'sine', 45);
        n(0, .85, .16, 970);
        break;
      case 'coin':
        t(0, 880, .17, .18, 'sine', 960);
        t(.08, 1320, .27, .19, 'sine', 1260);
        break;
      case 'gig-success':
        arpeggio([0, 4, 7, 12, 16, 19], 262, .125, 'triangle', .22);
        t(.74, 523, .55, .24, 'sine');
        break;
      case 'gig-fail':
        arpeggio([0, -2, -5, -9], 320, .18, 'triangle', .2);
        t(.61, 145, .4, .16, 'sine', 92);
        break;
      case 'rating-bronze':
        arpeggio([0, 4, 7], 294, .14, 'triangle', .16);
        break;
      case 'rating-silver':
        arpeggio([0, 4, 7, 12], 330, .12, 'triangle', .2);
        break;
      case 'rating-gold':
        arpeggio([0, 4, 7, 12, 16, 19], 392, .12, 'triangle', .19);
        break;
      case 'party-countdown':
        t(0, 630, .22, .21, 'triangle', 590);
        t(.045, 315, .2, .09, 'sine');
        break;
      case 'tide-warning':
        t(0, 184, 1.15, .27, 'sawtooth', 153, .09);
        t(.23, 185, 1, .25, 'triangle', 137);
        t(.6, 125, .8, .2, 'sine', 108);
        break;
      case 'elimination':
        t(0, 330, .45, .28, 'sawtooth', 85);
        arpeggio([0, -3, -7], 330, .19, 'triangle', .2);
        break;
      case 'victory':
        arpeggio([0, 4, 7, 12, 7, 12, 16, 19], 294, .145, 'triangle', .23);
        t(1.13, 588, .85, .24, 'sine');
        break;
      case 'ui-click':
        t(0, 670, .08, .13, 'sine', 510);
        break;
      case 'ui-back':
        t(0, 515, .12, .14, 'triangle', 285);
        break;
      case 'ui-confirm':
        t(0, 590, .1, .14, 'triangle', 690);
        t(.08, 885, .19, .16, 'sine');
        break;
      case 'ambient-bird': {
        const f = rng.range(1500, 2300);
        [0, 1, 2].forEach(i => t(i * .135, f + i * 160, .12, .075, 'sine', f * (1.24 + i * .08)));
        break;
      }
      case 'ambient-gull':
        t(0, 760, .36, .085, 'triangle', 420);
        t(.3, 550, .45, .075, 'triangle', 840);
        break;
      case 'ambient-stream':
        n(0, .75, .12, 1150, 'lowpass');
        break;
      case 'ambient-wind':
        n(0, 1.2, .15, 540, 'lowpass');
        break;
      case 'ambient-town':
        n(0, .6, .09, 880, 'bandpass');
        t(.23, 520, .15, .07, 'sine', 390);
        break;
      case 'ambient-dam':
        n(0, 1.3, .19, 230, 'lowpass');
        break;
      /* ───── Winterlight Wonders ───── */
      case 'wonder-handbell': {
        // combo carries semitones above C5, so one patch rings every tuned bell.
        handbell(0, 523.25 * 2 ** ((options.combo ?? 0) / 12), 2.3, .2);
        break;
      }
      case 'wonder-sparkle': {
        // A quick glockenspiel run, rising, with a wash of frost on top.
        const root = 1046.5 * 2 ** ((options.combo ?? 0) / 12);
        [0, 4, 7, 12, 16, 19].forEach((step, i) => {
          const f = root * 2 ** (step / 12);
          t(i * .048, f, .55, .07 * (1 - i * .07), 'sine', f, .001);
          t(i * .048, f * 2.76, .12, .016, 'sine');
        });
        n(0, .4, .018, 7800, 'highpass');
        break;
      }
      case 'wonder-fanfare': {
        // A peal of handbells tumbling down, a rising answer, then a warm chord
        // with sleigh bells: the sound of a wonder solved.
        jingle(0, 1.3, .16);
        [24, 21, 19, 16, 14, 12].forEach((step, i) => handbell(i * .085, 523.25 * 2 ** (step / 12), 1.1, .085));
        [0, 4, 7, 12].forEach((step, i) => handbell(.62 + i * .13, 523.25 * 2 ** (step / 12), 1.6, .1));
        for (const step of [0, 4, 7, 12]) {
          const f = 261.63 * 2 ** (step / 12);
          t(1.15, f, 1.7, .05, 'triangle', f, .08);
          t(1.15, f * 2, 1.3, .018, 'sine', f * 2, .1);
        }
        t(1.12, 65.4, 1.5, .16, 'sine', 62, .01);
        n(1.12, .5, .05, 260, 'lowpass');
        length = 2.9;
        break;
      }
      case 'crab-rumble':
        // Something enormous turns over on the sea bed, and the bubbles come up a moment later.
        t(0, 46, 1.5, .3, 'sine', 31); n(0, 1.5, .16, 130, 'lowpass');
        for (let i = 0; i < 9; i++) t(.25 + i * .13, 190 + (i * 97) % 240, .09, .05, 'sine', 420 + (i * 131) % 330);
        length = 1.8; break;
      case 'crab-rise':
        n(0, .5, .3, 900, 'lowpass'); n(.05, 1.6, .15, 2600, 'bandpass', .6); n(.5, 1.7, .06, 6400, 'highpass'); t(0, 70, .7, .34, 'sine', 34);
        length = 2.4; break;
      case 'crab-step':
        t(0, 92, .16, .26, 'sine', 41); n(0, .07, .1, 420, 'lowpass'); n(.02, .12, .035, 3200, 'bandpass', 1.4); break;
      case 'crab-snap':
        n(0, .025, .22, 3400, 'bandpass', 3); t(0, 1250, .035, .13, 'square', 420); n(.05, .03, .1, 2100, 'bandpass', 4); break;
      case 'crab-voice':
        // Gravel and a barrel: a few slow syllables from very far down.
        for (let i = 0; i < 5; i++) { const f = 74 + (i * 37) % 31; t(i * .15, f * 1.25, .13, .15, 'sawtooth', f, .012); t(i * .15, f * 2.5, .1, .05, 'square', f * 2); n(i * .15, .08, .05, 620 + i * 90, 'bandpass', 5); }
        break;
      case 'crab-giggle':
        for (let i = 0; i < 6; i++) t(i * .07, 880 + (i % 3) * 210, .055, .07, 'sine', 1320 + (i % 2) * 260); break;
      case 'wonder-gift': {
        // A ribbon pulled loose, paper folding open, and something lovely inside.
        for (let i = 0; i < 6; i++) n(i * .032, .06, .045, 900 + i * 650, 'bandpass', 2.2);
        n(.2, .28, .055, 3100, 'bandpass', .8);
        n(.3, .18, .035, 1700, 'bandpass', 1);
        [7, 12, 16, 19, 24, 28].forEach((step, i) => {
          const f = 392 * 2 ** (step / 12);
          t(.38 + i * .06, f, .8, .06 * (1 - i * .05), 'sine', f, .002);
          t(.38 + i * .06, f * 3, .2, .012, 'sine');
        });
        for (const step of [0, 4, 7, 11]) t(.5, 523.25 * 2 ** (step / 12), 1.2, .032, 'triangle', 523.25 * 2 ** (step / 12), .12);
        n(.45, .9, .016, 8200, 'highpass');
        length = 1.7;
        break;
      }
      case 'wonder-wrong':
        // A kind "not quite": two soft wooden notes falling a semitone.
        t(0, 392, .16, .1, 'triangle', 380); t(0, 784, .06, .02, 'sine');
        t(.15, 370, .3, .1, 'triangle', 340); t(.15, 740, .08, .018, 'sine');
        n(0, .04, .035, 900, 'lowpass');
        break;
      case 'wonder-giggle': {
        // Tiny gingerbread giggles: a few squeaky hee-hees and a crumb of crunch.
        const base = rng.range(1250, 1650), count = 3 + rng.integer(2);
        for (let i = 0; i < count; i++) {
          const at = i * rng.range(.075, .095), f = base * (1 + .07 * Math.sin(i * 1.9)) * (1 - i * .035);
          t(at, f, .062, .055, 'triangle', f * 1.22, .004);
          t(at, f * 2, .04, .012, 'sine', f * 2.3);
        }
        n(0, .035, .025, 3900, 'bandpass', 1.2);
        length = .45;
        break;
      }
      case 'wonder-catch': {
        // A cookie-tin pop, then a bell that climbs with every catch.
        t(0, 1150, .07, .11, 'sine', 260);
        n(0, .03, .07, 2700, 'bandpass', 1.3);
        handbell(.055, 523.25 * 2 ** (degree((options.combo ?? 1) - 1) / 12), 1.2, .12);
        break;
      }
      case 'wonder-whoosh':
        n(0, .75, .075, 650, 'bandpass', .5);
        n(.08, .55, .05, 1500, 'bandpass', .6);
        jingle(.12, .45, .08);
        break;
      case 'wonder-sleighbells':
        jingle(0, .35 + intensity * .75, .15);
        break;
      case 'respawn-zip':
        // A zing that whips upwards, a snap of air, then a bright ping where the goat lands.
        t(0, 340, .17, .15, 'sine', 2900, .006);
        t(.012, 680, .15, .05, 'triangle', 5400, .006);
        n(0, .19, .075, 5200, 'highpass');
        n(.15, .05, .1, 2400, 'bandpass', 1.2);
        t(.18, 1760, .26, .13, 'sine', 1744, .002);
        t(.18, 2637, .2, .06, 'sine', 2637, .002);
        t(.215, 3520, .16, .035, 'sine', 3520, .002);
        break;
      case 'wonder-poof':
        // A soft fwump of powder snow.
        n(0, .32, .13, 480, 'lowpass');
        t(0, 140, .2, .09, 'sine', 62);
        n(.015, .16, .035, 2600, 'bandpass', .7);
        break;
      case 'wonder-scrape':
        // A heavy parcel shoved across frosty concrete, settling with a thunk.
        n(0, .27, .1, 950, 'bandpass', 2.4);
        n(.02, .22, .045, 2300, 'bandpass', 1.6);
        n(.05, .18, .03, 420, 'lowpass');
        t(.25, 96, .16, .12, 'sine', 68);
        n(.25, .05, .05, 700, 'lowpass');
        length = .45;
        break;
      case 'chain-clink':
        // Three gold links meeting, each a pair of tones that do not quite agree.
        [[.07, 2380], [.115, 3010], [.19, 2640]].forEach(([at, hz], i) => { t(at!, hz!, .16, .07 / (i + 1), 'sine'); t(at!, hz! * 1.51, .09, .04 / (i + 1), 'triangle'); });
        length = .36;
        break;
      case 'coil-hum':
        // Mains hum from a home-made coil, with a loose wire fizzing on top.
        t(0, 100, 1.9, .07, 'sawtooth'); t(0, 200.7, 1.9, .05, 'triangle'); t(.02, 301, 1.8, .025, 'sine');
        for (const at of [.3, .52, 1.1, 1.46]) n(at, .05, .035, 4200, 'highpass');
        length = 2;
        break;
      case 'record-scratch':
        // The needle dragged back and forth under a thumb: three quick rips, up, down and up.
        for (const [at, long, low, high] of [[0, .09, 700, 2300], [.1, .11, 2600, 800], [.23, .07, 900, 3000]] as const) {
          n(at, long, .2, (low + high) / 2, 'bandpass', 3.2); t(at, low * .5, long, .12, 'sawtooth', high * .5);
        }
        length = .4;
        break;
      case 'crowd-cheer':
        // Many small voices starting at different moments, over a wash of clapping.
        n(0, .95, .1, 1500, 'bandpass', .8); n(.06, .8, .06, 3200, 'bandpass', 1.1);
        for (let i = 0; i < 9; i++) { const low = 290 + (i * 97) % 240, at = (i * 37 % 23) / 100; t(at, low, .5, .035, i % 2 ? 'triangle' : 'sawtooth', low * 1.45); }
        for (let i = 0; i < 14; i++) n(.05 + i * .06 + (i * 7 % 5) * .006, .022, .07, 1900 + (i * 311) % 900, 'bandpass', 1.6);
        length = 1.1;
        break;
      case 'wonder-knock':
        t(0, 190, .14, .15, 'triangle', 118);
        t(0, 95, .2, .11, 'sine', 66);
        n(0, .05, .07, 700, 'lowpass');
        break;
      case 'wonder-lantern-flip': {
        // A paper lantern turning, and a warm tone that climbs as the glade lights up.
        n(0, .14, .05, 1300, 'bandpass', .9);
        const f = 392 * 2 ** (degree(options.combo ?? 0) / 12);
        t(.03, f, .75, .07, 'sine', f, .02);
        t(.03, f * 2, .38, .022, 'sine', f * 2, .02);
        t(.03, f * 1.5, .5, .016, 'triangle', f * 1.5, .03);
        break;
      }
      case 'wonder-ice-turn': {
        // Ice grinding on its pivot, then a crystal ping.
        n(0, .2, .045, 680, 'bandpass', 3);
        n(0, .1, .05, 4300, 'highpass');
        const f = 1568 * 2 ** (degree(options.combo ?? 0) / 12);
        t(.06, f, .95, .055, 'sine', f, .001);
        t(.06, f * 2.71, .32, .018, 'sine');
        t(.06, f * 5.13, .14, .009, 'sine');
        break;
      }
      case 'wonder-snort':
        n(0, .09, .12, 520, 'bandpass', 1.4);
        n(.11, .15, .1, 450, 'bandpass', 1.2);
        t(.1, 118, .15, .05, 'triangle', 84);
        break;
      case 'wonder-rocket':
        // Ignition, then a rising whistle as the shell climbs.
        n(0, .3, .11, 1500, 'bandpass', .6);
        n(0, .08, .06, 5200, 'highpass');
        t(.05, 720, 1.25, .032, 'sine', 2550, .06);
        n(.1, 1.05, .03, 3100, 'bandpass', 1);
        length = 1.4;
        break;
      case 'wonder-boom':
        // A deep, round shell burst with a long rumbling tail.
        t(0, 84, 1.15, .4, 'sine', 31);
        t(0, 165, .3, .14, 'triangle', 58);
        n(0, .9, .3, 360, 'lowpass');
        n(.02, .24, .12, 1800, 'bandpass', .5);
        n(.16, 1.4, .08, 190, 'lowpass');
        length = 1.6;
        break;
      case 'wonder-crackle':
        // Glittering crackle: a scatter of tiny bright pops.
        for (let i = 0; i < 26; i++) n(rng.range(0, 1.35), .012, rng.range(.03, .085), rng.range(3400, 7200), 'highpass');
        length = 1.4;
        break;
      case 'wonder-cracker':
        // BANG! A paper snap, a rustle of confetti and a cheeky ta-da.
        n(0, .05, .38, 2300, 'highpass');
        n(0, .15, .22, 900, 'bandpass', .7);
        t(0, 320, .08, .16, 'triangle', 90);
        n(.09, .32, .05, 3000, 'bandpass', .7);
        t(.32, 784, .13, .08, 'triangle'); t(.32, 1568, .06, .015, 'sine');
        t(.46, 1046.5, .5, .09, 'triangle'); t(.46, 2093, .2, .02, 'sine');
        length = 1;
        break;
      case 'wonder-unwrap': {
        // Opening a treat: a shimmering scatter of glockenspiel notes.
        for (let i = 0; i < 10; i++) {
          const f = 1046.5 * 2 ** (degree(i % 6 + (i >= 6 ? 3 : 0)) / 12);
          t(i * .052, f, .4, .045 * (1 - i * .05), 'sine', f, .001);
        }
        n(0, .55, .025, 8000, 'highpass');
        break;
      }
      case 'wonder-sky-lantern':
        // A soft breath of flame and a warm chord rising with the lanterns.
        n(0, .8, .06, 600, 'bandpass', .5);
        t(.1, 392, 1.7, .05, 'sine', 392, .35);
        t(.1, 587.33, 1.7, .035, 'sine', 587.33, .4);
        t(.2, 783.99, 1.5, .025, 'sine', 783.99, .45);
        t(.35, 1174.66, 1.2, .012, 'sine', 1174.66, .5);
        length = 2;
        break;
      case 'wonder-shooting-star':
        t(0, 3400, 1.1, .034, 'sine', 1100, .02);
        t(.05, 2550, 1.0, .02, 'sine', 900, .03);
        n(0, .9, .03, 5200, 'highpass');
        for (let i = 0; i < 4; i++) { const f = 2093 * 2 ** (degree(8 - i * 2) / 12) / 2; t(.25 + i * .09, f, .3, .016, 'sine', f, .001); }
        length = 1.2;
        break;
      case 'wonder-music-box': {
        // An original little music-box phrase: steel tines with a bright overtone.
        const phrase = [[0, 12], [.3, 16], [.6, 19], [.9, 24], [1.35, 21], [1.65, 19], [1.95, 16], [2.25, 19], [2.7, 12]] as const;
        for (const [at, step] of phrase) {
          const f = 523.25 * 2 ** (step / 12);
          t(at, f, 1.25, .05, 'sine', f, .001);
          t(at, f * 3.93, .14, .011, 'sine');
          t(at, f * 2, .5, .01, 'sine');
        }
        n(0, .02, .015, 6000, 'highpass');
        length = 3.9;
        break;
      }
      case 'wonder-oracle':
        // The oracle wakes: a slow crystalline swell over a breath of icy air.
        [196, 293.66, 392, 587.33, 880].forEach((f, i) => t(i * .06, f, 2.5, .05 * (1 - i * .13), 'sine', f * 1.002, .5));
        n(0, 1.6, .03, 2400, 'bandpass', .4);
        t(.7, 1760, 1.2, .02, 'sine', 1760, .002); t(.84, 2637, 1, .012, 'sine', 2637, .002);
        length = 2.6;
        break;
      case 'wonder-ice-crack':
        // Ice that does not agree: a sharp crack and a creak.
        n(0, .04, .2, 3000, 'highpass');
        n(.05, .07, .12, 1800, 'bandpass', 1);
        n(.13, .03, .1, 4200, 'highpass');
        t(0, 900, .32, .045, 'sine', 240);
        break;
      case 'wonder-whistle':
        // A tin reindeer whistle: two breathy toots, the second higher.
        t(0, 1568, .22, .07, 'sine', 1560, .02); n(0, .2, .03, 1600, 'bandpass', 4);
        t(.27, 2093, .38, .075, 'sine', 2080, .02); n(.27, .36, .03, 2100, 'bandpass', 4);
        t(.27, 2093 * 1.01, .38, .01, 'sine', 2093 * .99, .03);
        break;
      case 'wonder-crunch':
        // Three bites of gingerbread.
        for (let i = 0; i < 3; i++) {
          n(i * .17, .07, .14, rng.range(1800, 2700), 'bandpass', 1);
          n(i * .17 + .01, .04, .06, 5200, 'highpass');
        }
        length = .55;
        break;
      default: {
        const impossible: never = id;
        throw new Error('Unknown procedural sound ' + String(impossible));
      }
    }
    return { sources, duration: length + .01 };
  }
}
