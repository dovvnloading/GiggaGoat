import type { WinterlightMode, WinterlightQuestId, WinterlightSnapshot } from '../gameplay/winterlight';
import { HUD_SPRITES, hudSpriteImage } from './HudSprites';
import { MENU_SPRITES, menuSkin, menuSpriteUrl } from './MenuSprites';
import { chapterArt, winterSky } from './winterlight-art';
import styles from './winterlight-ui.css?inline';
import { SNOW_PALS, isExtraordinary, type SnowPal } from '../gameplay/snow-pals';
import { CRITTERS, type Critter } from '../gameplay/jamboree';
import { critterPortrait, jamboreeEmblem } from './jamboree-art';
import { JamboreePages, jamboreeHeadline, jamboreeStyles, type JamboreeUICallbacks } from './jamboree-ui';
import type { JamboreeView } from './WinterlightJamboree';
import { FLIGHTS, type MailSave } from './SleighMail';

function portrait(id: SnowPal): string {
  const root = new URL(import.meta.env?.DEV ? '../../' : '../', import.meta.url);
  return '<img alt="" draggable="false" src="' + new URL('assets/ui/sprites/snow-pals/' + id + '.png', root).href + '">';
}

export type WinterlightSnow = 'full' | 'gentle' | 'off';

/** The presentation reads a snapshot; it never owns progression or save data. */
export interface WinterlightViewState {
  event: WinterlightSnapshot;
  active: boolean;
  mode: WinterlightMode;
  target?: { label: string; district: string; distance: number; wonder?: boolean } | null;
  snow?: WinterlightSnow;
  /** The Snowgoat's Jamboree, when the game has one. */
  jamboree?: JamboreeView;
  sleigh?: MailSave;
  canVisit?: boolean;
}

export interface WinterlightUICallbacks extends JamboreeUICallbacks {
  onOpenChange(open: boolean): void;
  onSleigh?(): void;
  onTrack(quest: WinterlightQuestId): void;
  onModeChange(mode: WinterlightMode): void;
  onSnowChange?(snow: WinterlightSnow): void;
  onPickPal?(pal?: SnowPal): void;
}

const escape = (value: unknown): string => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

const QUEST_ORDER: readonly WinterlightQuestId[] = ['snowman', 'decorations', 'presents', 'finale'];
function distanceText(distance: number): string {
  if (!Number.isFinite(distance)) return '';
  return distance < 8 ? 'Nearby' : `${Math.round(Math.max(0, distance))} m away`;
}

const playNames = { snowman: 'Snowgoat', decorations: 'Twinkle lights', presents: 'Presents', finale: 'Big tree' };

function invitation(state: WinterlightViewState, id: WinterlightQuestId): string {
  const q = state.event.quests.find(entry => entry.id === id)!;
  if (q.complete) return q.objective;
  if (id === 'snowman') {
    const left = 4 * (state.event.snowmanStage + 1) - q.progress;
    if (left <= 0) return 'Bring your snowballs to the Hoofington workshop!';
    return `Find ${left}${left < 4 ? ' more' : ''} snowball${left === 1 ? '' : 's'} for ${['a big snowy belly', 'a cozy scarf', 'a goatish grin'][state.event.snowmanStage]}!`;
  }
  if (q.ready) return id === 'presents' ? 'Give a baa at the giving tree!' : 'Give a baa to switch on the lights!';
  if (id === 'decorations') return 'Bring the lost decorations home to make the town glow!';
  if (id === 'presents') return 'Find two matching presents for a giving tree!';
  return q.available ? 'Give your biggest baa at the tree in Downtown!' : 'Play the other three first to wake the tree!';
}

/**
 * A self-contained desktop journal. The owner pauses gameplay in onOpenChange
 * and hides this HUD whenever another menu, gig, party or build mode is active.
 */
