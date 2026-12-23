import type { Game } from '../core/Game';
import { MENU_SPRITES, menuSpriteUrl } from '../core/MenuSprites';
import { escapeHtml } from '../core/wonder-ui-markup';
import { FOREMAN_JOB, missionFor, type GiverId, type TrailId } from './catalogue';
import { bookMarkup, rewardMarkup, talkMarkup, type BookPage, type Talk } from './mission-markup';
import type { Payout, Speaker } from './Missions';
import styles from './mission-ui.css?inline';

export interface MissionUICallbacks {
  onOpenChange(open: boolean): void;
  onChange(): void;
  /** Marnie also runs the post office. */
  onPost(): void;
  onCue(cue: 'click' | 'confirm' | 'back'): void;
}
type View = { mode: 'talk'; talk: Talk } | { mode: 'reward'; payout: Payout } | { mode: 'book' };

/** Talking to islanders, prizes and the job book. Nothing here runs on a timer: words stay up until the player closes them. */
export class MissionUI {
  readonly root = document.createElement('div');
  private readonly style = document.createElement('style');
  private readonly backdrop: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly caption: HTMLElement;
  private view?: View;
  private page: BookPage = 'jobs';
  private opened?: GiverId;
  private spoken = -1;
  private padFrame = 0;
  private pad = { ready: false, confirm: false, back: false, direction: 0, next: 0 };

  constructor(host: HTMLElement, private readonly game: Game, private readonly callbacks: MissionUICallbacks) {
    this.style.textContent = styles;
    document.head.appendChild(this.style);
    this.root.className = 'gg-missions';
    for (const [name, sprite] of [['panel', MENU_SPRITES.panel], ['purple', MENU_SPRITES.purpleNormal], ['gold', MENU_SPRITES.yellowNormal], ['close', MENU_SPRITES.close]] as const)
      this.root.style.setProperty('--ms-' + name, `url("${menuSpriteUrl(sprite)}")`);
    this.root.innerHTML = `<div class="ms-nanny" role="status" aria-live="polite" hidden></div>
      <div class="ms-backdrop" hidden><div class="ms-panel" role="dialog" aria-modal="true" aria-labelledby="ms-title" tabindex="-1"></div></div>`;
    this.caption = this.root.querySelector('.ms-nanny')!;
    this.backdrop = this.root.querySelector('.ms-backdrop')!;
    this.panel = this.root.querySelector('.ms-panel')!;
    this.root.addEventListener('click', this.onClick);
    window.addEventListener('keydown', this.onKeyDown, true);
    host.appendChild(this.root);
  }
  get isOpen(): boolean { return !!this.view; }

  talk(speaker: Speaker): void {
    const { missions } = this.game, { active } = missions, id = speaker.giver;
    if (id) missions.meet(id);
    const theirs = !!active && (id ? active.giver === id : active.resident === speaker.resident);
    if (theirs && missions.ready) {
      const payout = missions.claim();
      missions.payout = undefined;
      if (payout) { this.callbacks.onChange(); this.reward(payout); return; }
    }
    const mission = id && missionFor(id);
    let talk: Talk;
    if (theirs) talk = { speaker, kind: 'nag', job: active };
    else if (id === FOREMAN_JOB.giver) talk = { speaker, kind: 'chat', note: FOREMAN_JOB.title,
      words: missions.foremanDone ? 'Every little rhino is home, thanks to you. Go and make a mess with that Foam-zooka!' :
        'My little rhinos are stuck inside those crates! Look for the gold arrows and headbutt every crate open.' };
    else if (mission && missions.done.has(mission.giver)) talk = { speaker, kind: 'chat', note: mission.where, words: mission.thanks };
    else talk = { speaker, kind: 'offer', job: mission ? missions.job(mission) : missions.oddJob(speaker.resident ?? speaker.id), busy: active?.title };
    this.open({ mode: 'talk', talk });
  }
  reward(payout: Payout): void { this.open({ mode: 'reward', payout }); }
  book(): void { this.page = 'jobs'; this.opened = this.game.missions.active?.giver; this.open({ mode: 'book' }); }

  /** Sat-Nanny's words, on screen for as long as they take to read. */
  frame(visible: boolean): void {
    const line = this.game.nanny?.line, show = visible && !this.view && !!line && this.game.physics.time < line.until;
    if (this.caption.hidden === show) this.caption.hidden = !show;
    if (!show || line.id === this.spoken) return;
    this.spoken = line.id;
    this.caption.dataset.mood = line.mood;
    this.caption.innerHTML = `<b>Sat-Nanny</b>${escapeHtml(line.text)}`;
  }

