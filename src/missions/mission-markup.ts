import foamIcon from '../core/assets/toy-foam.svg?url&no-inline';
import { publicAssetUrl } from '../world/public-assets';
import { TOYS } from '../core/Toybox';
import { RIDES } from '../core/IslandTravel';
import { escapeHtml } from '../core/wonder-ui-markup';
import { HOME_LEVELS, MISSION_WEAR, PETS, TRAILS, YARD, type Reward } from './catalogue';
import type { Job, Missions, Payout, Speaker } from './Missions';

/* Pure markup for talking and prizes. The job book is in book-markup.ts; MissionUI.ts owns state and input. */

interface RewardInfo { name: string; hint: string; label: string; where: string }
export function rewardInfo(reward: Reward): RewardInfo {
  switch (reward.kind) {
    case 'car': return { name: RIDES[reward.id].name, hint: RIDES[reward.id].hint, label: 'New car', where: 'Parked at your house' };
    case 'toy': { const toy = TOYS.find(t => t.id === reward.id)!; return { name: toy.name, hint: toy.hint, label: 'New toy', where: 'In your toybox. Press T' }; }
    case 'wear': { const wear = MISSION_WEAR.find(w => w.id === reward.id)!; return { name: wear.name, hint: wear.note, label: 'New outfit', where: 'In your wardrobe. Press O' }; }
    case 'trail': return { ...TRAILS[reward.id], label: 'New trail', where: 'Pick it in your job book. Press Y' };
    case 'pet': return { ...PETS[reward.id], label: 'New pet', where: 'He’s with you now. Send him home from your job book. Press Y' };
    case 'yard': return { name: YARD[reward.id].name, hint: YARD[reward.id].hint, label: 'For your yard', where: 'Set up at your house' };
  }
}

const picture = (path: string): string => publicAssetUrl(`assets/ui/missions/${path}.webp`);
/** Every prize is photographed from the real model, so the card shows exactly what you win. The foam cannon keeps its toy-box picture. */
export const art = (id: string): string => `<img class="ms-art" src="${id === 'foam' ? foamIcon : picture(id)}" alt="">`;
/** Every face is photographed from the person's own model. */
export const face = (id: string): string => `<img class="ms-portrait" src="${picture('faces/' + id)}" alt="">`;
export const home = (level: number): string => `<img class="ms-house" src="${picture('home-' + level)}" alt="">`;
export const coin = `<img class="ms-coin" src="${publicAssetUrl('assets/ui/sprites/icons/cud_coin.png')}" alt="">`;

export function prize(reward: Reward, won = false): string {
  const info = rewardInfo(reward);
  return `<div class="ms-prize" data-kind="${reward.kind}">${art(reward.id)}<div><small>${escapeHtml(info.label)}</small><strong>${escapeHtml(info.name)}</strong>
    <p>${escapeHtml(info.hint)}</p>${won ? `<em>${escapeHtml(info.where)}</em>` : ''}</div></div>`;
}
export const prizes = (reward?: Reward, bonus?: Reward, won = false): string => [reward, bonus].map(r => r ? prize(r, won) : '').join('');
export const button = (action: string, label: string, primary = false, extra = ''): string =>
  `<button type="button" class="ms-button${primary ? ' ms-primary' : ''}" data-ms="${action}" data-ms-focus="${action}" ${extra}>${label}</button>`;
export const header = (title: string, note: string): string => `<header class="ms-header"><div><h2 id="ms-title">${escapeHtml(title)}</h2><p>${escapeHtml(note)}</p></div>
  <button type="button" class="ms-close" data-ms="close" data-ms-focus="close" aria-label="Close">×</button></header>`;

export type Talk = { speaker: Speaker; kind: 'offer' | 'nag'; job: Job; busy?: string } | { speaker: Speaker; kind: 'chat'; words: string; note: string; prizes?: readonly Reward[] };
/** Words that appear at an easy pace. The whole line is laid out from the start, so nothing jumps as it fills in. */
const typed = (words: string): string => `<p class="ms-words" data-type>${escapeHtml(words)}</p>`;

export function talkMarkup(talk: Talk, missions: Missions): string {
  const { speaker } = talk, post = speaker.giver === 'marnie' ? button('post', 'Island Post') : '', id = speaker.face ?? speaker.giver;
  const who = id ? face(id) : '', top = (note: string): string => `<h2 id="ms-title">${escapeHtml(speaker.name)}</h2><small>${escapeHtml(note)}</small>`;
  if (talk.kind === 'chat') return `${who}<section class="ms-say">${top(talk.note)}${typed(talk.words)}<footer>${post}${button('close', 'See you!', true)}</footer></section>
    ${talk.prizes?.length ? `<aside class="ms-deal"><h3>You won</h3>${talk.prizes.map(r => prize(r, true)).join('')}</aside>` : ''}`;
  const { job } = talk, now = missions.stepIndex, running = talk.kind === 'nag';
  const steps = job.steps.map((step, i) => `<li data-state="${running ? i < now ? 'done' : i === now ? 'now' : 'next' : 'next'}">${escapeHtml(step.task)}${
    running && i === now && missions.counter ? ` <b>${escapeHtml(missions.counter)}</b>` : ''}</li>`).join('');
  return `${who}<section class="ms-say">${top(job.title)}${typed(running ? job.nag : job.pitch)}
      ${running ? `<p class="ms-asked"><b>What they asked:</b> ${escapeHtml(job.pitch)}</p>` : ''}
      ${talk.kind === 'offer' && talk.busy ? `<p class="ms-warning">You’re still on “${escapeHtml(talk.busy)}”. Starting this job drops that one.</p>` : ''}
      <footer>${post}${running ? button('giveup', 'Give up') + button('close', 'On it!', true) : button('later', 'Maybe later') + button('accept', 'Let’s go!', true)}</footer></section>
    <aside class="ms-deal"><h3>What to do</h3><ol>${steps}</ol><h3>What you get</h3>${prizes(job.reward, job.bonus)}<div class="ms-coins">${coin}<strong>${job.coins}</strong> Cud Coins</div></aside>`;
}

export function rewardMarkup(payout: Payout): string {
  const level = payout.level === undefined ? undefined : HOME_LEVELS[payout.level], id = payout.face ?? payout.giver;
  return `${header('Job done!', payout.title)}
    <div class="ms-thanks">${id ? face(id) : ''}<blockquote><cite>${escapeHtml(payout.name)}</cite>${escapeHtml(payout.thanks)}</blockquote>${payout.giver === 'trail-scout' ? `<img class="ms-badge" src="${picture('badge-scout')}" alt="Trail Scout badge">` : ''}</div>
    <div class="ms-haul">${prizes(payout.reward, payout.bonus, true)}${payout.also ? prize(payout.also, true) : ''}<div class="ms-coins">${coin}<strong>+${payout.coins}</strong> Cud Coins</div></div>
    <div class="ms-end">${level ? `<div class="ms-level">${home(payout.level!)}<p><strong>Your house grew! ${escapeHtml(level.name)}</strong> ${escapeHtml(level.note)}</p></div>` : ''}<footer>${button('close', 'Brilliant!', true)}</footer></div>`;
}
