import { forward } from '../physics';
import type { Vec2, Vec3 } from '../world/types';
import { guestPhase, islandGuests, stroll, type IslandGuest } from '../world/island-guests';
import { CREW, type CrewId } from '../core/IslandCrew';
import type { Game } from '../core/Game';
import type { HappeningMessage } from '../core/IslandHappenings';
import {
  CAR_IDS, FOREMAN_JOB, JOB_TOTAL, MISSIONS, ODD_JOBS, ODD_JOB_PRIZE, TRAIL_IDS, YARD_IDS, homeLevel, missionFor, yardPrice,
  type CarId, type DanceMove, type GiverId, type Mission, type Objective, type Reward, type ThingModel, type TrailId, type YardId,
} from './catalogue';
import { MissionGround, seeded, type Gate } from './ground';
import { BAY_X, BAY_Z } from './home/plan';
import { CLAWD } from './cove/CrabCove';
import { STAFF_HEIGHT, atTheWheel, truckYaw, hotRun, pepperSpots, staffAt } from './claw/pier';
import { PetCrab } from './cove/PetCrab';
import { Springboard } from './Springboard';

export interface MissionSave {
  done: GiverId[];
  /** `ready` once every step is done and only the prize is left to collect. */
  active?: { giver: GiverId; step: number; ready?: true };
  trail?: TrailId;
  bought?: YardId[];
  jobs?: number;
  /** The local whose odd job is under way. Which job it is follows from who they are and `jobs`. */
  odd?: string;
  /** Everyone the goat has already met, so their words can be read again in the job book. */
  met?: GiverId[];
  /** Pinchy has been left at home. */
  petHome?: true;
}

/** Something a running job has put into the world. It has no physics body: the view draws it and the goat touches it. */
export interface Thing {
  id: number;
  model: ThingModel;
  position: Vec3;
  yaw: number;
  state: 'idle' | 'done' | 'held';
  /** Physics time of the last state change, for pops and bounces. */
  at: number;
  speed: number;
  energy: number;
}

export type MissionCue =
  | { type: 'accept' | 'step' | 'ready' | 'timeout' | 'beat' | 'miss' | 'drop' | 'reward' | 'giveup'; position: Vec3; model?: ThingModel }
  | { type: 'item'; position: Vec3; model: ThingModel; done: number; goal: number };

/** Someone the goat can walk up to and talk with. */
export interface Speaker { id: string; giver?: GiverId; resident?: string; name: string; position: Vec3; height: number; /** Whose portrait to show, for people without a job of their own. */ face?: string; /** Which way they look, for those who stay in their seat. */ looks?: number }

export interface Payout { giver?: GiverId; name: string; title: string; thanks: string; coins: number; reward?: Reward; bonus?: Reward; /** Golden Hooves, for the very last job. */ also?: Reward; level?: number; face?: string }

export interface Job {
  face?: string;
  giver?: GiverId;
  resident?: string;
  name: string;
  title: string;
  pitch: string;
  nag: string;
  thanks: string;
  steps: readonly Objective[];
  coins: number;
  reward?: Reward;
  bonus?: Reward;
  payOnSpot: boolean;
}

/** Live state of the step being played. */
export interface StepState {
  objective: Objective;
  things: Thing[];
  gates: Gate[];
  done: number;
  goal: number;
  /** Seconds left, when the step has a clock and it is running. */
  left?: number;
  limit?: number;
  /** 0–1 for a pose being held. */
  hold: number;
  misses: number;
  /** Who has had their delivery. People come and go, so counting is not enough. */
  served?: GiverId[];
  /** Where runaways live. They never stray far from it. */
  den?: Vec3;
}

const flat = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const isCrew = (id: string): id is CrewId => id in CREW;
export const MOVE_NAMES: Record<DanceMove, string> = { jump: 'Jump!', bleat: 'Bleat!', headbutt: 'Headbutt!', lick: 'Lick!', flop: 'Flop!' };
const THING_NAMES: Partial<Record<ThingModel, [one: string, many: string]>> = {
  junk: ['pile of junk', 'junk piles'], radish: ['radish', 'radishes'], melon: ['melon', 'melons'], doughnut: ['doughnut', 'doughnuts'],
  record: ['record', 'records'], heart: ['heart', 'hearts'], battery: ['battery', 'batteries'], antenna: ['antenna', 'antennas'],
  grocery: ['bit of shopping', 'bits of shopping'], bottle: ['bottle', 'bottles'], lemon: ['lemon', 'lemons'], crab: ['crab', 'crabs'],
  fish: ['fish', 'fish'], splat: ['splat', 'splats'], chicken: ['chicken', 'chickens'], suitcase: ['suitcase', 'suitcases'],
  gull: ['gull', 'gulls'], lantern: ['lantern', 'lanterns'], microphone: ['microphone', 'microphones'], 'snow-billy': ['snow goat', 'snow goats'],
  spot: ['mark', 'marks'], sandcastle: ['sandcastle', 'sandcastles'], 'baby-crab': ['baby crab', 'baby crabs'], pepper: ['pepper', 'peppers'],
};
export const thingName = (model: ThingModel, count = 1): string => THING_NAMES[model]?.[count === 1 ? 0 : 1] ?? 'target';

