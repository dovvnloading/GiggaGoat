import { CRITTERS, JAMBOREE_GAMES, type Critter, type JamboreeGameId, type SweetKind } from '../gameplay/jamboree';
import { HUD_SPRITES, hudSpriteImage } from './HudSprites';
import { MENU_SPRITES, menuSkin } from './MenuSprites';
import { critterPortrait, critterShadow, gameIcon, jamboreeEmblem, sweetIcon } from './jamboree-art';
import { winterSky } from './winterlight-art';
import type { JamboreeView } from './WinterlightJamboree';
import styles from './jamboree-ui.css?inline';

export const jamboreeStyles: string = styles;
export type JamboreeTab = 'games' | 'sweets' | 'critters';
export interface JamboreeUICallbacks {
  /** Put a map pin on a game, or on the cane that is out right now. */
  onJamboreeGuide?(target: JamboreeGameId | 'cane'): void;
  onPickCritter?(critter?: Critter): void;
}

const TABS: ReadonlyArray<readonly [JamboreeTab, string]> = [['games', 'Party games'], ['sweets', 'Sweet hunt'], ['critters', 'Cane Critters']];
const SWEET_LABELS: Readonly<Record<SweetKind, readonly [string, string]>> = {
  candy: ['Wrapped sweets', 'Little trails of them lead somewhere good.'],
  cane: ['Candy canes', 'Planted in snowy corners all over the island.'],
  stocking: ['Stockings', 'Bump one, or give it a baa, to shake the goodies out.'],
};
const escape = (value: unknown): string => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const count = (amount: number, [one, many]: readonly [string, string]): string => `${amount} ${amount === 1 ? one : many}`;

/** What the little tracker card should say while the Jamboree is on. */
export function jamboreeHeadline(view: JamboreeView): { title: string; objective: string } {
  const title = 'The Snowgoat’s Jamboree';
  if (view.cane) return { title, objective: `A ${CRITTERS[view.cane.critter].cane} has sprouted in ${view.cane.district}! Go and shake it!` };
  const next = view.games.find(game => !game.won && view.placed.includes(game.id));
  if (next) return { title, objective: `Have you tried ${next.title}? Press N to find it!` };
  const hiding = view.sweets.reduce((sum, sweet) => sum + sweet.total - sweet.found, 0);
  if (hiding) return { title, objective: `${count(hiding, ['sweet is', 'sweets are'])} still hiding. Follow the sweet trails!` };
  return { title, objective: view.champion ? 'You are the Jamboree Champion! Play any game again.' : 'Play any game again, as often as you like!' };
}

/** The Jamboree's pages of the Winterlight journal. The journal owns the dialog, focus and
 * gamepad; this only draws the pages and says what a click on one of its controls means. */
export class JamboreePages {
  showing = false;
  tab: JamboreeTab = 'games';
  game: JamboreeGameId = 'cookie-bowl';

  /** A fresh journal opens on the page with the most to do. */
  reset(view: JamboreeView | undefined, festivalComplete: boolean): void {
    this.showing = !!view?.open && festivalComplete;
    this.tab = view?.cane ? 'critters' : view?.open ? 'games' : 'sweets';
    this.game = view?.games.find(game => !game.won)?.id ?? 'cookie-bowl';
  }
  key(): string { return `${this.showing}:${this.tab}:${this.game}`; }

  render(view: JamboreeView, active: boolean): string {
    const body = this.tab === 'games' ? this.games(view, active) : this.tab === 'sweets' ? this.sweets(view) : this.critters(view, active);
    return `<header class="wl-header jam-header">${winterSky('pals', true)}
      <div class="wl-heading"><span>${view.champion ? 'Jamboree Champion!' : view.open ? `${view.stamps} of ${view.games.length} stamps` : 'Winterlight Festival'}</span>
        <h2 id="wl-journal-title">Snowgoat’s <em>Jamboree</em></h2></div>
      <div class="jam-emblem">${jamboreeEmblem()}</div>
      <button type="button" class="wl-close" data-wl-action="close" data-wl-focus="close" aria-label="Close" ${menuSkin(MENU_SPRITES.close)}>×</button>
    </header>
    <div class="jam-tabs" role="group" aria-label="Jamboree pages">${TABS.map(([id, label]) =>
      `<button type="button" data-jam-tab="${id}" data-wl-focus="jam-tab-${id}" aria-pressed="${id === this.tab}">${label}</button>`).join('')}</div>
    ${body}`;
  }

  private footer(extra = ''): string {
    return `<footer class="wl-footer"><button type="button" data-jam-action="back" data-wl-focus="jam-back">Back to the festival</button>${extra}
      <button type="button" data-wl-action="close" data-wl-focus="done">Done!</button></footer>`;
  }

