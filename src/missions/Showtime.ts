import { guideArt } from '../core/FieldGuide';
import { escapeHtml } from '../core/wonder-ui-markup';
import type { Game } from '../core/Game';
import { publicAssetUrl } from '../world/public-assets';
import type { DanceMove } from './catalogue';
import { MOVE_NAMES, type MissionCue, type StepState } from './Missions';
import { POEM } from './sets/poem';

/* What a job shows on screen while it is being played: the next dance move, the clock, how far ahead a runner is, and small cards that slide in. */

const KEYS: Record<DanceMove, readonly [string, string]> = { jump: ['Space', 'A'], bleat: ['E', 'X'], headbutt: ['Left mouse', 'RT'], lick: ['Right mouse', 'LB'], flop: ['Q', 'B'] };
const TRICKS = ['The Kickgoat!', 'Backside Billy!', 'Double Hoof Grab!', 'The Mutton Chop!', 'Nose Bleat!', 'Seven-Twenty Udder!'];
const HURRY = 10, RING = 2 * Math.PI * 44;
interface Card { title: string; text: string; art?: string; kind: 'poem' | 'postcard' | 'trick' }
const picture = (name: string): string => publicAssetUrl(`assets/ui/missions/${name}.webp`);

export class Showtime {
  readonly root = document.createElement('div');
  private readonly move: HTMLElement; private readonly clock: HTMLElement; private readonly split: HTMLElement; private readonly card: HTMLElement;
  private shown = ''; private seconds = -1; private splitUntil = 0; private cardUntil = 0; private flashUntil = 0;
  private readonly stop: () => void;

  constructor(private readonly game: Game) {
    this.root.className = 'ms-show'; this.root.hidden = true;
    this.root.innerHTML = `<div class="ms-move" hidden></div><div class="ms-clock" role="timer" hidden><svg viewBox="0 0 100 100" aria-hidden="true"><circle r="44" cx="50" cy="50"/><circle class="ms-left" r="44" cx="50" cy="50" stroke-dasharray="${RING.toFixed(1)}"/></svg><b></b></div><div class="ms-split" hidden></div><div class="ms-pop" role="status" hidden></div>`;
    [this.move, this.clock, this.split, this.card] = [...this.root.children] as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    const hear = (cue: MissionCue): void => this.cue(cue); game.missions.listeners.add(hear); this.stop = () => game.missions.listeners.delete(hear);
  }
  /** A dance is on, so the helper's own caption makes room. */
  get dancing(): boolean { return !this.root.hidden && !this.move.hidden; }

  private cue(cue: MissionCue): void {
    const now = this.game.physics.time, { missions } = this.game, { active, step } = missions;
    if (cue.type === 'beat' || cue.type === 'miss') { this.flashUntil = now + .45; this.move.dataset.last = cue.type; this.shown = ''; }
    if (cue.type === 'giveup' || cue.type === 'reward') this.cardUntil = this.splitUntil = 0;
    if (cue.type !== 'item' || !active) return;
    const kind = step?.objective.kind;
    if ((kind === 'race' || kind === 'drive') && step) this.timed(step, cue, now);
    if (active.giver === 'marlo') this.pop({ kind: 'poem', title: `Bottle ${cue.done} of ${cue.goal}`, text: POEM[(cue.done - 1) % POEM.length]! }, 5);
    else if (active.giver === 'boardwalk-skater') this.pop({ kind: 'trick', title: TRICKS[(cue.done - 1) % TRICKS.length]!, text: 'The Skater is losing it.' }, 2.2);
    else if (active.giver === 'beth' && cue.done === Math.ceil(cue.goal * .6)) this.pop({ kind: 'postcard', title: 'Wish you were driving slower.', text: 'This is the bend where I cried. Good crying. Beth x', art: guideArt(this.game.districtAt?.(cue.position)?.id ?? 'cover') }, 7);
  }
  /** Ahead of or behind an even pace. The first gate starts the clock. */
  private timed(step: StepState, cue: Extract<MissionCue, { type: 'item' }>, now: number): void {
    if (step.left === undefined || !step.limit || cue.done < 2) return;
    const gain = step.limit * (cue.done - 1) / Math.max(1, cue.goal - 1) - (step.limit - step.left);
    this.split.textContent = `${gain >= 0 ? '+' : '−'}${Math.abs(gain).toFixed(1)}`; this.split.dataset.pace = gain >= 0 ? 'ahead' : 'behind';
    this.split.setAttribute('aria-label', `${Math.abs(gain).toFixed(1)} seconds ${gain >= 0 ? 'ahead' : 'behind'}`); this.splitUntil = now + 2.4; this.replay(this.split);
  }
  private pop({ kind, title, text, art }: Card, seconds: number): void {
    this.card.dataset.kind = kind; this.card.innerHTML = `${art ? `<img src="${art}" alt="">` : ''}<p><strong>${escapeHtml(title)}</strong>${escapeHtml(text)}</p>`;
    this.cardUntil = this.game.physics.time + seconds; this.replay(this.card);
  }
  /** Shows it and starts its little entrance again. */
  private replay(element: HTMLElement): void { element.hidden = true; void element.offsetWidth; element.hidden = false; }

  frame(visible: boolean, gamepad: boolean): void {
    if (this.root.hidden === visible) this.root.hidden = !visible;
    if (!visible) return;
    const { missions, physics: { time: now } } = this.game, { step } = missions, playing = missions.active && !missions.ready ? step : undefined, next = playing && missions.currentMove;
    const show = (element: HTMLElement, on: boolean): void => { if (element.hidden === on) element.hidden = !on; };
    show(this.move, !!next);
    if (next && playing) {
      const key = next + playing.done + gamepad;
      if (key !== this.shown) {
        this.shown = key; const { moves } = playing.objective as { moves: readonly DanceMove[] }, after = moves.slice(playing.done + 1, playing.done + 4);
        this.move.innerHTML = `<img src="${picture('move-' + next)}" alt=""><div><strong>${MOVE_NAMES[next]}</strong><kbd>${KEYS[next][gamepad ? 1 : 0]}</kbd></div><ol aria-label="Next moves">${after.map(m => `<li><img src="${picture('move-' + m)}" alt="${MOVE_NAMES[m]}"></li>`).join('')}</ol><i></i>`;
      }
      const flash = now < this.flashUntil ? this.move.dataset.last ?? '' : ''; if (this.move.dataset.flash !== flash) this.move.dataset.flash = flash;
      this.move.style.setProperty('--left', String(playing.left === undefined ? 1 : Math.max(0, playing.left / (playing.limit || 1))));
    }
    const timed = playing && !next && playing.left !== undefined && playing.limit ? playing : undefined; show(this.clock, !!timed);
    if (timed) {
      const s = Math.ceil(timed.left!), ring = this.clock.querySelector<SVGElement>('.ms-left')!; ring.style.strokeDashoffset = (RING * (1 - Math.max(0, timed.left! / timed.limit!))).toFixed(1);
      if (s !== this.seconds) { this.seconds = s; this.clock.querySelector('b')!.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; this.clock.dataset.hurry = String(s <= HURRY); }
    }
    if (now > this.splitUntil) show(this.split, false);
    if (now > this.cardUntil) show(this.card, false);
  }
  dispose(): void { this.stop(); this.root.remove(); }
}