export class WinterlightUI {
  readonly root: HTMLDivElement;
  private readonly style: HTMLStyleElement;
  private readonly tracker: HTMLButtonElement;
  private readonly backdrop: HTMLDivElement;
  private readonly dialog: HTMLDivElement;
  private readonly trackerTitle: HTMLElement;
  private readonly trackerObjective: HTMLElement;
  private readonly trackerDestination: HTMLElement;
  private settingsOpen = false;
  private state: WinterlightViewState | null = null;
  private selectedQuest: WinterlightQuestId = 'snowman';
  private pickingPal = false;
  private readonly jam = new JamboreePages();
  private revealTimer?: number;
  private coinTimer?: number;
  setSaveWarning(failed: boolean): void {
    this.root.querySelector<HTMLElement>('.wl-save-warning')!.hidden = !failed;
  }
  showCoins(amount: number): void {
    const label = this.root.querySelector<HTMLElement>('.wl-coins')!;
    label.innerHTML = hudSpriteImage(HUD_SPRITES.cudCoin, 'wl-coin') + '+' + amount + ' Cud Coins';
    label.hidden = false;
    window.clearTimeout(this.coinTimer);
    this.coinTimer = window.setTimeout(() => { label.hidden = true; }, 1850);
  }

  welcome(id: SnowPal): void {
    const banner = this.root.querySelector<HTMLElement>('.wl-welcome')!;
    const pal = SNOW_PALS[id], rare = isExtraordinary(id);
    banner.innerHTML = portrait(id) + '<span><strong>' + (rare ? 'Extraordinary!' : 'New Snow Pal!') +
      '</strong><b>' + pal.name + ' joined you!</b>' + pal.kind + ' · N for Snow Pals</span>';
    banner.dataset.rare = String(rare);
    banner.hidden = false;
    window.clearTimeout(this.revealTimer);
    this.revealTimer = window.setTimeout(() => { banner.hidden = true; }, rare ? 6500 : 5000);
  }
  welcomeCritter(id: Critter): void {
    const banner = this.root.querySelector<HTMLElement>('.wl-welcome')!, critter = CRITTERS[id];
    banner.innerHTML = critterPortrait(id) + '<span><strong>New Cane Critter!</strong><b>' + critter.name +
      ' popped out to play!</b>' + critter.kind + ' · N for the Jamboree</span>';
    banner.dataset.rare = 'false';
    banner.hidden = false;
    window.clearTimeout(this.revealTimer);
    this.revealTimer = window.setTimeout(() => { banner.hidden = true; }, 6000);
  }
  private hudVisible = false;
  private opened = false;
  private hintOpen = false;
  private renderKey = '';
  private previousFocus: HTMLElement | null = null;
  private padFrame = 0;
  private lastPadDirection = 0;
  private nextPadMove = 0;
  private lastPadConfirm = false;
  private lastPadBack = false;
  private padReady = false;

  constructor(host: HTMLElement, private readonly callbacks: WinterlightUICallbacks) {
    this.style = document.createElement('style');
    this.style.textContent = styles + jamboreeStyles;
    document.head.appendChild(this.style);
    this.root = document.createElement('div');
    this.root.className = 'gg-winterlight';
    this.root.style.setProperty('--wl-painted-panel', `url("${menuSpriteUrl(MENU_SPRITES.panel)}")`);
    this.root.style.setProperty('--wl-painted-card', `url("${menuSpriteUrl(MENU_SPRITES.stat)}")`);
    this.root.style.setProperty('--wl-button-purple', `url("${menuSpriteUrl(MENU_SPRITES.purpleNormal)}")`);
    this.root.style.setProperty('--wl-button-purple-hover', `url("${menuSpriteUrl(MENU_SPRITES.purpleHover)}")`);
    this.root.style.setProperty('--wl-button-gold', `url("${menuSpriteUrl(MENU_SPRITES.yellowNormal)}")`);
    this.root.style.setProperty('--wl-button-gold-hover', `url("${menuSpriteUrl(MENU_SPRITES.yellowHover)}")`);
    this.root.innerHTML = `<button type="button" class="wl-tracker" data-wl-action="open" hidden aria-label="Open Winterlight Festival journal. N.">
      <span data-wl-art></span><kbd>N</kbd><strong data-wl-title></strong>
      <span class="wl-tracker-objective" data-wl-objective></span>
      <span class="wl-tracker-destination" data-wl-destination></span>
    </button><div class="wl-welcome" role="status" hidden></div><div class="wl-coins" role="status" hidden></div>
    <div class="wl-backdrop" hidden><div class="wl-journal" role="dialog" aria-modal="true" aria-labelledby="wl-journal-title" tabindex="-1"></div></div>
    <div class="wl-save-warning" role="alert" hidden>Couldn’t save yet. Keep the game open while we try again.</div>`;
    this.tracker = this.root.querySelector<HTMLButtonElement>('.wl-tracker')!;
    this.backdrop = this.root.querySelector<HTMLDivElement>('.wl-backdrop')!;
    this.dialog = this.root.querySelector<HTMLDivElement>('.wl-journal')!;
    this.trackerTitle = this.root.querySelector('[data-wl-title]')!;
    this.trackerObjective = this.root.querySelector('[data-wl-objective]')!;
    this.trackerDestination = this.root.querySelector('[data-wl-destination]')!;
    this.root.addEventListener('click', this.onClick);
    window.addEventListener('keydown', this.onKeyDown, true);
    host.appendChild(this.root);
  }

