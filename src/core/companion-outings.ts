import { SeededRandom } from '../world/random';

/** Both people must be beyond their character draw distance before changing places. */
export const COMPANION_HOME_HIDDEN_DISTANCE = 90;
/** Traffic can be drawn to 164 m, with another 26 m reserved for the chase camera. */
export const COMPANION_CAR_HIDDEN_DISTANCE = 190;
export const COMPANION_CAR_DIMENSIONS = [1.70, 1.30, 3.45] as const;

export interface CompanionOutingState {
  readonly phase: 'hangout' | 'driving';
  readonly time: number;
  readonly outings: number;
  readonly nextDriveIn: number;
}

/** A little shared routine, measured only in enabled simulation time. Safety checks live in traffic. */
export class CompanionOutings {
  private readonly random: SeededRandom;
  private time = 0;
  private nextDriveAt: number;
  private outings = 0;
  private phase: CompanionOutingState['phase'] = 'hangout';

  constructor(seed: string | number) {
    this.random = new SeededRandom(String(seed) + ':beth-and-skyler');
    this.nextDriveAt = this.random.range(90, 135);
  }

  get state(): CompanionOutingState {
    return {
      phase: this.phase,
      time: this.time,
      outings: this.outings,
      nextDriveIn: this.phase === 'hangout' ? Math.max(0, this.nextDriveAt - this.time) : 0,
    };
  }

  tick(dt: number): void { this.time += dt; }

  get due(): boolean { return this.phase === 'hangout' && this.time >= this.nextDriveAt; }

  depart(): void {
    this.phase = 'driving';
    this.outings++;
  }

  arrive(): void {
    this.phase = 'hangout';
    this.nextDriveAt = this.time + this.random.range(300, 420);
  }
}
