import type { Vec3 } from '../world/types';
import type { Game } from '../core/Game';
import { MISSIONS, TRAILS, missionFor, type DanceMove, type ObjectiveKind } from './catalogue';
import { thingName, type MissionCue, type Missions, type StepState } from './Missions';

/** Sat-Nanny: Aunt Gertrude's old talking sat-nav, now strapped to a goat.
 * She points at the map, says where to go, and explains a move when the player looks stuck. */
export interface NannyLine { id: number; text: string; mood: 'chat' | 'hint' | 'cheer' | 'oops'; at: number; until: number }

/** Quiet time before she offers a direction, then before she explains the move itself. */
const NUDGE = 20, EXPLAIN = 42, REPEAT = 34, IDLE = 70, IDLE_REPEAT = 200;

const KEYS = {
  bleat: ['E', 'X'], headbutt: ['the left mouse button', 'the right trigger'], lick: ['the right mouse button', 'the left bumper'],
  jump: ['Space', 'A'], flop: ['Q', 'B'], sprint: ['Shift', 'the right bumper'],
} as const;
type Key = keyof typeof KEYS;

export function compass(from: Vec3, to: Vec3, yaw: number): string {
  const turn = Math.atan2(to.x - from.x, from.z - to.z) - yaw;
  const a = Math.atan2(Math.sin(turn), Math.cos(turn));
  const side = a > 0 ? 'right' : 'left', off = Math.abs(a);
  return off < .4 ? 'straight ahead' : off < 1.1 ? 'ahead, on your ' + side : off < 2.2 ? 'on your ' + side : 'behind you';
}
export function metres(distance: number): string {
  const n = distance < 12 ? Math.max(1, Math.round(distance)) : Math.round(distance / 5) * 5;
  return n + (n === 1 ? ' metre' : ' metres');
}
const pick = <T>(options: readonly T[], seed: number): T => options[Math.abs(Math.floor(seed)) % options.length]!;
const capital = (text: string): string => text[0]!.toUpperCase() + text.slice(1);

export class Nanny {
  line?: NannyLine;
  /** Off keeps her quiet unless she is asked. */
  enabled = true;
  /** She only talks once somebody is really playing. Headless games stay silent. */
  awake = false;
  /** The player's controller, so she names the right button. */
  gamepad = false;
  readonly listeners = new Set<(line: NannyLine) => void>();
  private count = 0;
  private spokeAt = -Infinity;
  private idleSince = 0;
  private nudges = 0;
  private seenProgress = 0;
  private greeted = false;
  private stepSeen?: StepState;

  constructor(private readonly game: Game, private readonly missions: Missions) {
    missions.listeners.add(cue => this.react(cue));
  }

  say(text: string, mood: NannyLine['mood'] = 'chat'): void {
    const now = this.game.physics.time;
    // Long enough to read at an easy pace. Asking again repeats it.
    this.line = { id: ++this.count, text, mood, at: now, until: now + 3 + text.length * .075 };
    this.spokeAt = now;
    for (const listener of this.listeners) listener(this.line);
  }
  hush(): void { this.line = undefined; }
  private key(key: Key): string { return KEYS[key][this.gamepad ? 1 : 0]; }

