import {
  WONDER_REWARDS, WONDERS, wonderDefinition, wonderForReward,
  type AuraId, type DecorId, type TreatId, type WonderDistrict, type WonderId, type WonderLedgerSnapshot,
  type WonderReward, type WonderRewardId,
} from '../gameplay/winterlight-wonders';
import { giftBox, pouchIcon, rewardIcon, wonderFlake } from './wonder-icons';

/* Pure markup for the Winterlight Wonders screens: no DOM access, so the layout can be
 * rendered and checked anywhere. The controller in wonder-ui.ts owns state and input. */

export const escapeHtml = (value: unknown): string => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

export const DISTRICT_NAMES: Readonly<Record<WonderDistrict, string>> = {
  hoofington: 'Hoofington', 'baa-ardwalk': 'Baa-ardwalk', 'crane-yard': 'Crane Yard',
  'downtown-bleatsville': 'Downtown Bleatsville', 'mt-gigga': 'Mt. Gigga', 'whispering-pines': 'Whispering Pines',
  'the-dam': 'The Dam', 'old-lighthouse': 'Old Lighthouse',
};

/** Wrapping paper per gift kind: the same colours as the hovering gifts on each pedestal. */
export const KIND_WRAP = { treat: '#c8243a', aura: '#6a4fc4', decor: '#1f7a52' } as const;
const KIND_LIGHT = { treat: '#ffb3bd', aura: '#d6c8ff', decor: '#b4ecc9' } as const;

export function kindLabel(reward: WonderReward): string {
  return reward.kind === 'treat' ? `Rare treat · ${reward.uses ?? 1} ${reward.uses === 1 ? 'use' : 'uses'}`
    : reward.kind === 'aura' ? 'Aura · wear it any time' : 'Island decor · yours for good';
}

function keepNote(reward: WonderReward): string {
  if (reward.kind === 'treat') return 'Unwrap one from your Wonder Pouch whenever you like.';
  if (reward.kind === 'aura') return 'You will wear it straight away. Swap auras in the pouch.';
  const wonder = wonderForReward(reward.id);
  return `Stands beside ${wonder.title} in ${DISTRICT_NAMES[wonder.district]}.`;
}

export function distanceLabel(metres: number | undefined): string {
  if (metres === undefined || !Number.isFinite(metres)) return '';
  return metres < 14 ? 'You are here' : `${Math.round(metres)} m away`;
}

/* ───────────────────────── The gift choice ───────────────────────── */

export interface GiftView {
  wonder: WonderId;
  /** How many wonders are solved, counting this one. */
  solved: number;
  selected?: WonderRewardId;
  /** Set once the goat has decided: the kept gift glows and the other melts away. */
  kept?: WonderRewardId;
}

function giftCard(id: WonderRewardId, view: GiftView): string {
  const reward = WONDER_REWARDS[id];
  const state = view.kept ? (view.kept === id ? 'kept' : 'melted') : view.selected ? (view.selected === id ? 'chosen' : 'other') : 'open';
  return `<button type="button" class="wd-gift" role="radio" aria-checked="${view.selected === id}" data-wd-reward="${id}"
    data-wd-focus="gift-${id}" data-kind="${reward.kind}" data-state="${state}" style="--wd-wrap:${KIND_WRAP[reward.kind]};--wd-wrap-light:${KIND_LIGHT[reward.kind]}"
    ${view.kept ? 'tabindex="-1"' : ''} aria-describedby="wd-detail-${id}">
    <span class="wd-gift-ribbon">${escapeHtml(kindLabel(reward))}</span>
    <span class="wd-gift-art" aria-hidden="true"><span class="wd-gift-glow"></span>${rewardIcon(id, 'wd-gift-icon')}</span>
    <strong class="wd-gift-name">${escapeHtml(reward.name)}</strong>
    <em class="wd-gift-tagline">${escapeHtml(reward.tagline)}</em>
    <span class="wd-gift-detail" id="wd-detail-${id}">${escapeHtml(reward.detail)}</span>
    <span class="wd-gift-keep">${escapeHtml(keepNote(reward))}</span>
    <span class="wd-gift-check" aria-hidden="true">✓</span>
  </button>`;
}

