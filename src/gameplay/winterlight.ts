import type { PoiId } from '../world/types';
import { PARCELS, readParcels, unwrap, type ParcelPrize, type ParcelSave, type SnowPal } from './snow-pals';

/** Calendar activation is deliberately separate from the save. Changing the clock or
 * leaving the event never resets earned progress or makes a reward payable again. */
export type WinterlightMode = 'auto' | 'on' | 'off';
export function isWinterlightActive(now = new Date(), mode: WinterlightMode = 'auto'): boolean {
  if (mode === 'on') return true;
  if (mode === 'off' || !Number.isFinite(now.getTime())) return false;
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
}

export const WINTERLIGHT_TITLE = 'Winterlight Festival';
export const WINTERLIGHT_PICKUP_REWARD = 3;
export type WinterlightQuestId = 'snowman' | 'decorations' | 'presents' | 'finale';
export type WinterlightItemKind = 'snowball' | 'ornament' | 'present';
export type WinterlightStationId = 'snowman' | 'hoofington-lights' | 'downtown-lights' | 'boardwalk-lights' |
  'hoofington-gifts' | 'downtown-gifts' | 'boardwalk-gifts' | 'winterlight-tree';
export type SnowmanStage = 0 | 1 | 2 | 3;

export interface WinterlightItem {
  /** Content identity stays stable when a district is rebuilt or a safe site moves. */
  readonly id: string;
  readonly kind: WinterlightItemKind;
  readonly district: PoiId;
  readonly title: string;
  readonly hint: string;
  readonly destination: WinterlightStationId;
}
export interface WinterlightStation {
  readonly id: WinterlightStationId;
  readonly kind: 'snowman' | 'decorations' | 'delivery' | 'finale';
  readonly district: PoiId;
  readonly title: string;
  readonly hint: string;
}

export const WINTERLIGHT_STATIONS: readonly WinterlightStation[] = [
  { id: 'snowman', kind: 'snowman', district: 'hoofington', title: 'The Great Snowgoat',
    hint: 'Bring four snowballs to the Hoofington workshop. Bleat to build the next part of the giant snowman.' },
  { id: 'hoofington-lights', kind: 'decorations', district: 'hoofington', title: 'Hoofington Christmas lights',
    hint: 'Return the farm ribbon, woodland star and reservoir bauble. Bleat to restore the village lights.' },
  { id: 'downtown-lights', kind: 'decorations', district: 'downtown-bleatsville', title: 'Bleatsville Christmas lights',
    hint: 'Return the brass bell, freight lantern and mountain star. Bleat to brighten the high street.' },
  { id: 'boardwalk-lights', kind: 'decorations', district: 'baa-ardwalk', title: 'Baa-ardwalk Christmas lights',
    hint: 'Return the glass float, keeper’s bell and candy ribbon. Bleat to restore the seaside lights.' },
  { id: 'hoofington-gifts', kind: 'delivery', district: 'hoofington', title: 'Hoofington giving tree',
    hint: 'Bring the farm and woodland parcels to the giving tree. Bleat to deliver a little Christmas kindness.' },
  { id: 'downtown-gifts', kind: 'delivery', district: 'downtown-bleatsville', title: 'Bleatsville giving tree',
    hint: 'Bring the market and crane-crew parcels to the giving tree. Bleat to make the delivery.' },
  { id: 'boardwalk-gifts', kind: 'delivery', district: 'baa-ardwalk', title: 'Baa-ardwalk giving tree',
    hint: 'Bring the seaside and lighthouse parcels to the giving tree. Bleat to send them home.' },
  { id: 'winterlight-tree', kind: 'finale', district: 'downtown-bleatsville', title: 'The Winterlight Tree',
    hint: 'Finish the three festival missions, then gather by the great tree in Downtown and give it your biggest baa.' },
];

/** The placement adapter chooses accessible, dry sites within these districts.
 * Hints describe the district, never an unverified roof, cave, or occupied prop. */
