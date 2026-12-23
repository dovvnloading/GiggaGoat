import { TOYS } from '../core/Toybox';
import { RIDES } from '../core/IslandTravel';
import { escapeHtml } from '../core/wonder-ui-markup';
import { FOREMAN_JOB, HOME_LEVELS, JOB_TOTAL, MISSIONS, MISSION_WEAR, TRAILS, YARD, type GiverId, type Reward } from './catalogue';
import type { Job, Missions, Payout, Speaker } from './Missions';

/* Pure markup for the mission screens. MissionUI.ts owns state and input. */

interface RewardInfo { name: string; hint: string; label: string; where: string }
export function rewardInfo(reward: Reward): RewardInfo {
  switch (reward.kind) {
    case 'car': return { name: RIDES[reward.id].name, hint: RIDES[reward.id].hint, label: 'New car', where: 'Parked at your house' };
    case 'toy': { const toy = TOYS.find(t => t.id === reward.id)!; return { name: toy.name, hint: toy.hint, label: 'New toy', where: 'In your toybox. Press T' }; }
    case 'wear': { const wear = MISSION_WEAR.find(w => w.id === reward.id)!; return { name: wear.name, hint: wear.note, label: 'New outfit', where: 'In your wardrobe. Press O' }; }
    case 'trail': return { ...TRAILS[reward.id], label: 'New trail', where: 'Pick it in your job book. Press Y' };
    case 'yard': return { name: YARD[reward.id].name, hint: YARD[reward.id].hint, label: 'For your yard', where: 'Set up at your house' };
  }
}

const ink = 'stroke="#3b1d2a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';
const ART: Record<Reward['kind'], string> = {
  car: `<path d="M10 62q-2-17 15-19l8-15q3-6 10-6h19q7 0 11 6l8 15q10 2 9 19z" fill="#7a4cff" ${ink}/><path d="M33 42l6-11q1-2 4-2h6v13zM56 29h6q3 0 5 3l6 10H56z" fill="#bdf0ff" ${ink}/><path d="M13 52h12M78 52h11" stroke="#ffd34d" stroke-width="6" stroke-linecap="round"/><circle cx="28" cy="65" r="11" fill="#3b1d2a"/><circle cx="28" cy="65" r="5" fill="#ffc62e"/><circle cx="72" cy="65" r="11" fill="#3b1d2a"/><circle cx="72" cy="65" r="5" fill="#ffc62e"/>`,
  toy: `<rect x="16" y="42" width="68" height="40" rx="7" fill="#ff891e" ${ink}/><rect x="11" y="31" width="78" height="17" rx="6" fill="#ffc62e" ${ink}/><circle cx="50" cy="56" r="8" fill="#fff4dc" ${ink}/><path d="M34 30q-6-17 6-18 10 1 10 18 1-18 13-17 9 3 1 17" fill="#ff5d8f" ${ink}/>`,
  wear: `<path d="M22 67V39q0-23 28-23t28 23v28z" fill="#7a4cff" ${ink}/><path d="M22 52q28 10 56 0v11q-28 10-56 0z" fill="#ffc62e" ${ink}/><path d="M7 72q43-20 86 0-43 19-86 0z" fill="#5a35c9" ${ink}/>`,
  trail: `<path d="M50 9l11 25 27 3-20 18 6 27-24-14-24 14 6-27-20-18 27-3z" fill="#ffd34d" ${ink}/><path d="M12 14l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM86 66l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#57d8e8"/>`,
  yard: `<path d="M12 47L50 15l38 32" fill="none" stroke="#3b1d2a" stroke-width="15" stroke-linejoin="round" stroke-linecap="round"/><path d="M22 45h56v39H22z" fill="#fff0cf" ${ink}/><path d="M12 47L50 15l38 32" fill="none" stroke="#7a4cff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="M41 84V62q9-11 18 0v22z" fill="#ff891e" ${ink}/>`,
};
const art = (kind: Reward['kind']): string => `<svg class="ms-art" viewBox="0 0 100 100" aria-hidden="true">${ART[kind]}</svg>`;
const coin = '<svg class="ms-coin" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#ffc62e" stroke="#8a4a12" stroke-width="4"/><path d="M13 24q7 6 14 0M14 13l3 5M26 13l-3 5" fill="none" stroke="#8a4a12" stroke-width="3.4" stroke-linecap="round"/></svg>';

function prize(reward: Reward, won = false): string {
  const info = rewardInfo(reward);
  return `<div class="ms-prize" data-kind="${reward.kind}">${art(reward.kind)}<div><small>${escapeHtml(info.label)}</small><strong>${escapeHtml(info.name)}</strong>
    <p>${escapeHtml(info.hint)}</p>${won ? `<em>${escapeHtml(info.where)}</em>` : ''}</div></div>`;
}
const prizes = (reward?: Reward, bonus?: Reward, won = false): string => [reward, bonus].map(r => r ? prize(r, won) : '').join('');
const button = (action: string, label: string, primary = false, extra = ''): string =>
  `<button type="button" class="ms-button${primary ? ' ms-primary' : ''}" data-ms="${action}" data-ms-focus="${action}" ${extra}>${label}</button>`;
const header = (title: string, note: string): string => `<header class="ms-header"><div><h2 id="ms-title">${escapeHtml(title)}</h2><p>${escapeHtml(note)}</p></div>
  <button type="button" class="ms-close" data-ms="close" data-ms-focus="close" aria-label="Close">×</button></header>`;

