import {
  WONDER_REWARDS, WONDERS, wonderDefinition,
  type AuraId, type TreatId, type WonderId, type WonderLedgerSnapshot, type WonderRewardId,
} from '../gameplay/winterlight-wonders';
import { MENU_SPRITES, menuSpriteUrl } from './MenuSprites';
import { chipMarkup, giftMarkup, pouchMarkup, riddleMarkup, type RiddleView } from './wonder-ui-markup';
import styles from './wonder-ui.css?inline';

export interface WonderUICallbacks {
  onOpenChange(open: boolean): void;
  /** Keep one gift for good. Called once the unwrap moment ends, as the dialog closes. */
  onKeep(wonder: WonderId, reward: WonderRewardId): void;
  onUnwrap(treat: TreatId): void;
  onWear(aura: AuraId | null): void;
  /** The HUD chip asks for the pouch; the owner decides whether it may open now. */
  onPouchRequest(): void;
  onCue?(cue: 'click' | 'confirm' | 'back'): void;
}

/** What the pouch shows. The UI reads a snapshot; it never owns the ledger. */
export interface WonderUIState {
  snapshot: WonderLedgerSnapshot;
  distances: Partial<Record<WonderId, number>>;
  canUse: boolean;
  resting?: string;
}

export interface WonderHudState {
  visible: boolean;
  treats: number;
  waiting: number;
  riddle?: RiddleView;
  gamepad: boolean;
}

type Mode = 'closed' | 'gift' | 'pouch';
/** Long enough for the kept gift to glow and the other to melt away. */
const UNWRAP_MS = 1500;

/**
 * Winterlight Wonders screens: the two-gift choice, the Wonder Pouch, the HUD pouch chip
 * and the Frost Oracle's riddle card. Desktop keyboard, mouse and gamepad.
 */
export class WonderUI {
  readonly root: HTMLDivElement;
  private readonly style: HTMLStyleElement;
  private readonly chip: HTMLButtonElement;
  private readonly riddle: HTMLDivElement;
  private readonly backdrop: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private mode: Mode = 'closed';
  private state?: WonderUIState;
  private gift?: { wonder: WonderId; selected?: WonderRewardId; kept?: WonderRewardId };
  private keepTimer = 0;
  private renderKey = '';
  private chipKey = '';
  private riddleKey = '';
  private previousFocus: HTMLElement | null = null;
  private padFrame = 0;
  private padReady = false;
  private lastPadConfirm = false;
  private lastPadBack = false;
  private lastPadDirection = 0;
  private nextPadMove = 0;

  constructor(host: HTMLElement, private readonly callbacks: WonderUICallbacks) {
    this.style = document.createElement('style');
    this.style.textContent = styles;
    document.head.appendChild(this.style);
    this.root = document.createElement('div');
    this.root.className = 'gg-wonders';
    const skin: Array<[string, string]> = [
      ['--wd-painted-panel', menuSpriteUrl(MENU_SPRITES.panel)], ['--wd-painted-card', menuSpriteUrl(MENU_SPRITES.stat)],
      ['--wd-button-purple', menuSpriteUrl(MENU_SPRITES.purpleNormal)], ['--wd-button-purple-hover', menuSpriteUrl(MENU_SPRITES.purpleHover)],
      ['--wd-button-gold', menuSpriteUrl(MENU_SPRITES.yellowNormal)], ['--wd-button-gold-hover', menuSpriteUrl(MENU_SPRITES.yellowHover)],
      ['--wd-close', menuSpriteUrl(MENU_SPRITES.close)],
    ];
    for (const [name, url] of skin) this.root.style.setProperty(name, `url("${url}")`);
    this.root.innerHTML = `<button type="button" class="wd-chip" data-wd-action="pouch" hidden aria-label="Open the Wonder Pouch. Z."></button>
      <div class="wd-riddle" role="status" aria-live="polite" hidden></div>
      <div class="wd-backdrop" hidden><div class="wd-panel" role="dialog" aria-modal="true" aria-labelledby="wd-title" tabindex="-1"></div></div>`;
    this.chip = this.root.querySelector<HTMLButtonElement>('.wd-chip')!;
    this.riddle = this.root.querySelector<HTMLDivElement>('.wd-riddle')!;
    this.backdrop = this.root.querySelector<HTMLDivElement>('.wd-backdrop')!;
    this.panel = this.root.querySelector<HTMLDivElement>('.wd-panel')!;
    this.root.addEventListener('click', this.onClick);
    window.addEventListener('keydown', this.onKeyDown, true);
    host.appendChild(this.root);
  }