export const WINTERLIGHT_ITEMS: readonly WinterlightItem[] = [
  { id: 'snowball-farm-1', kind: 'snowball', district: 'hoofington', title: 'First flurry', hint: 'A little snowball is tucked around Hoofington.', destination: 'snowman' },
  { id: 'snowball-farm-2', kind: 'snowball', district: 'hoofington', title: 'Farmyard powder', hint: 'Search the quiet edges of Hoofington.', destination: 'snowman' },
  { id: 'snowball-farm-3', kind: 'snowball', district: 'hoofington', title: 'Village snowball', hint: 'There is more fresh powder around the village.', destination: 'snowman' },
  { id: 'snowball-farm-4', kind: 'snowball', district: 'hoofington', title: 'One for the belly', hint: 'A fourth snowball is waiting in Hoofington.', destination: 'snowman' },
  { id: 'snowball-pines-1', kind: 'snowball', district: 'whispering-pines', title: 'Pinecone powder', hint: 'Explore the snowy paths of Whispering Pines.', destination: 'snowman' },
  { id: 'snowball-pines-2', kind: 'snowball', district: 'whispering-pines', title: 'Woodland flurry', hint: 'Whispering Pines has another hidden snowball.', destination: 'snowman' },
  { id: 'snowball-boardwalk-1', kind: 'snowball', district: 'baa-ardwalk', title: 'Seaside snow', hint: 'Follow the dry shore around the Baa-ardwalk.', destination: 'snowman' },
  { id: 'snowball-boardwalk-2', kind: 'snowball', district: 'baa-ardwalk', title: 'Saltwater snowball', hint: 'A chilly little treasure is waiting around the Baa-ardwalk.', destination: 'snowman' },
  { id: 'snowball-downtown-1', kind: 'snowball', district: 'downtown-bleatsville', title: 'High-street flurry', hint: 'Search the open corners of Downtown Bleatsville.', destination: 'snowman' },
  { id: 'snowball-downtown-2', kind: 'snowball', district: 'downtown-bleatsville', title: 'Market snowball', hint: 'Downtown has more snow than the shopkeepers ordered.', destination: 'snowman' },
  { id: 'snowball-dam', kind: 'snowball', district: 'the-dam', title: 'Reservoir powder', hint: 'Look on dry ground around the Dam.', destination: 'snowman' },
  { id: 'snowball-mountain', kind: 'snowball', district: 'mt-gigga', title: 'Mountain flurry', hint: 'The slopes around Mt. Gigga hold the last kind of powder.', destination: 'snowman' },
  { id: 'ornament-farm-ribbon', kind: 'ornament', district: 'hoofington', title: 'Farm ribbon', hint: 'A runaway red ribbon landed in Hoofington.', destination: 'hoofington-lights' },
  { id: 'ornament-woodland-star', kind: 'ornament', district: 'whispering-pines', title: 'Woodland star', hint: 'The village star blew into Whispering Pines.', destination: 'hoofington-lights' },
  { id: 'ornament-reservoir-bauble', kind: 'ornament', district: 'the-dam', title: 'Reservoir bauble', hint: 'A golden bauble made it all the way to the Dam.', destination: 'hoofington-lights' },
  { id: 'ornament-brass-bell', kind: 'ornament', district: 'downtown-bleatsville', title: 'Brass bell', hint: 'A high-street bell has gone missing in Downtown.', destination: 'downtown-lights' },
  { id: 'ornament-freight-lantern', kind: 'ornament', district: 'crane-yard', title: 'Freight lantern', hint: 'Search Crane Yard for a lantern from the festival shipment.', destination: 'downtown-lights' },
  { id: 'ornament-mountain-star', kind: 'ornament', district: 'mt-gigga', title: 'Mountain star', hint: 'One of the gold stars drifted toward Mt. Gigga.', destination: 'downtown-lights' },
  { id: 'ornament-glass-float', kind: 'ornament', district: 'baa-ardwalk', title: 'Christmas glass float', hint: 'The Baa-ardwalk is missing a sparkling glass decoration.', destination: 'boardwalk-lights' },
  { id: 'ornament-keepers-bell', kind: 'ornament', district: 'old-lighthouse', title: 'Keeper’s bell', hint: 'A brass decoration is waiting around the Old Lighthouse.', destination: 'boardwalk-lights' },
  { id: 'ornament-candy-ribbon', kind: 'ornament', district: 'crane-yard', title: 'Candy ribbon', hint: 'A striped ribbon escaped the delivery in Crane Yard.', destination: 'boardwalk-lights' },
  { id: 'present-farm', kind: 'present', district: 'hoofington', title: 'A parcel for the farm', hint: 'Find the misplaced Christmas parcel in Hoofington.', destination: 'hoofington-gifts' },
  { id: 'present-woodland', kind: 'present', district: 'whispering-pines', title: 'A woolly surprise', hint: 'A parcel of warm winter wool is lost in Whispering Pines.', destination: 'hoofington-gifts' },
  { id: 'present-market', kind: 'present', district: 'downtown-bleatsville', title: 'Market-day kindness', hint: 'The Downtown giving tree is waiting for this local parcel.', destination: 'downtown-gifts' },
  { id: 'present-crew', kind: 'present', district: 'crane-yard', title: 'Off-shift surprise', hint: 'Someone in Crane Yard left a Christmas delivery behind.', destination: 'downtown-gifts' },
  { id: 'present-seaside', kind: 'present', district: 'baa-ardwalk', title: 'Seaside surprise', hint: 'A bright parcel is waiting on dry ground at the Baa-ardwalk.', destination: 'boardwalk-gifts' },
  { id: 'present-lighthouse', kind: 'present', district: 'old-lighthouse', title: 'A light for home', hint: 'The keeper’s Christmas parcel is lost near the Old Lighthouse.', destination: 'boardwalk-gifts' },
];

