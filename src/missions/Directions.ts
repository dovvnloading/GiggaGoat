import type { Vec3 } from '../world/types';
import type { Game } from '../core/Game';
import { FOREMAN_JOB, MISSIONS, missionFor, type DanceMove, type ObjectiveKind } from './catalogue';
import { thingName, type Missions, type StepState } from './Missions';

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

/** Tells the player which way to go and how to do the current step, only when they ask. */
export class Directions {
  /** The words on screen, until the player has had time to read them. */
  line?: { id: number; text: string; until: number };
  /** The player's controller, so the right button is named. */
  gamepad = false;
  /** The player asked for help with this step, so the map shows everything still to find. */
  helping = false;
  private count = 0;
  private started = false;
  private stepSeen?: StepState;

  constructor(private readonly game: Game, private readonly missions: Missions) {}

  private key(key: Key): string { return KEYS[key][this.gamepad ? 1 : 0]; }

  /** The clearest instruction for what to do right now. */
  hint(feet: Vec3, yaw: number): string {
    const m = this.missions, target = m.target(feet);
    const route = target ? compass(feet, target, yaw) + ', ' + metres(Math.hypot(target.x - feet.x, target.z - feet.z)) : '';
    if (!m.active) {
      if (m.tracked && target) return `${(missionFor(m.tracked) ?? FOREMAN_JOB).name} is ${route}.`;
      const next = this.nextGiver(feet);
      if (!next) return 'Every job is done.';
      const asleep = next.name === 'King Clawd' && !this.game.cove?.up ? ' He’s asleep. Headbutt the coconut tree.' : ' Look for the gold mark on the map.';
      return `${next.name} has a job for you, ${compass(feet, next.at, yaw)}, ${metres(next.d)}.${asleep}`;
    }
    if (m.ready) return target ? `Job done. ${m.active.name} is ${route}, with your prize.` : `Job done. Find ${m.active.name} for your prize.`;
    const state = m.step;
    if (!state) return m.active.steps[0]!.task + '.';
    return (route && state.objective.kind !== 'home' ? `${this.subject(state)} ${route}. ` : route ? `Your house is ${route}. ` : '') + this.how(state);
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
    return 'model' in objective ? `The nearest ${thingName(objective.model)} is` : objective.kind === 'airtime' ? 'The stripy awning is' : 'The mark is';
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
      deliver: () => state.things[0]?.state === 'idle' ? 'Walk over it to pick it up again.' : 'Walk right up to them. If you fall over you’ll drop it.',
      race: () => `The clock starts at gate one. Hold ${this.key('sprint')} to sprint.`,
      drive: () => this.game.travel.active || this.game.cart?.ridden ? 'Steer through the gates in order.' : `Walk up to any ride and press ${this.key('bleat')} to get in.`,
      dance: () => {
        const move = this.missions.currentMove;
        return move ? this.move(move) : '';
      },
      pose: () => 'Stand on the painted mark and let go of everything.',
      flips: () => `Press ${this.key('jump')} to jump, then press it again in the air to flip.`,
      airtime: () => 'Jump on it and stay on. It throws you higher every bounce! The jetpack in your wardrobe works too.',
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
    const open = [...MISSIONS, FOREMAN_JOB].filter(job => !(job.giver === FOREMAN_JOB.giver ? m.foremanDone : m.done.has(job.giver)) && m.where(job.giver));
    const list = (m.done.has('marnie') ? open : open.filter(job => job.giver === 'marnie')).map(job => {
      const at = m.where(job.giver)!;
      return { name: job.name, at, d: Math.hypot(at.x - feet.x, at.z - feet.z) };
    });
    return list.sort((a, b) => a.d - b.d)[0];
  }

  /** The player pressed the help button. */
  ask(feet: Vec3, yaw: number): void {
    this.helping = true;
    const text = this.hint(feet, yaw), now = this.game.physics.time;
    this.line = { id: ++this.count, text, until: now + 3 + text.length * .075 };
  }

  tick(): void {
    const m = this.missions;
    if (this.line && this.game.physics.time > this.line.until) this.line = undefined;
    if (m.step !== this.stepSeen) { this.stepSeen = m.step; this.helping = false; }
    // A new player is pointed at the first job, once.
    if (!this.started) { this.started = true; if (!m.active && !m.touched && !m.tracked) { m.tracked = 'marnie'; m.suggested = true; } }
  }
}
