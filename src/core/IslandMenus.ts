import type { Game } from './Game';
import type { GameSettings } from './Persistence';
import { TUNING } from '../gameplay/config';
import { islandWeather, weatherCaption } from '../world/island-weather';
import { guideArt } from './FieldGuide';
import { HUD_SPRITES, hudSpriteImage, type HudSpriteName } from './HudSprites';
import { MENU_SPRITES, menuSkin } from './MenuSprites';
import { RIDES, stationIds } from './IslandTravel';
import { fairIds, isMidway } from './MidwayRides';
import { TRAVEL_TRIALS } from './TravelTrials';
import { ARTIFACTS, WEARABLES, isCostume, type ItemId } from './Keepsakes';
import { GIFT_TOYS, TOYS, type ToyId } from './Toybox';
import { toyIconBackground } from './ToyIcons';
import { giftBox, pouchIcon, rewardIcon } from './wonder-icons';
import { JOB_TOTAL } from '../missions/catalogue';
import { publicAssetUrl } from '../world/public-assets';
import romanPortrait from './assets/menu/roman.png?url';
import pauseBilly from './assets/menu/billy-on-break.webp?url';
import pauseIcons from './assets/menu/pause-objects.webp?url';
import ridePortraits from './assets/menu/ride-portraits.webp?url';

export const esc = (value: unknown): string => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const PAUSE_TABS = ['Island', 'Gear', 'Modes'] as const;
export type PauseTab = typeof PAUSE_TABS[number];
export const TRAVEL_TABS = ['Transport', 'Midway rides'] as const;
export type TravelTab = typeof TRAVEL_TABS[number];
export const PAGE_SIZE = 4;
/** The wardrobe list is short rows, so a page holds more of a shelf. */
export const KEEPSAKE_PAGE_SIZE = 6;
// Atlas positions are independent of the order in which the island offers rides.
// Garage cars never leave from a station, so they are not on this list.
const RIDE_PORTRAIT: Record<typeof stationIds[number], number> = {
  boat: 0, plane: 1, balloon: 2, tram: 3,
  tub: 4, frog: 5, pizza: 6, bumper: 7,
  manta: 8, duck: 9, sofa: 10, roller: 11,
};

function sectionTabs(name: string, tabs: readonly string[], selected: string): string {
  return `<div class="gg-section-tabs" role="tablist" aria-label="${name}">${tabs.map((tab, i) =>
    `<button type="button" role="tab" id="gg-section-${i}" data-tab="${tab}" aria-selected="${tab === selected}"
      aria-controls="gg-section-content" tabindex="${tab === selected ? 0 : -1}" ${menuSkin(tab === selected ? MENU_SPRITES.tabGold : MENU_SPRITES.tabPurple)}><span>${tab}</span></button>`).join('')}</div>`;
}

export function backButton(label: string): string {
  return `<button type="button" class="gg-back" data-action="back" aria-label="${esc(label)}" ${menuSkin(MENU_SPRITES.back)}>Back</button>`;
}

export function panelHead(title: string, back: string): string {
  return `<header class="gg-panel-head"><h2 id="gg-panel-title">${title}</h2>${backButton(back)}</header>`;
}

function choice(action: string, title: string, detail: string, icon?: HudSpriteName): string {
  const art = icon ? hudSpriteImage(icon, 'gg-choice-sticker') : '<i class="gg-choice-sticker" aria-hidden="true"></i>';
  return `<button type="button" class="gg-choice" data-action="${esc(action)}" ${menuSkin(MENU_SPRITES.stat)}>${art}
    <span><strong>${esc(title)}</strong><small>${esc(detail)}</small></span></button>`;
}

/** The Wonder Pouch card wears its own painted pouch rather than a HUD sticker. */
function wonderChoice(game: Game): string {
  const snapshot = game.wonders.ledger.snapshot();
  const waiting = snapshot.wonders.filter(wonder => wonder.status === 'waiting').length;
  const detail = waiting ? `${waiting} ${waiting === 1 ? 'gift' : 'gifts'} waiting · Z to open` : 'Find a game · Z';
  return `<button type="button" class="gg-choice" data-action="wonders" ${menuSkin(MENU_SPRITES.stat)}>${waiting ? giftBox('gg-choice-sticker') : pouchIcon('gg-choice-sticker')}
    <span><strong>Wonder Pouch</strong><small>${esc(detail)}</small></span></button>`;
}

export function pager(prefix: string, page: number, count: number): string {
  if (count <= 1) return '';
  return `<div class="gg-pager" role="group" aria-label="Pages">
    <button type="button" data-action="${prefix}-prev" aria-label="Previous page"${page === 0 ? ' disabled' : ''}></button>
    <span aria-live="polite">Page ${page + 1} of ${count}</span>
    <button type="button" data-action="${prefix}-next" aria-label="Next page"${page + 1 === count ? ' disabled' : ''}></button></div>`;
}