  private open(view: View): void {
    const fresh = !this.view;
    this.view = view;
    this.render();
    this.backdrop.hidden = false;
    this.caption.hidden = true;
    if (fresh) {
      this.callbacks.onOpenChange(true);
      this.pad.ready = false;
      this.padFrame = requestAnimationFrame(this.pollPad);
    }
    (this.panel.querySelector<HTMLElement>('footer .ms-primary') ?? this.panel).focus();
  }
  close(): void {
    if (!this.view) return;
    this.view = undefined;
    cancelAnimationFrame(this.padFrame);
    this.backdrop.hidden = true;
    this.callbacks.onOpenChange(false);
  }
  private render(): void {
    const { view } = this;
    if (!view) return;
    const active = document.activeElement, focus = active instanceof HTMLElement && this.panel.contains(active) ? active.dataset.msFocus : undefined;
    const scroll = this.panel.querySelector('.ms-scroll')?.scrollTop ?? 0;
    this.panel.innerHTML = view.mode === 'talk' ? talkMarkup(view.talk, this.game.missions) : view.mode === 'reward' ? rewardMarkup(view.payout) :
      bookMarkup(this.game.missions, this.page, this.opened);
    const region = this.panel.querySelector('.ms-scroll');
    if (region) region.scrollTop = scroll;
    if (focus) this.panel.querySelector<HTMLElement>(`[data-ms-focus="${focus}"]`)?.focus();
  }
  private leave(): void {
    if (this.view?.mode === 'talk' && this.view.talk.kind === 'offer') this.game.missions.snooze(this.view.talk.speaker.id);
    this.callbacks.onCue('back');
    this.close();
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (event.target === this.backdrop) { this.leave(); return; }
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button');
    if (!button) return;
    const { missions } = this.game, action = button.dataset.ms, row = button.dataset.msOpen as GiverId | undefined;
    if (row) { this.opened = this.opened === row ? undefined : row; this.callbacks.onCue('click'); this.render(); return; }
    if (action === 'accept' && this.view?.mode === 'talk' && this.view.talk.kind === 'offer') {
      const { job } = this.view.talk;
      this.callbacks.onCue('confirm');
      this.close();
      missions.accept(job);
    } else if (action === 'giveup') { missions.abandon(); this.callbacks.onCue('back'); if (this.view?.mode === 'book') this.render(); else this.close(); }
    else if (action === 'post') { this.close(); this.callbacks.onPost(); }
    else if (action === 'track') { missions.tracked = missions.tracked === this.opened ? undefined : this.opened; this.callbacks.onCue('confirm'); if (missions.tracked && !missions.active) this.close(); else this.render(); }
    else if (action?.startsWith('page-')) { this.page = action.slice(5) as BookPage; this.callbacks.onCue('click'); this.render(); return; }
    else if (action?.startsWith('trail-')) { missions.setTrail(action === 'trail-off' ? undefined : action.slice(6) as TrailId); this.callbacks.onCue('click'); this.render(); }
    else { this.leave(); return; }
    this.callbacks.onChange();
  };
  private move(direction: number): void {
    const items = [...this.panel.querySelectorAll<HTMLElement>('button')];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = items[i < 0 ? 0 : (i + direction + items.length) % items.length]!;
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
  }
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.view || event.ctrlKey || event.metaKey || event.altKey) return;
    const { code } = event;
    event.stopImmediatePropagation();
    if (code === 'Escape' || (code === 'KeyY' && this.view.mode === 'book')) { event.preventDefault(); if (!event.repeat) this.leave(); }
    else if (code === 'Tab') { event.preventDefault(); this.move(event.shiftKey ? -1 : 1); }
    else if (code === 'ArrowDown' || code === 'ArrowRight') { event.preventDefault(); this.move(1); }
    else if (code === 'ArrowUp' || code === 'ArrowLeft') { event.preventDefault(); this.move(-1); }
    // The key that opened the conversation must not also answer it.
    else if (event.repeat) event.preventDefault();
  };
  private readonly pollPad = (now: number): void => {
    if (!this.view) return;
    const gamepad = navigator.getGamepads?.().find(p => p?.connected), { pad } = this;
    if (gamepad) {
      const down = (i: number): boolean => !!gamepad.buttons[i]?.pressed, axis = (i: number): number => gamepad.axes[i] ?? 0;
      const confirm = down(0), back = down(1) || down(9);
      const direction = down(13) || down(15) || axis(1) > .55 || axis(0) > .55 ? 1 : down(12) || down(14) || axis(1) < -.55 || axis(0) < -.55 ? -1 : 0;
      if (!pad.ready) pad.ready = !confirm && !back && !direction;
      else {
        if (direction && (direction !== pad.direction || now >= pad.next)) { this.move(direction); pad.next = now + (direction === pad.direction ? 150 : 360); }
        if (confirm && !pad.confirm && document.activeElement instanceof HTMLButtonElement && this.panel.contains(document.activeElement)) document.activeElement.click();
        else if (back && !pad.back) this.leave();
      }
      Object.assign(pad, { confirm, back, direction });
    }
    if (this.view) this.padFrame = requestAnimationFrame(this.pollPad);
  };
  dispose(): void {
    this.view = undefined;
    cancelAnimationFrame(this.padFrame);
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.root.remove(); this.style.remove();
  }
}