  get isOpen(): boolean { return this.mode !== 'closed'; }
  get showing(): Mode { return this.mode; }

  update(state: WonderUIState): void {
    this.state = state;
    if (this.mode === 'pouch') this.render();
  }

  /** Per-frame HUD: cheap, and the DOM only changes when its text does. */
  setHud(hud: WonderHudState): void {
    const chipVisible = hud.visible && this.mode === 'closed';
    if (this.chip.hidden === chipVisible) this.chip.hidden = !chipVisible;
    const chipKey = `${hud.treats}:${hud.waiting}:${hud.gamepad}`;
    if (chipVisible && chipKey !== this.chipKey) {
      this.chipKey = chipKey;
      this.chip.innerHTML = chipMarkup(hud.treats, hud.waiting, hud.gamepad ? 'Pause' : 'Z');
      this.chip.dataset.waiting = String(hud.waiting > 0);
    }
    const riddle = hud.visible && this.mode === 'closed' ? hud.riddle : undefined;
    if (this.riddle.hidden === !!riddle) this.riddle.hidden = !riddle;
    if (riddle) {
      const key = JSON.stringify(riddle);
      if (key !== this.riddleKey) {
        const wasWrong = this.riddle.dataset.wrong === 'true';
        this.riddleKey = key;
        this.riddle.innerHTML = riddleMarkup(riddle);
        this.riddle.dataset.wrong = String(riddle.wrong);
        // Replay the shake on each new mistake.
        if (riddle.wrong && !wasWrong) { this.riddle.style.animation = 'none'; void this.riddle.offsetWidth; this.riddle.style.animation = ''; }
      }
    } else this.riddleKey = '';
  }

  /** A wonder was solved: present its two gifts. Only one can be kept. */
  offerGift(wonder: WonderId): void {
    if (this.gift?.kept) return;
    this.gift = { wonder };
    this.open('gift');
    this.panel.querySelector<HTMLElement>('.wd-gift')?.focus();
  }

  openPouch(): void {
    if (this.mode === 'pouch') return;
    this.gift = undefined;
    this.open('pouch');
    (this.panel.querySelector<HTMLElement>('[data-wd-open], [data-wd-unwrap]:not(:disabled), [data-wd-wear]:not(:disabled)') ??
      this.panel.querySelector<HTMLElement>('.wd-close'))?.focus();
  }

  close(): void {
    if (this.mode === 'closed') return;
    // The decision is made the moment Keep is pressed; never strand it mid-celebration.
    if (this.keepTimer) { window.clearTimeout(this.keepTimer); this.keepTimer = 0; this.commitKeep(); }
    this.mode = 'closed';
    this.gift = undefined;
    this.renderKey = '';
    cancelAnimationFrame(this.padFrame);
    this.padFrame = 0;
    this.backdrop.hidden = true;
    this.callbacks.onOpenChange(false);
    const ownerMovedFocus = document.activeElement !== document.body &&
      document.activeElement !== null && !this.panel.contains(document.activeElement);
    if (!ownerMovedFocus && this.previousFocus?.isConnected && !this.previousFocus.closest('[hidden]')) this.previousFocus.focus();
    this.previousFocus = null;
  }

  private open(mode: Exclude<Mode, 'closed'>): void {
    const wasClosed = this.mode === 'closed';
    this.mode = mode;
    this.renderKey = '';
    this.panel.className = 'wd-panel ' + (mode === 'gift' ? 'wd-gift-panel' : 'wd-pouch-panel');
    this.render();
    this.backdrop.hidden = false;
    this.chip.hidden = true;
    this.riddle.hidden = true;
    if (!wasClosed) return;
    this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.callbacks.onOpenChange(true);
    this.padReady = false;
    this.padFrame = requestAnimationFrame(this.pollPad);
  }