export function giftMarkup(view: GiftView): string {
  const wonder = wonderDefinition(view.wonder);
  const [a, b] = wonder.rewards;
  const chosen = view.kept ?? view.selected;
  const other = chosen === a ? b : a;
  const verdict = view.kept
    ? `<strong>${escapeHtml(WONDER_REWARDS[view.kept].name)}</strong> is yours. Merry Christmas, little goat!`
    : chosen
      ? `Keep the <strong>${escapeHtml(WONDER_REWARDS[chosen].name)}</strong>? The ${escapeHtml(WONDER_REWARDS[other].name)} will be gone for good.`
      : 'Choose one gift. Look closely: you cannot change your mind.';
  return `<header class="wd-header">
      <div class="wd-seal" aria-hidden="true">${view.kept ? rewardIcon(view.kept, 'wd-seal-gift') : giftBox('wd-seal-gift')}</div>
      <div class="wd-heading"><span class="wd-eyebrow">${wonderFlake('wd-eyebrow-flake')}Winterlight Wonders · ${view.solved} of ${WONDERS.length} solved</span>
        <h2 id="wd-title">${escapeHtml(wonder.title)}</h2>
        <p>${view.kept ? 'The ribbon is untied. Enjoy your gift!' : 'Two gifts wait beneath the ribbon. You may keep <strong>only one</strong>: the other melts away with the snow.'}</p></div>
      <button type="button" class="wd-close" data-wd-action="later" data-wd-focus="close" aria-label="Decide later" ${view.kept ? 'disabled' : ''}>×</button>
      <div class="wd-light-string" aria-hidden="true">${'<i></i>'.repeat(11)}</div>
    </header>
    <div class="wd-choice" role="radiogroup" aria-labelledby="wd-title">${giftCard(a, view)}<div class="wd-or" aria-hidden="true"><span>or</span></div>${giftCard(b, view)}</div>
    <footer class="wd-decision">
      <p class="wd-verdict" aria-live="polite">${verdict}</p>
      <div class="wd-actions">
        <button type="button" class="wd-button" data-wd-action="later" data-wd-focus="later" ${view.kept ? 'disabled' : ''}>Decide later</button>
        <button type="button" class="wd-button wd-primary" data-wd-action="keep" data-wd-focus="keep" ${chosen && !view.kept ? '' : 'disabled'}>Keep this gift<span aria-hidden="true">→</span></button>
      </div>
    </footer>
    <p class="wd-controls"><span><kbd>←</kbd><kbd>→</kbd> choose · <kbd>Enter</kbd> select · <kbd>Esc</kbd> decide later</span><span>Gamepad: D-pad · A · B</span></p>
    <p class="wd-later-note">Decide later and the gift waits on its pedestal. Bleat beside it, or open it from the Wonder Pouch.</p>`;
}

/* ───────────────────────── The Wonder Pouch ───────────────────────── */

export interface PouchView {
  snapshot: WonderLedgerSnapshot;
  distances: Partial<Record<WonderId, number>>;
  /** Treats and gifts can be used now (festival on, free roam, no gig or match). */
  canUse: boolean;
  resting?: string;
}

function treatRow(id: TreatId, count: number, canUse: boolean): string {
  const reward = WONDER_REWARDS[id];
  const minutes = (reward.seconds ?? 0) >= 60 ? `${Math.round((reward.seconds ?? 0) / 60)} min` : `${reward.seconds ?? 0} s`;
  return `<li class="wd-item" data-kind="treat">${rewardIcon(id, 'wd-item-icon')}
    <span class="wd-item-copy"><strong>${escapeHtml(reward.name)}</strong><small>${escapeHtml(reward.tagline)}</small></span>
    <span class="wd-item-side"><b class="wd-count" aria-label="${count} left">×${count}</b><small>${minutes}</small></span>
    <button type="button" class="wd-button wd-small wd-primary" data-wd-unwrap="${id}" data-wd-focus="unwrap-${id}" ${canUse ? '' : 'disabled'}>Unwrap</button></li>`;
}

