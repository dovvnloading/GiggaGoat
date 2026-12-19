import { CANE_SHAKES, CRITTERS, JAMBOREE_GAMES, JAMBOREE_TITLE, JamboreeLedger, SWEET_KINDS, jamboreeGame,
  type Critter, type JamboreeChange, type JamboreeGameId, type JamboreeSnapshot, type SweetKind } from '../gameplay/jamboree';
import { createJamboreeGames, type GameCueType, type GameInput, type JamboreeGame } from '../gameplay/jamboree-games';
import { SNOW_PALS } from '../gameplay/snow-pals';
import { mulberry32 } from '../gameplay/winterlight-wonders';
import { jamboreeGroundView, placeJamboree, type CaneSite, type JamboreeGameSite, type JamboreeLayout,
  type SweetSite } from '../world/jamboree-layout';
import { winterlightGround } from '../world/winterlight-layout';
import { wonderLocalToWorld, wonderWorldToLocal, type WonderLayout } from '../world/wonder-layout';
import type { IslandData, Vec2, Vec3 } from '../world/types';
import type { HappeningMessage } from './IslandHappenings';
import type { WinterlightFestival } from './WinterlightFestival';

export type JamboreeCueType = 'open' | 'sweet' | 'stocking' | 'set' | 'shower' | 'shower-catch' | 'conga' | 'conga-boop' |
  'conga-clear' | 'cane-sprout' | 'cane-shake' | 'critter' | 'game' | 'round' | 'stamp' | 'gold' | 'champion' | 'host';
export interface JamboreeCue {
  type: JamboreeCueType;
  position: Vec3;
  time: number;
  kind?: SweetKind;
  critter?: Critter;
  game?: JamboreeGameId;
  /** For `game` cues: what just happened inside the round. */
  cue?: GameCueType;
  note?: number;
}
export interface JamboreeGuide { id: string; label: string; position: Vec3; scale: number }
/** The giant themed cane that is out right now, waiting to be shaken. */
export interface SproutedCane { site: CaneSite; shakes: number; sproutedAt: number; shookAt: number }
export interface ShowerDrop { x: number; y: number; z: number; landAt: number; style: number; taken?: number }
/** A Sweet Shower: wrapped sweets fall around the goat and wait to be gobbled. */
export interface SweetShower { start: number; until: number; drops: ShowerDrop[]; caught: number }
/** A Cookie Conga: a line of gingerbread dancers circling a clearing. Tag them all! */
export interface CookieConga {
  centre: Vec3; radius: number; start: number; until: number;
  /** When each dancer was tagged; -Infinity while still dancing. */
  tagged: number[];
  clearedAt?: number;
}
export interface JamboreeView extends JamboreeSnapshot {
  /** The Snowgoat is finished, so the Jamboree is on. */
  open: boolean;
  crittersAwake: boolean;
  pals: number;
  palsNeeded: number;
  /** The critter whose cane is out now, and where. */
  cane?: { critter: Critter; district: string };
  /** Games that found room on this island. */
  placed: JamboreeGameId[];
}

export const CONGA = { dancers: 8, radius: 4.2, speed: .55, seconds: 45, coins: 2, bonus: 10 } as const;
export const SHOWER = { drops: 16, seconds: 34, fall: 1.6 } as const;
/** Where a conga dancer is, in world metres. The dance is a pure function of the clock. */
export function congaSpot(conga: CookieConga, dancer: number, time: number): { x: number; z: number; yaw: number } {
  const angle = dancer / conga.tagged.length * Math.PI * 2 + (time - conga.start) * CONGA.speed;
  return { x: conga.centre.x + Math.sin(angle) * conga.radius, z: conga.centre.z + Math.cos(angle) * conga.radius,
    yaw: angle + Math.PI / 2 };
}

const SOURCE = 'winterlight' as const;
/** Seconds the finished Snowgoat's own celebration is given before the party is announced. */
export const OPENING_DELAY = 8;
const RECEIPT_SECONDS: Readonly<Record<JamboreeChange['kind'], number>> = {
  sweet: 3.5, set: 7, critter: 9, game: 7, gold: 7, champion: 10, opening: 10,
};
const CHANGE_CUE: Readonly<Record<JamboreeChange['kind'], JamboreeCueType>> = {
  sweet: 'sweet', set: 'set', critter: 'critter', game: 'stamp', gold: 'gold', champion: 'champion', opening: 'open',
};
const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** The free-roam bridge for the Snowgoat's Jamboree. Rules stay pure in `gameplay/`;
 * this owns where things are, what the goat just did, and which coins that earns.
 * Nothing here is solid: the Jamboree adds no colliders to the island. */
