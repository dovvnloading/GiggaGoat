import {
  WONDER_REWARDS, wonderDefinition, wonderForReward,
  type WonderDistrict, type WonderId, type WonderLedgerSnapshot,
  type WonderReward, type WonderRewardId,
} from '../gameplay/winterlight-wonders';
import { winterSky } from './winterlight-art';
import { giftBox, pouchIcon, rewardIcon } from './wonder-icons';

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
function kindLabel(reward: WonderReward): string {
  if (reward.kind === 'treat') return `Use ${reward.uses === 1 ? 'once' : reward.uses + ' times'}`;
  if (reward.kind === 'aura') return 'Wear any time';
  return `Stays in ${DISTRICT_NAMES[wonderForReward(reward.id).district]}`;
}

export function distanceLabel(metres: number | undefined): string {
  if (metres === undefined || !Number.isFinite(metres)) return '';
  return metres < 14 ? 'You are here' : `${Math.round(metres)} m away`;
}

/* ───────────────────────── The gift choice ───────────────────────── */

export interface GiftView {
  wonder: WonderId;
  selected?: WonderRewardId;
  /** Set once the goat has decided: the kept gift glows and the other melts away. */
  kept?: WonderRewardId;
}

function giftCard(id: WonderRewardId, view: GiftView): string {
  const reward = WONDER_REWARDS[id];
  const state = view.kept ? (view.kept === id ? 'kept' : 'melted') : view.selected ? (view.selected === id ? 'chosen' : 'other') : 'open';
  return `<button type="button" class="wd-gift" role="radio" aria-checked="${(view.kept ?? view.selected) === id}" data-wd-reward="${id}"
    data-wd-focus="gift-${id}" data-kind="${reward.kind}" data-state="${state}" style="--wd-wrap:${KIND_WRAP[reward.kind]}"
    ${view.kept ? 'disabled' : ''} aria-describedby="wd-detail-${id}">
    <span class="wd-gift-art" aria-hidden="true">${rewardIcon(id, 'wd-gift-icon')}</span>
    <strong class="wd-gift-name">${escapeHtml(reward.name)}</strong>
    <span class="wd-gift-tagline" id="wd-detail-${id}">${escapeHtml(reward.tagline)}</span>
    <span class="wd-gift-ribbon">${escapeHtml(kindLabel(reward))}</span>
    <span class="wd-gift-check" aria-hidden="true">✓</span>
  </button>`;
}

export function giftMarkup(view: GiftView): string {
  const wonder = wonderDefinition(view.wonder);
  const [a, b] = wonder.rewards;
  const chosen = view.kept ?? view.selected;
  const other = chosen === a ? b : a;
  const verdict = chosen ? `Keep this instead of the ${escapeHtml(WONDER_REWARDS[other].name)}? You can’t swap later.` : 'Pick the one you like best!';
  return `<header class="wd-header">
      ${winterSky('gift')}${giftBox('wd-seal')}
      <div><h2 id="wd-title">${view.kept ? 'Hooray!' : 'You did it!'}</h2>
      <p>${view.kept ? 'This gift is yours!' : 'Pick <strong>only one</strong> gift to keep.'}</p></div>
      ${view.kept ? '' : '<button class="wd-close" data-wd-action="later" data-wd-focus="close" aria-label="Decide later">×</button>'}
    </header>
    ${view.kept ? '<div class="wd-sparkles" aria-hidden="true"><i>✦</i><i>✦</i><i>✦</i><i>✦</i><i>✦</i><i>✦</i></div>' : ''}
    <div class="wd-choice" role="radiogroup" aria-labelledby="wd-title">${giftCard(a, view)}${giftCard(b, view)}</div>
    ${view.kept ? '' : `<footer class="wd-decision">
      <button class="wd-button" data-wd-action="later" data-wd-focus="later">Pick later</button>
      <p aria-live="polite">${verdict}</p>
      <button class="wd-button wd-primary" data-wd-action="keep" data-wd-focus="keep" ${chosen ? '' : 'disabled'}>Keep this gift!</button>
    </footer>`}`;
}

/* ───────────────────────── The Wonder Pouch ───────────────────────── */

export interface PouchView {
  snapshot: WonderLedgerSnapshot;
  distances: Partial<Record<WonderId, number>>;
  /** Treats and gifts can be used now (festival on, free roam, no gig or match). */
  canUse: boolean;
  resting?: string;
}

type Entry = WonderLedgerSnapshot['wonders'][number];