  /** The clearest instruction for what to do right now. Used when the player asks, or looks stuck. */
  hint(feet: Vec3, yaw: number, full = true): string {
    const m = this.missions, target = m.target(feet);
    const route = target ? compass(feet, target, yaw) + ', ' + metres(Math.hypot(target.x - feet.x, target.z - feet.z)) : '';
    if (!m.active) {
      if (m.tracked && target) return `${missionFor(m.tracked)!.name} is ${route}.`;
      const next = this.nextGiver(feet);
      if (!next) return 'Every job is done. Go home and admire your gnomes.';
      const asleep = next.name === 'King Clawd' && !this.game.cove?.up ? ' He’s asleep. Headbutt the coconut tree.' : ' Look for the gold mark on the map.';
      return `${next.name} has a job for you, ${compass(feet, next.at, yaw)}, ${metres(next.d)}.${asleep}`;
    }
    if (m.ready) return target ? `You’ve done it! ${m.active.name} is ${route}. Go and get your prize.` : `You’ve done it! Find ${m.active.name} for your prize.`;
    const state = m.step;
    if (!state) return m.active.steps[0]!.task + '.';
    return (route && state.objective.kind !== 'home' ? `${this.subject(state)} ${route}. ` : route ? `Your house is ${route}. ` : '') + (full ? this.how(state) : '');
  }
  private subject(state: StepState): string {
    const objective = state.objective;
    if (objective.kind === 'race' || objective.kind === 'drive') {
      return objective.kind === 'drive' && !this.game.travel.active && !this.game.cart?.ridden ? 'The nearest ride is' : 'The next gate is';
    }
    if (objective.kind === 'deliver') {
      const next = this.missions.recipient(state);
      return state.things[0]?.state === 'idle' ? 'You dropped it' : (next && missionFor(next)?.name || 'Your customer') + ' is';
    }
    return 'model' in objective ? `The nearest ${thingName(objective.model)} is` : 'The mark is';
  }
  private how(state: StepState): string {
    const objective = state.objective;
    const table: Record<ObjectiveKind, () => string> = {
      home: () => 'Just walk up the drive.',
      gather: () => 'Walk over things to pick them up. A long lick works too.',
      smash: () => `Face it, then hold and let go of ${this.key('headbutt')} to headbutt.`,
      bleat: () => `Stand close and press ${this.key('bleat')} to bleat.`,
      lick: () => `Face it and hold ${this.key('lick')} to lick.`,
      chase: () => `Hold ${this.key('sprint')} to sprint and run right into them. They get tired before you do.`,
      deliver: () => 'Walk right up to them. If you fall over you’ll drop it.',
      race: () => `The clock starts at gate one. Hold ${this.key('sprint')} to sprint.`,
      drive: () => this.game.travel.active || this.game.cart?.ridden ? 'Steer through the gates in order.' : `Walk up to any ride and press ${this.key('bleat')} to get in.`,
      dance: () => {
        const move = this.missions.currentMove;
        return move ? this.move(move) : '';
      },
      pose: () => 'Stand on the painted mark and let go of everything.',
      flips: () => `Press ${this.key('jump')} to jump, then press it again in the air to flip.`,
      airtime: () => `Jump off something tall, or flip in the air with ${this.key('jump')}. The jetpack in your wardrobe helps.`,
    };
    return table[objective.kind]();
  }
  private move(move: DanceMove): string {
    if (move === 'flop') return `Flop! Press ${this.key('flop')}.`;
    if (move === 'jump') return `Jump! Press ${this.key('jump')}.`;
    if (move === 'bleat') return `Bleat! Press ${this.key('bleat')}.`;
    return move === 'headbutt' ? `Headbutt! Hold and let go of ${this.key('headbutt')}.` : `Lick! Hold ${this.key('lick')}.`;
  }

  private nextGiver(feet: Vec3): { name: string; at: Vec3; d: number } | undefined {
    const m = this.missions;
    // The house comes first: every car needs somewhere to park.
    const open = MISSIONS.filter(job => !m.done.has(job.giver) && m.where(job.giver));
    const list = (m.done.has('marnie') ? open : open.filter(job => job.giver === 'marnie')).map(job => {
      const at = m.where(job.giver)!;
      return { name: job.name, at, d: Math.hypot(at.x - feet.x, at.z - feet.z) };
    });
    return list.sort((a, b) => a.d - b.d)[0];
  }

  /** The player pressed the help button. */
  ask(feet: Vec3, yaw: number): void {
    this.nudges = Math.max(this.nudges, 1);
    this.say(this.hint(feet, yaw), 'hint');
  }