  get isOpen(): boolean { return this.opened; }

  update(state: WinterlightViewState): void {
    this.state = state;
    const quest = state.event.quests.find(entry => entry.id === state.event.selectedQuest) ?? state.event.quests[0];
    if (quest) {
      const wonder = state.target?.wonder;
      // Once the tracked chapter is finished, the card points at the party instead.
      const party = !wonder && state.active && state.jamboree?.open && (quest.complete || state.event.complete)
        ? jamboreeHeadline(state.jamboree) : undefined;
      if (this.tracker.dataset.quest !== quest.id || this.tracker.dataset.wonder !== String(!!wonder) ||
        this.tracker.dataset.party !== String(!!party)) {
        this.tracker.dataset.wonder = String(!!wonder);
        this.tracker.dataset.party = String(!!party);
        this.tracker.dataset.quest = quest.id;
        this.tracker.querySelector('[data-wl-art]')!.innerHTML = party ? jamboreeEmblem() : chapterArt(wonder ? 'presents' : quest.id);
      }
      this.trackerTitle.textContent = wonder ? state.target!.label : party ? party.title
        : state.event.complete ? 'The island is glowing!' : quest.title;
      this.trackerObjective.textContent = wonder ? 'Follow the snowflake on your map!' : party ? party.objective : invitation(state, quest.id);
      this.trackerDestination.textContent = wonder ? distanceText(state.target!.distance) : party ? '' : state.target
        ? `${state.target.label} · ${state.target.district} · ${distanceText(state.target.distance)}` : '';
    }
    this.syncVisibility();
    if (this.opened) this.renderJournal();
  }

  setHudVisible(visible: boolean): void {
    this.hudVisible = visible;
    this.syncVisibility();
  }

  open(): void {
    if (this.opened || !this.state) return;
    this.opened = true;
    this.pickingPal = false;
    this.jam.reset(this.state.jamboree, this.state.event.complete);
    this.root.querySelector<HTMLElement>('.wl-welcome')!.hidden = true;
    this.root.querySelector<HTMLElement>('.wl-coins')!.hidden = true;
    this.selectedQuest = this.state.event.selectedQuest;
    this.hintOpen = false;
    this.settingsOpen = !this.state.active;
    this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.renderKey = '';
    this.renderJournal();
    this.syncVisibility();
    // Mark open before pausing so a pointer-lock release cannot open a second menu.
    this.callbacks.onOpenChange(true);
    this.dialog.querySelector<HTMLButtonElement>(`[data-wl-quest="${this.selectedQuest}"]`)?.focus();
    this.padReady = false;
    this.padFrame = requestAnimationFrame(this.pollPad);
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    cancelAnimationFrame(this.padFrame);
    this.padFrame = 0;
    this.syncVisibility();
    this.callbacks.onOpenChange(false);
    // The owner may deliberately focus the game canvas or the restored menu.
    // Do not replace that focus with the clickable tracker on returning to play.
    const ownerMovedFocus = document.activeElement !== document.body &&
      document.activeElement !== null && !this.dialog.contains(document.activeElement);
    if (!ownerMovedFocus && this.previousFocus?.isConnected && !this.previousFocus.closest('[hidden]')) {
      this.previousFocus.focus();
    }
    this.previousFocus = null;
  }