  private render(): void {
    if (this.mode === 'closed') return;
    let html: string;
    if (this.mode === 'gift' && this.gift) {
      const solved = this.state?.snapshot.solved ?? WONDERS.length;
      const key = JSON.stringify(['gift', this.gift, solved]);
      if (key === this.renderKey) return;
      this.renderKey = key;
      html = giftMarkup({ ...this.gift, solved });
      this.panel.dataset.kept = String(!!this.gift.kept);
    } else if (this.mode === 'pouch' && this.state) {
      const key = JSON.stringify(['pouch', this.state]);
      if (key === this.renderKey) return;
      this.renderKey = key;
      html = pouchMarkup(this.state);
      delete this.panel.dataset.kept;
    } else return;
    const focused = document.activeElement instanceof HTMLElement && this.panel.contains(document.activeElement)
      ? document.activeElement.dataset.wdFocus : undefined;
    const scrolls = Array.from(this.panel.querySelectorAll<HTMLElement>('.wd-shelf'), shelf => shelf.scrollTop);
    this.panel.innerHTML = html;
    this.panel.querySelectorAll<HTMLElement>('.wd-shelf').forEach((shelf, i) => { shelf.scrollTop = scrolls[i] ?? 0; });
    if (focused) this.panel.querySelector<HTMLElement>(`[data-wd-focus="${focused}"]`)?.focus();
  }

  private select(reward: WonderRewardId): void {
    const gift = this.gift;
    if (!gift || gift.kept || !wonderDefinition(gift.wonder).rewards.includes(reward)) return;
    if (gift.selected === reward) {
      // A second press on the chosen card moves on to the decision.
      this.panel.querySelector<HTMLButtonElement>('[data-wd-action="keep"]')?.focus();
      return;
    }
    gift.selected = reward;
    this.callbacks.onCue?.('click');
    this.render();
    this.panel.querySelector<HTMLElement>(`[data-wd-reward="${reward}"]`)?.focus();
  }

  private keep(): void {
    const gift = this.gift;
    if (!gift?.selected || gift.kept) return;
    gift.kept = gift.selected;
    this.callbacks.onCue?.('confirm');
    this.render();
    this.panel.focus();
    this.keepTimer = window.setTimeout(() => { this.keepTimer = 0; this.commitKeep(); this.close(); }, UNWRAP_MS);
  }

  private commitKeep(): void {
    const gift = this.gift;
    if (gift?.kept && WONDER_REWARDS[gift.kept]) this.callbacks.onKeep(gift.wonder, gift.kept);
  }

  private later(): void {
    if (this.gift?.kept) return;
    this.callbacks.onCue?.('back');
    this.close();
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (event.target === this.backdrop) { if (this.mode === 'pouch') { this.callbacks.onCue?.('back'); this.close(); } return; }
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button');
    if (!button || !this.root.contains(button) || button.disabled) return;
    const data = button.dataset;
    if (data.wdReward) { this.select(data.wdReward as WonderRewardId); return; }
    if (data.wdUnwrap) { this.callbacks.onCue?.('confirm'); this.callbacks.onUnwrap(data.wdUnwrap as TreatId); this.close(); return; }
    if (data.wdWear) { this.callbacks.onCue?.('click'); this.callbacks.onWear(data.wdWear === 'none' ? null : data.wdWear as AuraId); return; }
    if (data.wdOpen) { this.callbacks.onCue?.('click'); this.gift = { wonder: data.wdOpen as WonderId }; this.open('gift'); this.panel.querySelector<HTMLElement>('.wd-gift')?.focus(); return; }
    switch (data.wdAction) {
      case 'pouch': this.callbacks.onPouchRequest(); break;
      case 'keep': this.keep(); break;
      case 'later': this.later(); break;
      case 'close': this.callbacks.onCue?.('back'); this.close(); break;
    }
  };