export function pauseTabs(game: Game): readonly PauseTab[] {
  if (game.party.match) return [];
  return game.keepsakes || game.toys?.available || canUnlockGlide(game) ? PAUSE_TABS : ['Island', 'Modes'];
}

function canUnlockGlide(game: Game): boolean {
  return !game.rules.unlocks.isUnlocked('glide') && game.rules.wallet.coins >= TUNING.progression.unlockCosts.glide;
}

/** The job book card says what you are doing now, or who still needs help. */
function jobsChoice(game: Game, gamepad: boolean): string {
  const { missions } = game, { active } = missions, detail = active ? active.title : `${missions.jobsDone} of ${JOB_TOTAL} jobs done`;
  return `<button type="button" class="gg-choice" data-action="missions" ${menuSkin(MENU_SPRITES.stat)}><img class="gg-choice-sticker" alt="" src="${publicAssetUrl('assets/ui/missions/faces/marnie.webp')}" draggable="false">
    <span><strong>Job book</strong><small>${esc(detail)}${gamepad ? '' : ' · Y'}</small></span></button>`;
}
export function pauseBody(game: Game, settings: GameSettings, tab: PauseTab, gamepad: boolean): string {
  const district = game.districtAt?.(game.goat.torso.translation());
  const round = game.party.match;
  const gig = game.gigs.active?.status === 'running' ? game.gigs.active : null;
  const ride = game.travel?.active;
  const trial = game.travel?.trials.active;
  const tabs = pauseTabs(game);
  const place = district?.name ?? 'Billy Isle';
  const session = round ? game.party.title : gig ? gig.setup.info.title : trial ? TRAVEL_TRIALS[trial.id].title : ride ? RIDES[ride].name : 'Free roam';
  const canTravel = game.travelAvailable && !ride;
  let cards: string;
  if (round) {
    cards = choice('leave-party', 'Leave round', 'Return to free roam', HUD_SPRITES.goatBilly);
  } else if (tab === 'Gear') {
    cards = (game.keepsakes ? choice('keepsakes', 'Wardrobe & keepsakes', gamepad ? 'Costumes and gear' : 'O · Costumes and gear') : '') +
      (game.toys?.available && !ride ? choice('toybox', 'Toy box', TOYS[game.toys.index]!.name + ' equipped') : '') +
      (game.form ? `<button type="button" class="gg-choice" data-action="switch-form" ${menuSkin(MENU_SPRITES.stat)}>
        ${game.form==='goat' ? '<img alt="" class="gg-choice-sticker" src="'+romanPortrait+'">' : hudSpriteImage(HUD_SPRITES.goatBilly,'gg-choice-sticker')}
        <span><strong>Switch to ${game.form==='goat'?'Roman':'Goat'}</strong><small>${gamepad?'D-pad down':'H'} · Magic hiccup</small></span></button>` : '') +
      (canUnlockGlide(game) ? choice('unlock-glide', 'Unlock glide', TUNING.progression.unlockCosts.glide + ' Cud Coins', HUD_SPRITES.cudCoin) : '');
  } else if (tab === 'Modes') {
    cards = choice('party', 'Party modes', '3 rounds to choose from', HUD_SPRITES.goatGigga) +
      (game.ambientLifeEnabled ? choice('season', game.season === 'winter' ? 'Summer free roam' : 'Winter free roam',
        'Switch season', HUD_SPRITES.markerTreePine) : '');
  } else {
    cards = (game.missions ? jobsChoice(game, gamepad) : '') + choice('guide', 'Field guide', game.exploration.collected.size + ' / ' + game.island.relics.length + ' relics') +
      (game.winterlight && !gig && !ride ? `<button type="button" class="gg-choice" data-action="winterlight" ${menuSkin(MENU_SPRITES.stat)}>
        ${rewardIcon('north-star-beacon', 'gg-choice-sticker')}<span><strong>Winterlight Festival</strong><small>Play in the snow · N</small></span></button>` : '') +
      (game.wonders && game.winterlight?.active && !gig && !ride ? wonderChoice(game) : '') +
      (canTravel ? choice('travel', 'Island travel', stationIds.length + ' departures') : '') +
      (ride ? choice('return-station', 'Return to station', RIDES[ride].port, HUD_SPRITES.mapPin) : '') +
      (gig ? choice('abandon-gig', 'Abandon gig', gig.setup.info.title, HUD_SPRITES.gigCard) : '');
  }
  // Resume keeps the saturated gold at rest; the pale default art read as a disabled button.
  const resumeSkin = `${menuSkin(MENU_SPRITES.yellowHover)} data-sprite-normal="${MENU_SPRITES.yellowHover}"` +
    ` data-sprite-hover="${MENU_SPRITES.yellowHover}" data-sprite-pressed="${MENU_SPRITES.yellowPressed}"`;
  return `<div class="gg-pause-scene" style="--district-art:url('${guideArt(district?.id ?? 'hoofington')}')">
    <div class="gg-pause-context"><span class="gg-pause-mode">${esc(session)}</span><h2 id="gg-panel-title">Paused</h2></div>
    <img class="gg-pause-billy" alt="" src="${pauseBilly}" draggable="false">
    <div class="gg-pause-location"><strong>${esc(place)}</strong><small>${weatherCaption(islandWeather(game.physics.time, game.season ?? settings.season))}</small></div>
    <button type="button" class="gg-resume" data-action="resume" ${resumeSkin}><span>Resume</span><kbd aria-hidden="true">${gamepad ? 'Start' : 'Esc'}</kbd></button></div>
    <div class="gg-pause-desk" style="--pause-icons:url('${pauseIcons}')"><div class="gg-pause-balance">${hudSpriteImage(HUD_SPRITES.cudCoin, '')}${game.rules.wallet.coins.toLocaleString()} Cud Coins</div>
      ${tabs.length ? sectionTabs('Pause sections', tabs, tab) : ''}
      <div class="gg-pause-choices${round ? ' gg-pause-round' : ''}" data-nav-grid${tabs.length ? ` id="gg-section-content" role="tabpanel" aria-labelledby="gg-section-${tabs.indexOf(tab)}"` : ''}>${cards}</div>
      <div class="gg-utility"><button type="button" data-action="settings">Controls &amp; settings</button>
        <button type="button" data-action="title">Quit to title</button></div></div>`;
}