  toggle(): void { if (this.opened) this.close(); else this.open(); }

  private syncVisibility(): void {
    this.backdrop.hidden = !this.opened;
    this.tracker.hidden = !this.hudVisible || !this.state?.active || this.opened;
  }

  private renderJournal(): void {
    const state = this.state;
    if (!state) return;
    const key = JSON.stringify([state.event, state.mode, state.active, state.snow, this.selectedQuest, this.hintOpen, this.settingsOpen, this.pickingPal,
      state.jamboree, state.sleigh, state.canVisit, this.jam.key()]);
    if (key === this.renderKey) return;
    this.renderKey = key;
    const focused = document.activeElement instanceof HTMLElement && this.dialog.contains(document.activeElement)
      ? document.activeElement.dataset.wlFocus : undefined;
    const quest = state.event.quests.find(entry => entry.id === this.selectedQuest) ?? state.event.quests[0];
    if (!quest) return;
    const playable = state.active && quest.available && !quest.complete;
    const mail = state.sleigh, flight = mail && FLIGHTS[mail.route];
    const pals = state.event.parcels?.pals ?? [], equipped = state.event.parcels?.equipped;
    if (this.jam.showing && state.jamboree) {
      this.dialog.innerHTML = this.jam.render(state.jamboree, state.active);
      if (focused) this.dialog.querySelector<HTMLElement>(`[data-wl-focus="${focused}"]:not(:disabled)`)?.focus();
      return;
    }
    if (this.pickingPal && pals.length) {
      this.dialog.innerHTML = `<header class="wl-header">${winterSky('pals',true)}
        <div class="wl-heading"><h2 id="wl-journal-title">Snow <em>Pals</em></h2></div>
        <button class="wl-close" data-wl-action="close" data-wl-focus="close" aria-label="Close" ${menuSkin(MENU_SPRITES.close)}>×</button>
        </header><p class="wl-pick-title" aria-live="polite">${equipped ? SNOW_PALS[equipped].name + ' is following you!' : 'Pick a friend to come along!'}</p>
        <div class="wl-pals">${pals.map(id => `<button data-wl-pal="${id}" data-wl-focus="pal-${id}"
          data-rare="${isExtraordinary(id)}" aria-pressed="${id === equipped}" ${menuSkin(id === equipped ? MENU_SPRITES.yellowNormal : MENU_SPRITES.stat)}>
          ${portrait(id)}<b>${SNOW_PALS[id].name}</b><small>${SNOW_PALS[id].kind}</small></button>`).join('')}</div>
        <footer class="wl-footer"><button data-wl-action="pals" data-wl-focus="pals">Back</button>
        <button data-wl-action="rest" data-wl-focus="rest" ${equipped ? '' : 'disabled'}>Play solo</button>
        <button data-wl-action="close" data-wl-focus="done">Done!</button></footer>`;
      if (focused) this.dialog.querySelector<HTMLElement>(`[data-wl-focus="${focused}"]:not(:disabled)`)?.focus();
      return;
    }
    this.dialog.innerHTML = `<header class="wl-header">
      ${winterSky('journal', state.event.complete)}
      <div class="wl-heading"><h2 id="wl-journal-title">Winterlight <em>Festival</em></h2></div>
      ${hudSpriteImage(HUD_SPRITES.goatBilly, 'wl-host')}
      <button type="button" class="wl-close" data-wl-action="close" data-wl-focus="close" aria-label="Close Winterlight" ${menuSkin(MENU_SPRITES.close)}>×</button>
    </header>
    <div class="wl-quest-list" role="group" aria-label="Pick something to play">${QUEST_ORDER.map(id => {
      const entry = state.event.quests.find(q => q.id === id);
      if (!entry) return '';
      return `<button type="button" class="wl-quest" data-wl-quest="${id}" data-wl-focus="quest-${id}" aria-pressed="${id === quest.id}"
        data-complete="${entry.complete}" ${menuSkin(id === quest.id ? MENU_SPRITES.yellowNormal : MENU_SPRITES.stat)}>
        ${chapterArt(id)}${entry.complete ? '<b aria-label="Done">✓</b>' : ''}${playNames[id]}</button>`;
    }).join('')}</div>
    <section class="wl-story" aria-live="polite">
      <div class="wl-copy"><h3 id="wl-quest-title">${escape(quest.title)}</h3>
        <p>${!state.active ? 'Turn on the festival to play in the snow!' : escape(invitation(state, quest.id))}</p>
        <p class="wl-hint" id="wl-hint" ${this.hintOpen && playable ? '' : 'hidden'}>${escape(quest.clue)}</p>
      </div>
      <div class="wl-prize">${hudSpriteImage(HUD_SPRITES.cudCoin, 'wl-coin')}${quest.complete ? 'You won ' : ''}${quest.reward} Cud Coins</div>
      <button type="button" class="wl-primary" data-wl-action="track" data-wl-focus="track" ${playable ? '' : 'disabled'}>${quest.complete ? 'You did it!' : !state.active ? 'Festival off' : !quest.available ? 'Coming up' : 'Let’s play!'}</button>
    </section>
    ${mail && flight ? `<div class="wl-mail">${chapterArt('presents')}
      <div><strong>Wave 3 · ${flight.title}</strong><br>Route ${mail.route+1} of 3 · ${mail.stop}/${flight.stops.length} stops · ${mail.medals.includes(mail.route) ? 'Replay' : flight.prize+' Cud Coins'}</div>
      <button data-wl-action="sleigh" data-wl-focus="sleigh" ${state.canVisit ? '' : 'disabled'}>${state.canVisit ? 'Visit summit sleigh' : 'Christmas free roam'}</button>
    </div>` : ''}
    <footer class="wl-footer">
      <button data-wl-action="settings" data-wl-focus="settings" aria-expanded="${this.settingsOpen}">Snow settings</button>
      ${pals.length ? `<button class="wl-pal-link" data-wl-action="pals" data-wl-focus="pals">${portrait(equipped ?? pals[0]!)} Snow Pals</button>` : ''}
      ${state.jamboree ? `<button class="jam-link" data-wl-action="jamboree" data-wl-focus="jamboree">${jamboreeEmblem()} Jamboree</button>` : ''}
      ${playable ? `<button data-wl-action="hint" data-wl-focus="hint" aria-expanded="${this.hintOpen}" aria-controls="wl-hint">${this.hintOpen ? 'Hide hint' : 'Need a hint?'}</button>` : '<button data-wl-action="close" data-wl-focus="back">Close</button>'}
    </footer>
    <div class="wl-settings" ${this.settingsOpen ? '' : 'hidden'}>
      Festival ${(['auto', 'on', 'off'] as const).map(mode =>
        `<button type="button" data-wl-mode="${mode}" data-wl-focus="mode-${mode}" aria-pressed="${state.mode === mode}">${mode === 'auto' ? 'Dec 1 – Jan 6' : mode === 'on' ? 'Always on' : 'Off'}</button>`).join('')}
      ${this.callbacks.onSnowChange ? `<label>Snowfall <select data-wl-snow data-wl-focus="snow">${(['full', 'gentle', 'off'] as const).map(value => `<option value="${value}"${(state.snow ?? 'full') === value ? ' selected' : ''}>${value === 'full' ? 'Full' : value === 'gentle' ? 'Gentle' : 'Off'}</option>`).join('')}</select></label>` : ''}
    </div>`;
    const snow = this.dialog.querySelector<HTMLSelectElement>('[data-wl-snow]');
    if (snow) snow.addEventListener('change', () => this.callbacks.onSnowChange?.(snow.value as WinterlightSnow));
    if (focused) this.dialog.querySelector<HTMLElement>(`[data-wl-focus="${focused}"]`)?.focus();
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (event.target === this.backdrop) { this.close(); return; }
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button');
    if (!button || !this.root.contains(button) || button.disabled) return;
    const party = this.jam.click(button, this.state?.jamboree, this.callbacks);
    if (party) {
      if (party === 'close') { this.close(); return; }
      if (party === 'render') {
        const focus = button.dataset.wlFocus;
        this.renderJournal();
        this.dialog.querySelector<HTMLElement>(this.jam.showing && focus ? `[data-wl-focus="${focus}"]` : '[data-wl-action=jamboree]')?.focus();
      }
      return;
    }
    const pal = button.dataset.wlPal as SnowPal | undefined;
    if (pal && this.state?.event.parcels?.pals.includes(pal)) { this.callbacks.onPickPal?.(pal); return; }
    const quest = button.dataset.wlQuest as WinterlightQuestId | undefined;
    if (quest && QUEST_ORDER.includes(quest)) {
      this.selectedQuest = quest;
      this.hintOpen = false;
      this.renderJournal();
      this.dialog.querySelector<HTMLButtonElement>('[data-wl-action="track"]:not(:disabled)')?.focus();
      return;
    }
    const mode = button.dataset.wlMode as WinterlightMode | undefined;
    if (mode && ['auto', 'on', 'off'].includes(mode)) {
      this.callbacks.onModeChange(mode);
      return;
    }
    switch (button.dataset.wlAction) {
      case 'open': this.open(); break;
      case 'sleigh': this.callbacks.onSleigh?.(); break;
      case 'close': this.close(); break;
      case 'pals':
        this.pickingPal = !this.pickingPal;
        this.renderJournal();
        this.dialog.querySelector<HTMLButtonElement>(this.pickingPal ? (this.state?.event.parcels?.equipped ?
          '[data-wl-pal][aria-pressed=true]' : '[data-wl-pal]') : '[data-wl-action=pals]')?.focus();
        break;
      case 'rest':
        this.callbacks.onPickPal?.();
        this.dialog.querySelector<HTMLButtonElement>('[data-wl-action=pals]')?.focus();
        break;
      case 'jamboree':
        this.jam.showing = true;
        this.renderJournal();
        this.dialog.querySelector<HTMLButtonElement>('[data-jam-tab][aria-pressed=true]')?.focus();
        break;
      case 'settings': this.settingsOpen = !this.settingsOpen; this.renderJournal(); break;
      case 'hint': this.hintOpen = !this.hintOpen; this.renderJournal(); break;
      case 'track':
        this.callbacks.onTrack(this.selectedQuest);
        break;
    }
  };