export type Talk = { speaker: Speaker; kind: 'offer' | 'nag'; job: Job; busy?: string } | { speaker: Speaker; kind: 'chat'; words: string; note: string };
export function talkMarkup(talk: Talk, missions: Missions): string {
  const post = talk.speaker.giver === 'marnie' ? button('post', 'Island Post') : '';
  if (talk.kind === 'chat') return `${header(talk.speaker.name, talk.note)}<blockquote class="ms-words">${escapeHtml(talk.words)}</blockquote>
    <footer>${post}${button('close', 'See you!', true)}</footer>`;
  const { job } = talk, now = missions.stepIndex, running = talk.kind === 'nag';
  const steps = job.steps.map((step, i) => `<li data-state="${running ? i < now ? 'done' : i === now ? 'now' : 'next' : 'next'}">${escapeHtml(step.task)}${
    running && i === now && missions.counter ? ` <b>${escapeHtml(missions.counter)}</b>` : ''}</li>`).join('');
  return `${header(job.name, job.title)}
    <blockquote class="ms-words">${escapeHtml(running ? job.nag : job.pitch)}</blockquote>
    <div class="ms-deal"><section><h3>What to do</h3><ol>${steps}</ol>${running ? `<h3>What they asked</h3><p>${escapeHtml(job.pitch)}</p>` : ''}</section>
      <section><h3>What you get</h3>${prizes(job.reward, job.bonus)}<div class="ms-coins">${coin}<strong>${job.coins}</strong> Cud Coins</div></section></div>
    ${talk.kind === 'offer' && talk.busy ? `<p class="ms-warning">You’re still on “${escapeHtml(talk.busy)}”. Starting this job drops that one.</p>` : ''}
    <footer>${post}${running ? button('giveup', 'Give up') + button('close', 'On it!', true) : button('later', 'Maybe later') + button('accept', 'Let’s go!', true)}</footer>`;
}

export function rewardMarkup(payout: Payout): string {
  const level = payout.level === undefined ? undefined : HOME_LEVELS[payout.level];
  return `${header('Job done!', payout.title)}
    <blockquote class="ms-words"><cite>${escapeHtml(payout.name)}</cite>${escapeHtml(payout.thanks)}</blockquote>
    <div class="ms-haul">${prizes(payout.reward, payout.bonus, true)}<div class="ms-coins">${coin}<strong>+${payout.coins}</strong> Cud Coins</div></div>
    ${level ? `<p class="ms-level"><strong>Your house grew! ${escapeHtml(level.name)}</strong> ${escapeHtml(level.note)}</p>` : ''}
    <footer>${button('close', 'Brilliant!', true)}</footer>`;
}

export type BookPage = 'jobs' | 'extras';
export function bookMarkup(missions: Missions, page: BookPage, open?: GiverId): string {
  const { active } = missions;
  const row = (id: GiverId, name: string, where: string, title: string, text: string, done: boolean): string => {
    const running = active?.giver === id, met = done || running || missions.met.has(id), here = !!missions.where(id);
    return `<li data-state="${done ? 'done' : running ? 'now' : 'next'}"><button type="button" class="ms-row" data-ms-open="${id}" data-ms-focus="open-${id}" aria-expanded="${open === id}">
      <i aria-hidden="true">${done ? '✓' : running ? '▶' : '!'}</i><span><strong>${escapeHtml(met ? title : 'A new job')}</strong><small>${escapeHtml(name)} · ${escapeHtml(where)}</small></span></button>
      ${open === id ? `<div class="ms-detail"><p>${escapeHtml(met ? text : 'Go and say hello to hear what they need.')}</p>${done || running || !here ? '' : button('track', missions.tracked === id ? 'Stop showing me' : 'Show me the way', true)}</div>` : ''}</li>`;
  };
  const jobs = [...MISSIONS.map(m => row(m.giver, m.name, m.where, m.title, missions.done.has(m.giver) ? m.thanks : m.pitch, missions.done.has(m.giver))),
    row(FOREMAN_JOB.giver, FOREMAN_JOB.name, FOREMAN_JOB.where, FOREMAN_JOB.title, 'Little rhinos are stuck in the crates with gold arrows. Headbutt them free!', missions.foremanDone)].join('');
  const extras = `<div class="ms-extras"><h3>Hoof trails</h3><div class="ms-chips">${button('trail-off', 'No trail', !missions.trail)}${
    (Object.keys(TRAILS) as Array<keyof typeof TRAILS>).map(id => missions.ownsTrail(id) ? button('trail-' + id, escapeHtml(TRAILS[id].name), missions.trail === id) : `<span class="ms-locked">${escapeHtml(TRAILS[id].name)}</span>`).join('')}</div></div>`;
  return `${header('Job book', `${missions.jobsDone} of ${JOB_TOTAL} jobs done`)}
    <nav class="ms-tabs">${button('page-jobs', 'Jobs', page === 'jobs')}${button('page-extras', 'Hoof trails', page === 'extras')}</nav>
    <div class="ms-scroll">${page === 'jobs' ? `<ul class="ms-jobs">${jobs}</ul>` : extras}</div>
    <footer>${active ? button('giveup', 'Give up current job') : ''}${button('close', 'Close', true)}</footer>`;
}
