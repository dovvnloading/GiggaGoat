import type { Game } from '../core/Game';
import { MENU_SPRITES, menuSpriteUrl } from '../core/MenuSprites';
import { FOREMAN_JOB, missionFor, type GiverId, type Reward, type TrailId, type YardId } from './catalogue';
import { bookMarkup, type BookPage } from './book-markup';
import { chat } from './chatter';
import { rewardMarkup, talkMarkup, type Talk } from './mission-markup';
import { Showtime } from './Showtime';
import { Typist } from './Typist';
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
  /** How many times each person has been chatted to since the game began, so they always have something new to say. */
  private readonly visits = new Map<GiverId, number>();
  private readonly typist = new Typist();
  private readonly showtime: Showtime;
  private padFrame = 0;
  private pad = { ready: false, confirm: false, back: false, direction: 0, next: 0 };

  constructor(host: HTMLElement, private readonly game: Game, private readonly callbacks: MissionUICallbacks) {
    this.style.textContent = styles;
    document.head.appendChild(this.style);
    this.root.className = 'gg-missions';
    for (const [name, sprite] of [['panel', MENU_SPRITES.panel], ['purple', MENU_SPRITES.purpleNormal], ['gold', MENU_SPRITES.yellowNormal], ['close', MENU_SPRITES.close]] as const)
      this.root.style.setProperty('--ms-' + name, `url("${menuSpriteUrl(sprite)}")`);
    this.root.innerHTML = `<div class="ms-way" role="status" aria-live="polite" hidden></div>
      <div class="ms-backdrop" hidden><div class="ms-panel" role="dialog" aria-modal="true" aria-labelledby="ms-title" tabindex="-1"></div></div>`;
    this.caption = this.root.querySelector('.ms-way')!;
    this.backdrop = this.root.querySelector('.ms-backdrop')!;
    this.panel = this.root.querySelector('.ms-panel')!;
    this.root.addEventListener('click', this.onClick);
    window.addEventListener('keydown', this.onKeyDown, true);
    this.showtime = new Showtime(game); this.root.prepend(this.showtime.root);
    host.appendChild(this.root);
  }
  get isOpen(): boolean { return !!this.view; }
  /** The share of the screen above the speech panel. */
  get clear(): number { return Math.max(.25, Math.min(1, (this.panel.getBoundingClientRect().top - 8) / Math.max(1, innerHeight))); }
  /** Who the player is talking to, for the camera. */
  get facing(): Speaker | undefined { return this.view?.mode === 'talk' ? this.view.talk.speaker : undefined; }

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
    if (theirs) { missions.strayed = false; talk = { speaker, kind: 'nag', job: active }; }
    else if (id === FOREMAN_JOB.giver) talk = missions.foremanDone ? this.chat(speaker, id, FOREMAN_JOB.title, FOREMAN_JOB.title, [FOREMAN_JOB.reward]) : { speaker, kind: 'chat', note: FOREMAN_JOB.title,
      words: 'My little rhinos are stuck inside those crates! Look for the gold arrows and headbutt every crate open.' };
    else if (mission && missions.done.has(mission.giver)) talk = this.chat(speaker, mission.giver, mission.where, mission.thanks, [mission.reward, mission.bonus].filter((r): r is Reward => !!r));
    else talk = { speaker, kind: 'offer', job: mission ? missions.job(mission) : missions.oddJob(speaker.resident ?? speaker.id), busy: active?.title };
    this.open({ mode: 'talk', talk });
  }
  private chat(speaker: Speaker, giver: GiverId, note: string, otherwise: string, prizes: readonly Reward[]): Talk {
    const visit = this.visits.get(giver) ?? 0; this.visits.set(giver, visit + 1);
    return { speaker, kind: 'chat', note, words: chat(giver, visit, otherwise), prizes };
  }
  reward(payout: Payout): void { this.open({ mode: 'reward', payout }); }
  book(): void { this.page = 'jobs'; this.opened = this.game.missions.active?.giver; this.open({ mode: 'book' }); }

  /** The job's own cards and clock, and the directions the player asked for. */
  frame(visible: boolean): void {
    this.showtime.frame(visible && !this.view, this.game.directions?.gamepad ?? false);
    const line = this.game.directions?.line, { dancing } = this.showtime;
    const show = visible && !this.view && !!line && this.game.physics.time < line.until;
    if (this.caption.dataset.high !== String(dancing)) this.caption.dataset.high = String(dancing);
    if (this.caption.hidden === show) this.caption.hidden = !show;
    if (!show || line.id === this.spoken) return;
    this.spoken = line.id;
    this.caption.textContent = line.text;
  }

  private open(view: View): void {
    const fresh = !this.view;
    this.view = view;
    this.render();
    this.backdrop.dataset.mode = view.mode;
    this.backdrop.hidden = false;
    this.typist.start(this.panel.querySelector('[data-type]'));
    this.caption.hidden = true;
    if (fresh) {
      this.callbacks.onOpenChange(true);
      this.pad.ready = false;
      this.padFrame = requestAnimationFrame(this.pollPad);
    }
    this.focus(this.panel.querySelector<HTMLElement>('.ms-tile[aria-pressed=true]') ?? this.panel.querySelector<HTMLElement>('footer .ms-primary') ?? this.panel);
  }
  close(): void {
    if (!this.view) return;
    this.view = undefined;
    this.typist.finish();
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
      bookMarkup(this.game.missions, this.page, this.game.rules.wallet.coins, this.opened);
    const region = this.panel.querySelector('.ms-scroll');
    if (region) region.scrollTop = scroll;
    if (focus) (this.panel.querySelector<HTMLElement>(`button[data-ms-focus="${focus}"]`) ?? this.panel.querySelector<HTMLElement>('.ms-tabs [aria-pressed=true], footer .ms-primary'))?.focus();
  }
  private leave(): void {
    if (this.view?.mode === 'talk' && this.view.talk.kind === 'offer') this.game.missions.snooze(this.view.talk.speaker.id);
    this.callbacks.onCue('back');
    this.close();
  }

  private readonly onClick = (event: MouseEvent): void => {
    // The first press shows all the words. Only the next one answers.
    if (this.typist.finish()) return;
    if (event.target === this.backdrop) { this.leave(); return; }
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button');
    if (!button) return;
    const { missions } = this.game, action = button.dataset.ms, row = button.dataset.msOpen as GiverId | undefined;
    if (row) { this.opened = row; this.callbacks.onCue('click'); this.render(); return; }
    if (action === 'accept' && this.view?.mode === 'talk' && this.view.talk.kind === 'offer') {
      const { job } = this.view.talk;
      this.callbacks.onCue('confirm');
      this.close();
      missions.accept(job);
    } else if (action === 'giveup') { missions.abandon(); this.callbacks.onCue('back'); if (this.view?.mode === 'book') this.render(); else this.close(); }
    else if (action === 'post') { this.close(); this.callbacks.onPost(); }
    else if (action === 'track') { const who = this.panel.querySelector<HTMLElement>('.ms-tile[aria-pressed=true]')?.dataset.msOpen as GiverId | undefined; missions.tracked = missions.tracked === who ? undefined : who; missions.suggested = false; if (missions.tracked) { this.game.keepsakes.tracked = undefined; this.game.keepsakes.revision++; } this.callbacks.onCue('confirm'); if (missions.tracked && !missions.active) this.close(); else this.render(); }
    else if (action?.startsWith('page-')) { this.page = action.slice(5) as BookPage; this.callbacks.onCue('click'); this.render(); return; }
    else if (action?.startsWith('buy-')) { const got = missions.buyYard(action.slice(4) as YardId); this.callbacks.onCue(got ? 'confirm' : 'back'); this.render(); }
    else if (action === 'pet-out' || action === 'pet-home') { missions.bringPet(action === 'pet-out'); this.callbacks.onCue('click'); this.render(); }
    else if (action?.startsWith('trail-')) { missions.setTrail(action === 'trail-off' ? undefined : action.slice(6) as TrailId); this.callbacks.onCue('click'); this.render(); }
    else { this.leave(); return; }
    this.callbacks.onChange();
  };
  private move(direction: number): void {
    const items = [...this.panel.querySelectorAll<HTMLElement>('button')];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    this.focus(items[i < 0 ? 0 : (i + direction + items.length) % items.length]!);
  }
  /** Arrows and the stick go to whichever button is really in that direction. */
  private steer(x: number, y: number): void {
    const now = document.activeElement; if (!(now instanceof HTMLElement) || !this.panel.contains(now) || now === this.panel) { this.move(1); return; }
    const a = now.getBoundingClientRect(), cx = a.left + a.width / 2, cy = a.top + a.height / 2; let best: HTMLElement | undefined, least = Infinity;
    for (const item of this.panel.querySelectorAll<HTMLElement>('button')) {
      if (item === now) continue; const b = item.getBoundingClientRect(), dx = b.left + b.width / 2 - cx, dy = b.top + b.height / 2 - cy, along = dx * x + dy * y;
      const edge = x ? (x > 0 ? b.left - a.right : a.left - b.right) : y > 0 ? b.top - a.bottom : a.top - b.bottom; if (along < 4 || edge < -6) continue;
      const score = along + 2.2 * Math.abs(x ? dy : dx); if (score < least) { least = score; best = item; }
    }
    if (best) this.focus(best);
  }
  private focus(item: HTMLElement): void { item.focus(); item.scrollIntoView({ block: 'nearest' }); }
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.view || event.ctrlKey || event.metaKey || event.altKey) return;
    const { code } = event;
    event.stopImmediatePropagation();
    if (code === 'Escape' || (code === 'KeyY' && this.view.mode === 'book')) { event.preventDefault(); if (!event.repeat) this.leave(); }
    else if (code === 'Tab') { event.preventDefault(); this.move(event.shiftKey ? -1 : 1); }
    else if (code.startsWith('Arrow')) { event.preventDefault(); this.steer(code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0, code === 'ArrowDown' ? 1 : code === 'ArrowUp' ? -1 : 0); }
    // The key that opened the conversation must not also answer it.
    else if (event.repeat) event.preventDefault();
  };
  private readonly pollPad = (now: number): void => {
    if (!this.view) return;
    const gamepad = navigator.getGamepads?.().find(p => p?.connected), { pad } = this;
    if (gamepad) {
      const down = (i: number): boolean => !!gamepad.buttons[i]?.pressed, axis = (i: number): number => gamepad.axes[i] ?? 0;
      const confirm = down(0), back = down(1) || down(9);
      // 1 right, 2 left, 3 down, 4 up.
      const direction = down(15) || axis(0) > .55 ? 1 : down(14) || axis(0) < -.55 ? 2 : down(13) || axis(1) > .55 ? 3 : down(12) || axis(1) < -.55 ? 4 : 0;
      if (!pad.ready) pad.ready = !confirm && !back && !direction;
      else {
        if (direction && (direction !== pad.direction || now >= pad.next)) { this.steer(direction === 1 ? 1 : direction === 2 ? -1 : 0, direction === 3 ? 1 : direction === 4 ? -1 : 0); pad.next = now + (direction === pad.direction ? 150 : 360); }
        if (confirm && !pad.confirm && document.activeElement instanceof HTMLButtonElement && this.panel.contains(document.activeElement)) document.activeElement.click();
        else if (back && !pad.back) this.leave();
      }
      Object.assign(pad, { confirm, back, direction });
    }
    if (this.view) this.padFrame = requestAnimationFrame(this.pollPad);
  };
  dispose(): void {
    this.view = undefined;
    this.typist.finish(); this.showtime.dispose();
    cancelAnimationFrame(this.padFrame);
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.root.remove(); this.style.remove();
  }
}