  private focusables(): HTMLElement[] {
    return Array.from(this.dialog.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled)'))
      .filter(element => !element.closest('[hidden]'));
  }

  private steer(horizontal: number, vertical: number): void {
    if (this.pickingPal && vertical && document.activeElement?.matches('[data-wl-pal]')) {
      const cards = Array.from(this.dialog.querySelectorAll<HTMLButtonElement>('[data-wl-pal]'));
      const i = cards.indexOf(document.activeElement as HTMLButtonElement);
      const next = cards[i + vertical * 5];
      if (next) next.focus();
      else this.dialog.querySelector<HTMLButtonElement>(vertical > 0 ? '[data-wl-focus=done]' : '[data-wl-focus=close]')?.focus();
      return;
    }
    if (horizontal && !vertical && document.activeElement?.matches('[data-jam-game], [data-jam-action="guide"]')) {
      // Left and right flick through the party games, like the festival's own chapters.
      const cards = Array.from(this.dialog.querySelectorAll<HTMLButtonElement>('[data-jam-game]'));
      const current = cards.findIndex(card => card.getAttribute('aria-pressed') === 'true');
      cards[(current + horizontal + cards.length) % cards.length]?.click();
    } else if (horizontal && !vertical && document.activeElement?.matches('[data-wl-quest], [data-wl-action="track"]')) {
      const next = QUEST_ORDER[(QUEST_ORDER.indexOf(this.selectedQuest) + horizontal + QUEST_ORDER.length) % QUEST_ORDER.length];
      this.dialog.querySelector<HTMLButtonElement>(`[data-wl-quest="${next}"]`)?.click();
    } else this.moveFocus(vertical || horizontal);
  }

