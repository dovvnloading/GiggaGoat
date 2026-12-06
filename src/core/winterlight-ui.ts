import type { WinterlightMode, WinterlightQuestId, WinterlightSnapshot } from '../gameplay/winterlight';
import { HUD_SPRITES, hudSpriteImage } from './HudSprites';
import { MENU_SPRITES, menuSkin, menuSpriteUrl } from './MenuSprites';
import styles from './winterlight-ui.css?inline';

export type WinterlightSnow = 'full' | 'gentle' | 'off';

/** The presentation reads a snapshot; it never owns progression or save data. */
export interface WinterlightViewState {
  event: WinterlightSnapshot;
  active: boolean;
  mode: WinterlightMode;
  target?: { label: string; district: string; distance: number } | null;
  snow?: WinterlightSnow;
}

export interface WinterlightUICallbacks {
  onOpenChange(open: boolean): void;
  onTrack(quest: WinterlightQuestId): void;
  onModeChange(mode: WinterlightMode): void;
  onSnowChange?(snow: WinterlightSnow): void;
}

const escape = (value: unknown): string => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

const QUEST_ORDER: readonly WinterlightQuestId[] = ['snowman', 'decorations', 'presents', 'finale'];
const QUEST_CAPTIONS: Record<WinterlightQuestId, string> = {
  snowman: 'A very big, very snowy friend',
  decorations: 'A little sparkle goes a long way',
  presents: 'Special delivery. Hooves preferred.',
  finale: 'One island. A thousand little lights.',
};

const SNOW_ICONS = '<path d="M32 5v54M9 18l46 28M9 46l46-28M25 11l7 7 7-7M25 53l7-7 7 7M9 26l10-3 1-10M44 51l1-10 10-3M9 38l10 3 1 10M44 13l1 10 10 3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';

/** Small bespoke silhouettes complement the shipped painted frames and goat art. */
function questIcon(quest: WinterlightQuestId | 'snowflake', className = ''): string {
  const paths = quest === 'snowflake' ? SNOW_ICONS : quest === 'snowman' ?
    '<ellipse cx="32" cy="57" rx="24" ry="4" fill="#77bfc8" opacity=".24"/><path d="M14 36L5 29m45 7 9-10" stroke="#bc8057" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="44" r="17" fill="#d7f0ef" stroke="#8fbacb" stroke-width="2"/><circle cx="32" cy="24" r="12" fill="#fff9e8" stroke="#9fbccf" stroke-width="2"/><path d="M19 31q13 5 27 0l-2 7-11-1-2 16-7-2 2-15-8-1Z" fill="#d95b6c"/><path d="M22 15l2-11h16l2 11" fill="#74507d"/><path d="M18 15h28" stroke="#452b59" stroke-width="5" stroke-linecap="round"/><circle cx="28" cy="23" r="1.8" fill="#452b59"/><circle cx="37" cy="23" r="1.8" fill="#452b59"/><path d="m33 26 12 3-12 2" fill="#fda14b"/><circle cx="35" cy="42" r="2" fill="#74507d"/><circle cx="35" cy="50" r="2" fill="#74507d"/>' : quest === 'decorations' ?
    '<path d="M32 5v8" stroke="#d8b774" stroke-width="3"/><rect x="24" y="10" width="16" height="8" rx="3" fill="#f4c76b"/><circle cx="32" cy="36" r="22" fill="#c84e6b" stroke="#ffe0a0" stroke-width="2"/><path d="M12 29q20 12 40 0M13 43q20-8 38 0" fill="none" stroke="#ffdc83" stroke-width="4"/><path d="m32 24 3 7 8 1-6 6 1 8-6-4-7 4 1-8-5-6 8-1Z" fill="#fff3b9"/><ellipse cx="22" cy="22" rx="5" ry="3" fill="#fff8df" opacity=".65" transform="rotate(-35 22 22)"/>' : quest === 'presents' ?
    '<rect x="10" y="26" width="44" height="30" rx="4" fill="#59a8a1" stroke="#c2f5d8" stroke-width="2"/><path d="M29 26h8v30h-8" fill="#ffe3a0"/><rect x="7" y="19" width="50" height="12" rx="3" fill="#cd627b" stroke="#f6c6b4" stroke-width="2"/><path d="M29 20h8v11h-8" fill="#ffe3a0"/><path d="M32 19C12 22 11 3 22 7c6 2 10 12 10 12Zm0 0C52 22 53 3 42 7c-6 2-10 12-10 12Z" fill="none" stroke="#ffe3a0" stroke-width="5"/><path d="M15 39h7m-3-3v7M44 44h5m-2-2v5" stroke="#c2f5d8" stroke-width="2" stroke-linecap="round"/>' :
    '<path d="M29 47h7v13h-7" fill="#b67b54"/><path d="m32 11 14 20-6-1 13 19-13-2 8 11H16l8-11-13 2 13-19-6 1Z" fill="#3c9c88" stroke="#9ee0b7" stroke-width="2" stroke-linejoin="round"/><path d="M24 29q8 5 16 0m-21 15q13 6 26 0" fill="none" stroke="#ffe3a0" stroke-width="3"/><circle cx="27" cy="38" r="3" fill="#e97687"/><circle cx="39" cy="49" r="3" fill="#e97687"/><path d="m32 2 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z" fill="#ffe29b" stroke="#ffefc3" stroke-width="2"/>';
  return `<svg class="${className}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${paths}</svg>`;
}