const QUESTS: readonly WinterlightQuestId[] = ['snowman', 'decorations', 'presents', 'finale'];
const SNOWMAN_REWARDS = [20, 30, 50] as const;
const ITEM_BY_ID = new Map(WINTERLIGHT_ITEMS.map(item => [item.id, item]));
const STATION_BY_ID = new Map(WINTERLIGHT_STATIONS.map(station => [station.id, station]));
const itemsFor = (id: WinterlightStationId) => WINTERLIGHT_ITEMS.filter(item => item.destination === id);
const questKind = (id: WinterlightQuestId): WinterlightItemKind | null =>
  id === 'snowman' ? 'snowball' : id === 'decorations' ? 'ornament' : id === 'presents' ? 'present' : null;
const stationsFor = (id: WinterlightQuestId) => WINTERLIGHT_STATIONS.filter(station =>
  id === 'snowman' ? station.kind === 'snowman' : id === 'decorations' ? station.kind === 'decorations' :
    id === 'presents' ? station.kind === 'delivery' : station.kind === 'finale');

export interface WinterlightSave {
  parcels?: ParcelSave;
  version: 1;
  collected: string[];
  snowmanStage: SnowmanStage;
  completedStations: WinterlightStationId[];
  selectedQuest: WinterlightQuestId;
}
export interface WinterlightQuest {
  id: WinterlightQuestId;
  title: string;
  description: string;
  objective: string;
  progress: number;
  total: number;
  complete: boolean;
  available: boolean;
  /** Milestone rewards; individual finds also earn WINTERLIGHT_PICKUP_REWARD. */
  reward: number;
  clue: string;
  /** All pieces for the next stop are in hand. */
  ready?: boolean;
}
export interface WinterlightTarget { kind: 'collectible' | 'station'; id: string }
export interface WinterlightSnapshot {
  parcels?: ParcelSave;
  quests: WinterlightQuest[];
  selectedQuest: WinterlightQuestId;
  snowmanStage: SnowmanStage;
  restoredTowns: PoiId[];
  deliveredTowns: PoiId[];
  collectedIds: string[];
  complete: boolean;
}
export interface WinterlightChange {
  heading: string;
  title: string;
  detail: string;
  reward: number;
  kind: 'pickup' | 'snowman' | 'decorations' | 'delivery' | 'finale';
  id: string;
}

function stringSet(raw: unknown): Set<string> {
  return new Set(Array.isArray(raw) ? raw.filter((value): value is string => typeof value === 'string') : []);
}

/** An absent field is an older save, not an error. Unknown IDs, duplicates and
 * impossible turn-ins are discarded; restoration never emits coin rewards. */
export function readWinterlightSave(raw?: unknown): WinterlightSave {
  const value = raw && typeof raw === 'object' ? raw as Partial<WinterlightSave> : {};
  // A future schema must not be interpreted as the current schema by accident.
  const compatible = value.version === undefined || value.version === 1;
  const found = stringSet(compatible ? value.collected : undefined);
  const collected = WINTERLIGHT_ITEMS.filter(item => found.has(item.id)).map(item => item.id);
  const valid = new Set(collected);
  const snowballs = WINTERLIGHT_ITEMS.filter(item => item.kind === 'snowball' && valid.has(item.id)).length;
  const stage = compatible && typeof value.snowmanStage === 'number' && Number.isInteger(value.snowmanStage)
    ? Math.max(0, Math.min(3, value.snowmanStage, Math.floor(snowballs / 4))) as SnowmanStage : 0;
  const claimed = stringSet(compatible ? value.completedStations : undefined);
  const completedStations = WINTERLIGHT_STATIONS.filter(station =>
    station.kind !== 'snowman' && station.kind !== 'finale' && claimed.has(station.id) &&
    itemsFor(station.id).every(item => valid.has(item.id))).map(station => station.id);
  if (stage === 3 && completedStations.length === 6 && claimed.has('winterlight-tree')) {
    completedStations.push('winterlight-tree');
  }
  let selectedQuest = compatible && QUESTS.includes(value.selectedQuest as WinterlightQuestId)
    ? value.selectedQuest! : 'snowman';
  if (selectedQuest === 'finale' && (stage !== 3 || completedStations.length < 6)) selectedQuest = 'snowman';
  const parcels = compatible ? readParcels(value.parcels) : undefined;
  return { version: 1, collected, snowmanStage: stage, completedStations, selectedQuest, ...(parcels && { parcels }) };
}