  private moveFocus(direction: number): void {
    const controls = this.focusables();
    if (!controls.length) return;
    const index = controls.indexOf(document.activeElement as HTMLElement);
    controls[(index + direction + controls.length) % controls.length]?.focus();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.opened || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape' || event.code === 'KeyN') {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!event.repeat) {
        if (event.code === 'Escape' && this.jam.showing) this.dialog.querySelector<HTMLButtonElement>('[data-jam-action=back]')?.click();
        else if (event.code === 'Escape' && this.pickingPal) this.dialog.querySelector<HTMLButtonElement>('[data-wl-action=pals]')?.click();
        else this.close();
      }
      return;
    }
    if (event.code === 'Tab') {
      event.preventDefault(); event.stopImmediatePropagation(); this.moveFocus(event.shiftKey ? -1 : 1); return;
    }
    if (event.target instanceof HTMLSelectElement) return;
    if (event.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(event.code)) {
      event.preventDefault(); event.stopImmediatePropagation(); return;
    }
    if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(event.code)) {
      event.preventDefault(); event.stopImmediatePropagation();
      this.steer(event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0,
        event.code === 'ArrowDown' ? 1 : event.code === 'ArrowUp' ? -1 : 0);
    }
  };

  private readonly pollPad = (now: number): void => {
    if (!this.opened) return;
    const pad = typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()).find(entry => entry?.connected) : null;
    if (pad) {
      const confirm = pad.buttons[0]?.pressed ?? false;
      const back = (pad.buttons[1]?.pressed ?? false) || (pad.buttons[9]?.pressed ?? false);
      const vertical = pad.axes[1] ?? 0;
      const horizontal = pad.axes[0] ?? 0;
      const verticalDirection = pad.buttons[13]?.pressed || vertical > .55 ? 1 : pad.buttons[12]?.pressed || vertical < -.55 ? -1 : 0;
      const horizontalDirection = pad.buttons[15]?.pressed || horizontal > .55 ? 1 : pad.buttons[14]?.pressed || horizontal < -.55 ? -1 : 0;
      const direction = verticalDirection || horizontalDirection;
      // A held A/Start that opened the journal must be released before acting.
      if (!this.padReady) this.padReady = !confirm && !back && !direction;
      else {
        if (back && !this.lastPadBack) {
          if (this.jam.showing) this.dialog.querySelector<HTMLButtonElement>('[data-jam-action=back]')?.click();
          else if (this.pickingPal) this.dialog.querySelector<HTMLButtonElement>('[data-wl-action=pals]')?.click();
          else { this.close(); return; }
        }
        if (direction && (direction !== this.lastPadDirection || now >= this.nextPadMove)) {
          const focused = document.activeElement;
          if (horizontalDirection && !verticalDirection && focused instanceof HTMLSelectElement && this.dialog.contains(focused)) {
            const index = (focused.selectedIndex + direction + focused.options.length) % focused.options.length;
            focused.selectedIndex = index;
            focused.dispatchEvent(new Event('change', { bubbles: true }));
          } else this.steer(horizontalDirection, verticalDirection);
          this.nextPadMove = now + (direction === this.lastPadDirection ? 150 : 350);
        }
        if (confirm && !this.lastPadConfirm && document.activeElement instanceof HTMLButtonElement && this.dialog.contains(document.activeElement)) {
          document.activeElement.click();
        }
      }
      this.lastPadConfirm = confirm;
      this.lastPadBack = back;
      this.lastPadDirection = direction;
    }
    if (this.opened) this.padFrame = requestAnimationFrame(this.pollPad);
  };

  dispose(): void {
    window.clearTimeout(this.coinTimer);
    window.clearTimeout(this.revealTimer);
    if (this.opened) this.close();
    cancelAnimationFrame(this.padFrame);
    this.root.removeEventListener('click', this.onClick);
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.root.remove();
    this.style.remove();
  }
}
