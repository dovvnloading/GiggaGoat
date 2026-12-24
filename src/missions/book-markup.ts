import { RIDES } from '../core/IslandTravel';
import { escapeHtml } from '../core/wonder-ui-markup';
import { CAR_IDS, FOREMAN_JOB, HOME_LEVELS, JOB_TOTAL, MISSIONS, ODD_JOB_PRIZE, TRAILS, TRAIL_IDS, YARD, YARD_IDS, yardPrice, type GiverId, type Reward } from './catalogue';
import { art, button, coin, face, header, home, rewardInfo } from './mission-markup';
import type { Missions } from './Missions';
import { POEM } from './sets/poem';

/* Pure markup for the job book. */

export type BookPage = 'jobs' | 'trails' | 'yard' | 'home';
const TABS: readonly [BookPage, string][] = [['jobs', 'Jobs'], ['trails', 'Trails'], ['yard', 'Garden'], ['home', 'Home']];
/** Enough to make you want it, not enough to spoil it. */
const TEASE: Record<Reward['kind'], string> = { car: 'Something with an engine.', toy: 'Something to play with.', wear: 'Something to wear.', trail: 'Something for your hooves.', yard: 'Something for the garden.', pet: 'Something with legs. Lots of legs.' };
interface Entry { giver: GiverId; name: string; where: string; title: string; pitch: string; thanks: string; done: boolean; prizes: readonly Reward[] }
/** Who gives a prize, for the cards you have not won yet. */
const from = (kind: Reward['kind'], id: string): string | undefined => MISSIONS.find(m => [m.reward, m.bonus].some(r => r?.kind === kind && r.id === id))?.name;