export class WinterlightJamboree {
  readonly ledger: JamboreeLedger;
  readonly listeners = new Set<(cue: JamboreeCue) => void>();
  readonly games: Readonly<Record<JamboreeGameId, JamboreeGame>> = createJamboreeGames();
  /** Temporary map pin. Arriving, or choosing another festival target, clears it. */
  guide?: JamboreeGuide;
  cane?: SproutedCane;
  shower?: SweetShower;
  conga?: CookieConga;
  private placed?: JamboreeLayout;
  private sites?: Map<JamboreeGameId, JamboreeGameSite>;
  private placedSweets?: Record<SweetKind, string[]>;
  private ground?: (x: number, z: number, radius: number) => Vec3 | undefined;
  private receipt?: { message: HappeningMessage; until: number };
  private last = -1;
  private nextPickup = 0;
  private caneAt?: number;
  private openAt?: number;
  private happeningAt?: number;
  private happenings = 0;
  private readonly awaySince: Partial<Record<JamboreeGameId, number>> = {};
  private viewKey = '';
  private cachedView?: JamboreeView;

  constructor(private readonly island: IslandData, saved: unknown, private readonly festival: WinterlightFestival,
    private readonly credit: (amount: number) => void, private readonly excluded: readonly Vec2[] = [],
    private readonly wonderLayout: () => WonderLayout = () => ({ sites: [] })) {
    this.ledger = new JamboreeLedger(saved);
  }

  get scale(): number { return this.island.size / 600; }
  get revision(): number { return this.ledger.revision; }
  get active(): boolean { return this.festival.active; }
  /** The Great Snowgoat is finished, so the party may be announced. */
  private get ready(): boolean { return this.festival.active && this.festival.event.snowmanStage === 3; }
  /** The party has been announced: gingerbread folk, games and happenings are out. */
  get open(): boolean { return this.ready && this.ledger.opened; }
  get pals(): number { return this.festival.snapshot.parcels?.pals.length ?? 0; }
  get palsNeeded(): number { return Object.keys(SNOW_PALS).length; }
  /** Every Snow Pal has been unwrapped, so the Cane Critters' canes may sprout. */
  get crittersAwake(): boolean { return this.festival.active && this.pals >= this.palsNeeded; }

  get layout(): JamboreeLayout {
    return this.placed ??= placeJamboree(this.island, this.festival.layout, this.wonderLayout(), this.festival.parcelSites, this.excluded);
  }
  site(id: JamboreeGameId): JamboreeGameSite | undefined {
    this.sites ??= new Map(this.layout.games.map(site => [site.id, site]));
    return this.sites.get(id);
  }
  private get sweetIds(): Record<SweetKind, string[]> {
    if (!this.placedSweets) {
      const ids: Record<SweetKind, string[]> = { candy: [], cane: [], stocking: [] };
      for (const sweet of this.layout.sweets) ids[sweet.kind].push(sweet.id);
      this.placedSweets = ids;
    }
    return this.placedSweets;
  }
  private dry(x: number, z: number, radius: number): Vec3 | undefined {
    if (!this.ground) {
      const view = jamboreeGroundView(this.island);
      this.ground = (px, pz, r) => {
        const y = winterlightGround(view(px, pz), { x: px, z: pz }, r);
        return y === undefined ? undefined : { x: px, y, z: pz };
      };
    }
    return this.ground(x, z, radius);
  }

  emit(cue: JamboreeCue): void { for (const listener of this.listeners) listener(cue); }
  notice(message: HappeningMessage, time: number, seconds: number): void { this.receipt = { message, until: time + seconds }; }
  private accept(change: JamboreeChange, position: Vec3, time: number, extra: Partial<JamboreeCue> = {}): void {
    if (change.reward) this.credit(change.reward);
    this.notice({ source: SOURCE, title: change.title, task: change.heading, detail: change.detail }, time, RECEIPT_SECONDS[change.kind]);
    this.emit({ type: CHANGE_CUE[change.kind], position: { ...position }, time, ...extra });
  }