/** Rules and content only. The Game adapter supplies proximity, free-roam gating,
 * save persistence and a single wallet credit for each returned change. */
export class WinterlightEvent {
  private readonly opened: Set<string>;
  private readonly pals: SnowPal[];
  private companion?: SnowPal;

  hasOpened(id: string): boolean { return this.opened.has(id); }
  get equippedPal(): SnowPal | undefined { return this.companion; }
  equipPal(pal?: SnowPal): boolean {
    if ((pal && !this.pals.includes(pal)) || this.companion === pal) return false;
    this.companion = pal;
    this.revision++;
    return true;
  }
  openParcel(id: string, roll = Math.random): ParcelPrize | undefined {
    const parcel = PARCELS.find(p => p.id === id);
    if (!parcel || this.opened.has(id)) return;
    const prize = unwrap(parcel, this.pals, roll);
    this.opened.add(id);
    if (prize.pal) {
      this.pals.push(prize.pal);
      this.companion = prize.pal;
    }
    this.revision++;
    return prize;
  }
  private parcelState(): { parcels?: ParcelSave } {
    return this.opened.size ? { parcels: { opened: [...this.opened].sort(), pals: [...this.pals], equipped: this.companion } } : {};
  }
  private readonly found: Set<string>;
  private readonly completed: Set<WinterlightStationId>;
  private stage: SnowmanStage;
  private selected: WinterlightQuestId;
  revision = 0;

  constructor(saved?: unknown) {
    const clean = readWinterlightSave(saved);
    this.opened = new Set(clean.parcels?.opened);
    this.pals = clean.parcels?.pals ?? [];
    this.companion = clean.parcels?.equipped;
    this.found = new Set(clean.collected);
    this.completed = new Set(clean.completedStations);
    this.stage = clean.snowmanStage;
    this.selected = clean.selectedQuest;
  }

  get snowmanStage(): SnowmanStage { return this.stage; }
  get selectedQuest(): WinterlightQuestId { return this.selected; }
  get complete(): boolean { return this.completed.has('winterlight-tree'); }
  get collectedIds(): ReadonlySet<string> { return this.found; }
  hasCollected(id: string): boolean { return this.found.has(id); }
  hasCompletedStation(id: WinterlightStationId): boolean {
    return id === 'snowman' ? this.stage === 3 : this.completed.has(id);
  }
  count(kind: WinterlightItemKind): number {
    return WINTERLIGHT_ITEMS.reduce((n, item) => n + (item.kind === kind && this.found.has(item.id) ? 1 : 0), 0);
  }
  get finaleReady(): boolean {
    return this.stage === 3 && WINTERLIGHT_STATIONS.every(station =>
      station.kind === 'snowman' || station.kind === 'finale' || this.completed.has(station.id));
  }

  track(id: WinterlightQuestId): boolean {
    if (!QUESTS.includes(id) || (id === 'finale' && !this.finaleReady)) return false;
    if (this.selected !== id) { this.selected = id; this.revision++; }
    return true;
  }

  collect(id: string): WinterlightChange | null {
    const item = ITEM_BY_ID.get(id);
    if (!item || this.found.has(id)) return null;
    this.found.add(id); this.revision++;
    return { kind: 'pickup', id, reward: WINTERLIGHT_PICKUP_REWARD,
      heading: item.kind === 'snowball' ? 'You found a snowball!' : item.kind === 'ornament' ? 'A little sparkle!' : 'A present for a friend!',
      title: item.title,
      detail: `+${WINTERLIGHT_PICKUP_REWARD} Cud Coins` };
  }