function milestone(complete: boolean, available: boolean): string {
  return complete ? 'Complete' : available ? 'Ready to explore' : 'The grand finale';
}

function distanceText(distance: number): string {
  if (!Number.isFinite(distance)) return '';
  return distance < 8 ? 'Nearby' : `${Math.round(Math.max(0, distance))} m away`;
}

function meter(value: number, total: number, label: string): string {
  return `<progress value="${Math.max(0, Math.min(total, value))}" max="${Math.max(1, total)}" aria-label="${escape(label)}"></progress>`;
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
  private readonly trackerProgress: HTMLProgressElement;
  private readonly trackerTally: HTMLElement;
  private state: WinterlightViewState | null = null;
  private selectedQuest: WinterlightQuestId = 'snowman';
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
    this.style.textContent = styles;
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
      <span class="wl-tracker-heading">${questIcon('snowflake', 'wl-tracker-snowflake')}<span>Winterlight Festival</span><kbd>N</kbd></span>
      <strong data-wl-title></strong><span class="wl-tracker-objective" data-wl-objective></span>
      <span class="wl-tracker-meter"><progress data-wl-progress max="1" value="0" aria-label="Tracked Christmas quest progress"></progress><b data-wl-tally></b></span>
      <span class="wl-tracker-destination" data-wl-destination></span>
    </button><div class="wl-backdrop" hidden><div class="wl-journal" role="dialog" aria-modal="true" aria-labelledby="wl-journal-title" tabindex="-1"></div></div>`;
    this.tracker = this.root.querySelector<HTMLButtonElement>('.wl-tracker')!;
    this.backdrop = this.root.querySelector<HTMLDivElement>('.wl-backdrop')!;
    this.dialog = this.root.querySelector<HTMLDivElement>('.wl-journal')!;
    this.trackerTitle = this.root.querySelector('[data-wl-title]')!;
    this.trackerObjective = this.root.querySelector('[data-wl-objective]')!;
    this.trackerDestination = this.root.querySelector('[data-wl-destination]')!;
    this.trackerProgress = this.root.querySelector('[data-wl-progress]')!;
    this.trackerTally = this.root.querySelector('[data-wl-tally]')!;
    this.root.addEventListener('click', this.onClick);
    window.addEventListener('keydown', this.onKeyDown, true);
    host.appendChild(this.root);
  }

  get isOpen(): boolean { return this.opened; }

  update(state: WinterlightViewState): void {
    this.state = state;
    const quest = state.event.quests.find(entry => entry.id === state.event.selectedQuest) ?? state.event.quests[0];
    if (quest) {
      this.trackerTitle.textContent = state.event.complete ? 'The island is glowing!' : quest.title;
      this.trackerObjective.textContent = state.event.complete ? 'A Christmas to remember. Thank you, little goat.' : quest.objective;
      this.trackerProgress.max = Math.max(1, quest.total);
      this.trackerProgress.value = Math.max(0, Math.min(quest.total, quest.progress));
      this.trackerTally.textContent = state.event.complete ? '✓' : `${quest.progress} / ${quest.total}`;
      this.trackerDestination.textContent = state.target
        ? `${state.target.label} · ${state.target.district} · ${distanceText(state.target.distance)}` : 'Open the journal to choose your next adventure';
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
    this.selectedQuest = this.state.event.selectedQuest;
    this.hintOpen = false;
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
    const key = JSON.stringify([state.event, state.mode, state.active, state.snow, this.selectedQuest, this.hintOpen]);
    if (key === this.renderKey) return;
    this.renderKey = key;
    const focused = document.activeElement instanceof HTMLElement && this.dialog.contains(document.activeElement)
      ? document.activeElement.dataset.wlFocus : undefined;
    const quest = state.event.quests.find(entry => entry.id === this.selectedQuest) ?? state.event.quests[0];
    if (!quest) return;
    const done = state.event.quests.filter(entry => entry.complete).length;
    const tracking = state.event.selectedQuest === quest.id;
    const snowmanWords = ['An empty scarf, waiting for a friend.', 'Big ambitions. A very good start.', 'Growing taller than the village gossip.', 'Meet the biggest snow-goat on Billy Isle.'];
    const landmark = quest.id === 'snowman' ? snowmanWords[state.event.snowmanStage] :
      quest.id === 'decorations' ? `${state.event.restoredTowns.length} towns sparkling again.` :
      quest.id === 'presents' ? `${state.event.deliveredTowns.length} deliveries made with love.` :
      state.event.complete ? 'Every little light is a thank-you.' : 'Save the brightest moment for last.';
    this.dialog.innerHTML = `<header class="wl-header">
      <div class="wl-season-seal" aria-hidden="true">${questIcon('snowflake')}<span>BILLY ISLE</span></div>
      <div class="wl-heading"><span class="wl-eyebrow">A little wonder. A lot of mischief.</span><h2 id="wl-journal-title">Winterlight <em>Festival</em></h2>
        <p>Snow in your hooves. Christmas in every corner.</p></div>
      <button type="button" class="wl-close" data-wl-action="close" data-wl-focus="close" aria-label="Close Winterlight journal" ${menuSkin(MENU_SPRITES.close)}>×</button>
      <div class="wl-light-string" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
    </header>
    <div class="wl-body">
      <aside class="wl-quest-column" aria-label="Festival quests">
        <div class="wl-chapter-caption"><span>Your Christmas story</span><b class="wl-hoof-tally" aria-label="${done} of ${state.event.quests.length} quests complete" ${menuSkin(MENU_SPRITES.tabGold)}>${done} / ${state.event.quests.length}</b></div>
        <div class="wl-quest-list">${QUEST_ORDER.map((id, i) => {
          const entry = state.event.quests.find(q => q.id === id);
          if (!entry) return '';
          return `<button type="button" class="wl-quest" data-wl-quest="${id}" data-wl-focus="quest-${id}" aria-pressed="${id === quest.id}"
            data-complete="${entry.complete}" data-locked="${!entry.available && !entry.complete}" ${menuSkin(id === quest.id ? MENU_SPRITES.yellowNormal : MENU_SPRITES.stat)}>
            ${questIcon(id, 'wl-quest-icon')}<span class="wl-quest-copy"><small>CHAPTER ${String(i + 1).padStart(2, '0')}${entry.complete ? ' · COMPLETE' : state.event.selectedQuest === id ? ' · TRACKING' : ''}</small><strong>${escape(entry.title)}</strong>
            <span>${entry.complete ? 'A little Christmas miracle.' : `${entry.progress} / ${entry.total} · ${milestone(entry.complete, entry.available)}`}</span></span></button>`;
        }).join('')}</div>
        <div class="wl-island-note">${hudSpriteImage(HUD_SPRITES.goatBilly, 'wl-note-goat')}<p>Every good story<br>starts with a <em>baa.</em></p><span aria-hidden="true">✦</span></div>
      </aside>
      <section class="wl-story" aria-labelledby="wl-quest-title">
        <div class="wl-story-top"><span class="wl-chapter-no">CHAPTER ${String(QUEST_ORDER.indexOf(quest.id) + 1).padStart(2, '0')}</span>
          <span class="wl-state-pill" data-complete="${quest.complete}">${quest.complete ? '✓ CHRISTMAS MAGIC MADE' : !state.active ? 'FESTIVAL RESTING' : quest.available ? 'ISLAND ADVENTURE' : 'GRAND FINALE'}</span></div>
        <div class="wl-story-intro"><div class="wl-story-titles"><h3 id="wl-quest-title">${escape(quest.title)}</h3><p class="wl-quest-caption">${QUEST_CAPTIONS[quest.id]}</p></div>${questIcon(quest.id, 'wl-story-icon')}</div>
        <p class="wl-description">${escape(quest.description)}</p>
        <div class="wl-objective" data-complete="${quest.complete}"><div class="wl-objective-head"><span>${quest.complete ? 'A LOVELY JOB, WELL DONE' : 'YOUR NEXT LITTLE MIRACLE'}</span><strong>${quest.progress}<small> / ${quest.total}</small></strong></div>
          <p>${escape(quest.objective)}</p>${meter(quest.progress, quest.total, quest.title + ' progress')}</div>
        <div class="wl-landmark"><span aria-hidden="true">✦</span><p>${escape(landmark ?? '')}</p></div>
        <div class="wl-hint-area"><button type="button" class="wl-hint-button" data-wl-action="hint" data-wl-focus="hint" aria-expanded="${this.hintOpen}" aria-controls="wl-hint"><span aria-hidden="true">${this.hintOpen ? '−' : '+'}</span>${this.hintOpen ? 'Tuck the hint away' : 'A little nudge?'}</button>
          <p class="wl-hint" id="wl-hint" ${this.hintOpen ? '' : 'hidden'}>${escape(quest.clue)}</p></div>
        <div class="wl-story-bottom"><span class="wl-reward">${hudSpriteImage(HUD_SPRITES.cudCoin, 'wl-coin')}<span><small>${quest.complete ? 'REWARD EARNED' : 'QUEST REWARD'}</small><strong>${quest.reward} Cud Coins</strong></span></span>
          <button type="button" class="wl-button wl-primary" data-wl-action="track" data-wl-focus="track" ${!state.active || !quest.available || quest.complete ? 'disabled' : ''}>${quest.complete ? 'Christmas wish fulfilled' : !quest.available ? 'Finish the first three chapters' : tracking ? 'Follow this adventure' : 'Track this adventure'}<span aria-hidden="true">→</span></button></div>
      </section>
    </div>
    <footer class="wl-footer"><div class="wl-season-setting"><span class="wl-setting-label">Festival</span><div class="wl-segmented" role="group" aria-label="Christmas event season">${(['auto', 'on', 'off'] as const).map(mode =>
      `<button type="button" data-wl-mode="${mode}" data-wl-focus="mode-${mode}" aria-pressed="${state.mode === mode}">${mode === 'auto' ? 'Seasonal' : mode === 'on' ? 'Always on' : 'Off'}</button>`).join('')}</div><span class="wl-season-dates">Dec 1 – Jan 6</span></div>
      ${this.callbacks.onSnowChange ? `<label class="wl-snow-setting">Snowfall<select data-wl-snow data-wl-focus="snow" aria-label="Snowfall intensity">${(['full', 'gentle', 'off'] as const).map(value => `<option value="${value}"${(state.snow ?? 'full') === value ? ' selected' : ''}>${value === 'full' ? 'Full flurries' : value === 'gentle' ? 'Gentle' : 'Off'}</option>`).join('')}</select></label>` : ''}
      <span class="wl-controls"><kbd>N</kbd> / <kbd>Esc</kbd> close<span>Gamepad: D-pad · A · B</span></span></footer>
      ${!state.active ? `<div class="wl-resting" role="status">${state.mode === 'off' ? 'The festival is off.' : 'The festival returns December 1.'} Choose <strong>Always on</strong> to visit any time. Your progress is safe.</div>` : ''}`;
    const snow = this.dialog.querySelector<HTMLSelectElement>('[data-wl-snow]');
    if (snow) snow.addEventListener('change', () => this.callbacks.onSnowChange?.(snow.value as WinterlightSnow));
    if (focused) this.dialog.querySelector<HTMLElement>(`[data-wl-focus="${focused}"]`)?.focus();
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (event.target === this.backdrop) { this.close(); return; }
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button');
    if (!button || !this.root.contains(button) || button.disabled) return;
    const quest = button.dataset.wlQuest as WinterlightQuestId | undefined;
    if (quest && QUEST_ORDER.includes(quest)) {
      this.selectedQuest = quest;
      this.hintOpen = false;
      this.renderJournal();
      return;
    }
    const mode = button.dataset.wlMode as WinterlightMode | undefined;
    if (mode && ['auto', 'on', 'off'].includes(mode)) {
      this.callbacks.onModeChange(mode);
      return;
    }
    switch (button.dataset.wlAction) {
      case 'open': this.open(); break;
      case 'close': this.close(); break;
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
      if (!event.repeat) this.close();
      return;
    }
    if (event.code === 'Tab') {
      event.preventDefault(); event.stopImmediatePropagation(); this.moveFocus(event.shiftKey ? -1 : 1); return;
    }
    if (event.target instanceof HTMLSelectElement) return;
    if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(event.code)) {
      event.preventDefault(); event.stopImmediatePropagation();
      this.moveFocus(event.code === 'ArrowDown' || event.code === 'ArrowRight' ? 1 : -1);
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
        if (back && !this.lastPadBack) { this.close(); return; }
        if (direction && (direction !== this.lastPadDirection || now >= this.nextPadMove)) {
          const focused = document.activeElement;
          if (horizontalDirection && !verticalDirection && focused instanceof HTMLSelectElement && this.dialog.contains(focused)) {
            const index = (focused.selectedIndex + direction + focused.options.length) % focused.options.length;
            focused.selectedIndex = index;
            focused.dispatchEvent(new Event('change', { bubbles: true }));
          } else this.moveFocus(direction);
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
    if (this.opened) this.close();
    cancelAnimationFrame(this.padFrame);
    this.root.removeEventListener('click', this.onClick);
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.root.remove();
    this.style.remove();
  }
}
