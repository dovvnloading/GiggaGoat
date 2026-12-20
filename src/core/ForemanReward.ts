import type { Vec3 } from '../physics';
import { islandGuests } from '../world/island-guests';
import { CHAIN_TARGETS } from './FreeRoamPlaygrounds';
import type { Game } from './Game';
import type { HappeningMessage } from './IslandHappenings';

/** The big rhino's lines once the goat walks up after freeing every little rhino. */
export const FOREMAN_LINES = [
  { until: 3.8, task: 'HOO-HOO! You busted my little ones out!', detail: 'THE BIG RHINO TRUMPETS WITH JOY' },
  { until: 7.8, task: 'Stuck in those crates since lunch. Thank you!', detail: 'HE HANDS YOU SOMETHING HUGE' },
  { until: 12.5, task: 'The Rhino-Burp Foam-zooka. Go nuts, kid!', detail: 'NEW TOY EQUIPPED · SPRAY SOME FOAM' },
] as const;
const REACH = 5.5;
const NOTICE = 48;

/** Crane Yard thank-you: free all the little rhinos in the Rhino Rescue and the big rhino foreman
 * gives the goat the foam toy. A save that already holds the full record collects it on the next visit. */
export class ForemanReward {
  /** The foreman's standing mark, or undefined on an island with no Crane Yard guest. */
  readonly position?: Vec3;
  readonly height: number = 0;
  private spokeAt = -Infinity;
  private pendingSince?: number;

  constructor(private readonly game: Game) {
    const foreman = islandGuests(game.island).find(guest => guest.id === 'port-foreman');
    if (foreman && foreman.location !== 'The Copper Claw') {
      this.position = { ...foreman.position };
      this.height = foreman.height;
    }
  }

  /** True while the toy is earned but not yet collected. */
  get pending(): boolean {
    const g = this.game;
    return !!this.position && g.ambientLifeEnabled && !g.toys.owns('foam') &&
      g.playgrounds?.best.chain === CHAIN_TARGETS;
  }
  get speaking(): boolean { return this.game.physics.time - this.spokeAt < FOREMAN_LINES[FOREMAN_LINES.length - 1]!.until; }

  private distance(feet: Vec3): number {
    const p = this.position!;
    return Math.hypot(p.x - feet.x, p.z - feet.z);
  }

  tick(feet: Vec3): void {
    const g = this.game, now = g.physics.time;
    if (!this.pending) { this.pendingSince = undefined; return; }
    this.pendingSince ??= now;
    if (this.distance(feet) > REACH * g.island.size / 600 ||
      Math.abs(this.position!.y - feet.y) > 3 * g.island.size / 600) return;
    this.spokeAt = now;
    g.toys.unlock('foam');
    g.rescue?.emit({ type: 'reward', position: this.position! });
  }

  message(feet: Vec3): HappeningMessage | undefined {
    if (!this.position || !this.game.ambientLifeEnabled) return;
    const now = this.game.physics.time, scale = this.game.island.size / 600;
    if (this.speaking) {
      if (this.distance(feet) > 22 * scale) return;
      const line = FOREMAN_LINES.find(l => now - this.spokeAt < l.until)!;
      return { title: 'Port Foreman', task: line.task, detail: line.detail, source: 'foreman' };
    }
    // Let the rescue's own "all free" card land before the big rhino calls the goat over.
    if (!this.pending || this.pendingSince === undefined || now - this.pendingSince < 2.5 ||
      this.distance(feet) > NOTICE * scale) return;
    return { title: 'Port Foreman', task: 'The big rhino is waving you over!',
      detail: 'YOU FREED HIS LITTLE RHINOS · GO SEE HIM', source: 'foreman', target: this.position };
  }
}