  interact(id: WinterlightStationId): WinterlightChange | null {
    const station = STATION_BY_ID.get(id);
    if (!station || this.hasCompletedStation(id)) return null;
    let change: WinterlightChange;
    if (id === 'snowman') {
      if (this.stage === 3) return null;
      if (this.count('snowball') < (this.stage + 1) * 4) return null;
      const reward = SNOWMAN_REWARDS[this.stage]!;
      this.stage = (this.stage + 1) as SnowmanStage;
      const moments = [
        ['A very big beginning', 'Look at that big snowy belly!'],
        ['Somebody needs a scarf', 'Now he’s warm and snug!'],
        ['Meet Sir Snow-a-Lot', 'You gave him a goatish grin!'],
      ] as const;
      const moment = moments[this.stage - 1]!;
      change = { kind: 'snowman', id, reward, heading: this.stage === 3 ? 'You built a Snowgoat!' : 'Look at him grow!',
        title: moment[0], detail: `${moment[1]} · +${reward} Cud Coins` };
    } else if (id === 'winterlight-tree') {
      if (!this.finaleReady) return null;
      this.completed.add(id);
      change = { kind: 'finale', id, reward: 125, heading: 'Winterlight Festival complete', title: 'A very merry Baa-mas!',
        detail: 'The great star is shining. You brought Christmas back to Billy Isle! · +125 Cud Coins' };
    } else {
      if (!itemsFor(id).every(item => this.found.has(item.id))) return null;
      this.completed.add(id);
      const delivery = station.kind === 'delivery';
      change = { kind: delivery ? 'delivery' : 'decorations', id, reward: 25,
        heading: delivery ? 'You made two neighbours smile!' : 'You lit up the town!', title: station.title,
        detail: `${delivery ? 'Both presents are home.' : 'Look at those lights twinkle!'} · +25 Cud Coins` };
    }
    this.revision++;
    // Keep the journal useful after a turn-in: finishing a mission moves its pin
    // to the next incomplete mission, but unrelated finds never steal a pin.
    if (this.questComplete(this.selected)) {
      this.selected = QUESTS.find(quest => !this.questComplete(quest)) ?? 'finale';
    }
    return change;
  }

  /** Ready turn-ins take priority. The adapter may select the closest returned
   * target using the shared world layout; no rendering coordinates live here. */
  targets(id: WinterlightQuestId = this.selected): WinterlightTarget[] {
    if (!QUESTS.includes(id) || this.questComplete(id)) return [];
    if (id === 'finale') return this.finaleReady ? [{ kind: 'station', id: 'winterlight-tree' }] : [];
    if (id === 'snowman' && this.count('snowball') >= (this.stage + 1) * 4) return [{ kind: 'station', id: 'snowman' }];
    const ready = stationsFor(id).filter(station => station.kind !== 'snowman' && !this.completed.has(station.id) &&
      itemsFor(station.id).every(item => this.found.has(item.id)));
    if (ready.length) return ready.map(station => ({ kind: 'station', id: station.id }));
    const kind = questKind(id);
    return WINTERLIGHT_ITEMS.filter(item => item.kind === kind && !this.found.has(item.id))
      .map(item => ({ kind: 'collectible', id: item.id }));
  }
  target(id: WinterlightQuestId = this.selected): WinterlightTarget | null { return this.targets(id)[0] ?? null; }

  stationHint(id: WinterlightStationId): string {
    const station = STATION_BY_ID.get(id);
    if (!station) return '';
    if (this.hasCompletedStation(id)) return id === 'snowman'
      ? 'Sir Snow-a-Lot says: have yourself a merry little Baa-mas.'
      : id === 'winterlight-tree' ? 'Billy Isle is glowing. Merry Christmas, little goat!' : 'Christmas is back here. Thank you, little goat!';
    if (id === 'snowman') {
      const held = this.count('snowball') - this.stage * 4;
      return held >= 4 ? 'Bleat to roll four snowballs into the next part of Sir Snow-a-Lot.'
        : `Bring ${4 - held} more snowball${4 - held === 1 ? '' : 's'} for the next part of the giant snowman.`;
    }
    if (id === 'winterlight-tree') return this.finaleReady
      ? 'Everything is ready. Bleat to light the great Winterlight Tree!'
      : 'Build the giant snowman, restore all three towns and deliver every parcel to light the great tree.';
    const missing = itemsFor(id).filter(item => !this.found.has(item.id));
    return missing.length ? `Still missing: ${missing.map(item => item.title).join(', ')}.`
      : station.kind === 'delivery' ? 'Both parcels are safe. Bleat to place them beneath the giving tree.'
        : 'All three decorations are safe. Bleat to bring this town’s lights to life.';
  }