  private react(cue: MissionCue): void {
    const m = this.missions, seed = this.count * 7 + m.jobsDone;
    if (!this.enabled || !this.awake) return;
    switch (cue.type) {
      case 'accept': case 'step': {
        const state = m.step;
        if (state) this.say((cue.type === 'step' ? pick(['Next bit. ', 'Good. Now then. ', 'Lovely. Moving on. '], seed) : '') + capital(state.objective.task) + '. ' + this.how(state));
        break;
      }
      case 'item': {
        const left = cue.goal - cue.done, kind = m.step?.objective.kind;
        if (kind === 'dance' || kind === 'race' || kind === 'drive' || !kind || left < 1) break;
        if (left === 1 && cue.goal > 2) this.say(pick(['Last one, dear!', 'One more. Don’t celebrate yet.', 'Just one to go!'], seed), 'cheer');
        else if (cue.done === Math.ceil(cue.goal / 2) && cue.goal > 4) this.say(pick(['Halfway there!', 'Half done. I’m half impressed.'], seed), 'cheer');
        break;
      }
      case 'ready': this.say(pick(['That’s the lot! ', 'All done! ', 'You did it! '], seed) + `Back to ${m.active?.name ?? 'your friend'} for the prize.`, 'cheer'); break;
      case 'timeout': this.say(pick(['Out of time! Recalculating. Back to the start, dear.', 'Too slow! You get a little longer this time.', 'Time’s up. Perform a legal goat turn and try again.'], seed), 'oops'); break;
      case 'drop': this.say('You dropped it! Get up and go back for it.', 'oops'); break;
      case 'miss': {
        const move = m.currentMove;
        if (move && this.game.physics.time - this.spokeAt > 2.5) this.say(this.move(move), 'oops');
        break;
      }
      case 'giveup': this.say('Job cancelled. I shan’t tell anyone.'); break;
      case 'reward': {
        const reward = m.payout?.reward;
        if (reward?.kind === 'car') this.say('A new car! It’s parked at your house. Do wipe your hooves.', 'cheer');
        else if (reward?.kind === 'trail') this.say(`${TRAILS[reward.id].name}! You’re wearing it now. Very sparkly.`, 'cheer');
        else if (reward?.kind === 'pet') this.say('You have a crab now. He fetches things. He also bites, so keep him off the upholstery.', 'cheer');
        else if (reward?.kind === 'yard') this.say('That’s been delivered to your garden. Go home and have a play.', 'cheer');
        break;
      }
      default: break;
    }
  }

  tick(feet: Vec3, yaw: number, free: boolean): void {
    const now = this.game.physics.time, m = this.missions;
    if (this.line && now > this.line.until) this.line = undefined;
    if (!free) { this.idleSince = now; return; }
    if (!this.enabled || !this.awake) return;
    if (m.active) {
      if (m.progressAt !== this.seenProgress || m.step !== this.stepSeen) {
        this.seenProgress = m.progressAt;
        this.stepSeen = m.step;
        this.nudges = 0;
      }
      this.idleSince = now;
      const kind = m.step?.objective.kind, stuck = now - m.progressAt;
      // A dance and a held pose need eyes on the card, not another voice.
      if (kind === 'dance' || (m.step?.hold ?? 0) > 0 || this.line || now - this.spokeAt < REPEAT * Math.min(1, this.nudges)) return;
      if (stuck > (this.nudges ? EXPLAIN : NUDGE)) {
        this.say(this.hint(feet, yaw, this.nudges > 0), 'hint');
        this.nudges++;
      }
      return;
    }
    if (!this.greeted && !m.touched) {
      this.greeted = true;
      this.say('Hello, dear. I’m Sat-Nanny. Marnie the postie has a letter for you. Follow the arrow, and press '
        + (this.gamepad ? 'the right stick' : 'Tab') + ' whenever you’re lost.');
      m.tracked ??= 'marnie';
      return;
    }
    if (now - this.idleSince > (this.nudges > 1 ? IDLE_REPEAT : IDLE) && !this.line && m.done.size < MISSIONS.length) {
      this.idleSince = now;
      this.nudges++;
      this.say(this.hint(feet, yaw), 'hint');
    }
  }
}