function entries(missions: Missions): Entry[] {
  return [...MISSIONS.map(m => ({ giver: m.giver, name: m.name, where: m.where, title: m.title, pitch: m.pitch, thanks: m.thanks, done: missions.done.has(m.giver), prizes: [m.reward, m.bonus].filter((r): r is Reward => !!r) })),
    { giver: FOREMAN_JOB.giver, name: FOREMAN_JOB.name, where: FOREMAN_JOB.where, title: FOREMAN_JOB.title, pitch: 'Little rhinos are stuck in the crates with gold arrows. Headbutt them free!', thanks: 'Every little rhino is home, thanks to you.', done: missions.foremanDone, prizes: [FOREMAN_JOB.reward] }];
}
function jobs(missions: Missions, open?: GiverId): string {
  const all = entries(missions), { active } = missions, one = all.find(e => e.giver === open) ?? all.find(e => e.giver === active?.giver) ?? all.find(e => !e.done) ?? all[0]!;
  const tiles = all.map(e => { const state = e.done ? 'done' : active?.giver === e.giver ? 'now' : 'next';
    return `<button type="button" class="ms-tile" data-state="${state}" data-ms-open="${e.giver}" data-ms-focus="open-${e.giver}" aria-pressed="${e === one}" aria-label="${escapeHtml(e.name)}, ${{ done: 'done', now: 'doing it now', next: 'not done yet' }[state]}">${face(e.giver)}<i aria-hidden="true">${{ done: '✓', now: '▶', next: '!' }[state]}</i></button>`; }).join('');
  const running = active?.giver === one.giver, met = one.done || running || missions.met.has(one.giver);
  const won = one.prizes.map(r => { const info = rewardInfo(r); return `<div class="ms-prize${one.done ? '' : ' ms-dark'}" data-kind="${r.kind}">${art(r.id)}<div><small>${escapeHtml(one.done ? info.where : 'Prize')}</small><strong>${escapeHtml(met ? info.name : TEASE[r.kind])}</strong></div></div>`; }).join('');
  return `<div class="ms-jobs"><div class="ms-people">${tiles}</div><article class="ms-page">
    <div class="ms-top">${face(one.giver)}<div><h3>${escapeHtml(one.name)}</h3><small>${escapeHtml(one.where)}</small><b data-state="${one.done ? 'done' : running ? 'now' : 'next'}">${one.done ? 'All done' : running ? 'Doing it now' : 'Not done yet'}</b></div></div>
    <h4>${escapeHtml(met ? one.title : 'A new job')}</h4>${one.done && one.giver === 'marlo' ? `<p class="ms-poem">${POEM.map(escapeHtml).join('<br>')}</p>` : `<p>${escapeHtml(one.done ? one.thanks : met ? one.pitch : 'Go and say hello to hear what they need.')}</p>`}<div class="ms-won">${won}</div>
    ${running ? button('giveup', 'Give up') : one.done || !missions.where(one.giver) ? '' : button('track', missions.tracked === one.giver ? 'Stop showing me' : 'Show me the way', true)}</article></div>`;
}
const card = (id: string, name: string, note: string, state: string, action = ''): string => {
  const round = id in TRAILS ? ' data-round' : '', inside = `${art(id)}<strong>${escapeHtml(name)}</strong><small>${note}</small>`;
  return action ? `<button type="button" class="ms-card" data-state="${state}" data-ms="${action}" data-ms-focus="card-${id}">${inside}</button>` : `<div class="ms-card" data-state="${state}"${round}>${inside}</div>`;
};
function trails(missions: Missions): string {
  return `<div class="ms-cards">${TRAIL_IDS.map(id => { const on = missions.trail === id; if (missions.ownsTrail(id)) return card(id, TRAILS[id].name, on ? 'Switched on' : 'Press to switch on', on ? 'on' : 'have', on ? 'trail-off' : 'trail-' + id);
    const giver = from('trail', id); return card(id, TRAILS[id].name, id === 'golden' ? `Do all ${JOB_TOTAL} jobs` : id === 'notes' ? `Help ${ODD_JOB_PRIZE} locals downtown` : giver ? `Ask ${escapeHtml(giver)}` : 'Not found yet', 'locked'); }).join('')}</div>`;
}
function yard(missions: Missions, coins: number): string {
  return `<div class="ms-cards">${YARD_IDS.map(id => { const price = yardPrice(id); if (missions.ownsYard(id)) return card(id, YARD[id].name, 'In your garden', 'on');
    if (price === undefined) return card(id, YARD[id].name, `Ask ${escapeHtml(from('yard', id) ?? 'around')}`, 'locked');
    return card(id, YARD[id].name, `${coin}${coins < price ? `${price - coins} more to go` : `Buy for ${price}`}`, coins < price ? 'short' : 'buy', coins < price ? '' : 'buy-' + id); }).join('')}</div>`;
}
function house(missions: Missions): string {
  const { level, jobsDone } = missions, now = HOME_LEVELS[level]!, next = HOME_LEVELS[level + 1], start = now.at, share = next ? (jobsDone - start) / (next.at - start) : 1;
  const pet = missions.ownsPet ? `<div class="ms-card" data-state="on">${art('pinchy')}<strong>Pinchy</strong>${missions.petHome ? button('pet-out', 'Come along!', true) : button('pet-home', 'Stay home')}</div>` : card('pinchy', 'Your pet', 'Nobody yet. Try the coconut tree by the beach', 'locked');
  const left = next ? next.at - jobsDone : 0;
  return `<div class="ms-home"><div class="ms-place">${home(level)}<div><h3>${escapeHtml(now.name)}</h3><p>${escapeHtml(now.note)}</p>
    <div class="ms-grow"><span style="width:${Math.round(share * 100)}%"></span><b>${next ? `${left} more ${left === 1 ? 'job' : 'jobs'} until it grows` : 'Fully grown!'}</b></div></div></div>
    <h3>In the garage</h3><div class="ms-cards">${CAR_IDS.map(id => missions.ownsCar(id) ? card(id, RIDES[id].name, 'Parked outside', 'have') : card(id, RIDES[id].name, `Ask ${escapeHtml(from('car', id) ?? 'around')}`, 'locked')).join('')}</div>
    <h3>Who lives here</h3><div class="ms-cards">${pet}</div></div>`;
}
export function bookMarkup(missions: Missions, page: BookPage, coins: number, open?: GiverId): string {
  const { active } = missions;
  return `${header('Job book', `${missions.jobsDone} of ${JOB_TOTAL} jobs done`)}<div class="ms-purse">${coin}<strong>${coins}</strong></div>
    <nav class="ms-tabs">${TABS.map(([id, name]) => button('page-' + id, name, page === id, `aria-pressed="${page === id}"`)).join('')}</nav>
    <div class="ms-scroll" data-page="${page}">${page === 'jobs' ? jobs(missions, open) : page === 'trails' ? trails(missions) : page === 'yard' ? yard(missions, coins) : house(missions)}</div>
    ${active && !active.giver ? `<footer>${button('giveup', `Give up “${escapeHtml(active.title)}”`)}</footer>` : ''}`;
}