/** Every job on the island: who gives it, how it is going, and what it has earned. */
export class Missions {
  readonly ground: MissionGround;
  readonly scale: number;
  readonly done = new Set<GiverId>();
  readonly met = new Set<GiverId>();
  readonly bought = new Set<YardId>();
  readonly listeners = new Set<(cue: MissionCue) => void>();
  trail?: TrailId;
  oddJobs = 0;
  active?: Job;
  stepIndex = 0;
  step?: StepState;
  /** Every step is finished and the giver is waiting to say thanks. */
  ready = false;
  /** The islander the job book is pointing at while no job is running. */
  tracked?: GiverId;
  /** Nobody picked `tracked`: it is only the game's suggestion of who to meet first. */
  suggested = false;
  /** The baby crab, while he is out and about. */
  pet?: PetCrab;
  petHome = false;
  /** The last prize handed over. The menu shows it until it is dismissed. */
  payout?: Payout;
  revision = 0;
  /** Physics time of the last bit of progress. */
  progressAt = 0;
  private readonly guests: Map<string, IslandGuest & { phase: number }>;
  private snoozed?: string;
  private carryLock = 0;
  private attempt = 0;
  private nextId = 1;

  constructor(private readonly game: Game, saved?: Partial<MissionSave>) {
    this.scale = game.island.size / 600;
    this.ground = new MissionGround(game);
    this.guests = new Map(islandGuests(game.island).map((guest, i) => [guest.id, { ...guest, phase: guestPhase(i) }]));
    const listed = (value: unknown, id: string): boolean => Array.isArray(value) && value.includes(id);
    for (const { giver } of MISSIONS) {
      if (listed(saved?.done, giver)) this.done.add(giver);
      if (this.done.has(giver) || listed(saved?.met, giver)) this.met.add(giver);
    }
    for (const id of YARD_IDS) if (yardPrice(id) !== undefined && listed(saved?.bought, id)) this.bought.add(id);
    if (Number.isSafeInteger(saved?.jobs) && saved!.jobs! > 0) this.oddJobs = saved!.jobs!;
    if (TRAIL_IDS.some(id => id === saved?.trail) && this.ownsTrail(saved!.trail!)) this.trail = saved!.trail;
    for (const mission of MISSIONS) if (this.done.has(mission.giver) && mission.reward.kind === 'toy') game.toys.unlocked.add(mission.reward.id);
    this.petHome = saved?.petHome === true;
    this.openGarage();
    const running = saved?.active && missionFor(saved.active.giver);
    if (running && !this.done.has(running.giver)) {
      this.active = this.job(running);
      const step = Math.max(0, Math.min(running.steps.length - 1, Math.trunc(saved!.active!.step) || 0));
      // Only the prize was left to collect, so nothing has to be done twice.
      if (saved!.active!.ready === true && step === running.steps.length - 1) { this.stepIndex = step; this.ready = true; } else this.resumeStep = step;
    } else if (typeof saved?.odd === 'string' && saved.odd) { this.active = this.oddJob(saved.odd); this.resumeStep = 0; }
  }
  /** A saved job lays its step out on the first live tick, once the collision world can be searched. */
  private resumeStep?: number;

  /** Pull the dust sheets off every car that has been earned. */
  private openGarage(): void { for (const id of this.cars) this.game.travel.locked.delete(id); }

  // Ownership ---------------------------------------------------------------

  /** Jobs in the book, with the big rhino's counted as soon as his toy is handed over. */
  get jobsDone(): number { return this.done.size + (this.game.toys.unlocked.has('foam') ? 1 : 0); }
  get level(): number { return homeLevel(this.jobsDone); }
  private earned(kind: Reward['kind'], id: string): boolean {
    return MISSIONS.some(m => this.done.has(m.giver) && [m.reward, m.bonus].some(prize => prize?.kind === kind && prize.id === id));
  }
  ownsCar(id: CarId): boolean { return this.earned('car', id); }
  get cars(): CarId[] { return CAR_IDS.filter(id => this.ownsCar(id)); }
  ownsTrail(id: TrailId): boolean {
    return id === 'golden' ? this.jobsDone >= JOB_TOTAL : id === 'notes' ? this.oddJobs >= ODD_JOB_PRIZE : this.earned('trail', id);
  }
  ownsYard(id: YardId): boolean { return this.bought.has(id) || this.earned('yard', id); }
  get ownsPet(): boolean { return this.earned('pet', 'pinchy'); }
  /** Take Pinchy along, or leave him in the hot tub. */
  bringPet(out: boolean): void {
    if (!this.ownsPet) return;
    this.petHome = !out;
    this.revision++;
  }
  setTrail(id: TrailId | undefined): boolean {
    if (id && !this.ownsTrail(id)) return false;
    this.trail = id;
    this.revision++;
    return true;
  }
  buyYard(id: YardId): boolean {
    const price = yardPrice(id);
    if (price === undefined || this.ownsYard(id) || !this.game.rules.wallet.spend(price, 'home:' + id)) return false;
    this.bought.add(id);
    this.revision++;
    return true;
  }

  // People ------------------------------------------------------------------