  private focusables(): HTMLElement[] {
    return Array.from(this.panel.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"])'))
      .filter(element => !element.closest('[hidden]'));
  }

  private moveFocus(direction: number): void {
    const controls = this.focusables();
    if (!controls.length) return;
    const index = controls.indexOf(document.activeElement as HTMLElement);
    controls[index < 0 ? 0 : (index + direction + controls.length) % controls.length]?.focus();
  }

  /** Left and right step between the two gifts; anywhere else they move focus. */
  private steer(horizontal: number, vertical: number): void {
    const gift = this.gift;
    if (this.mode === 'gift' && gift && !gift.kept && horizontal) {
      const [a, b] = wonderDefinition(gift.wonder).rewards;
      this.select(horizontal < 0 ? a : b);
      return;
    }
    this.moveFocus(vertical || horizontal);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.mode === 'closed' || event.ctrlKey || event.metaKey || event.altKey) return;
    const stop = (): void => { event.preventDefault(); event.stopImmediatePropagation(); };
    if (event.code === 'Escape' || (event.code === 'KeyZ' && this.mode === 'pouch')) {
      stop();
      if (event.repeat) return;
      if (this.mode === 'gift') this.later(); else { this.callbacks.onCue?.('back'); this.close(); }
      return;
    }
    if (event.code === 'Tab') { stop(); this.moveFocus(event.shiftKey ? -1 : 1); return; }
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') { stop(); this.steer(event.code === 'ArrowLeft' ? -1 : 1, 0); return; }
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown') { stop(); this.steer(0, event.code === 'ArrowUp' ? -1 : 1); return; }
    // Buttons handle Enter and Space natively; keep them from reaching the game behind.
    if (event.code === 'Enter' || event.code === 'Space' || event.code === 'NumpadEnter') event.stopImmediatePropagation();
  };

  private readonly pollPad = (now: number): void => {
    if (this.mode === 'closed') return;
    const pad = typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()).find(entry => entry?.connected) : null;
    if (pad) {
      const confirm = pad.buttons[0]?.pressed ?? false;
      const back = (pad.buttons[1]?.pressed ?? false) || (pad.buttons[9]?.pressed ?? false);
      const vertical = pad.buttons[13]?.pressed || (pad.axes[1] ?? 0) > .55 ? 1 : pad.buttons[12]?.pressed || (pad.axes[1] ?? 0) < -.55 ? -1 : 0;
      const horizontal = pad.buttons[15]?.pressed || (pad.axes[0] ?? 0) > .55 ? 1 : pad.buttons[14]?.pressed || (pad.axes[0] ?? 0) < -.55 ? -1 : 0;
      const direction = vertical * 2 + horizontal;
      // A held button that opened the dialog must be released before it acts here.
      if (!this.padReady) this.padReady = !confirm && !back && !direction;
      else {
        if (back && !this.lastPadBack) {
          if (this.mode === 'gift') this.later(); else { this.callbacks.onCue?.('back'); this.close(); }
          return;
        }
        if (direction && (direction !== this.lastPadDirection || now >= this.nextPadMove)) {
          this.steer(horizontal, vertical);
          this.nextPadMove = now + (direction === this.lastPadDirection ? 170 : 380);
        }
        if (confirm && !this.lastPadConfirm && document.activeElement instanceof HTMLButtonElement && this.panel.contains(document.activeElement)) {
          document.activeElement.click();
        }
      }
      this.lastPadConfirm = confirm;
      this.lastPadBack = back;
      this.lastPadDirection = direction;
    }
    // A press above may have closed the dialog.
    if (this.isOpen) this.padFrame = requestAnimationFrame(this.pollPad);
  };

  dispose(): void {
    if (this.keepTimer) { window.clearTimeout(this.keepTimer); this.keepTimer = 0; this.commitKeep(); }
    this.mode = 'closed';
    cancelAnimationFrame(this.padFrame);
    this.root.removeEventListener('click', this.onClick);
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.root.remove();
    this.style.remove();
  }
}