export function travelRides(tab: TravelTab) {
  return tab === 'Midway rides' ? fairIds : stationIds.filter(id => !isMidway(id));
}

export function travelBody(game: Game, tab: TravelTab, page: number, origin: string): string {
  const rides = travelRides(tab);
  const cards = rides.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(id => {
    const ride = RIDES[id];
    const index = RIDE_PORTRAIT[id];
    return `<button type="button" class="gg-departure" data-action="ride-${id}" ${menuSkin(MENU_SPRITES.stat)}>
      <i class="gg-ride-portrait" aria-hidden="true" style="background-position:${index % 4 * 100 / 3}% ${Math.floor(index / 4) * 50}%"></i>
      <span class="gg-ride-copy"><strong>${esc(ride.name)}</strong><small>${esc(ride.port)}</small><span>${esc(ride.hint)}</span></span></button>`;
  }).join('');
  return `<header class="gg-panel-head gg-travel-head"><h2 id="gg-panel-title">Island travel</h2>
    ${backButton('Back to ' + origin)}${sectionTabs('Departures', TRAVEL_TABS, tab)}</header>
    <div id="gg-section-content" role="tabpanel" aria-labelledby="gg-section-${TRAVEL_TABS.indexOf(tab)}" class="gg-catalog-body">
      <div class="gg-departures" data-nav-grid style="--ride-portraits:url('${ridePortraits}')">${cards}</div></div>
    <div class="gg-utility gg-travel-links">${game.post?.routes.length ? '<button type="button" data-action="post">Island Post</button>' : ''}
      ${pager('rides', page, Math.ceil(rides.length / PAGE_SIZE))}
      <button type="button" data-action="trials">Travel trials</button></div>`;
}

export function toyBody(index: number, origin: string, gamepad: boolean, owns: (id: ToyId) => boolean = () => true): string {
  return `${panelHead('Toy box', 'Back to ' + origin)}<div class="gg-catalog-body">
    <p class="gg-catalog-intro">Choose a toy to equip and return to play. Press ${gamepad ? 'D-pad up' : 'X'} to use it.</p>
    <div class="gg-toy-catalog" data-nav-grid>${TOYS.map((toy, i) => {
      const locked = !owns(toy.id);
      return `<button type="button" class="gg-toy-card" data-action="toy-${i}" aria-pressed="${i === index}"${locked ? ' aria-disabled="true" data-locked' : ''}>
        <i aria-hidden="true" style="background:${toyIconBackground(i)}"></i>
        <span><strong>${esc(locked ? 'Mystery toy' : toy.name)}</strong><small>${esc(locked ? GIFT_TOYS[toy.id] ?? 'Locked' : toy.hint)}</small>${
          i === index ? '<b class="gg-equipped">Equipped</b>' : locked ? '<b class="gg-equipped">Locked</b>' : ''}</span></button>`;
    }).join('')}</div></div>`;
}

export const SHELVES = { costumes: 'Costumes', head: 'Headwear', neck: 'Neckwear', back: 'Back gear', artifacts: 'Artifacts' } as const;
export type Shelf = keyof typeof SHELVES;
export function shelfFor(id: ItemId): Shelf { return WEARABLES.find(item => item.id === id)?.slot ?? 'artifacts'; }
export function shelfItems(shelf: Shelf) {
  if (shelf === 'costumes') return WEARABLES.filter(item => isCostume(item.id));
  return shelf === 'artifacts' ? ARTIFACTS : WEARABLES.filter(item => item.slot === shelf);
}