  /** Where an islander stands right now, or undefined while they are out for a drive or off the island. */
  where(id: GiverId): Vec3 | undefined {
    if (id === 'marnie') return this.game.postmaster?.position;
    // Until somebody wakes him, the way to King Clawd is through his coconut tree.
    if (id === 'king-clawd') return this.game.cove && (this.game.cove.up ? this.game.cove.position : this.game.cove.site.tree);
    if (isCrew(id)) {
      const member = this.game.crew?.members.find(m => m.id === id);
      return member && !member.riding ? member.position : undefined;
    }
    if (id === 'chef-otter' || id === 'courier-tabby') return staffAt(id, this.game.island, this.game.delivery?.renderTime ?? null);
    return this.guests.get(id)?.position;
  }
  private heightOf(id: GiverId): number {
    if (id === 'marnie') return 1.7 * this.scale;
    // To the top of the claw he waves about.
    if (id === 'king-clawd') return CLAWD.height * 1.45 * this.scale;
    // His head is higher up while he sits in the cab.
    if (id === 'courier-tabby' && this.game.delivery.renderTime !== null && atTheWheel(this.game.island, this.game.delivery.renderTime)) return 2.15 * this.scale;
    if (id === 'chef-otter' || id === 'courier-tabby') return STAFF_HEIGHT[id] * this.scale;
    return isCrew(id) ? CREW[id].height * this.scale : this.guests.get(id)?.height ?? 1.5 * this.scale;
  }
  /** Distance to an islander, counting anywhere along the path of the few who stroll. */
  private reach(id: GiverId, feet: Vec3): number {
    const at = this.where(id);
    if (id === 'king-clawd') {
      // He is the size of a van, so talking starts at his shell and not at his middle.
      return at && this.game.cove!.up && Math.abs(at.y - feet.y) < 4 * this.scale ? Math.max(0, flat(at, feet) - (CLAWD.radius + .9) * this.scale) : Infinity;
    }
    if (!at || Math.abs(at.y - feet.y) > 2.6 * this.scale) return Infinity;
    // At the wheel he talks through his window, so the cab around him doesn't count.
    const time = id === 'courier-tabby' ? this.game.delivery.renderTime : null;
    if (time !== null && atTheWheel(this.game.island, time)) return Math.max(0, flat(at, feet) - 1.1 * this.scale);
    // The chef takes orders over his counter.
    if (id === 'chef-otter') return Math.max(0, flat(at, feet) - .8 * this.scale);
    const to = this.guests.get(id)?.walkTo;
    if (!to) return flat(at, feet);
    const dx = to.x - at.x, dz = to.z - at.z, length = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((feet.x - at.x) * dx + (feet.z - at.z) * dz) / length));
    return Math.hypot(at.x + dx * t - feet.x, at.z + dz * t - feet.z);
  }
  /** Where somebody is this very moment. A few of them stroll up and down near their own spot. */
  whereabouts(id: GiverId): Vec3 | undefined {
    const at = this.where(id), guest = this.guests.get(id), to = guest?.walkTo, step = guest && stroll(guest, guest.phase, this.game.physics.time);
    if (!at || !to || !step) return at;
    const x = at.x + (to.x - at.x) * step.along, z = at.z + (to.z - at.z) * step.along;
    return { x, y: this.ground.surface(x, z, at.y) ?? at.y, z };
  }
  private looks(id: GiverId): number | undefined {
    const { island, delivery } = this.game, time = delivery?.renderTime ?? null, guest = this.guests.get(id);
    if (id === 'courier-tabby') return time !== null && atTheWheel(island, time) ? truckYaw(island, time) : undefined;
    return guest?.seated ? guest.yaw : undefined;
  }
  speaker(id: GiverId): Speaker | undefined {
    const position = this.whereabouts(id), name = id === FOREMAN_JOB.giver ? FOREMAN_JOB.name : missionFor(id)?.name;
    return position && name ? { id, giver: id, name, position, height: this.heightOf(id), looks: this.looks(id) } : undefined;
  }

  /** Residents with an errand going. The four change after every finished odd job. */
  get helpWanted(): Speaker[] {
    const residents = this.game.life?.residents ?? [];
    if (!residents.length) return [];
    return [0, 1, 2, 3].map(i => residents[(i * 5 + this.oddJobs * 3) % residents.length]!)
      .map(r => ({ id: r.id, resident: r.id, name: 'A Bleatsville local', position: r.position, height: 1.6 * this.scale, face: r.model }));
  }
  oddJob(resident: string): Job {
    const index = [...resident].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);
    const spec = ODD_JOBS[(index + this.oddJobs) % ODD_JOBS.length]!;
    return { resident, face: this.game.life?.residents.find(r => r.id === resident)?.model, name: 'A Bleatsville local', title: spec.title, pitch: spec.pitch, nag: 'Any luck yet?', thanks: spec.thanks,
      steps: [spec.step], coins: spec.coins, payOnSpot: true };
  }
  job(mission: Mission): Job {
    return { giver: mission.giver, name: mission.name, title: mission.title, pitch: mission.pitch, nag: mission.nag, thanks: mission.thanks,
      steps: mission.steps, coins: mission.coins, reward: mission.reward, bonus: mission.bonus, payOnSpot: !!mission.payOnSpot };
  }

  /** True while the goat is on foot in ordinary free roam and nothing else has its attention. */
  private get free(): boolean {
    const g = this.game;
    return g.ambientLifeEnabled && !g.goat.isRagdoll && !g.costumeTrial && !g.cart?.ridden && !g.gigs.nearBoard(1.6 * this.scale);
  }

  /** Somewhere bouncy, while somebody wants to see the player stay in the air. */
  spring?: Springboard;
  /** Wandered off in the middle of a dance. Coming back, the talk button works again until the next word or the next step. */
  strayed = false;
  /** Whoever is close enough to talk to. Anyone can be talked to again: to hear the job, the goal, or just a chat. */
  talkable(feet: Vec3): Speaker | undefined {
    if (!this.free || (this.step?.objective.kind === 'dance' && !this.strayed)) return;
    let best: Speaker | undefined, near = (2.7 + .35 * this.game.goat.size) * this.scale;
    for (const { giver } of [...MISSIONS, FOREMAN_JOB]) {
      const d = this.reach(giver, feet);
      if (d < near) { best = this.speaker(giver); near = d; }
    }
    // During a job the only local worth talking to is the one who gave it.
    for (const person of this.active ? this.helpWanted.filter(p => p.resident === this.active!.resident) : this.helpWanted) {
      if (Math.abs(person.position.y - feet.y) > 2 * this.scale) continue;
      const d = flat(person.position, feet);
      if (d < near) { best = person; near = d; }
    }
    // Next to something waiting for a bleat, the button goes to whichever is closer.
    const thing = this.step?.objective.kind === 'bleat' ? this.bleatTarget(feet) : undefined;
    return thing && flat(thing.position, feet) <= near ? undefined : best;
  }
  /** Talking outranks a nearby counter, bell or board when this person has news, or when the goat is right up close. */
  urgent(speaker: Speaker, feet: Vec3): boolean {
    const near = speaker.giver ? this.reach(speaker.giver, feet) : flat(speaker.position, feet);
    if (near < (1.7 + .35 * this.game.goat.size) * this.scale) return true;
    if (this.snoozed === speaker.id || speaker.giver === FOREMAN_JOB.giver) return false;
    if (!speaker.giver) return !this.active;
    if (this.active?.giver === speaker.giver) return true;
    return !this.active && !this.done.has(speaker.giver);
  }
  /** The courier stops for somebody who has business with him, soon enough that he is still in reach once the van has pulled up. */
  hails(feet: Vec3): boolean {
    const id = 'courier-tabby', wanted = this.active ? this.active.giver === id && this.ready : !this.done.has(id) && this.snoozed !== id;
    return wanted && this.free && this.reach(id, feet) < 4.5 * this.scale;
  }
  meet(id: GiverId): void {
    if (this.met.has(id)) return;
    this.met.add(id);
    this.revision++;
  }
  /** Not now. They stop offering until the goat has walked off and come back. */
  snooze(id: string): void { this.snoozed = id; }

  /** Islanders to mark on the map: whoever has work, or the one waiting to pay. */
  get pins(): Array<{ position: Vec3; kind: 'offer' | 'ready' | 'talk'; name: string }> {
    if (this.active) {
      const at = this.active.giver && this.where(this.active.giver);
      return at ? [{ position: at, kind: this.ready ? 'ready' : 'talk', name: this.active.name }] : [];
    }
    return [...MISSIONS, FOREMAN_JOB].flatMap(m => {
      const position = (m.giver === FOREMAN_JOB.giver ? this.foremanDone : this.done.has(m.giver)) ? undefined : this.where(m.giver);
      return position ? [{ position, kind: 'offer' as const, name: m.name }] : [];
    });
  }

  // Running a job -----------------------------------------------------------

  accept(job: Job): void {
    if (this.active && this.active.title !== job.title) this.abandon();
    if (job.giver) this.meet(job.giver);
    this.active = job;
    this.tracked = undefined;
    this.ready = false;
    this.attempt = 0;
    this.begin(0);
    this.emit({ type: 'accept', position: this.feet });
    this.revision++;
  }
  abandon(): void {
    if (!this.active) return;
    this.active = this.step = this.spring = this.resumeStep = undefined;
    this.ready = false;
    this.revision++;
    this.emit({ type: 'giveup', position: this.feet });
  }
  private get feet(): Vec3 {
    const { goat } = this.game, p = goat.torso.translation();
    return { x: p.x, y: p.y - .92 * goat.size, z: p.z };
  }
  private emit(cue: MissionCue): void { for (const listener of this.listeners) listener(cue); }

  private anchorFor(objective: Objective): Vec3 {
    const g = this.game, at = 'at' in objective ? objective.at : undefined;
    if (at === 'home' || objective.kind === 'home') return g.home?.yard ?? this.feet;
    const poi = at && g.island.pois.find(p => p.id === at);
    if (poi) return poi.center;
    // The first step starts where the talking happens. Later ones follow on from wherever the goat got to.
    // His jobs happen up on the dry sand, a step inland of the tree.
    if (this.active?.giver === 'king-clawd' && g.cove) return g.cove.sand;
    return this.active?.giver ? this.where(this.active.giver) ?? this.feet : this.feet;
  }
  private thing(model: ThingModel, position: Vec3, state: Thing['state'] = 'idle'): Thing {
    const id = this.nextId++;
    return { id, model, position: { ...position }, yaw: id * 2.4, state, at: this.game.physics.time, speed: 0, energy: 1 };
  }

  private begin(index: number): void {
    const job = this.active;
    const objective = job?.steps[index];
    if (!job || !objective) return;
    const random = seeded(job.title + index + ':' + this.attempt++);
    const anchor = this.anchorFor(objective);
    const state: StepState = { objective, things: [], gates: [], done: 0, goal: 1, hold: 0, misses: 0 };
    const spread = (model: ThingModel, count: number, reach = 20) => {
      const avoid = [...(job.giver ? [anchor] : []), ...(this.game.cove ? [this.game.cove.site.tree] : [])];
      state.things = this.ground.scatter(anchor, count, reach, random, avoid).map(at => this.thing(model, at));
      state.goal = state.things.length;
    };
    switch (objective.kind) {
      case 'home': break;
      case 'gather': case 'smash': case 'bleat': case 'lick':
        if (objective.model === 'pepper') {
          state.things = pepperSpots(this.game.island).map(at => this.thing('pepper', this.ground.stand(at)));
          state.goal = state.things.length;
        } else spread(objective.model, objective.count, objective.reach);
        // One pile always leans on whatever is under the dust sheet.
        if (objective.model === 'junk' && 'at' in objective && objective.at === 'home' && this.game.home) state.things.at(-1)!.position = this.ground.stand(this.game.home.at(BAY_X[CAR_IDS.indexOf('hotrod')]!, BAY_Z - 3.6));
        break;
      case 'chase': spread(objective.model, objective.count, 13); break;
      case 'pose': spread('spot', objective.count, 11); break;
      case 'deliver': {
        state.goal = Math.max(1, objective.to.filter(id => this.where(id)).length);
        state.things = [this.thing(objective.model, this.feet, 'held')];
        if (objective.seconds) state.left = state.limit = objective.seconds;
        break;
      }
      case 'race': state.gates = job.giver === 'chef-otter' ? hotRun(this.game.island) : this.ground.course(anchor, objective.gates, random); state.goal = state.gates.length; break;
      case 'drive': state.gates = this.ground.drive(anchor, objective.gates); state.goal = state.gates.length; break;
      case 'dance': state.goal = objective.moves.length; state.left = state.limit = objective.seconds + 2.5; break;
      case 'flips': case 'airtime': state.goal = objective.count; break;
    }
    const beds = objective.kind === 'airtime' ? this.ground.scatter(anchor, 6, 10, random, [anchor]) : [], springy = beds.find(p => this.ground.open(p, Springboard.HALF + .4)) ?? beds[0];
    this.spring = springy && new Springboard(springy, this.scale);
    this.stepIndex = index;
    this.strayed = false;
    this.step = state;
    this.progressAt = this.game.physics.time;
  }

  /** Seconds allowed for a course. Every missed attempt adds a little slack. */
  private courseLimit(state: StepState, pace: number): number {
    let length = 0;
    for (let i = 1; i < state.gates.length; i++) length += flat(state.gates[i - 1]!.position, state.gates[i]!.position);
    return Math.max(8, length / this.scale / pace + 3) * (1 + .14 * state.misses);
  }

  private score(position: Vec3, model: ThingModel = 'spot'): void {
    const state = this.step!;
    state.done++;
    this.progressAt = this.game.physics.time;
    this.emit({ type: 'item', position: { ...position }, model, done: state.done, goal: state.goal });
    if (state.done >= state.goal) this.finishStep();
  }
  private take(thing: Thing): void {
    thing.state = 'done';
    thing.at = this.game.physics.time;
    this.score(thing.position, thing.model);
  }
  /** Pinchy brings one back. */
  fetch(thing: Thing): void { if (this.idle(thing) && this.step?.things.includes(thing)) this.take(thing); }
  private finishStep(): void {
    const job = this.active!;
    if (this.stepIndex + 1 < job.steps.length) {
      this.begin(this.stepIndex + 1);
      this.emit({ type: 'step', position: this.feet });
      this.revision++;
      return;
    }
    this.step = this.spring = undefined;
    this.ready = true;
    this.progressAt = this.game.physics.time;
    this.revision++;
    if (job.payOnSpot || (job.giver && !this.where(job.giver) && !isCrew(job.giver))) this.claim();
    else this.emit({ type: 'ready', position: this.feet });
  }

  /** Hand over the prize. */
  claim(): Payout | undefined {
    const job = this.active, g = this.game;
    if (!job || !this.ready) return;
    const before = this.level, golden = this.ownsTrail('golden');
    this.active = this.step = this.spring = undefined;
    this.ready = false;
    let coins = job.coins, reward = job.reward;
    if (job.giver) {
      this.done.add(job.giver);
      this.meet(job.giver);
      this.openGarage();
      for (const prize of [reward, job.bonus]) {
        if (prize?.kind === 'toy') g.toys.unlock(prize.id);
        else if (prize?.kind === 'wear') g.keepsakes.gift(prize.id);
        else if (prize?.kind === 'trail') this.trail = prize.id;
        else if (prize?.kind === 'pet') this.petHome = false;
      }
    } else {
      this.oddJobs++;
      if (this.oddJobs === ODD_JOB_PRIZE) { this.trail = 'notes'; reward = { kind: 'trail', id: 'notes' }; }
      else if (this.oddJobs % 5 === 0) coins += 60;
    }
    const finished = !golden && this.ownsTrail('golden'); if (finished) this.trail = 'golden';
    g.rules.wallet.credit(coins, 'mission');
    const payout: Payout = { giver: job.giver, name: job.name, title: job.title, thanks: job.thanks, coins, reward, bonus: job.bonus, face: job.face, also: finished ? { kind: 'trail', id: 'golden' } : undefined };
    if (this.level > before) payout.level = this.level;
    this.payout = payout;
    this.revision++;
    this.progressAt = g.physics.time;
    this.emit({ type: 'reward', position: this.feet });
    return payout;
  }

  // What the goat does ------------------------------------------------------

  private readonly idle = (thing: Thing): boolean => thing.state === 'idle';
  nearest(from: Vec3, things = this.step?.things ?? []): Thing | undefined {
    let best: Thing | undefined, d = Infinity;
    for (const thing of things) {
      if (!this.idle(thing)) continue;
      const gap = flat(thing.position, from) + Math.abs(thing.position.y - from.y);
      if (gap < d) { best = thing; d = gap; }
    }
    return best;
  }
  private move(): DanceMove | undefined {
    const state = this.step;
    return state?.objective.kind === 'dance' ? state.objective.moves[state.done] : undefined;
  }
  get currentMove(): DanceMove | undefined { return this.move(); }
  private dance(move: DanceMove): boolean {
    const state = this.step, wanted = this.move();
    if (!state || !wanted) return false;
    if (move !== wanted) {
      // A stray hop between headbutts is part of dancing. Only the wrong showpiece counts as a miss.
      if (move !== 'jump') this.emit({ type: 'miss', position: this.feet });
      return false;
    }
    this.strayed = false;
    state.left = state.limit = (state.objective as { seconds: number }).seconds;
    this.emit({ type: 'beat', position: this.feet });
    this.score(this.feet, 'speaker');
    return true;
  }
  noteJump(): void { this.dance('jump'); }
  noteFlop(): void { this.dance('flop'); }
  /** A bleat belongs to the job when its target is close by. The interact button then bleats instead of talking. */
  wantsBleat(feet: Vec3): boolean {
    const state = this.step;
    if (!state || !this.game.ambientLifeEnabled) return false;
    if (this.move() === 'bleat') return true;
    return state.objective.kind === 'bleat' && !!this.bleatTarget(feet);
  }
  private bleatTarget(feet: Vec3): Thing | undefined {
    const near = this.nearest(feet);
    return near && flat(near.position, feet) < (3 + this.game.goat.size) * this.scale && Math.abs(near.position.y - feet.y) < 3 * this.scale ? near : undefined;
  }
  /** When the player last bleated, for anything that listens. */
  bleatAt = -99;
  /** Returns true when the bleat was the job's, so no other scene answers it too. */
  noteBleat(feet: Vec3): boolean {
    this.bleatAt = this.game.physics.time;
    if (this.move()) return this.dance('bleat');
    const target = this.step?.objective.kind === 'bleat' && this.game.ambientLifeEnabled ? this.bleatTarget(feet) : undefined;
    if (!target) return false;
    this.take(target);
    return true;
  }
  /** Targets in front of the goat within a move's reach, nearest first. */
  private ahead(feet: Vec3, facing: Vec2, reach: number, width: number): Thing | undefined {
    return (this.step?.things ?? []).filter(this.idle).map(thing => {
      const dx = thing.position.x - feet.x, dz = thing.position.z - feet.z;
      const along = dx * facing.x + dz * facing.z, side = Math.abs(dx * facing.z - dz * facing.x);
      return { thing, along, ok: along > -.7 * this.scale && along < reach && side < width && Math.abs(thing.position.y - feet.y) < 2.4 * this.scale };
    }).filter(hit => hit.ok).sort((a, b) => a.along - b.along)[0]?.thing;
  }
  noteHeadbutt(feet: Vec3, facing: Vec2, reach: number): void {
    if (this.move()) { this.dance('headbutt'); return; }
    if (this.step?.objective.kind !== 'smash' || !this.game.ambientLifeEnabled) return;
    // The swing keeps going, so one good charge can flatten two neighbours.
    for (let i = 0; i < 2 && this.step?.objective.kind === 'smash'; i++) {
      const target = this.ahead(feet, facing, reach + 1.1 * this.scale, 1.15 * this.scale + .35 * this.game.goat.size);
      if (!target) return;
      this.take(target);
    }
  }
  /** The last thing a lick landed on, so the view can draw the tongue reaching it. */
  lick?: { position: Vec3; at: number };
  noteLick(feet: Vec3, facing: Vec2, reach: number): void {
    if (this.move()) { this.dance('lick'); return; }
    const kind = this.step?.objective.kind;
    // A long tongue also snags whatever a job wants picked up or caught.
    if (!this.game.ambientLifeEnabled || (kind !== 'lick' && kind !== 'gather' && kind !== 'chase')) return;
    const target = this.ahead(feet, facing, reach, 1.5 * this.scale + .3 * this.game.goat.size);
    if (!target) return;
    this.lick = { position: { ...target.position }, at: this.game.physics.time };
    this.take(target);
  }
  noteFlip(rotations: number): void {
    const state = this.step;
    if (state?.objective.kind !== 'flips') return;
    for (let i = Math.max(1, Math.round(rotations)); i > 0 && this.step === state; i--) this.score(this.feet);
  }
  noteLanding(airtime: number): void {
    const objective = this.step?.objective, hop = this.game.physics.time - (this.spring?.at ?? -Infinity);
    // Off the springy awning, only the last hop counts.
    if (objective?.kind === 'airtime' && Math.min(airtime, hop) >= objective.seconds) { this.landedAt = this.game.physics.time; this.score(this.feet); }
  }
  /** When a landing last counted, so the awning does not count the same one again. */
  private landedAt = -Infinity;

  // Time --------------------------------------------------------------------

  tick(feet: Vec3, dt: number, enabled: boolean): void {
    if (this.snoozed) {
      const person = this.helpWanted.find(p => p.id === this.snoozed)?.position ?? this.where(this.snoozed as GiverId);
      if (!person || flat(person, feet) > 8 * this.scale) this.snoozed = undefined;
    }
    // Once he has been caught he stays close, even before he is officially theirs.
    const caught = this.active?.giver === 'king-clawd' && this.ready;
    if ((caught || (this.ownsPet && !this.petHome)) && enabled) (this.pet ??= new PetCrab(this.game)).tick(feet, dt);
    else this.pet = undefined;
    if (!this.active || !enabled) return;
    if (this.resumeStep !== undefined) {
      const step = this.resumeStep;
      this.resumeStep = undefined;
      this.begin(step);
    }
    const state = this.step, now = this.game.physics.time, k = this.scale, size = this.game.goat.size;
    if (!state) return;
    const objective = state.objective, close = (at: Vec3, r: number, tall = 2.6) => flat(at, feet) < r && Math.abs(at.y - feet.y) < tall * k;
    switch (objective.kind) {
      case 'home':
        // An island with no room for the house must not hold up every job after this one.
        if (!this.game.home || this.game.home.inYard(feet)) this.score(feet);
        break;
      case 'gather': {
        const thing = this.nearest(feet);
        if (thing && close(thing.position, (.85 + .5 * size) * k)) this.take(thing);
        break;
      }
      case 'chase': this.runAway(state, feet, dt, objective.speed); break;
      case 'deliver': this.carry(state, feet, dt, now); break;
      case 'race': this.gates(state, feet, dt, objective.pace, (state.gates[state.done]?.size ? 1.75 : 2.6) * k, true); break;
      case 'drive': this.gates(state, feet, dt, objective.pace, 5.2 * k, !!this.game.travel.active || !!this.game.cart?.ridden); break;
      case 'airtime': {
        const hop = this.spring?.tick(this.game.goat, feet, now);
        if (hop && hop >= objective.seconds && now - this.landedAt > .3) this.score(feet);
        break;
      }
      case 'dance': {
        const partner = this.active?.giver && this.where(this.active.giver);
        if (partner && flat(partner, feet) > 7 * k) this.strayed = true;
        state.left = Math.max(0, (state.left ?? 0) - dt);
        if (!state.left) {
          state.left = state.limit = objective.seconds;
          state.misses++;
          this.emit({ type: 'miss', position: feet });
        }
        break;
      }
      case 'pose': {
        const mark = this.nearest(feet), velocity = this.game.goat.torso.linvel();
        const still = mark && close(mark.position, 1.15 * k + .2 * size) && Math.hypot(velocity.x, velocity.z) < .45 && this.game.goat.locomotion.grounded;
        state.hold = still ? Math.min(1, state.hold + dt / objective.seconds) : Math.max(0, state.hold - dt * 1.5);
        if (mark && state.hold >= 1) { state.hold = 0; this.take(mark); }
        break;
      }
      default: break;
    }
  }

  private gates(state: StepState, feet: Vec3, dt: number, pace: number | undefined, radius: number, able: boolean): void {
    if (state.left !== undefined) {
      state.left = Math.max(0, state.left - dt);
      if (!state.left) {
        state.done = 0;
        state.left = state.limit = undefined;
        state.misses++;
        this.progressAt = this.game.physics.time;
        this.emit({ type: 'timeout', position: feet });
        return;
      }
    }
    const gate = state.gates[state.done];
    if (!gate || !able || flat(gate.position, feet) > radius || Math.abs(gate.position.y - feet.y) > 4 * this.scale) return;
    if (!state.done && pace) state.left = state.limit = this.courseLimit(state, pace);
    this.score(gate.position, 'gate');
  }

  /** The islander a delivery goes to next. Anyone who has left the island is skipped. */
  recipient(state = this.step): GiverId | undefined {
    if (state?.objective.kind !== 'deliver') return;
    return state.objective.to.find(id => !state.served?.includes(id) && this.where(id));
  }
  private carry(state: StepState, feet: Vec3, dt: number, now: number): void {
    const parcel = state.things[0]!, { goat } = this.game;
    if (state.left !== undefined) {
      state.left = Math.max(0, state.left - dt);
      if (!state.left) {
        state.done = 0;
        state.served = [];
        state.misses++;
        state.limit = (state.limit ?? 60) * 1.15;
        state.left = state.limit;
        parcel.state = 'held';
        this.emit({ type: 'timeout', position: feet });
        return;
      }
    }
    if (parcel.state === 'held') {
      parcel.position = { ...feet };
      if (goat.isRagdoll && !this.game.travel.active) {
        parcel.state = 'idle';
        parcel.at = now;
        parcel.position = this.ground.stand(feet);
        this.carryLock = now + .9;
        this.emit({ type: 'drop', position: feet, model: parcel.model });
        return;
      }
      const next = this.recipient(state);
      // Nobody left to serve still finishes the job.
      if (!next) { state.done = state.goal - 1; this.score(feet, parcel.model); return; }
      if (this.reach(next, feet) < (2.6 + .4 * goat.size) * this.scale) {
        (state.served ??= []).push(next);
        this.score(this.where(next)!, parcel.model);
        // Every parcel is a different one, so the next comes out as soon as this is handed over.
        if (parcel.model === 'parcel' && this.step === state) state.things = [this.thing('parcel', feet, 'held')];
      }
    } else if (now > this.carryLock && !goat.isRagdoll && flat(parcel.position, feet) < (1 + .5 * goat.size) * this.scale) {
      parcel.state = 'held';
      parcel.at = now;
    }
  }

  private runAway(state: StepState, feet: Vec3, dt: number, speed: number): void {
    const k = this.scale, size = this.game.goat.size, anchor = state.den ??= this.anchorFor(state.objective);
    for (const thing of state.things) {
      if (!this.idle(thing)) continue;
      const p = thing.position, dx = p.x - feet.x, dz = p.z - feet.z, d = Math.hypot(dx, dz);
      if (d < (.8 + .5 * size) * k && Math.abs(p.y - feet.y) < 2 * k) { this.take(thing); if (this.step !== state) return; continue; }
      const scared = d < 8.5 * k;
      // They puff out after a few seconds of being chased and need a breather.
      thing.energy = Math.max(0, Math.min(1, thing.energy + (scared ? -dt / 6.5 : dt / 9)));
      const goal = scared ? speed * k * (.42 + .58 * thing.energy) : .7 * k;
      thing.speed += (goal - thing.speed) * Math.min(1, dt * 6);
      let want = scared ? Math.atan2(dx, -dz) + .55 * Math.sin(this.game.physics.time * 1.7 + thing.id) : thing.yaw + Math.sin(this.game.physics.time * .6 + thing.id * 3) * dt * 1.6;
      const home = Math.hypot(p.x - anchor.x, p.z - anchor.z);
      if (home > 20 * k) {
        const back = Math.atan2(anchor.x - p.x, p.z - anchor.z);
        want = scared ? want + Math.atan2(Math.sin(back - want), Math.cos(back - want)) * .6 : back;
      }
      for (const turn of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9]) {
        const yaw = want + turn, ahead = Math.max(.35 * k, thing.speed * dt);
        const x = p.x + Math.sin(yaw) * ahead, z = p.z - Math.cos(yaw) * ahead;
        const y = this.ground.surface(x, z, p.y);
        if (y === undefined || Math.abs(y - p.y) > .5 * k || this.ground.blocked(p, { x, y, z }, .4)) continue;
        const move = thing.speed * dt / ahead;
        p.x += (x - p.x) * move; p.z += (z - p.z) * move; p.y += (y - p.y) * Math.min(1, move * 1.4);
        thing.yaw += Math.atan2(Math.sin(yaw - thing.yaw), Math.cos(yaw - thing.yaw)) * Math.min(1, dt * 11);
        break;
      }
    }
  }

  // Words on screen ---------------------------------------------------------

  /** Where to go next. */
  target(feet: Vec3): Vec3 | undefined {
    const job = this.active, state = this.step;
    // He is paid by the rescue, not by a job here, so nothing else would stop pointing at him.
    if (this.tracked === FOREMAN_JOB.giver && this.foremanDone) this.tracked = undefined;
    if (!job) return this.tracked && this.where(this.tracked);
    if (this.ready) return job.giver && this.where(job.giver);
    if (!state) return;
    switch (state.objective.kind) {
      case 'home': return this.game.home?.position;
      case 'race': return state.gates[state.done]?.position;
      case 'drive': return this.game.travel.active || this.game.cart?.ridden ? state.gates[state.done]?.position : this.ride(feet) ?? state.gates[state.done]?.position;
      case 'deliver': {
        const next = this.recipient(state);
        return state.things[0]?.state === 'idle' ? state.things[0].position : next && this.where(next);
      }
      case 'airtime': return this.spring?.position;
      case 'dance': case 'flips': return;
      default: return this.nearest(feet)?.position;
    }
  }
  /** The closest thing with wheels the goat is allowed to drive. */
  private ride(feet: Vec3): Vec3 | undefined {
    return this.game.travel.nearestDrivable(feet)?.position;
  }
  /** Every remaining place worth a dot on the map. */
  get marks(): Vec3[] {
    const state = this.step;
    if (!state) return [];
    if (state.gates.length) return state.gates.slice(state.done, state.done + 3).map(g => g.position);
    return state.things.filter(this.idle).map(t => t.position);
  }
  get counter(): string {
    const state = this.step;
    if (!state) return '';
    const parts = state.objective.kind === 'home' ? [] : [state.done + ' / ' + state.goal];
    if (state.left !== undefined && state.objective.kind !== 'dance') {
      const s = Math.ceil(state.left);
      parts.push(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
    }
    return parts.join(' · ');
  }
  /** Points at somebody with a job on offer. */
  invitation(): HappeningMessage | undefined {
    if (this.active) return;
    const mission = this.tracked === FOREMAN_JOB.giver ? FOREMAN_JOB : this.tracked && missionFor(this.tracked);
    if (!mission || !this.where(this.tracked!)) return;
    const asleep = this.tracked === 'king-clawd' && !this.game.cove?.up;
    return { source: 'mission', title: mission.name, task: asleep ? 'Headbutt the coconut tree to wake him' : 'Has a job for you', detail: mission.where, target: this.where(this.tracked!) };
  }
  message(feet: Vec3): HappeningMessage | undefined {
    const job = this.active;
    if (!job) return this.suggested ? undefined : this.invitation();
    const target = this.target(feet);
    if (this.ready) return { source: 'mission', title: job.title, task: 'Go back to ' + job.name + ' for your prize', detail: 'JOB DONE', target };
    const state = this.step;
    if (!state) return { source: 'mission', title: job.title, task: job.steps[0]!.task, detail: '' };
    let task = state.objective.task;
    const move = this.move(), next = this.recipient(state);
    if (move) task = MOVE_NAMES[move];
    else if (state.objective.kind === 'drive' && !this.game.travel.active && !this.game.cart?.ridden) task = 'Hop in any car or ride first';
    else if (state.objective.kind === 'deliver' && state.things[0]?.state === 'idle') task = 'You dropped it! Pick it back up';
    else if (next) task = 'Take it to ' + (missionFor(next)?.name ?? 'the next customer');
    else if (state.hold > .02) task = 'Hold still… ' + Math.round(state.hold * 100) + '%';
    return { source: 'mission', title: job.title, task, detail: this.counter, target };
  }

  /** The Big Rhino's rescue, as the job book shows it. */
  get foremanDone(): boolean { return this.game.toys.unlocked.has(FOREMAN_JOB.reward.id); }

  snapshot(): MissionSave {
    const save: MissionSave = { done: MISSIONS.map(m => m.giver).filter(id => this.done.has(id)) };
    if (this.active?.giver && !this.done.has(this.active.giver)) save.active = { giver: this.active.giver, step: this.resumeStep ?? this.stepIndex, ...(this.ready && { ready: true as const }) };
    else if (this.active?.resident) save.odd = this.active.resident;
    if (this.trail) save.trail = this.trail;
    if (this.bought.size) save.bought = YARD_IDS.filter(id => this.bought.has(id));
    if (this.oddJobs) save.jobs = this.oddJobs;
    if (this.met.size) save.met = [...this.met];
    if (this.petHome) save.petHome = true;
    return save;
  }
  /** Worth writing to disk at all. */
  get touched(): boolean { return !!(this.done.size || this.met.size || this.bought.size || this.oddJobs || this.active || this.trail); }

  facing(): Vec2 { return forward(this.game.goat.locomotion.heading); }
}