  private questComplete(id: WinterlightQuestId): boolean {
    return id === 'snowman' ? this.stage === 3 : id === 'finale' ? this.complete :
      stationsFor(id).every(station => this.completed.has(station.id));
  }

  snapshot(): WinterlightSnapshot {
    const restoredTowns = WINTERLIGHT_STATIONS.filter(s => s.kind === 'decorations' && this.completed.has(s.id)).map(s => s.district);
    const deliveredTowns = WINTERLIGHT_STATIONS.filter(s => s.kind === 'delivery' && this.completed.has(s.id)).map(s => s.district);
    const clue = (id: WinterlightQuestId): string => {
      const target = this.target(id);
      return target?.kind === 'collectible' ? ITEM_BY_ID.get(target.id)!.hint : target?.kind === 'station'
        ? this.stationHint(target.id as WinterlightStationId) : 'A little kindness goes a long way. Merry Christmas!';
    };
    const snowballCount = this.count('snowball'), held = snowballCount - this.stage * 4;
    const quests: WinterlightQuest[] = [
      { id: 'snowman', title: 'Snowman of Gigga Proportions',
        description: 'Find twelve hidden snowballs across Billy Isle, then bring them to Hoofington in bundles of four. Build a giant snowman with a very goatish grin.',
        // The tracker's tally already counts snowballs; the objective names the next step only.
        objective: this.stage === 3 ? 'Sir Snow-a-Lot is ready for Christmas!' : held >= 4
          ? `Return to the Hoofington workshop to build stage ${this.stage + 1} of 3`
          : `Find ${4 - held} more snowball${4 - held === 1 ? '' : 's'} for stage ${this.stage + 1} of 3`,
        progress: snowballCount, total: 12, complete: this.stage === 3, available: true, reward: 100, clue: clue('snowman') },
      { id: 'decorations', title: 'The Great Tinsel Tangle',
        description: 'A December gust scattered the festival decorations. Recover nine keepsakes and restore the lights in Hoofington, Downtown and the Baa-ardwalk.',
        objective: restoredTowns.length === 3 ? 'All three towns are glowing again!' : restoredTowns.length
          ? `${restoredTowns.length} of 3 towns glowing again` : 'Find the scattered decorations and relight each town',
        progress: this.count('ornament'), total: 9, complete: restoredTowns.length === 3, available: true, reward: 75, ready: this.target('decorations')?.kind === 'station', clue: clue('decorations') },
      { id: 'presents', title: 'Special Baa-livery',
        description: 'Six Christmas parcels bounced out of the delivery sleigh. Find them, then return each pair to its town’s giving tree. No wrapping paper was eaten. Probably.',
        objective: deliveredTowns.length === 3 ? 'Every parcel is home for Christmas!' : deliveredTowns.length
          ? `${deliveredTowns.length} of 3 giving trees filled` : 'Find the lost parcels and bring each pair to its town',
        progress: this.count('present'), total: 6, complete: deliveredTowns.length === 3, available: true, reward: 75, ready: this.target('presents')?.kind === 'station', clue: clue('presents') },
      { id: 'finale', title: 'One Glorious Christmas Baa',
        description: 'A snowman, three glowing towns and a little kindness. Gather at the great tree in Downtown and fill the island with Christmas light.',
        objective: this.complete ? 'Winterlight is shining. Merry Christmas, Billy Isle!' : this.finaleReady
          ? 'Bleat at the great Winterlight Tree in Downtown' : 'Complete the three festival missions to prepare the tree lighting',
        progress: this.complete ? 1 : 0, total: 1, complete: this.complete, available: this.finaleReady, reward: 125,
        clue: this.finaleReady ? clue('finale') : 'The tree will be ready when your snowman, decorations and deliveries are complete.' },
    ];
    return { ...this.parcelState(), quests, selectedQuest: this.selected, snowmanStage: this.stage, restoredTowns, deliveredTowns,
      collectedIds: WINTERLIGHT_ITEMS.filter(item => this.found.has(item.id)).map(item => item.id), complete: this.complete };
  }

  toJSON(): WinterlightSave {
    return { ...this.parcelState(), version: 1, collected: WINTERLIGHT_ITEMS.filter(item => this.found.has(item.id)).map(item => item.id),
      snowmanStage: this.stage, completedStations: WINTERLIGHT_STATIONS.filter(s => this.completed.has(s.id)).map(s => s.id),
      selectedQuest: this.selected };
  }
}