  /** The goat's pose in a game's own metres. */
  private input(site: JamboreeGameSite, feet: Vec3, facing: Vec2, grounded: boolean, time: number): GameInput {
    const local = wonderWorldToLocal(site, feet.x, feet.z), c = Math.cos(site.yaw), s = Math.sin(site.yaw);
    return { x: local.x, z: local.z, y: (feet.y - site.position.y) / site.scale,
      fx: facing.x * c - facing.z * s, fz: facing.x * s + facing.z * c, grounded, time };
  }
  private world(site: JamboreeGameSite, x: number, z: number): Vec3 {
    const at = wonderLocalToWorld(site, x, z);
    return { x: at.x, y: site.position.y, z: at.z };
  }
  /** Whether the goat is at a game: on its ground, or beside it. */
  private at(site: JamboreeGameSite, feet: Vec3, margin: number): boolean {
    return Math.hypot(feet.x - site.position.x, feet.z - site.position.z) < site.radius + margin * site.scale &&
      Math.abs(feet.y - site.position.y) < 4 * site.scale;
  }

  private collect(sweet: SweetSite, time: number): void {
    const changes = this.ledger.collectSweet(sweet.id, this.sweetIds[sweet.kind]);
    for (const change of changes) {
      this.accept(change, sweet.position, time, change.kind === 'sweet'
        ? { type: sweet.kind === 'stocking' ? 'stocking' : 'sweet', kind: sweet.kind, note: sweet.style } : { kind: sweet.kind });
    }
  }
  private stockingNear(feet: Vec3, reach: number, facing?: Vec2): SweetSite | undefined {
    for (const sweet of this.layout.sweets) {
      if (sweet.kind !== 'stocking' || this.ledger.hasSweet(sweet.id)) continue;
      const dx = sweet.position.x - feet.x, dz = sweet.position.z - feet.z, distance = Math.hypot(dx, dz);
      if (distance > reach || Math.abs(sweet.position.y - feet.y) > 3 * this.scale) continue;
      if (facing && distance > .8 * this.scale && (dx * facing.x + dz * facing.z) / distance < .2) continue;
      return sweet;
    }
  }
  private caneNear(feet: Vec3, reach: number, facing?: Vec2): SproutedCane | undefined {
    const cane = this.cane;
    if (!cane) return;
    const dx = cane.site.position.x - feet.x, dz = cane.site.position.z - feet.z, distance = Math.hypot(dx, dz);
    if (distance > reach || Math.abs(cane.site.position.y - feet.y) > 4 * this.scale) return;
    if (facing && distance > .9 * this.scale && (dx * facing.x + dz * facing.z) / distance < .1) return;
    return cane;
  }
  private shake(cane: SproutedCane, time: number): void {
    cane.shakes++; cane.shookAt = time;
    const critter = cane.site.critter, position = cane.site.position;
    this.emit({ type: 'cane-shake', position: { ...position }, time, critter, note: cane.shakes });
    if (cane.shakes < CANE_SHAKES) {
      this.notice({ source: SOURCE, title: CRITTERS[critter].cane, task: cane.shakes === 1 ? 'It wobbled! Shake it again!' : 'Something is giggling inside!',
        detail: `${cane.shakes} of ${CANE_SHAKES} shakes` }, time, 5);
      return;
    }
    this.cane = undefined;
    if (this.guide?.id === 'cane-' + critter) this.guide = undefined;
    const change = this.ledger.adopt(critter);
    if (!change) return;
    // One little friend follows at a time: the newcomer takes the Snow Pal's place for now.
    this.festival.event.equipPal(undefined);
    this.accept(change, position, time, { critter });
    this.caneAt = time + 40;
  }
  private sprout(time: number): void {
    const critter = this.ledger.nextCritter();
    const site = critter && this.layout.canes.find(cane => cane.critter === critter);
    if (!critter || !site) return;
    this.cane = { site, shakes: 0, sproutedAt: time, shookAt: -Infinity };
    const district = this.island.pois.find(poi => poi.id === site.district)?.name ?? 'Billy Isle';
    this.emit({ type: 'cane-sprout', position: { ...site.position }, time, critter });
    this.notice({ source: SOURCE, title: `The ${CRITTERS[critter].cane}`, task: 'A strange candy cane has sprouted!',
      detail: `Look for ${CRITTERS[critter].sparkle} in ${district}.` }, time, 9);
    this.guide ??= { id: 'cane-' + critter, label: CRITTERS[critter].cane, position: site.position, scale: this.scale };
  }