function auraRow(id: AuraId, worn: boolean, canUse: boolean): string {
  const reward = WONDER_REWARDS[id];
  return `<li class="wd-item" data-kind="aura" data-worn="${worn}">${rewardIcon(id, 'wd-item-icon')}
    <span class="wd-item-copy"><strong>${escapeHtml(reward.name)}</strong><small>${escapeHtml(reward.tagline)}</small></span>
    <button type="button" class="wd-button wd-small${worn ? '' : ' wd-primary'}" data-wd-wear="${worn ? 'none' : id}" data-wd-focus="wear-${id}" aria-pressed="${worn}" ${canUse ? '' : 'disabled'}>${worn ? 'Take off' : 'Wear'}</button></li>`;
}

function decorRow(id: DecorId): string {
  const reward = WONDER_REWARDS[id], wonder = wonderForReward(id);
  return `<li class="wd-item wd-item-quiet" data-kind="decor">${rewardIcon(id, 'wd-item-icon')}
    <span class="wd-item-copy"><strong>${escapeHtml(reward.name)}</strong><small>Beside ${escapeHtml(wonder.title)} · ${DISTRICT_NAMES[wonder.district]}</small></span></li>`;
}

function wonderRow(entry: WonderLedgerSnapshot['wonders'][number], index: number, view: PouchView): string {
  const where = `${DISTRICT_NAMES[entry.district]}${view.distances[entry.id] !== undefined ? ' · ' + distanceLabel(view.distances[entry.id]) : ''}`;
  const status = entry.status === 'chosen' && entry.chosen
    ? `<span class="wd-wonder-kept">${rewardIcon(entry.chosen, 'wd-mini')}<span><small>Gift kept</small>${escapeHtml(WONDER_REWARDS[entry.chosen].name)}</span></span>`
    : entry.status === 'waiting'
      ? `<button type="button" class="wd-button wd-small wd-primary wd-open-gift" data-wd-open="${entry.id}" data-wd-focus="open-${entry.id}" ${view.canUse ? '' : 'disabled'}>${giftBox('wd-button-gift')}Open gift</button>`
      : `<span class="wd-wonder-prizes" aria-label="Gifts: ${entry.rewards.map(r => escapeHtml(WONDER_REWARDS[r].name)).join(' or ')}">${rewardIcon(entry.rewards[0], 'wd-mini')}<i>or</i>${rewardIcon(entry.rewards[1], 'wd-mini')}</span>`;
  return `<li class="wd-wonder" data-status="${entry.status}" title="${escapeHtml(entry.goal)}">
    <span class="wd-wonder-no" aria-hidden="true">${entry.status === 'chosen' ? '✓' : index + 1}</span>
    <span class="wd-wonder-copy"><strong>${escapeHtml(entry.title)}</strong><small>${escapeHtml(where)}</small></span>${status}</li>`;
}

