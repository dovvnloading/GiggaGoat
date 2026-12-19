import type { Vec3 } from '../physics';
import { islandGuests } from '../world/island-guests';
import { CHAIN_TARGETS } from './FreeRoamPlaygrounds';
import type { Game } from './Game';
import type { HappeningMessage } from './IslandHappenings';

/** The rhino foreman's lines once the goat walks up after a perfect chain reaction. */
export const FOREMAN_LINES = [
  { until: 3.8, task: 'HA! Six crates, one headbutt. Smashing!', detail: 'THE RHINO FOREMAN IS IMPRESSED' },
  { until: 7.8, task: 'Found this on a cargo ship. Way too silly.', detail: 'HE HANDS YOU SOMETHING HUGE' },
  { until: 12.5, task: 'The Rhino-Burp Foam-zooka. Go nuts, kid!', detail: 'NEW TOY EQUIPPED · SPRAY SOME FOAM' },
] as const;
const REACH = 4.6;
const NOTICE = 48;

/** Crane Yard thank-you: finish the Chain Reaction 6/6 and the port foreman gives the goat the foam toy.
 * A save that already holds a perfect record collects it on the next visit. */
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
    if (g.goat.isRagdoll || this.distance(feet) > REACH * g.island.size / 600 ||
      Math.abs(this.position!.y - feet.y) > 3 * g.island.size / 600) return;
    this.spokeAt = now;
    g.toys.unlock('foam');
  }

  message(feet: Vec3): HappeningMessage | undefined {
    if (!this.position || !this.game.ambientLifeEnabled) return;
    const now = this.game.physics.time, scale = this.game.island.size / 600;
    if (this.speaking) {
      if (this.distance(feet) > 22 * scale) return;
      const line = FOREMAN_LINES.find(l => now - this.spokeAt < l.until)!;
      return { title: 'Port Foreman', task: line.task, detail: line.detail, source: 'foreman' };
    }
    // Let the trial's own result card land before the foreman calls the goat over.
    if (!this.pending || this.pendingSince === undefined || now - this.pendingSince < 2.5 ||
      this.game.playgrounds?.busy || this.distance(feet) > NOTICE * scale) return;
    return { title: 'Port Foreman', task: 'The rhino foreman is waving you over!',
      detail: 'HE SAW THAT CHAIN REACTION · GO SEE HIM', source: 'foreman', target: this.position };
  }
}