function present(entry: Entry, view: PouchView): string {
  const id = entry.chosen;
  const disabled = view.canUse ? '' : 'disabled';
  if (!id) return `<div class="wd-item"><div class="wd-pair">${entry.rewards.map(reward => rewardIcon(reward, 'wd-pair-art')).join('')}</div>${escapeHtml(entry.title)}
    <button class="wd-button wd-primary" aria-label="Open ${escapeHtml(entry.title)} gift" data-wd-open="${entry.id}" data-wd-focus="open-${entry.id}" ${disabled}>Open!</button></div>`;
  const reward = WONDER_REWARDS[id];
  const worn = view.snapshot.aura === id;
  const count = view.snapshot.treats.find(t => t.id === id)?.count ?? 0;
  const action = reward.kind === 'treat'
    ? count ? `<button class="wd-button wd-primary" aria-label="Unwrap ${escapeHtml(reward.name)}" data-wd-unwrap="${id}" data-wd-focus="unwrap-${id}" ${disabled}>Unwrap ×${count}</button>` : '<small>All used up</small>'
    : reward.kind === 'aura'
      ? `<button class="wd-button ${worn ? '' : 'wd-primary'}" aria-label="${worn ? 'Take off' : 'Wear'} ${escapeHtml(reward.name)}" data-wd-wear="${worn ? 'none' : id}" data-wd-focus="wear-${id}" aria-pressed="${worn}" ${disabled}>${worn ? 'Take off' : 'Wear'}</button>`
      : `<small>${DISTRICT_NAMES[entry.district]}</small>`;
  return `<div class="wd-item">${rewardIcon(id, 'wd-item-icon')}${escapeHtml(reward.name)}${action}</div>`;
}

export function pouchMarkup(view: PouchView, page = 0, collection = false): string {
  const entries = view.snapshot.wonders;
  const gifts = entries.filter(e => e.status === 'waiting').concat(entries.filter(e => e.chosen));
  const nearby = entries.filter(w => w.status === 'open' && Number.isFinite(view.distances[w.id])).sort((a, b) =>
    (view.distances[a.id] ?? Infinity) - (view.distances[b.id] ?? Infinity));
  const game = nearby.length ? nearby[page % nearby.length] : undefined;
  const showGifts = gifts.length > 0 && (collection || !game);
  const next = showGifts ? '' : game ? `<section class="wd-play" aria-live="polite">
    <div class="wd-loot">${game.rewards.map(id => rewardIcon(id, 'wd-preview')).join('')}</div>
    <div><span>${DISTRICT_NAMES[game.district]} &nbsp; ${distanceLabel(view.distances[game.id])}</span>
    <h3>${escapeHtml(game.title)}</h3><p>${escapeHtml(game.goal)}</p></div>
  </section>` : '<p class="wd-resting">No games here right now.</p>';
  return `<header class="wd-header">${winterSky('pouch')}${pouchIcon('wd-seal')}
      <div><h2 id="wd-title">Wonder Pouch</h2><p>${showGifts ? 'Your gifts' : 'Play to win a gift!'}</p></div>
      <button class="wd-close" data-wd-action="close" data-wd-focus="close" aria-label="Close the Wonder Pouch">×</button>
    </header>
    ${showGifts ? `<div class="wd-shelf">${gifts.map(g => present(g, view)).join('')}</div>` : next}
    ${view.resting ? `<p class="wd-resting" role="status">${escapeHtml(view.resting)}</p>` : ''}
    <footer class="wd-decision">
      ${gifts.length && game ? `<button class="wd-button" data-wd-action="switch" data-wd-focus="switch">${showGifts ? 'Find a game' : 'My gifts'}</button>` : ''}
      ${!showGifts && nearby.length > 1 ? '<button class="wd-button" data-wd-action="next" data-wd-focus="next">Another game</button>' : ''}
      ${!showGifts && game && view.canUse
        ? `<button class="wd-button wd-primary" data-wd-guide="${game.id}" data-wd-focus="play">Show me!</button>`
        : '<button class="wd-button wd-primary" data-wd-action="close" data-wd-focus="play">Back to play</button>'}
    </footer>`;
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
  const foot = view.wrong ? (view.hint ? 'Hint: ' + view.hint : 'Give another pillar a try!') :
    view.standing >= 0 ? 'Bleat to give this answer.' : 'Stand beside a pillar and bleat to answer.';
  return `<span class="wd-riddle-eyebrow">${rewardIcon('frost-breath', 'wd-riddle-flake')}The Frost Oracle · Riddle ${view.index + 1} of ${view.total}</span>
    <p class="wd-riddle-question">${escapeHtml(view.question)}</p>
    <ol class="wd-riddle-options">${view.options.map((option, i) =>
      `<li data-standing="${view.standing === i}"><small>${view.standing === i ? 'You’re here' : PILLARS[i] ?? ''}</small><strong>${escapeHtml(option)}</strong></li>`).join('')}</ol>
    <p class="wd-riddle-foot">${escapeHtml(foot)}</p>`;
}

export function chipMarkup(treats: number, waiting: number, key: string): string {
  const badge = waiting ? `${waiting} ${waiting === 1 ? 'gift' : 'gifts'} waiting` : treats ? `${treats} ${treats === 1 ? 'treat' : 'treats'}` : '';
  return `${waiting ? giftBox('wd-chip-gift') : pouchIcon('wd-chip-gift')}<span class="wd-chip-copy"><strong>Wonder Pouch</strong></span>` +
    `${badge ? `<b class="wd-chip-badge" data-waiting="${waiting > 0}">${badge}</b>` : ''}<kbd>${escapeHtml(key)}</kbd>`;
}