  private startShower(feet: Vec3, time: number): boolean {
    const roll = mulberry32(7919 + this.happenings * 613), scale = this.scale, drops: ShowerDrop[] = [];
    for (let attempt = 0; attempt < 90 && drops.length < SHOWER.drops; attempt++) {
      const angle = roll() * Math.PI * 2, reach = (3 + roll() * 8) * scale;
      const spot = this.dry(feet.x + Math.sin(angle) * reach, feet.z + Math.cos(angle) * reach, .5 * scale);
      if (!spot || Math.abs(spot.y - feet.y) > 2.5 * scale ||
        drops.some(drop => Math.hypot(drop.x - spot.x, drop.z - spot.z) < 1.6 * scale)) continue;
      drops.push({ ...spot, landAt: time + 1.2 + drops.length * .32 + roll() * .2, style: Math.floor(roll() * 6) });
    }
    if (drops.length < 6) return false;
    this.shower = { start: time, until: time + SHOWER.seconds, drops, caught: 0 };
    this.emit({ type: 'shower', position: { ...feet }, time });
    this.notice({ source: SOURCE, title: 'Sweet Shower!', task: 'It’s raining sweets!', detail: 'Gobble them up before they melt away.' }, time, 6);
    return true;
  }
  private startConga(feet: Vec3, facing: Vec2, time: number): boolean {
    const scale = this.scale, radius = CONGA.radius * scale, roll = mulberry32(4801 + this.happenings * 389);
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = Math.atan2(facing.x, facing.z) + (roll() - .5) * (attempt < 8 ? 1.2 : Math.PI * 2), reach = (7 + roll() * 6) * scale;
      const centre = this.dry(feet.x + Math.sin(angle) * reach, feet.z + Math.cos(angle) * reach, radius + .8 * scale);
      if (!centre || Math.abs(centre.y - feet.y) > 2.5 * scale) continue;
      this.conga = { centre, radius, start: time, until: time + CONGA.seconds, tagged: Array.from({ length: CONGA.dancers }, () => -Infinity) };
      this.emit({ type: 'conga', position: { ...centre }, time });
      this.notice({ source: SOURCE, title: 'Cookie Conga!', task: 'The gingerbread folk are dancing!', detail: 'Tag every dancer before the music stops.' }, time, 6);
      return true;
    }
    return false;
  }

  /** Start something now instead of waiting for its turn. Review pages and tests use this; play never does. */
  stage(what: 'cane' | 'shower' | 'conga', feet: Vec3, facing: Vec2, time: number): boolean {
    if (!this.active) return false;
    if (what === 'cane') {
      if (!this.cane) this.sprout(time);
      return !!this.cane;
    }
    if (!this.open || this.shower || this.conga) return false;
    return what === 'shower' ? this.startShower(feet, time) : this.startConga(feet, facing, time);
  }

  tick(feet: Vec3, facing: Vec2, grounded: boolean, size: number, time: number, enabled: boolean): void {
    const dt = this.last < 0 ? 0 : clamp(time - this.last, 0, .1);
    this.last = time;
    if (!this.active || !enabled) {
      for (const game of Object.values(this.games)) game.abandon();
      return;
    }
    const scale = this.scale, reach = 1.65 + Math.min(1.2, size * .45);
    const pin = this.guide;
    if (pin && Math.hypot(feet.x - pin.position.x, feet.z - pin.position.z) < 2.6 * pin.scale + (this.site(pin.id as JamboreeGameId)?.radius ?? 0)) {
      this.guide = undefined;
    }

    // Sweets are out from the first day: run through a candy or a cane, bump into a stocking.
    if (time >= this.nextPickup) {
      this.nextPickup = time + .12;
      for (const sweet of this.layout.sweets) {
        if (this.ledger.hasSweet(sweet.id) || Math.abs(feet.y - sweet.position.y) > Math.max(1.5, size * 1.3)) continue;
        const distance = Math.hypot(feet.x - sweet.position.x, feet.z - sweet.position.z);
        if (distance <= (sweet.kind === 'stocking' ? Math.min(reach, 1.25 * scale) : reach)) this.collect(sweet, time);
      }
      const shower = this.shower;
      if (shower) {
        for (const drop of shower.drops) {
          if (drop.taken !== undefined || time < drop.landAt || Math.abs(feet.y - drop.y) > Math.max(1.5, size * 1.3) ||
            Math.hypot(feet.x - drop.x, feet.z - drop.z) > reach) continue;
          drop.taken = time; shower.caught++;
          this.credit(1);
          this.emit({ type: 'shower-catch', position: { x: drop.x, y: drop.y, z: drop.z }, time, note: shower.caught });
        }
        if (time > shower.until + 1 || shower.drops.every(drop => drop.taken !== undefined && time - drop.taken > 1)) {
          if (shower.caught) this.notice({ source: SOURCE, title: 'Sweet Shower', task: shower.caught === shower.drops.length ? 'You caught them all!' : 'Yum!',
            detail: `${shower.caught} sweet${shower.caught === 1 ? '' : 's'} gobbled` }, time, 5);
          this.shower = undefined;
        }
      }
      const conga = this.conga;
      if (conga) {
        if (conga.clearedAt === undefined) {
          conga.tagged.forEach((at, dancer) => {
            if (at > -Infinity) return;
            const spot = congaSpot(conga, dancer, time);
            if (Math.hypot(feet.x - spot.x, feet.z - spot.z) > reach * .8 || Math.abs(feet.y - conga.centre.y) > 3 * scale) return;
            conga.tagged[dancer] = time;
            this.credit(CONGA.coins);
            this.emit({ type: 'conga-boop', position: { x: spot.x, y: conga.centre.y, z: spot.z }, time, note: conga.tagged.filter(t => t > -Infinity).length });
          });
          if (conga.tagged.every(at => at > -Infinity)) {
            conga.clearedAt = time; conga.until = Math.min(conga.until, time + 4);
            this.credit(CONGA.bonus);
            this.emit({ type: 'conga-clear', position: { ...conga.centre }, time });
            this.notice({ source: SOURCE, title: 'Cookie Conga', task: 'You tagged every dancer!', detail: `+${CONGA.bonus} Cud Coins` }, time, 6);
          }
        }
        if (time > conga.until) this.conga = undefined;
      }
    }

    // The canes wake once every Snow Pal is home, one critter at a time.
    if (this.crittersAwake && !this.cane && this.ledger.nextCritter()) {
      this.caneAt ??= time + 12;
      if (time >= this.caneAt) { this.caneAt = undefined; this.sprout(time); }
    }

    if (!this.open) {
      for (const game of Object.values(this.games)) game.abandon();
      if (!this.ready) { this.openAt = undefined; return; }
      // The finished Snowgoat has its own celebration first; the party is announced once that has had its moment.
      this.openAt ??= time + OPENING_DELAY;
      if (time < this.openAt) return;
      const opening = this.ledger.open();
      if (opening) {
        this.accept(opening, this.layout.plaza?.position ?? feet, time);
        this.happeningAt = time + 30;
      }
    }

    let playing = false;
    for (const info of JAMBOREE_GAMES) {
      const site = this.site(info.id), game = this.games[info.id];
      if (!site) continue;
      const distance = Math.hypot(feet.x - site.position.x, feet.z - site.position.z);
      if (game.status === 'idle' && distance > site.radius + 30 * scale) continue;
      // A goat that wanders off mid-round is not kept waiting: the booth simply tidies up.
      if (game.status === 'playing' && distance > site.radius + 12 * scale) {
        const since = this.awaySince[info.id] ??= time;
        if (time - since > 6) { game.abandon(); this.awaySince[info.id] = undefined; }
      } else this.awaySince[info.id] = undefined;
      game.tick(this.input(site, feet, facing, grounded, time), dt);
      if (game.status === 'playing') playing = true;
      for (const cue of game.drain()) {
        this.emit({ type: 'game', game: info.id, cue: cue.type, position: this.world(site, cue.x, cue.z), time,
          ...(cue.note !== undefined && { note: cue.note }) });
      }
      const result = game.takeResult();
      if (result === undefined) continue;
      this.emit({ type: 'round', game: info.id, position: { ...site.position }, time, note: result });
      const changes = this.ledger.finish(info.id, result);
      // The proudest news is shown last, so it is the card that stays on screen.
      for (const change of changes) this.accept(change, site.position, time, { game: info.id, note: result });
    }

    // Happenings drop in between games, never on top of one.
    this.happeningAt ??= time + 55;
    if (time >= this.happeningAt) {
      if (playing || this.shower || this.conga) this.happeningAt = time + 20;
      else {
        const conga = this.happenings % 2 === 1;
        const started = conga ? this.startConga(feet, facing, time) || this.startShower(feet, time) : this.startShower(feet, time);
        this.happenings++;
        this.happeningAt = time + (started ? 150 + (this.happenings * 37) % 60 : 25);
      }
    }
  }

  /** Left click / RT. Returns true when the Jamboree used the headbutt. */
  headbutt(feet: Vec3, facing: Vec2, grounded: boolean, size: number, reach: number, time: number, enabled: boolean): boolean {
    if (!this.active || !enabled) return false;
    const range = reach + 1.2 * this.scale;
    const cane = this.caneNear(feet, range + .8 * this.scale, facing);
    if (cane) { this.shake(cane, time); return true; }
    const stocking = this.stockingNear(feet, range, facing);
    if (stocking) { this.collect(stocking, time); return true; }
    if (!this.open) return false;
    for (const info of JAMBOREE_GAMES) {
      const site = this.site(info.id);
      if (site && this.at(site, feet, 2) && this.games[info.id].act(this.input(site, feet, facing, grounded, time))) return true;
    }
    return false;
  }

  /** E / gamepad X. Returns true when the Jamboree used the bleat. */
  interact(feet: Vec3, facing: Vec2, grounded: boolean, time: number, enabled: boolean): boolean {
    if (!this.active || !enabled) return false;
    const cane = this.caneNear(feet, 3.6 * this.scale);
    if (cane) { this.shake(cane, time); return true; }
    const stocking = this.stockingNear(feet, 3.2 * this.scale);
    if (stocking) { this.collect(stocking, time); return true; }
    if (!this.open) return false;
    for (const info of JAMBOREE_GAMES) {
      const site = this.site(info.id), game = this.games[info.id];
      if (!site || !this.at(site, feet, 1.5) || game.status === 'done') continue;
      if (game.begin(this.input(site, feet, facing, grounded, time))) return true;
    }
    return this.host(feet, time);
  }

  /** A baa at the finished Snowgoat: Sir Snow-a-Lot points the way to a game. */
  private host(feet: Vec3, time: number): boolean {
    const plaza = this.layout.plaza;
    if (!plaza || Math.hypot(feet.x - plaza.position.x, feet.z - plaza.position.z) > plaza.radius + 2.7 * this.scale ||
      Math.abs(feet.y - plaza.position.y) > 3.2 * this.scale) return false;
    const next = JAMBOREE_GAMES.find(game => this.site(game.id) && !this.ledger.record(game.id)?.won) ??
      JAMBOREE_GAMES.find(game => this.site(game.id) && !this.ledger.record(game.id)?.golden);
    this.emit({ type: 'host', position: { ...plaza.position }, time });
    if (next) {
      this.guideTo(next.id);
      this.notice({ source: SOURCE, title: 'Sir Snow-a-Lot', task: `“Have you tried ${next.title}?”`, detail: 'Follow the arrow. ' + next.blurb }, time, 8);
    } else {
      this.notice({ source: SOURCE, title: 'Sir Snow-a-Lot', task: this.ledger.champion ? '“My Jamboree Champion!”' : '“Merry Jamboree, little goat!”',
        detail: 'Every game is yours to play again, as often as you like.' }, time, 7);
    }
    return true;
  }

  guideTo(id: JamboreeGameId): boolean {
    const site = this.site(id);
    if (!site) return false;
    this.guide = { id, label: jamboreeGame(id).title, position: site.position, scale: site.scale };
    return true;
  }
  guideToCane(): boolean {
    const cane = this.cane;
    if (!cane) return false;
    this.guide = { id: 'cane-' + cane.site.critter, label: CRITTERS[cane.site.critter].cane, position: cane.site.position, scale: this.scale };
    return true;
  }
  equip(id?: Critter): boolean {
    const changed = this.ledger.equip(id);
    // A Cane Critter and a Snow Pal take turns at the goat's side.
    if (id && this.ledger.equipped === id) this.festival.event.equipPal(undefined);
    return changed;
  }

  /** The interaction pill text when a bleat would do something here. */
  prompt(feet: Vec3, time: number, enabled: boolean): string | undefined {
    if (!this.active || !enabled) return;
    if (this.caneNear(feet, 3.6 * this.scale)) return 'SHAKE THE CANE';
    if (this.stockingNear(feet, 3.2 * this.scale)) return 'SHAKE THE STOCKING';
    if (!this.open) return;
    for (const info of JAMBOREE_GAMES) {
      const site = this.site(info.id), game = this.games[info.id];
      if (!site || !this.at(site, feet, 1.5) || game.status === 'done') continue;
      if (game.status === 'idle') return info.verb;
      if (info.id === 'cookie-bowl') return 'BOWL!';
      if (info.id === 'great-cracker') return 'BOP!';
      return;
    }
    const plaza = this.layout.plaza;
    if (plaza && time >= 0 && Math.hypot(feet.x - plaza.position.x, feet.z - plaza.position.z) <= plaza.radius + 2.7 * this.scale &&
      Math.abs(feet.y - plaza.position.y) <= 3.2 * this.scale) return 'ASK SIR SNOW-A-LOT';
  }

  message(feet: Vec3, facing: Vec2, grounded: boolean, time: number, enabled: boolean): HappeningMessage | undefined {
    if (this.receipt && time < this.receipt.until) return this.receipt.message;
    if (!this.active || !enabled) return;
    const cane = this.caneNear(feet, 9 * this.scale);
    if (cane) {
      return { source: SOURCE, title: `The ${CRITTERS[cane.site.critter].cane}`, task: 'Headbutt it, or give it a baa!',
        detail: cane.shakes ? `${cane.shakes} of ${CANE_SHAKES} shakes` : 'Somebody is hiding inside…' };
    }
    if (this.open) {
      for (const info of JAMBOREE_GAMES) {
        const site = this.site(info.id), game = this.games[info.id];
        if (!site || (game.status === 'idle' && !this.at(site, feet, 3))) continue;
        if (game.status !== 'idle' && !this.at(site, feet, 16)) continue;
        const hud = game.hud(this.input(site, feet, facing, grounded, time));
        return { source: SOURCE, title: info.title, task: hud.task, detail: hud.detail };
      }
    }
    if (this.stockingNear(feet, 5 * this.scale)) {
      return { source: SOURCE, title: 'A stuffed stocking!', task: 'Bump it, headbutt it or give it a baa!', detail: 'It is full of goodies.' };
    }
    const shower = this.shower;
    if (shower) {
      const left = shower.drops.filter(drop => drop.taken === undefined).length;
      return { source: SOURCE, title: 'Sweet Shower!', task: 'Gobble the falling sweets!', detail: `${left} left · ${Math.max(0, Math.ceil(shower.until - time))} s` };
    }
    const conga = this.conga;
    if (conga && conga.clearedAt === undefined) {
      const tagged = conga.tagged.filter(at => at > -Infinity).length;
      return { source: SOURCE, title: 'Cookie Conga!', task: 'Tag every dancing cookie!',
        detail: `${tagged} of ${conga.tagged.length} · ${Math.max(0, Math.ceil(conga.until - time))} s`, target: conga.centre };
    }
  }

  /** A round, a happening or a fresh receipt is on: this outranks ambient festival hints. */
  engaged(time: number): boolean {
    return (!!this.receipt && time < this.receipt.until) ||
      (this.active && (!!this.shower || !!this.conga || Object.values(this.games).some(game => game.status !== 'idle')));
  }

  /** Everything the journal shows. Rebuilt only when something changed. */
  get view(): JamboreeView {
    const cane = this.cane?.site;
    const key = `${this.revision}:${this.active}:${this.open}:${this.pals}:${cane?.critter ?? ''}:${this.placed ? 1 : 0}`;
    if (!this.cachedView || key !== this.viewKey) {
      const counts = { candy: 0, cane: 0, stocking: 0 };
      if (this.active || this.placed) for (const kind of SWEET_KINDS) counts[kind] = this.sweetIds[kind].length;
      this.cachedView = { ...this.ledger.snapshot(counts), open: this.open, crittersAwake: this.crittersAwake,
        pals: this.pals, palsNeeded: this.palsNeeded,
        ...(cane && { cane: { critter: cane.critter, district: this.island.pois.find(poi => poi.id === cane.district)?.name ?? 'Billy Isle' } }),
        placed: this.active || this.placed ? this.layout.games.map(game => game.id) : [] };
      this.viewKey = key;
    }
    return this.cachedView;
  }

  dispose(): void { this.listeners.clear(); }
}

export { JAMBOREE_TITLE };