  private games(view: JamboreeView, active: boolean): string {
    const game = view.games.find(entry => entry.id === this.game) ?? view.games[0];
    if (!game) return this.footer();
    const placed = view.placed.includes(game.id), ready = active && view.open && placed;
    const best = game.plays ? `Your best: ${count(game.best, game.unit)}` : 'Not played yet';
    const goal = game.golden ? 'Gold star won!' : game.won
      ? `Gold star at ${count(game.gold, game.unit)}` : `Stamp at ${count(game.goal, game.unit)}`;
    const line = !active ? 'Turn on the festival to play in the snow!' : !view.open
      ? 'Finish building the Great Snowgoat and the Jamboree begins!' : !placed ? 'This game is resting today.' : game.blurb;
    return `<div class="wl-quest-list jam-games" role="group" aria-label="Pick a party game">${view.games.map(entry =>
      `<button type="button" class="wl-quest" data-jam-game="${entry.id}" data-wl-focus="jam-game-${entry.id}" aria-pressed="${entry.id === game.id}"
        data-locked="${!view.open}" ${menuSkin(entry.id === game.id ? MENU_SPRITES.yellowNormal : MENU_SPRITES.stat)}>
        ${gameIcon(entry.id)}${entry.golden ? '<b class="jam-gold" aria-label="Gold star">★</b>' : entry.won ? '<b aria-label="Stamp">✓</b>' : ''}${escape(entry.title)}</button>`).join('')}</div>
    <section class="wl-story jam-story" aria-live="polite">
      <div class="wl-copy"><h3>${escape(game.title)}</h3><p>${escape(line)}</p>${ready ? `<p class="wl-hint">${escape(game.how)}</p>` : ''}</div>
      <div class="wl-prize jam-best">${view.open ? `<span>${escape(best)}</span><small>${escape(goal)}</small>` : hudSpriteImage(HUD_SPRITES.cudCoin, 'wl-coin') + 'Coins for every stamp'}</div>
      <button type="button" class="wl-primary" data-jam-action="guide" data-wl-focus="jam-guide" ${ready ? '' : 'disabled'}>${ready ? 'Show me the way!' : 'Coming up'}</button>
    </section>${this.footer()}`;
  }

  private sweets(view: JamboreeView): string {
    const hiding = view.sweets.reduce((sum, sweet) => sum + sweet.total - sweet.found, 0);
    return `<p class="wl-pick-title" aria-live="polite">${hiding ? 'Sweets are hiding all over Billy Isle!' : 'You found every last sweet!'}</p>
    <div class="jam-sweets">${view.sweets.map(sweet => {
      const [label, tip] = SWEET_LABELS[sweet.kind];
      return `<div class="jam-sweet" data-complete="${sweet.complete}" ${menuSkin(MENU_SPRITES.stat)}>${sweetIcon(sweet.kind)}
        <b>${label}</b><strong>${sweet.found} <small>of ${sweet.total}</small></strong>
        <span class="jam-meter"><i style="width:${sweet.total ? Math.round(sweet.found / sweet.total * 100) : 0}%"></i></span>
        <small>${sweet.complete ? 'All found! Bonus coins paid.' : tip}</small></div>`;
    }).join('')}</div>
    <p class="jam-note">Every sweet is worth Cud Coins, and finding a whole set pays a big bonus.</p>${this.footer()}`;
  }

  private critters(view: JamboreeView, active: boolean): string {
    const owned = view.critters.filter(critter => critter.owned).length, all = owned === view.critters.length;
    const cane = view.cane, equipped = view.equipped;
    const status = all ? (equipped ? `${CRITTERS[equipped].name} is following you!` : 'Pick a friend to come along!')
      : cane ? `A ${CRITTERS[cane.critter].cane} has sprouted in ${cane.district}!`
        : !view.crittersAwake ? `Unwrap every Snow Pal to wake the Cane Critters! (${view.pals} of ${view.palsNeeded})`
          : owned ? 'Another candy cane is growing somewhere… keep playing!' : 'A giant candy cane is about to sprout… keep playing!';
    return `<p class="wl-pick-title" aria-live="polite">${escape(status)}</p>
    <div class="wl-pals jam-critters">${view.critters.map(critter => critter.owned
      ? `<button type="button" data-jam-critter="${critter.id}" data-wl-focus="jam-critter-${critter.id}" aria-pressed="${critter.equipped}"
          ${menuSkin(critter.equipped ? MENU_SPRITES.yellowNormal : MENU_SPRITES.stat)}>${critterPortrait(critter.id)}<b>${escape(critter.name)}</b><small>${escape(critter.kind)}</small></button>`
      : `<button type="button" class="jam-unmet" disabled ${menuSkin(MENU_SPRITES.stat)}>${critterShadow()}<b>???</b><small>${cane?.critter === critter.id ? 'Shake the ' + escape(critter.cane) + '!' : 'Hiding in a ' + escape(critter.cane)}</small></button>`).join('')}</div>
    ${this.footer(`${cane && active ? '<button type="button" class="jam-cane-link" data-jam-action="cane" data-wl-focus="jam-cane">Show me the cane!</button>' : ''}
      ${equipped ? '<button type="button" data-jam-action="solo" data-wl-focus="jam-solo">Play solo</button>' : ''}`)}`;
  }

  /** What a click on one of this page's controls means; `undefined` when the button is not one of ours. */
  click(button: HTMLElement, view: JamboreeView | undefined, callbacks: JamboreeUICallbacks): 'render' | 'close' | 'stay' | undefined {
    const data = button.dataset;
    if (!data.jamTab && !data.jamGame && !data.jamCritter && !data.jamAction) return;
    if (!view) return 'stay';
    const tab = TABS.find(([id]) => id === data.jamTab)?.[0];
    if (tab) { this.tab = tab; return 'render'; }
    const game = JAMBOREE_GAMES.find(entry => entry.id === data.jamGame)?.id;
    if (game) { this.game = game; return 'render'; }
    const critter = view.critters.find(entry => entry.id === data.jamCritter);
    if (critter) {
      if (critter.owned) callbacks.onPickCritter?.(critter.equipped ? undefined : critter.id);
      return 'stay';
    }
    switch (data.jamAction) {
      case 'back': this.showing = false; return 'render';
      case 'guide': callbacks.onJamboreeGuide?.(this.game); return 'close';
      case 'cane': callbacks.onJamboreeGuide?.('cane'); return 'close';
      case 'solo': callbacks.onPickCritter?.(); return 'stay';
      default: return 'stay';
    }
  }
}