export function pouchMarkup(view: PouchView): string {
  const s = view.snapshot;
  const kept = s.wonders.filter(w => w.status === 'chosen').length;
  const waiting = s.wonders.filter(w => w.status === 'waiting').length;
  const treats = s.treats.length
    ? `<ul class="wd-list">${s.treats.map(t => treatRow(t.id, t.count, view.canUse)).join('')}</ul>`
    : '<p class="wd-empty">Treats you choose are kept here. Each comes as a little bundle to unwrap whenever you like.</p>';
  const auras = s.auras.length
    ? `<ul class="wd-list">${s.auras.map(a => auraRow(a, s.aura === a, view.canUse)).join('')}</ul>`
    : '<p class="wd-empty">Auras are yours for good. Wear one at a time and swap whenever you like.</p>';
  const decor = s.decor.length ? `<ul class="wd-list">${s.decor.map(decorRow).join('')}</ul>` :
    '<p class="wd-empty">Decor you choose is built right where you earned it, for everyone on the island to enjoy.</p>';
  const tally = s.wonders.map(w => `<i data-status="${w.status}" style="--wd-wrap:${w.chosen ? KIND_WRAP[WONDER_REWARDS[w.chosen].kind] : 'transparent'}"></i>`).join('');
  return `<header class="wd-header">
      <div class="wd-seal" aria-hidden="true">${pouchIcon('wd-seal-gift')}</div>
      <div class="wd-heading"><span class="wd-eyebrow">${wonderFlake('wd-eyebrow-flake')}Winterlight Wonders</span><h2 id="wd-title">Wonder <em>Pouch</em></h2>
        <p>${s.solved} of ${WONDERS.length} wonders solved · ${kept} ${kept === 1 ? 'gift' : 'gifts'} kept${waiting ? ` · <b>${waiting} waiting to be opened</b>` : ''}</p>
        <span class="wd-tally" aria-hidden="true">${tally}</span></div>
      <button type="button" class="wd-close" data-wd-action="close" data-wd-focus="close" aria-label="Close the Wonder Pouch">×</button>
      <div class="wd-light-string" aria-hidden="true">${'<i></i>'.repeat(11)}</div>
    </header>
    <div class="wd-pouch-body">
      <section class="wd-shelf" aria-labelledby="wd-treats-title"><h3 id="wd-treats-title">Treats</h3>${treats}</section>
      <section class="wd-shelf" aria-labelledby="wd-auras-title"><h3 id="wd-auras-title">Auras</h3>${auras}
        <h3 class="wd-subhead" id="wd-decor-title">Island decor</h3>${decor}</section>
      <section class="wd-shelf wd-wonders" aria-labelledby="wd-list-title"><h3 id="wd-list-title">The ten wonders</h3>
        <ol class="wd-wonder-list">${s.wonders.map((w, i) => wonderRow(w, i, view)).join('')}</ol></section>
    </div>
    ${view.resting ? `<p class="wd-resting" role="status">${escapeHtml(view.resting)}</p>` : ''}
    <p class="wd-controls"><span><kbd>Z</kbd> / <kbd>Esc</kbd> close · <kbd>Tab</kbd> move</span><span>Gamepad: D-pad · A · B</span></p>`;
}

/* ───────────────────────── The riddle card and pouch chip ───────────────────────── */

export interface RiddleView {
  question: string;
  options: readonly string[];
  index: number;
  total: number;
  /** The pillar the goat is standing beside, or -1. */
  standing: number;
  wrong: boolean;
  hint?: string;
}

const PILLARS = ['Left pillar', 'Centre pillar', 'Right pillar'] as const;
export function riddleMarkup(view: RiddleView): string {
  const foot = view.wrong ? (view.hint ? 'Hint: ' + view.hint : 'The ice frowns. Try another pillar.') :
    view.standing >= 0 ? 'Bleat to give this answer.' : 'Stand beside a pillar and bleat to answer.';
  return `<span class="wd-riddle-eyebrow">${wonderFlake('wd-riddle-flake')}The Frost Oracle · Riddle ${view.index + 1} of ${view.total}</span>
    <p class="wd-riddle-question">${escapeHtml(view.question)}</p>
    <ol class="wd-riddle-options">${view.options.map((option, i) =>
      `<li data-standing="${view.standing === i}"><small>${PILLARS[i] ?? ''}</small><strong>${escapeHtml(option)}</strong></li>`).join('')}</ol>
    <p class="wd-riddle-foot">${escapeHtml(foot)}<span>as you face the oracle</span></p>`;
}

export function chipMarkup(treats: number, waiting: number, key: string): string {
  const badge = waiting ? `${waiting} ${waiting === 1 ? 'gift' : 'gifts'} waiting` : treats ? `${treats} ${treats === 1 ? 'treat' : 'treats'}` : '';
  return `${waiting ? giftBox('wd-chip-gift') : pouchIcon('wd-chip-gift')}<span class="wd-chip-copy"><small>Winterlight Wonders</small><strong>Wonder Pouch</strong></span>` +
    `${badge ? `<b class="wd-chip-badge" data-waiting="${waiting > 0}">${badge}</b>` : ''}<kbd>${escapeHtml(key)}</kbd>`;
}
