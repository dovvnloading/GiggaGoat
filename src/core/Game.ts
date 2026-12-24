import { shopSite } from './SnotShop';
import { SnowGoats } from './SnowGoats';
import { WinterlightFestival } from './WinterlightFestival';
import { WinterlightWonders } from './WinterlightWonders';
import { WinterlightJamboree } from './WinterlightJamboree';
import { SleighMail } from './SleighMail';
import type { RiddleView } from './wonder-ui-markup';
import type { TreatId, WonderId, WonderRewardId } from '../gameplay/winterlight-wonders';
import { RoadsideBreaks } from './RoadsideBreaks';
import { IslandPost } from './IslandPost';
import { Keepsakes, isCostume, placeArtifacts, WEARABLES, type CostumeId } from './Keepsakes';
import type { HappeningId, HappeningMessage } from './IslandHappenings';
import { islandDrivingSurface } from '../world/ambient-navigation';
import { NpcCapsules } from './NpcCapsules';
import { IslandTravel, seatOf, type Ride } from './IslandTravel';
import type { DriverSeat } from '../character/RomanDriver';
import type { TrialId } from './TravelTrials';
import { TownFixtures } from './TownFixtures';
import { TownSecrets } from './TownSecrets';
import { placeTownSecrets } from './TownSites';
import { PrizeArcade } from './PrizeArcade';
import { LandShark } from './LandShark';
import { StuntGear, type StuntSound } from './StuntGear';
import { diningFloor, dinnerInReach } from '../world/copper-claw';
import { SeafoodDelivery } from './SeafoodDelivery';
import { Toybox } from './Toybox';
import { IslandExploration } from './IslandExploration';
import { FreeRoamPlaygrounds } from './FreeRoamPlaygrounds';
import { RhinoRescue } from './RhinoRescue';
import { ForemanReward } from './ForemanReward';
import { readToyUnlocks } from './Toybox';
import { GoatHome, homeBays, placeHome } from '../missions/GoatHome';
import { CrabCove } from '../missions/cove/CrabCove';
import { placeCove } from '../missions/cove/place';
import { Missions } from '../missions/Missions';
import { Directions } from '../missions/Directions';
import { findSafeSpot } from '../gameplay/safe-spot';
import { pavedRoadOverlap } from '../world/road-scenery';
import type { RigidBody, Collider, ColliderDesc, Shape } from '@dimforge/rapier3d-compat';
import {
  PhysicsWorld, GoatRagdoll, RAPIER, V, forward, add, sub, mul, rotate, collisionGroups,
  type Vec3, type Quat, type GoatSize, type MovementInput, type PhysicsEvent, type RayHit,
} from '../physics';
import {
  generateIsland, buildRapierColliders, heightAt, zoneAt,
  type ColliderBuild, type IslandData, type PropDescriptor,
  islandWeather,
} from '../world';
import {
  GameSimulation, TUNING, BUILD_PIECE_SIZES, BUILD_RAMP_VERTICES, type GoatIntent, type GoatPhysicsFacts,
  type AbilityCommands, type BuiltinTrick, type PieceType, type BuildPiece,
  type Placement, type Validation,
} from '../gameplay';
import {
  WaterSystem, BreakableRegistry, ChainReactions, SurfaceSystem,
  DynamicBodyBudget, applyPhysicsMaterial, type DestructionEvent,
} from '../chaos';
import { multiplyRotation, Q, uprightRotation, yawQuaternion } from '../physics/math';
import { goatBodyGeometry } from '../physics/GoatGeometry';
import { addRapierPropCollider } from '../world/colliders';
import { isSodaBarrel } from '../world/types';
import { BOARDWALK_SHORE_GUARD_ID, BOARDWALK_SHORE_ID, boardwalkFarEnd, boardwalkPierDecks } from '../world/boardwalk';
import { PINES_LOG_ENTRY_ID } from '../world/pines-log-access';
import { HOOFINGTON_HAUL_BALE_PREFIX } from '../world/hoofington-entrances';
import { DAM_FOREST_RIVER_START, DAM_UPSTREAM_RIVER_END, getDamHeadwater, getDamOutflow,
  isDamHeadwater } from '../world/dam-landscape';
import { DAM_ACCESS_GUARD_ID, DAM_BACK_GUARD, DAM_FRONT_GUARD } from '../world/the-dam';
import { LIGHTHOUSE_ACCESS_GUARD_ID } from '../world/lighthouse-access';
import { segmentProjection } from '../world/terrain';
import { COAST_TURNOUT_GNOME_ID } from '../world/roadside-stops';
import { CRANE_YARD_PLAN } from '../world/crane-yard';
import { HAY_HAUL_TAG_RADIUS } from '../gigs';
import { GigSession } from './GigSession';
import { IslandHappenings, placeIslandHappenings } from './IslandHappenings';
import { IslandLifeDirector } from './IslandLifeDirector';
import { IslandTraffic } from './IslandTraffic';
import { IslandCrew } from './IslandCrew';
import { Postmaster } from './Postmaster';
import { MarketCart, type CartCargo } from './MarketCart';
import { MarketScene, MARKET_CRATE_ID, MARKET_FRUIT_BODY_TAG } from './MarketScene';
import { PartySession } from './PartySession';
import type { GameProgress } from './Persistence';
import { TownActivities } from '../world/town-activities';
import { findStockBaleSeat, isLegacyStockBale } from './HoofingtonStock';

export const FIXED_DT = 1 / 60;
const SODA_POP_IMPULSE = 35;
const EDGE_BUTTONS = ['jump', 'bleat', 'flop', 'tongue', 'flingTongue'] as const;
type EdgeButton = (typeof EDGE_BUTTONS)[number];
type ButtonTransition = { pressed: boolean; glide?: boolean; tongue?: boolean };
type ButtonTransitions = { sampled: boolean; applied: boolean; pending: ButtonTransition[] };

function buttonTransitions(): Record<EdgeButton, ButtonTransitions> {
  return {
    jump: { sampled: false, applied: false, pending: [] },
    bleat: { sampled: false, applied: false, pending: [] },
    flop: { sampled: false, applied: false, pending: [] },
    tongue: { sampled: false, applied: false, pending: [] },
    flingTongue: { sampled: false, applied: false, pending: [] },
  };
}

function buildShape(type: PieceType): Shape {
  if (type === 'ramp') return new RAPIER.ConvexPolyhedron(new Float32Array(BUILD_RAMP_VERTICES));
  const { x, y, z } = BUILD_PIECE_SIZES[type];
  return new RAPIER.Cuboid(x / 2, y / 2, z / 2);
}

export interface PlayerIntent extends GoatIntent {
  switchForm?: boolean;
  cameraPitch?: number;
  cycleToy?: number;
  useToy?: boolean;
  moveX?: number;
  moveZ?: number;
  cameraYaw?: number;
  toggleBuild?: boolean;
  placeBuild?: boolean;
  buildPiece?: PieceType;
  graze?: boolean;
  interact?: boolean;
  /** Respawn on the nearest clear ground: the player's own way out of a wedge or a bug. */
  unstick?: boolean;
}
/** Seconds before the respawn ability answers again, so a held chord cannot chain it. */
const UNSTICK_COOLDOWN = 1.5;
export interface BuildPreview {
  placement: Placement;
  position: Vec3;
  validation: Validation;
}
export interface SurfaceMarker {
  id: string;
  kind: 'trampoline' | 'launch';
  position: Vec3;
  halfExtents: Vec3;
  direction?: Vec3;
  hasWorldArt?: true;
  farmSpringboard?: true;
}
export interface FallingPiece { body: RigidBody; type: PieceType; born: number }
export interface GameOptions { seed?: string | number; resolution?: number; progress?: GameProgress }
/** Read-only presentation cue for an ability accepted by the fixed-tick simulation. */
export interface GoatVisualCue { goatId: string; action: 'headbutt' | 'bleat' }
/** Headless, one-shot cues for contact information removed during simulation callbacks. */
export type GameVfxCue =
  | { type: 'hiccup'; position: Vec3; size: number }
  | { type: 'respawn'; from: Vec3; to: Vec3; size: number }
  | { type: 'headbutt-hit'; position: Vec3; direction: Vec3; power: number }
  | { type: 'crate-break'; position: Vec3; direction: Vec3; size: number };

type KnockedBodyEvent = Extract<PhysicsEvent, { type: 'knockedBody' }>;
type ImpactAudioMaterial = import('../world/types').ScenerySurface;
type SceneryAudioMaterial = Exclude<ImpactAudioMaterial, 'soft'> | 'hay';

/** Contact material retained when the simulation can remove the body in the same tick. */
export type MaterialAudioContact =
  | { type:'hiccup'; position:Vec3; roman:boolean }
  | { type: 'respawn'; position: Vec3; from: Vec3 }
  | { type: 'headbutt'; event?: KnockedBodyEvent; material: ImpactAudioMaterial;
      position: Vec3; goatId: string; intensity: number }
  | { type: 'break'; event: DestructionEvent; material: SceneryAudioMaterial; position: Vec3 }
  | { type: 'gnome-break'; position: Vec3 }
  | { type: StuntSound; position: Vec3 }
  | {type:'town-secret';id:import('./TownSites').TownId;kind:'work'|'miss'|'win';pitch?:number;position:Vec3}
  | {type:'prize-grab'|'prize-drop'|'prize-sling'|'prize-win'|'prize-stomp';position:Vec3}
  | { type: 'shark-breach' | 'shark-ring'; position: Vec3 }
  | { type: 'eat-roll'; position: Vec3 }
  | { type: 'bakery-cartons'; position: Vec3; pickedUp: boolean };

function sceneryAudioMaterial(prop: PropDescriptor | undefined): SceneryAudioMaterial | undefined {
  switch (prop?.kind) {
    case 'barrel':
      // Downtown's numbered stock uses the painted steel drum.
      return /^downtown-bleatsville-barrel-\d+$/.test(prop.id) ? 'metal' : 'wood';
    case 'crate': case 'fence': case 'sign': case 'bench': case 'log':
    case 'pallet-stack': case 'cable-spool':
      return 'wood';
    case 'rock': case 'ledge': case 'dam-wall': case 'planter': case 'gnome':
    case 'concrete-slab': case 'concrete-column':
      return 'stone';
    case 'hay-bale':
      return 'hay';
    case 'lamp': case 'ac-unit': case 'container': case 'chain-fence': case 'pipe-stack':
    case 'water-tower': case 'mailbox':
      return 'metal';
    default: return undefined;
  }
}

/**
 * The entire game simulation, including collision, chaos, and scoring, is headless.
 * physics.step is the single clock. No DOM, Three, timers, or browser APIs live here.
 */
export class Game {
  readonly physics: PhysicsWorld;
  readonly island: IslandData;
  readonly townActivities: TownActivities;
  readonly travel: IslandTravel;
  readonly midwayBall:RigidBody;
  private readonly ballRack:Vec3;
  private aboardPose: Array<{ body: RigidBody; offset: Vec3; rotation: ReturnType<RigidBody['rotation']> }> = [];
  readonly delivery: SeafoodDelivery;
  readonly colliders: ColliderBuild;
  readonly rules: GameSimulation;
  readonly exploration: IslandExploration;
  readonly goat: GoatRagdoll;
  readonly toys = new Toybox(this);
  readonly prizes: PrizeArcade;
  readonly town: TownSecrets;
  private readonly townFixtures: TownFixtures;
  readonly landShark: LandShark;
  readonly stuntGear = new StuntGear(this, (type, position) => this.sendMaterialAudio({type,position}));
  readonly playgrounds: FreeRoamPlaygrounds;
  readonly rescue: RhinoRescue;
  readonly foreman: ForemanReward;
  /** Aunt Gertrude's old place. Missing only on an island with no level meadow left. */
  readonly home?: GoatHome;
  /** King Clawd's beach. Missing only when no empty sand is left. */
  readonly cove?: CrabCove;
  readonly missions: Missions;
  readonly directions: Directions;
  readonly water: WaterSystem;
  readonly breakables: BreakableRegistry;
  readonly chains: ChainReactions;
  readonly surfaces: SurfaceSystem;
  readonly budget: DynamicBodyBudget;
  readonly gigs: GigSession;
  readonly post: IslandPost;
  private readonly mailboxes: Vec3[];
  season: import('../world/island-weather').IslandSeason = 'summer';
  readonly snowGoats: SnowGoats;
  readonly winterlight: WinterlightFestival;
  /** Ten festive puzzles; each solve offers two gifts and the goat keeps one. */
  readonly wonders: WinterlightWonders;
  /** The party the finished Snowgoat throws: sweets to find, five games and the Cane Critters. */
  readonly jamboree: WinterlightJamboree;
  readonly sleigh: SleighMail;
  readonly roadsideBreaks: RoadsideBreaks;
  readonly happenings: IslandHappenings;
  readonly prankCounter: ReturnType<typeof shopSite>;
  readonly keepsakes: Keepsakes;
  private rewardMilestones = -1;
  readonly life: IslandLifeDirector;
  private readonly residentCapsules: NpcCapsules;
  readonly traffic: IslandTraffic;
  readonly postmaster: Postmaster;
  readonly crew: IslandCrew;
  readonly market: MarketScene;
  readonly cart: MarketCart;
  private readonly lifeObstacleSources: Array<{ body: RigidBody; radius: number; height: number }> = [];
  private readonly lifeObstacles: Array<{ position: Vec3; radius: number; height: number }> = [];
  private acknowledgedGigAttempt = 0;
  readonly party: PartySession;
  readonly surfaceMarkers: SurfaceMarker[] = [];
  readonly destroyedProps = new Set<string>();
  readonly buildBodies = new Map<number, RigidBody>();
  readonly fallingPieces = new Map<number, FallingPiece>();
  readonly propByBody = new Map<number, PropDescriptor>();
  buildMode = false;
  buildPiece: PieceType = 'floor';
  respawns = 0;
  /** Times the player has used the respawn ability. */
  unsticks = 0;
  private unstickReadyAt = -Infinity;
  private pavedRoad?: (point: { x: number; z: number }, radius: number) => boolean;
  private readonly off: Array<() => void> = [];
  private readonly visualCueListeners = new Set<(cue: GoatVisualCue) => void>();
  private readonly vfxCueListeners = new Set<(cue: GameVfxCue) => void>();
  private readonly materialAudioListeners = new Set<(contact: MaterialAudioContact) => void>();
  private intent: PlayerIntent = {};
  form: 'goat'|'roman' = 'goat';
  formChangedAt = -Infinity;
  formUnavailableUntil = -Infinity;
  private grazePending = false;
  private readonly buttons = buttonTransitions();
  private pendingSize: GoatSize | null = null;
  private teleports = 0;
  private drownSeconds = 0;
  private lastY = 0;
  private climbMetres = 0;
  private climbRunMetres = 0;
  private lastTongueTime = 0;
  private licking = false;
  private marketFruitTether = false;
  private lastActionTime = -Infinity;
  private lastStyle = new Map<string, number>();
  private readonly buildOrigin: Vec3;
  private readonly pierDecks: readonly PropDescriptor[];
  readonly scenerySurfaces = new Map<number, ImpactAudioMaterial>();
  private readonly blockedClimbHandles = new Set<number>();
  private readonly climbEffortScales = new Map<number, number>();
  private readonly safetyRailHandles = new Set<number>();
  private readonly boardwalkEnd: ReturnType<typeof boardwalkFarEnd>;
  private readonly craneCenter: Vec3;
  private readonly spawnGround: number;
  private disposed = false;

  static async create(options: GameOptions = {}): Promise<Game> {
    const island = generateIsland({
      seed: options.seed ?? 'billy-isle',
      resolution: options.resolution ?? 193,
    });
    const physics = await PhysicsWorld.create({ fixedDt: FIXED_DT, maxSubsteps: 5, solverIterations: 8 });
    try {
      const colliders = buildRapierColliders(physics.raw, island);
      return new Game(physics, island, colliders, options);
    } catch (error) {
      physics.dispose();
      throw error;
    }
  }

  private constructor(physics: PhysicsWorld, island: IslandData, colliders: ColliderBuild, options: GameOptions) {
    this.roadsideBreaks = new RoadsideBreaks(island);
    this.physics = physics;
    this.residentCapsules = new NpcCapsules(physics);
    this.island = island;
    this.sleigh = new SleighMail(island, options.progress?.sleigh);
    this.townActivities = new TownActivities(island, options.progress?.townActivities);
    const homeSite = placeHome(island);
    this.travel = new IslandTravel(island, options.progress?.trialBests, this.destroyedProps,
      (type,position)=>this.sendMaterialAudio({type,position:{...position}}),islandDrivingSurface(island),
      (x,z,r,y)=>this.traffic.roofAt(x,z,r,y),homeSite && homeBays(homeSite));
    this.landShark = new LandShark(island);
    this.snowGoats = new SnowGoats(island, options.progress?.snowGoats);
    this.colliders = colliders;
    for (const t of [0, .25, .5, .75, 1]) for (const mount of this.travel.cableSupports(t)) {
      addRapierPropCollider(this.physics.raw, colliders, mount);
    }
    this.delivery = new SeafoodDelivery(physics, island);
    this.craneCenter = island.pois.find(poi => poi.id === 'crane-yard')!.center;
    const noClimbGuardPrefixes = [DAM_FRONT_GUARD.prefix, DAM_BACK_GUARD.prefix,
      DAM_ACCESS_GUARD_ID, LIGHTHOUSE_ACCESS_GUARD_ID, BOARDWALK_SHORE_GUARD_ID];
    for (const [id, collider] of colliders.props) {
      if (noClimbGuardPrefixes.some(prefix => id.startsWith(prefix))) {
        this.blockedClimbHandles.add(collider.handle);
      }
    }
    for (const descriptor of island.colliders) {
      if (descriptor.shape === 'heightfield') continue;
      const collider = colliders.props.get(descriptor.id);
      if (!collider) continue;
      if (descriptor.surface) this.scenerySurfaces.set(collider.handle, descriptor.surface);
      if (descriptor.climbEffortScale !== undefined) {
        this.climbEffortScales.set(collider.handle, descriptor.climbEffortScale);
      }
    }
    this.pierDecks = boardwalkPierDecks(island);
    this.boardwalkEnd = boardwalkFarEnd(island);
    for (const rail of this.boardwalkEnd?.rails ?? []) {
      const collider = colliders.props.get(rail.id);
      if (collider) this.safetyRailHandles.add(collider.handle);
    }
    // Restore only validated, complete progression. Any corrupt save is ignored.
    try {
      this.rules = options.progress ? GameSimulation.fromJSON(options.progress.gameplay) :
        new GameSimulation(1987);
    } catch {
      this.rules = new GameSimulation(1987);
    }
    this.exploration = new IslandExploration(island, this.rules.wallet, options.progress?.exploration);
    const spawn = island.spawns[0]!;
    const floor = [colliders.terrain, ...colliders.paths];
    const terrainY = heightAt(island, spawn.position.x, spawn.position.z);
    const spawnRay = new RAPIER.Ray(spawn.position, V(0, -1, 0));
    // Cast against the shapes directly. The world broad phase is not populated
    // until the first physics step, and the playable goat must start on asphalt.
    let nearest = Infinity;
    for (const collider of floor) {
      applyPhysicsMaterial(collider, 'grass');
      collider.setCollisionGroups(collisionGroups('terrain'));
      collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
      const hit = collider.castRay(spawnRay, spawn.position.y - terrainY + 1, false);
      if (hit >= 0) nearest = Math.min(nearest, hit);
    }
    this.spawnGround = Number.isFinite(nearest) ? spawn.position.y - nearest : terrainY;
    this.buildOrigin = V(0, terrainY, 0);
    this.prepareProps();

    this.budget = new DynamicBodyBudget(physics, 240, 45);
    this.water = new WaterSystem(physics, { seaLevel: island.seaLevel });
    this.addWaterVolumes();
    this.breakables = new BreakableRegistry(physics, {
      maxDebris: 144, debrisLifetime: 18, sleepCleanupSeconds: 4, bodyBudget: this.budget,
    });
    this.chains = new ChainReactions(physics);
    this.surfaces = new SurfaceSystem(physics, body => {
      const record = physics.bodyData(body.handle);
      if (record?.kind !== 'goat' || !record.owner) return;
      return record.owner === this.goat.id ? this.goat : this.party?.bots.get(record.owner)?.goat;
    });
    this.registerChaosProps();
    this.makePlaySurfaces();

    // Registered BEFORE the ragdoll's own before-step hook. Commands therefore
    // reach locomotion and joint motors within the same fixed simulation tick.
    this.off.push(physics.onBeforeStep(dt => this.beforeTick(dt)));
    // World spawn points include 1.25m of clearance for placement checks,
    // whereas GoatRagdoll.position is a *ground-level* origin. Passing the
    // elevated point makes KID fall and tumble before the first playable frame.
    this.goat = new GoatRagdoll(physics, {
      position: V(spawn.position.x, this.spawnGround, spawn.position.z),
      yaw: spawn.heading, size: TUNING.size[this.rules.style.tier].scale,
      id: 'player',
    });
    // Registered after GoatRagdoll's motor hook so standing-only head
    // corrections reach Rapier before the same physical tick is solved.
    this.off.push(physics.onBeforeStep(dt => this.holdStandingHead(dt)));
    this.water.track(this.goat.torso, { buoyancyScale: 0.7, paddleSpeed: 2.6 });
    this.lastY = this.goat.torso.translation().y;
    this.off.push(physics.onAfterStep(dt => this.afterTick(dt)));
    this.off.push(this.goat.events.on(event => this.onGoatEvent(event)));
    this.off.push(this.rules.events.on('size:changed', event => {
      this.pendingSize = TUNING.size[event.to].scale;
    }));
    this.off.push(this.breakables.events.on(event => {
      const prop = this.propByBody.get(event.bodyHandle);
      if (this.life && this.ambientLifeEnabled) {
        this.life.react('chaos', event.position, this.physics.time, Math.min(1.6, event.mass / 15));
        if (prop?.id === MARKET_CRATE_ID)
          this.market.disrupt(prop.id, forward(this.goat.locomotion.heading), 1.2, this.physics.time);
      }
      const material = sceneryAudioMaterial(prop);
      if (material && event.cause !== 'soda') {
        this.sendMaterialAudio({ type: 'break', event, material, position: event.position });
      }
      if (prop?.kind === 'crate') {
        this.sendVfxCue({ type: 'crate-break',
          position: { x: event.position.x,
            y: event.position.y - prop.size.y / 2, z: event.position.z },
          direction: forward(this.goat.locomotion.heading),
          size: Math.max(prop.size.x, prop.size.y, prop.size.z) });
      }
      if (prop) this.forgetWorldProp(prop.id);
      if (!this.rescue?.owns(event.bodyHandle) && this.nearPlayer(event.position, 24) && this.recentChaos()) {
        this.award('destruction', 1 + Math.min(1, event.mass / 50));
      }
    }));
    this.off.push(this.chains.events.on(event => {
      const body = physics.raw.getRigidBody(event.bodyHandle);
      if (body && event.type === 'sodaPop' && this.propByBody.get(body.handle)?.breakable) {
        // A full barrel pops first. Its empty shell breaks like ordinary stock.
        this.breakables.register(body, { impulseThreshold: 12, damageThreshold: 30, chunks: 6 });
      }
      if (this.rescue?.owns(event.bodyHandle) || !body || !this.nearPlayer(body.translation(), 20) || !this.recentChaos()) return;
      if (this.life && this.ambientLifeEnabled)
        this.life.react('chaos', body.translation(), this.physics.time, event.type === 'sodaPop' ? 1.5 : .7);
      if (event.type === 'topple') this.award('topple', Math.min(2, event.tiltRadians));
      else if (event.type === 'sodaPop') this.award('destruction', 1.6);
    }));
    this.off.push(this.water.events.on(event => {
      if (event.type !== 'splash' || this.rescue?.owns(event.bodyHandle)) return;
      const body = physics.raw.getRigidBody(event.bodyHandle);
      if (body && (this.goat.ownsBody(body) || this.nearPlayer(body.translation(), 15))) {
        this.award('big-splash', Math.min(2, event.impactSpeed / 6));
      }
    }));
    this.off.push(this.surfaces.events.on(event => {
      if (this.goat.ownsBody(event.bodyHandle) && (event.type === 'bounce' || event.type === 'launch')) {
        this.award(event.type === 'bounce' ? 'ragdoll-bounce' : 'airtime', 1.5);
      }
    }));
    this.installBuildEvents();
    for (const piece of this.rules.build.pieces) this.addBuildBody(piece);
    // Both deterministic lanes are stepped only at completed Rapier tick boundaries.
    try {
      this.gigs = new GigSession(this, island.seed, options.progress?.gigs,
        options.progress?.gigBodies, options.progress?.rooftopPose, options.progress?.gigPlayerPose);
    } catch {
      this.gigs = new GigSession(this, island.seed);
    }
    const restoredGig = this.gigs.active;
    const acknowledgement = options.progress?.acknowledgedGigAttempt;
    if (typeof acknowledgement === 'number' && Number.isSafeInteger(acknowledgement) &&
      acknowledgement >= 0 && acknowledgement <= (restoredGig?.attemptId ?? 0)) {
      this.acknowledgedGigAttempt = acknowledgement;
    } else if (restoredGig?.status === 'completed' || restoredGig?.status === 'failed') {
      // Legacy saves could retain the terminal attempt after its modal closed.
      this.acknowledgedGigAttempt = restoredGig.attemptId;
    }
    this.party = new PartySession(this);
    this.happenings = new IslandHappenings(placeIslandHappenings(island,
      this.gigs.boards.map(board => board.position)), options.progress?.happenings, (x, z) => heightAt(island, x, z));
    this.prizes=new PrizeArcade(this,(type,position)=>this.sendMaterialAudio({type,position}));
    const townClearance = [...this.gigs.boards.map(b=>b.position), ...this.happenings.sites.map(s=>s.position), ...this.prizes.sites.map(s=>s.at)];
    this.town = new TownSecrets(placeTownSecrets(island,this.happenings.sites,townClearance),options.progress?.townSecrets,
      ()=>this.rules.wallet.credit(15,'town-secret'),
      (site,kind,pitch)=>this.sendMaterialAudio({type:'town-secret',id:site.entry[0],kind,pitch,position:site.at}));
    this.townFixtures=new TownFixtures(physics,island,this.town.sites);
    this.post = new IslandPost(this.happenings.sites, options.progress?.post);
    const sign=this.landShark.station, s=this.landShark.scale;
    if (sign) {
      const timber=(x:number,y:number,w:number,h:number,d:number)=>physics.raw.createCollider(
        RAPIER.ColliderDesc.cuboid(w*s/2,h*s/2,d*s/2).setTranslation(sign.x+x*s,sign.y+y*s,sign.z));
      timber(0,1.48,1.92,1.03,.18);
      for (const side of [-1,1]) timber(side*.76,.91,.15,1.8,.18);
    }
    this.prankCounter = shopSite(island);
    if (this.prankCounter) {
      const {x,y,z,scale} = this.prankCounter;
      this.physics.createGround(V(.44*scale,.53*scale,1.58*scale), V(x,y+.53*scale,z));
    }
    this.keepsakes = new Keepsakes(placeArtifacts(island, this.happenings.sites), options.progress?.keepsakes, this.rewardEvidence());
    this.mailboxes = island.props.filter(prop => prop.kind === 'mailbox').map(prop => {
      const { x, y, z } = prop.transform.position;
      return { x, y: y - prop.size.y / 2, z };
    });
    this.life = new IslandLifeDirector(island, this.gigs.boards.map(board => board.position), this.happenings.bakery?.site);
    const bandit=this.travel.craft.bumper;
    this.ballRack=add(bandit.home,mul(forward(bandit.heading),3.7));
    this.ballRack.y=this.travel.terrain(this.ballRack.x,this.ballRack.z)+.59;
    this.midwayBall=physics.raw.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(this.ballRack.x,this.ballRack.y,this.ballRack.z).setLinearDamping(.38).setAngularDamping(.46).setCcdEnabled(true));
    physics.raw.createCollider(RAPIER.ColliderDesc.ball(.58).setMass(4).setRestitution(.68).setFriction(.72),this.midwayBall);
    physics.registerBody(this.midwayBall,{kind:'midway-pinball'});
    this.crew = new IslandCrew(island, this.happenings, this.travel, this.life.plan.navigation.surfaceAt, physics,
      [colliders.terrain, ...colliders.paths], this.life.plan.navigation);
    this.postmaster = new Postmaster(island, this.life.plan.navigation.surfaceAt, physics);
    this.traffic = new IslandTraffic(island, this.happenings.sites, physics);
    this.crew.bindTraffic(this.traffic);
    this.cart = new MarketCart(physics,island,type => this.sendMaterialAudio({type,position:this.cart.position}),()=>this.cartCargo());
    this.market = new MarketScene(physics, island, colliders, this.budget);
    this.playgrounds = new FreeRoamPlaygrounds(this, options.progress?.playgroundBests);
    for (const id of readToyUnlocks(options.progress?.toyUnlocks)) this.toys.unlocked.add(id);
    this.rescue = new RhinoRescue(this, this.playgrounds.sites.find(site => site.id === 'chain'), this.playgrounds.best);
    this.foreman = new ForemanReward(this);
    if (homeSite) this.home = new GoatHome(this, homeSite);
    const coveSite = placeCove(island);
    if (coveSite) this.cove = new CrabCove(this, coveSite);
    this.missions = new Missions(this, options.progress?.missions);
    this.directions = new Directions(this, this.missions);
    const festiveExclusions = [...(this.home ? [this.home.position, this.home.yard] : []), ...(coveSite ? [coveSite.tree, coveSite.stand] : []),
      ...this.happenings.sites.map(site => site.position), ...this.town.sites.map(site => site.at),
      ...this.prizes.sites.map(site => site.at),
      ...Object.values(this.travel.craft).flatMap(craft => [craft.home, craft.stop]),
      ...this.playgrounds.sites.flatMap(site => [site.position, ...site.targets, ...site.gates])];
    this.winterlight = new WinterlightFestival(island, options.progress?.winterlight,
      amount => this.rules.wallet.credit(amount, 'winterlight'), festiveExclusions, () => this.wonders.layout);
    this.wonders = new WinterlightWonders(island, options.progress?.wonders, () => this.winterlight.layout,
      festiveExclusions, (x, z) => this.life.plan.navigation.surfaceAt(x, z));
    this.jamboree = new WinterlightJamboree(island, options.progress?.jamboree, this.winterlight,
      amount => this.rules.wallet.credit(amount, 'winterlight'), festiveExclusions, () => this.wonders.layout);
    const town = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
    this.lifeObstacleSources.push({body:this.cart.body,radius:1.55,height:1.35});
    for (const [id, body] of colliders.bodies) {
      const prop = island.props.find(p => p.id === id);
      if (!prop || prop.body.type !== 'dynamic' ||
        Math.hypot(prop.transform.position.x-town.x, prop.transform.position.z-town.z) > 100 * island.size / 600) continue;
      this.lifeObstacleSources.push({body, radius:Math.hypot(prop.size.x,prop.size.z)/2, height:prop.size.y});
    }
    this.rules.build.isPlacementObstructed = placement => this.buildIntersectsGoat(placement);
    // Saved active cargo already has its own pose. The static world and gig
    // catalog still own the original authored coordinates for every bale.
    const restoredHay = new Set<string>();
    if (restoredGig?.status === 'running' && restoredGig.setup.config.kind === 'hay-haul' &&
      Array.isArray(options.progress?.gigBodies)) {
      const assigned = new Set(restoredGig.setup.config.bales.map(bale => bale.id));
      for (const saved of options.progress.gigBodies) {
        if (!saved.broken && assigned.has(saved.id)) restoredHay.add(saved.id);
      }
    }
    this.physics.raw.propagateModifiedBodyPositionsToColliders();
    for (const prop of island.props) {
      if (!isLegacyStockBale(prop) || restoredHay.has(prop.id)) continue;
      const body = colliders.bodies.get(prop.id);
      if (body?.isEnabled()) this.seatStockHayBale(prop, body);
    }
  }

  /**
   * At KID scale the neck/head hinge motors sag under the weight of the
   * forward-extending head. A damped physical spring to each body's original
   * *relative* standing anchor gives the six real hinges enough lift during
   * idle, without changing their constraint or the character's render pose.
   * All movement, tricks, climbing and ragdoll states use the native physics.
   */
  private holdStandingHead(dt: number): void {
    const g = this.goat;
    if (g.pose !== 'stand' || g.isRagdoll || g.size !== .6) return;
    const torso = g.torso;
    const origin = torso.translation();
    const orientation = torso.rotation();
    const velocity = torso.linvel();
    const support = (body: RigidBody, rest: Vec3): void => {
      const target = add(origin, rotate(orientation, mul(rest, g.size)));
      const displacement = sub(target, body.translation());
      const relativeVelocity = sub(body.linvel(), velocity);
      const acceleration = sub(mul(displacement, 110), mul(relativeVelocity, 18));
      const magnitude = Math.hypot(acceleration.x, acceleration.y, acceleration.z);
      const limited = mul(acceleration, Math.min(1, 55 / Math.max(1, magnitude)));
      body.applyImpulse(mul(limited, body.mass() * dt), true);
    };
    support(g.neck, V(0, .32, -.62));
    support(g.head, V(0, .56, -.84));
  }

  private prepareProps(): void {
    const descriptors = new Map(this.island.colliders
      .filter(c => c.shape !== 'heightfield').map(c => [c.id, c]));
    for (const prop of this.island.props) {
      const existing = this.colliders.props.get(prop.id);
      if (!existing) continue;
      let body = this.colliders.bodies.get(prop.id);
      // World describes some fences, lamps, signs and benches as "static" AND
      // "breakable". The chaos registry accepts only dynamics. Convert only
      // those explicitly marked breakable, keeping their footprint and yaw.
      if (!body && prop.breakable && prop.body.type === 'static') {
        const desc = descriptors.get(prop.id);
        if (!desc) continue;
        this.physics.raw.removeCollider(existing, true);
        const p = desc.transform.position;
        const a = desc.transform.rotationY;
        const rotation = { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) };
        const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x, p.y, p.z).setRotation(rotation)
          .setLinearDamping(.35).setAngularDamping(.48).setCcdEnabled(true);
        // Streetlights are bolted to their footings until an impact breaks them.
        if (prop.kind === 'lamp') bodyDesc.lockTranslations().lockRotations();
        body = this.physics.raw.createRigidBody(bodyDesc);
        let shape: ColliderDesc;
        if (desc.shape === 'cuboid') shape = RAPIER.ColliderDesc.cuboid(desc.size.x / 2, desc.size.y / 2, desc.size.z / 2);
        else if (desc.shape === 'cylinder') shape = RAPIER.ColliderDesc.cylinder(desc.size.y / 2, Math.max(desc.size.x, desc.size.z) / 2);
        else {
          const hull = RAPIER.ColliderDesc.convexHull(desc.vertices!);
          if (!hull) throw new Error('Bad breakable hull: ' + prop.id);
          shape = hull;
        }
        const mass = Math.max(7, Math.min(55, prop.size.x * prop.size.y * prop.size.z * .24));
        const replacement = this.physics.raw.createCollider(shape.setMass(mass), body);
        this.colliders.props.set(prop.id, replacement);
        this.colliders.bodies.set(prop.id, body);
      }
      this.configureWorldProp(prop, body);
    }
  }

  private configureWorldProp(prop: PropDescriptor, body: RigidBody | undefined): void {
    const collider = this.colliders.props.get(prop.id)!;
    collider.setCollisionGroups(collisionGroups('prop'));
    const craneRail = prop.poiId === 'crane-yard' && prop.kind === 'safety-rail' &&
      prop.restitution === 0 && !body;
    if (craneRail) this.safetyRailHandles.add(collider.handle);
    if (craneRail || !prop.climbable) this.blockedClimbHandles.add(collider.handle);
    collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
    const material = prop.kind === 'rock' ? 'rock' :
      prop.kind === 'ramp' ? 'wood' : prop.kind === 'hay-bale' ? 'grass' :
      prop.kind === 'bumper' ? 'rubber' : 'wood';
    applyPhysicsMaterial(collider, material);
    if (body) {
      this.physics.registerBody(body, { kind: 'prop', owner: prop.id, data: prop.kind });
      this.propByBody.set(body.handle, prop);
    }
  }

  private forgetWorldProp(id: string): void {
    const body = this.colliders.bodies.get(id);
    if (body) {
      this.water.untrack(body);
      this.propByBody.delete(body.handle);
    }
    const collider = this.colliders.props.get(id);
    if (collider) {
      this.blockedClimbHandles.delete(collider.handle);
      this.climbEffortScales.delete(collider.handle);
      this.safetyRailHandles.delete(collider.handle);
    }
    this.colliders.bodies.delete(id);
    this.colliders.props.delete(id);
    this.destroyedProps.add(id);
  }

  seatStockHayBale(prop: PropDescriptor, body: RigidBody): void {
    if (!isLegacyStockBale(prop)) return;
    const seat = findStockBaleSeat(this.island, this.colliders, prop, body.translation(), body.rotation());
    if (seat) {
      body.setTranslation(seat, true);
      this.physics.registerBody(body, { kind: 'prop', owner: prop.id, data: prop.kind });
    }
    this.physics.raw.propagateModifiedBodyPositionsToColliders();
  }

  /** Lend a contract a replacement for a lost world bale using its original art and shape. */
  restockHayBale(id: string): RigidBody | undefined {
    if (this.colliders.bodies.get(id)?.isValid()) return;
    const prop = this.island.props.find(p => p.id === id && p.kind === 'hay-bale');
    const shape = this.island.colliders.find(c => c.shape !== 'heightfield' && c.id === id);
    if (!prop || !shape || shape.shape === 'heightfield' || shape.body.type !== 'dynamic') return;
    this.forgetWorldProp(id);
    addRapierPropCollider(this.physics.raw, this.colliders, shape);
    const body = this.colliders.bodies.get(id)!;
    this.configureWorldProp(prop, body);
    this.seatStockHayBale(prop, body);
    this.water.track(body, { buoyancyScale: 1.15 });
    // Contract replacements can still be pushed and licked. Skipping breakable
    // registration keeps the same lost bale from creating infinite debris or score.
    this.destroyedProps.delete(id);
    return body;
  }

  removeRestockedHayBale(id: string, body: RigidBody): void {
    if (this.colliders.bodies.get(id) !== body) return;
    const tether = this.goat.interactions;
    if (tether.tongueBody?.handle === body.handle) tether.detachTongue('replaced');
    if (body.isValid()) this.physics.removeBody(body);
    this.forgetWorldProp(id);
  }

  private registerChaosProps(): void {
    for (const [id, body] of this.colliders.bodies) {
      const prop = this.island.props.find(p => p.id === id);
      if (!prop) continue;
      this.water.track(body, { buoyancyScale: prop.kind === 'barrel' || prop.kind === 'hay-bale' ? 1.15 : .8 });
      if (prop.breakable && !isSodaBarrel(prop)) {
        // Packed loading bales endure routine handling and still break on a hard hit.
        const threshold = id.startsWith(HOOFINGTON_HAUL_BALE_PREFIX) ? 36 :
          Math.max(9, Math.min(38, body.mass() * .92));
        this.breakables.register(body, {
          impulseThreshold: threshold, damageThreshold: threshold * 2.5,
          chunks: prop.kind === 'hay-bale' ? 4 : 6, burstImpulse: 13,
          fracture: prop.kind === 'lamp' ? 'post' : 'block',
        });
      }
      if (prop.kind === 'fence' || prop.kind === 'crate' || prop.kind === 'sign') {
        this.chains.registerDomino(body, { neighbourRadius: 4.6 });
      }
      if (isSodaBarrel(prop)) {
        this.chains.registerSoda(body, { impactThreshold: SODA_POP_IMPULSE, radius: 4.5, shoveImpulse: 38 });
      }
    }
  }

  private addWaterVolumes(): void {
    const upper = getDamHeadwater(this.island);
    const depth = 4 * upper.scale;
    this.water.addVolume({
      id: 'dam-upper-reservoir',
      center: V((upper.left + upper.right) / 2, upper.level - depth / 2, (upper.rear + upper.front) / 2),
      halfExtents: V((upper.right - upper.left) / 2, depth / 2, (upper.front - upper.rear) / 2),
      flow: V(),
      containsXZ: (x, z) => isDamHeadwater(this.island, x, z),
    });
    const outflow = getDamOutflow(this.island);
    this.water.addVolume({
      id: 'reservoir',
      center: V((outflow.left + outflow.right) / 2, (outflow.top + outflow.bottom) / 2,
        (outflow.near + outflow.far) / 2),
      halfExtents: V((outflow.right - outflow.left) / 2, (outflow.top - outflow.bottom) / 2,
        (outflow.far - outflow.near) / 2),
      flow: V(0, 0, 1.2),
      containsXZ: outflow.containsXZ,
      surfaceYAt: (_x, z) => outflow.surfaceY(z),
    });
    for (let i = 1; i < this.island.river.length; i++) {
      // The visible outflow replaces these original river reaches.
      if (i >= DAM_UPSTREAM_RIVER_END && i <= DAM_FOREST_RIVER_START) continue;
      const a = this.island.river[i - 1]!, b = this.island.river[i]!;
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const level = (a.level + b.level) / 2;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const speed = Math.min(4, 1.2 + (a.level - b.level) / Math.max(1, length));
      const upstream = i < DAM_UPSTREAM_RIVER_END;
      const bankHalfWidth = Math.max(a.width, b.width) * (upstream ? .5 : .42);
      const widthX = Math.abs(b.x - a.x) / 2 + bankHalfWidth;
      const widthZ = Math.abs(b.z - a.z) / 2 + bankHalfWidth;
      const touchesDam = mx + widthX > upper.left && mx - widthX < upper.right &&
        mz + widthZ > upper.rear && mz - widthZ < outflow.far;
      this.water.addVolume({
        id: 'river-' + i,
        center: V(mx, level - 1.7, mz),
        halfExtents: V(widthX, 1.7, widthZ),
        ...(upstream || touchesDam ? { containsXZ: (x: number, z: number) => {
          if (touchesDam && (outflow.containsXZ(x, z) ||
              (x >= upper.left && x <= upper.right && z >= upper.rear && z < outflow.near))) return false;
          if (!upstream) return true;
          // A diagonal reach's bounds also cover the adjacent dry trails.
          // Use the visible channel's interpolated bank width within them.
          const { distance, t } = segmentProjection({ x, z }, a, b);
          return distance <= (a.width + (b.width - a.width) * t) / 2;
        } } : {}),
        flow: V((b.x - a.x) / Math.max(1, length) * speed, -.15,
          (b.z - a.z) / Math.max(1, length) * speed),
      });
    }
  }

  private makePlaySurfaces(): void {
    const addLauncher = (x: number, z: number, direction: Vec3, farmSpringboard = false): void => {
      const ground = heightAt(this.island, x, z);
      const halfExtents = V(2.1, .23, 2.1);
      const pos = V(x, ground + .22, z);
      if (farmSpringboard) {
        const ray = new RAPIER.Ray(V(x, ground + 1, z), V(0, -1, 0));
        const hit = this.colliders.terrain.castRay(ray, 2, false);
        pos.y = (hit >= 0 ? ray.origin.y - hit : ground) + halfExtents.y;
      }
      const id = this.surfaces.createLaunchPad({ position: pos, halfExtents, direction, launchSpeed: 15 });
      this.surfaceMarkers.push({ id, kind: 'launch', position: pos, halfExtents, direction,
        ...(farmSpringboard ? { farmSpringboard: true } : {}) });
    };
    const yard = this.island.props.find(prop => prop.poiId === 'hoofington' && prop.kind === 'trampoline');
    if (yard) {
      const { x, z } = yard.transform.position;
      addLauncher(x + yard.size.x / 2 + 5 * this.island.size / 600, z, V(0, .93, -.34), true);
    }
    const boardwalk = this.island.pois.find(p => p.id === 'baa-ardwalk')!;
    addLauncher(boardwalk.center.x + 6, boardwalk.center.z + 12, V(.2, .93, -.3));
    for (const prop of this.island.props) {
      const district = prop.poiId ?? prop.streetDistrict;
      if (prop.kind !== 'trampoline' || (district !== 'hoofington' && district !== 'baa-ardwalk')) continue;
      const position = prop.transform.position;
      const halfExtents = V(prop.size.x / 2, prop.size.y / 2, prop.size.z / 2);
      const id = this.surfaces.createTrampoline({
        id: prop.id, position, halfExtents, bounceSpeed: 13,
        sensorOnly: this.colliders.props.has(prop.id),
      });
      this.surfaceMarkers.push({ id, kind: 'trampoline', position, halfExtents, hasWorldArt: true });
    }
  }

  private installBuildEvents(): void {
    this.off.push(this.rules.events.on('build:placed', e => { this.addBuildBody(e.piece); }));
    this.off.push(this.rules.events.on('build:edited', e => {
      this.removeBuildBody(e.before.id); this.addBuildBody(e.after);
    }));
    this.off.push(this.rules.events.on('build:removed', e => { this.removeBuildBody(e.piece.id); }));
    this.off.push(this.rules.events.on('build:broken', e => {
      this.removeBuildBody(e.piece.id); this.award('destruction', 1);
    }));
    this.off.push(this.rules.events.on('build:collapsed', e => {
      for (const piece of e.pieces) {
        this.removeBuildBody(piece.id);
        const p = this.buildPosition(piece);
        const body = this.physics.createBox(p, V(.92, .45, .92), 7, 'build-piece');
        body.applyImpulse(V((piece.id % 3 - 1) * 5, 5, 2), true);
        this.fallingPieces.set(body.handle, { body, type: piece.type, born: this.physics.time });
      }
      if (e.pieces.length) this.award('topple', 1);
    }));
  }

  buildPosition(piece: Placement, origin = this.buildOrigin): Vec3 {
    const grid = TUNING.build.gridSize;
    const base = piece.foundationOffset === undefined
      ? grid / 2 : piece.foundationOffset + BUILD_PIECE_SIZES[piece.type].y / 2;
    return V(origin.x + piece.cell.x * grid, origin.y + piece.cell.y * grid + base,
      origin.z + piece.cell.z * grid);
  }

  private buildIntersectsGoat(placement: Placement): boolean {
    const shape = buildShape(placement.type);
    const position = this.buildPosition(placement);
    const rotation = yawQuaternion(placement.rotation * Math.PI / 2);
    const parameters = this.physics.raw.integrationParameters;
    const tolerance = parameters.normalizedAllowedLinearError * parameters.lengthUnit;
    // Direct shape tests also see party members created before the first fixed tick.
    const intersects = (goat: GoatRagdoll) => goat.bodies.some(body => {
      for (let i = 0; i < body.numColliders(); i++) {
        const collider = body.collider(i);
        const contact = collider.contactShape(shape, position, rotation, 0);
        if (contact && contact.distance < -tolerance) return true;
      }
      return false;
    });
    if (intersects(this.goat)) return true;
    for (const { goat } of this.party.bots.values()) if (intersects(goat)) return true;
    return false;
  }

  private addBuildBody(piece: BuildPiece): void {
    const p = this.buildPosition(piece);
    const rotation = yawQuaternion(piece.rotation * Math.PI / 2);
    const body = this.physics.raw.createRigidBody(RAPIER.RigidBodyDesc.fixed()
      .setTranslation(p.x, p.y, p.z).setRotation(rotation));
    const collider = new RAPIER.ColliderDesc(buildShape(piece.type));
    this.physics.raw.createCollider(collider.setCollisionGroups(collisionGroups('build-piece'))
      .setFriction(.85).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS |
        RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS), body);
    this.physics.registerBody(body, { kind: 'build-piece', owner: String(piece.id) });
    this.buildBodies.set(piece.id, body);
    if (piece.type === 'launch-pad') {
      this.surfaces.createLaunchPad({ id: 'hay-' + piece.id,
        position: p, halfExtents: V(.97, BUILD_PIECE_SIZES[piece.type].y / 2, .97),
        sensorOnly: true, direction: rotate(rotation, V(0, 1, -.45)), launchSpeed: 13 });
    }
  }

  private removeBuildBody(id: number): void {
    this.surfaces.remove('hay-' + id);
    const body = this.buildBodies.get(id);
    if (body) { this.physics.removeBody(body); this.buildBodies.delete(id); }
  }

  /** Sample the footprint below the aim point and keep the base on solid support. */
  private buildGround(x: number, z: number, feet: number): number | undefined {
    const halfWidth = this.buildPiece === 'wall' ? .18 : .85;
    const samples = [[0, 0], [-halfWidth, -.85], [halfWidth, -.85], [-halfWidth, .85], [halfWidth, .85]] as const;
    const heights: number[] = [];
    for (const [dx, dz] of samples) {
      const sample = this.buildSupportSample(V(x + dx, feet + 1.2, z + dz));
      if (sample === undefined) return;
      heights.push(sample);
    }
    const high = Math.max(...heights);
    if (high - Math.min(...heights) <= .60) return high;
  }

  private buildSupportSample(origin: Vec3): number | undefined {
    const down = V(0, -1, 0);
    const maxDepth = 9;
    const isFixedSupport = (collider: typeof this.colliders.terrain): boolean => {
      const body = collider.parent();
      return !collider.isSensor() &&
        (!body || (body.isFixed() && this.physics.bodyData(body.handle)?.kind !== 'build-piece'));
    };
    if (this.physics.stepCount > 0) {
      const hit = this.physics.raycast(origin, down, maxDepth, { predicate: isFixedSupport });
      return hit && hit.normal.y >= .56 ? hit.point.y : undefined;
    }

    // The first build preview can run before Rapier creates its query index.
    const ray = new RAPIER.Ray(origin, down);
    let nearest = maxDepth;
    let normalY = 0;
    for (const collider of [this.colliders.terrain, ...this.colliders.paths, ...this.colliders.props.values()]) {
      if (!isFixedSupport(collider)) continue;
      const hit = collider.castRayAndGetNormal(ray, nearest, true);
      if (hit && hit.timeOfImpact < nearest) {
        nearest = hit.timeOfImpact;
        normalY = hit.normal.y;
      }
    }
    return normalY >= .56 ? origin.y - nearest : undefined;
  }

  buildPreview(cameraYaw = this.intent.cameraYaw ?? this.goat.locomotion.heading): BuildPreview | null {
    if (!this.buildMode) return null;
    const torso = this.goat.torso.translation(), dir = forward(cameraYaw);
    const feet = torso.y - .97 * this.goat.size;
    const grid = TUNING.build.gridSize;
    const origin = this.buildOrigin;
    const x = torso.x + dir.x * 4.5, z = torso.z + dir.z * 4.5;
    // Camera heading turns clockwise from -Z. Build rotations use the
    // opposite yaw, and the ramp's ascending tread points toward local +Z.
    const degrees = -cameraYaw * 180 / Math.PI + (this.buildPiece === 'ramp' ? 180 : 0);
    const snap = this.rules.build.snap(V(x - origin.x, 0, z - origin.z), degrees);
    const ground = this.buildGround(origin.x + snap.cell.x * grid, origin.z + snap.cell.z * grid, feet);
    let placement: Placement = { ...snap, type: this.buildPiece, foundationOffset: (ground ?? feet) - origin.y };
    let validation: Validation = ground === undefined ? { valid: false, reason: 'no-support' } :
      this.rules.build.validatePlacement(placement);
    let closest = ground === undefined ? Infinity : Math.abs(feet - ground);

    // Extend an existing grid at the player's height. Different foundations do
    // not prop each other up, even if their integer cells are adjacent.
    const foundations = new Set(this.rules.build.pieces.filter(piece =>
      Math.abs(piece.cell.x - snap.cell.x) + Math.abs(piece.cell.z - snap.cell.z) <= 1)
      .map(piece => piece.foundationOffset));
    for (const offset of foundations) {
      const datum = origin.y + (offset ?? 0);
      const y = Math.round((feet - datum) / grid);
      const height = datum + y * grid;
      const distance = Math.abs(feet - height);
      if (y < 1 || distance >= closest || (ground !== undefined && height < ground - .05)) continue;
      const candidate: Placement = { ...snap, type: this.buildPiece, cell: { ...snap.cell, y },
        ...(offset === undefined ? {} : { foundationOffset: offset }) };
      const support = this.rules.build.validatePlacement(candidate);
      if (!support.valid) continue;
      closest = distance;
      placement = candidate;
      validation = support;
    }
    return { placement, position: this.buildPosition(placement), validation };
  }

  private placeBuild(): void {
    const preview = this.buildPreview();
    if (preview?.validation.valid) this.rules.build.place(preview.placement);
  }

  /** Advance by wall-clock elapsed seconds; Rapier alone handles accumulator and fixed ticks. */
  advance(seconds: number, intent: PlayerIntent = {}): ReturnType<PhysicsWorld['step']> {
    if (this.disposed) throw new Error('Game is disposed');
    if (!Number.isFinite(seconds) || seconds < 0) {
      throw new RangeError('frameSeconds must be a finite, non-negative number');
    }
    if (this.travel.active && (this.party.match || this.gigs.active?.status === 'running')) this.leaveRide(true);
    if (this.cart.ridden && !this.travelAvailable) this.leaveCart(false);
    if (this.sleigh.flying && (!this.winterlight.active || !this.freeRoam || intent.interact)) {
      this.leaveSleigh();
      intent = {};
    } else if (intent.interact && this.atSleigh) {
      this.sleigh.board(this.goat.size);
      this.mountPassenger(this.sleigh.seat,this.sleigh.heading,true);
    }
    if (intent.switchForm && !this.driver) {
      this.form = this.form === 'goat' ? 'roman' : 'goat';
      this.formChangedAt = this.physics.time;
      this.formUnavailableUntil = -Infinity;
      const position = this.goat.torso.translation();
      this.sendVfxCue({type:'hiccup',position,size:this.goat.size});
      this.sendMaterialAudio({type:'hiccup',position,roman:this.form==='roman'});
    }
    if (intent.unstick) this.unstick();
    this.intent = intent;
    this.grazePending ||= !!intent.graze;
    // The renderer can sample both edges before physics advances. Keep their
    // order so the ability state machine sees every press and its release.
    for (const button of EDGE_BUTTONS) {
      const state = this.buttons[button];
      const pressed = Boolean(intent[button]);
      if (pressed !== state.sampled) {
        state.pending.push({ pressed,
          ...(button === 'jump' ? { glide: Boolean(intent.glide) } : {}),
          ...(button === 'flingTongue' ? { tongue: Boolean(intent.tongue) } : {}),
        });
      }
      state.sampled = pressed;
    }
    if (!this.ambientLifeEnabled) this.playgrounds?.clear();
    if (this.travel.active || this.cart.ridden || this.sleigh.flying) return this.physics.step(seconds);
    if (intent.toggleBuild) this.buildMode = !this.buildMode;
    if (intent.buildPiece) this.buildPiece = intent.buildPiece;
    if (intent.placeBuild && this.buildMode) this.placeBuild();
    this.toys.input(intent);
    const result = this.physics.step(seconds);
    this.party.advanceDroppedCountdown(result.droppedSeconds);
    // WaterSystem.setSeaLevel wakes all tracked Rapier bodies. It must run
    // outside PhysicsWorld's callbacks to avoid re-entering Rapier during step.
    if (this.party.match && this.water.seaLevel !== this.party.match.tideLevel) {
      // Breakable bodies can be removed by other lanes before water's next
      // before-step maintenance. Never wake a stale Rapier handle on tide rise.
      for (const [id, body] of this.colliders.bodies) {
        if (this.physics.raw.getRigidBody(body.handle)) continue;
        this.forgetWorldProp(id);
      }
      this.water.setSeaLevel(this.party.match.tideLevel);
    }
    return result;
  }

  /** One and exactly one deterministic fixed tick for Node/Vitest. */
  step(intent: PlayerIntent = {}): void { this.advance(FIXED_DT, intent); }

  private beforeTick(dt: number): void {
    this.winterlight.syncColliders(this.physics, this.winterlight.active && !this.party.match);
    this.wonders.active = this.winterlight.active;
    this.wonders.syncColliders(this.physics, !this.party.match);
    this.cart.setAvailable(!this.party.match && this.gigs.active?.status !== 'running');
    const ambientEnabled = this.ambientLifeEnabled;
    this.townFixtures.setEnabled(ambientEnabled);
    if ((!ambientEnabled || this.cart.ridden) && this.town.site) this.town.reset();
    for (const resident of this.life.residents) {
      const height = resident.height * (1 - .25 * (resident.seat?.progress ?? 0));
      this.residentCapsules.sync(resident.id, resident.position, height, resident.radius);
    }
    const weather = islandWeather(this.physics.time, this.season);
    this.roadsideBreaks.update(weather, this.water.seaLevel);
    this.snowGoats.syncColliders(this.physics, this.season === 'winter');
    this.postmaster.step(ambientEnabled, this.water.seaLevel, this.goat.torso.translation());
    this.traffic.companionsReady = this.crew.companionsReady;
    this.traffic.step(dt, {enabled:this.travelAvailable,seaLevel:this.water.seaLevel,
      player:{position:this.goat.torso.translation(),radius:.61*this.goat.size,height:1.15*this.goat.size},
      residents:ambientEnabled ? this.life.residents : [],obstacles:this.lifeObstacles,wet:this.season === 'winter' ? .52 : weather.wet});
    // Resolve the outing first so the same two actors occupy either the shop or the car on this tick.
    this.crew.step(dt, this.physics.time, this.goat.torso.translation(), this.water.seaLevel, ambientEnabled || !!this.travel.active);
    if (!ambientEnabled) this.happenings.records?.stop();
    // Do not carry a cosmetic tether into a mode that disables its target.
    if (!ambientEnabled && this.marketFruitTether) this.goat.interactions.detachTongue('replaced', false);
    this.market.setEnabled(ambientEnabled);
    const intent = { ...this.intent, graze:this.grazePending };
    this.grazePending = false;
    for (const button of EDGE_BUTTONS) {
      const state = this.buttons[button];
      const transition = state.pending.shift();
      if (transition) {
        state.applied = transition.pressed;
        if (button === 'jump') intent.glide = transition.glide;
        if (button === 'flingTongue') intent.tongue = transition.tongue;
      }
      intent[button] = state.applied;
    }
    if (this.sleigh.flying) {
      this.rules.update(dt);
      const prize = this.sleigh.tick(dt,intent);
      if (prize !== undefined) {
        if (prize) this.rules.wallet.credit(prize,'winterlight');
        this.leaveSleigh();
      } else {
        this.movePassenger(this.sleigh.seat,this.sleigh.heading,yawQuaternion(-this.sleigh.heading));
      }
      return;
    }
    if (this.cart.ridden) {
      this.rules.update(dt);
      if (this.cart.drive(dt,intent)) this.leaveCart(true);
      else this.movePassenger(this.cart.seat(),this.cart.heading,this.cart.body.rotation());
      return;
    }
    if (this.travel.active) {
      this.landShark.reset();
      this.stuntGear.reset();
      // Passengers rest while the same inputs steer the craft.
      this.rules.update(dt);
      const warps = this.travel.warps;
      const reward = this.travel.tick(dt, intent, this.water.seaLevel, this.physics.time);
      if (reward) this.rules.wallet.credit(reward, 'travel-trial');
      const craft=this.travel.craft[this.travel.active];
      if(craft.kind==='bumper'){
        const ball=this.midwayBall.translation(),dx=ball.x-craft.position.x,dz=ball.z-craft.position.z,d=Math.hypot(dx,dz);
        if(d>.01 && d<1.5*(craft.scale??1)+.58 && Math.abs(ball.y-craft.position.y)<1.8){
          const v=this.midwayBall.linvel(),push=Math.max(0,Math.abs(craft.speed)*.95-(v.x*dx+v.z*dz)/d);
          if(push)this.midwayBall.applyImpulse(mul(V(dx/d,.06,dz/d),this.midwayBall.mass()*push),true);
        }
      }
      if((craft.kind==='bumper'||craft.kind==='icecream'||craft.kind==='monster') && this.travel.midway.takeKick()){
        // A scoop lands well ahead of the van. Monster tyres stomp all round.
        const nose=add(craft.position,mul(forward(craft.heading),(craft.kind==='icecream'?4.4:craft.kind==='monster'?.2:1.4)*(craft.scale??1)));
        nose.y+=.7;
        const hit=new Set<number>();
        this.physics.raw.intersectionsWithShape(nose,yawQuaternion(-craft.heading),new RAPIER.Ball((craft.kind==='monster'?3.6:2)*(craft.scale??1)),collider=>{
          const body=collider.parent();if(body)hit.add(body.handle);
          return true;
        });
        // Rapier borrows its body set during the shape query. Apply impulses only after it returns.
        for(const handle of hit){
          const body=this.physics.raw.getRigidBody(handle);
          if(!body?.isDynamic()||!body.isEnabled()||this.goat.ownsBody(body))continue;
          const pos=body.translation(),dx=pos.x-craft.position.x,dz=pos.z-craft.position.z,len=Math.hypot(dx,dz)||1;
          body.applyImpulse(mul(V(dx/len*8,5,dz/len*8),Math.min(60,body.mass())),true);
        }
      }
      this.movePassenger(this.travel.seat(),craft.heading,this.travel.riderRotation());
      // A splashdown return warps the craft to its station; do not draw the rider sliding there.
      if (this.travel.warps !== warps) for (const body of this.goat.bodies) this.physics.resetInterpolation(body);
      return;
    }
    this.delivery.step(dt, this.goat.torso.translation(), this.goat.size, !!this.party.match, !!this.missions?.hails(this.happeningPosition()));
    if (this.pendingSize !== null && this.goat.size !== this.pendingSize) {
      this.water.untrack(this.goat.torso);
      const run = this.gigs.active;
      const held = this.goat.interactions.tongueBody;
      const courier = run?.setup.config;
      const keepParcel = !!intent.tongue && !!held && run?.status === 'running' &&
        courier?.kind === 'rooftop-express' &&
        this.gigs.props.get(courier.parcelId)?.body.handle === held.handle;
      const previousSize = this.goat.size;
      this.goat.resize(this.pendingSize, keepParcel);
      if (keepParcel && previousSize > this.goat.size &&
          this.goat.interactions.tongueBody?.handle === held.handle) {
        this.gigs.noteCourierShrink(previousSize);
      }
      this.water.track(this.goat.torso, { buoyancyScale: .7, paddleSpeed: 2.6 });
      this.lastY = this.goat.torso.translation().y;
      this.pendingSize = null;
    }
    if (intent.tongue && !this.licking && !this.goat.isRagdoll) this.missions?.noteLick(this.happeningPosition(),
      forward(this.goat.locomotion.heading), this.goat.interactions.tuning.tongueRange * this.goat.size);
    this.licking = !!intent.tongue;
    this.stepTown(intent, dt);
    const movement=this.prizes.step(this.town.usingHandle?{...intent,tongue:false,reelTongue:false,flingTongue:false}:intent,dt);
    this.driveGoat(this.goat, movement, this.rules, true, dt);
    this.toys.tick(dt, intent);
    this.party.beforeTick(intent);
  }

  private stepTown(input:PlayerIntent, dt:number):void {
    if(!this.ambientLifeEnabled || this.prizes.trial || this.landShark.trial){
      if(this.town.site)this.town.reset();
      return;
    }
    const feet=this.happeningPosition(), site=this.town.locate(feet.x,feet.y,feet.z);
    if(!site){if(this.town.site)this.town.reset();return;}
    const c=Math.cos(site.yaw), n=Math.sin(site.yaw), dx=(feet.x-site.at.x)/site.scale, dz=(feet.z-site.at.z)/site.scale;
    const yaw=input.cameraYaw??this.goat.locomotion.heading, velocity=this.goat.torso.linvel();
    let mouth:Vec3|undefined;
    if(site.entry[0]==='egg'){
      const head=this.goat.head.translation(),face=forward(this.goat.locomotion.heading);
      const hx=(head.x+.66*this.goat.size*face.x-site.at.x)/site.scale,hz=(head.z+.66*this.goat.size*face.z-site.at.z)/site.scale;
      mouth=V(c*hx-n*hz,(head.y-.10*this.goat.size-site.at.y)/site.scale,n*hx+c*hz);
    }
    this.town.tick(site,{mouth,x:c*dx-n*dz,z:n*dx+c*dz,y:(feet.y-site.at.y)/site.scale,
      lookX:Math.sin(yaw+site.yaw),lookZ:-Math.cos(yaw+site.yaw),speed:Math.hypot(velocity.x,velocity.z),
      grounded:this.goat.locomotion.grounded,sprint:!!input.sprint,jump:!!input.jump,ram:!!input.chargeHeadbutt,
      baa:!!input.bleat,lick:!!input.tongue},dt);
    const lift=this.town.impulse;
    if(lift){
      const zip=site.entry[0]==='zip',gain=zip?Math.min(1,dt*23):1;
      const x=(c*lift.x+n*lift.z)*site.scale,z=(c*lift.z-n*lift.x)*site.scale;
      for(const b of this.goat.bodies){
        const mass=b.mass()*gain;
        b.applyImpulse(V(zip?(x-velocity.x)*mass:0,(lift.y*site.scale-velocity.y+(zip ? .65 : 0))*mass,
          zip?(z-velocity.z)*mass:0),true);
      }
    }
  }

  /** Shared player/bot gameplay intent -> ability rules -> physical ragdoll route. */
  driveGoat(goat: GoatRagdoll, input: PlayerIntent, sim: GameSimulation,
    player: boolean, dt = FIXED_DT): void {
    const torso = goat.torso;
    const velocity = torso.linvel();
    const cameraYaw = input.cameraYaw ?? goat.locomotion.heading;
    const match = this.party.match;
    const hayHeist = match?.mode === 'hay-heist';
    // PartySession already applies the carrying effect to bot movement. The
    // human enters here with raw input and needs the same effect once.
    const carryEffects = hayHeist && player ? match.getEffects(goat.id) : undefined;
    const speed = carryEffects?.speedMultiplier ?? 1;
    const mx = Math.max(-1, Math.min(1, input.moveX ?? 0)) * speed;
    const mz = Math.max(-1, Math.min(1, input.moveZ ?? 0)) * speed;
    const wish = V(Math.sin(cameraYaw) * mz + Math.cos(cameraYaw) * mx, 0,
      -Math.cos(cameraYaw) * mz + Math.sin(cameraYaw) * mx);
    const held = goat.interactions.tongueBody;
    const towingParcel = player && input.tongue === true && held !== null &&
      this.physics.bodyData(held.handle)?.data === 'parcel';
    const wall = goat.locomotion.findClimbSurface(wish);
    // Rooftop Express was tuned around its active parcel making chest contact
    // on a loaded approach. Keep that route independent of ordinary prop climbs.
    const courierParcelContact = towingParcel && wall?.body?.handle === held.handle;
    const blockedClimb = wall !== null && (this.blockedClimbHandles.has(wall.collider.handle) ||
      (wall.body?.isDynamic() === true && !courierParcelContact));
    const climbContact = blockedClimb ? null : wall;
    const head = goat.head.translation();
    const seekingTongueTarget = player && input.tongue && !goat.interactions.isTongueAttached;
    const courierAim = seekingTongueTarget && goat.size > 1
      ? this.rooftopParcelAim(goat) : undefined;
    // PartyMatch owns Hay Heist pickup/drop from the original tongue input.
    // The generic tongue ray would also tether the goat to nearby terrain.
    const directHit = hayHeist ? null : this.physics.raycast(courierAim ? goat.interactions.tongueOrigin : head,
      courierAim ?? add(forward(goat.locomotion.heading), V(0, -.10, 0)),
      9 * goat.size, { predicate: collider => !goat.ownsBody(collider.parent()) });
    const assistedAim = seekingTongueTarget && !match
      ? this.gigs.escortGnomeAim(goat, wish) ?? this.hayHaulBaleAim(goat, wish, cameraYaw, directHit?.body?.handle)
        ?? (courierAim ? undefined : this.coastGnomeAim(goat, directHit))
      : undefined;
    const hit = assistedAim?.hit ?? directHit;
    const prop = hit ? [...this.colliders.props].find(([, c]) => c.handle === hit.collider.handle) : undefined;
    const lickable = !!hit && (!prop || this.island.props.find(p => p.id === prop[0])?.lickable !== false);
    const facts: GoatPhysicsFacts = {
      grounded: goat.locomotion.grounded && climbContact === null,
      canCoyoteJump: goat.locomotion.canCoyoteJump,
      landingSoon: goat.locomotion.landingSoon,
      airborneTime: goat.locomotion.airborneSeconds,
      climbEffort: Math.hypot(mx, mz) * (climbContact
        ? this.climbEffortScales.get(climbContact.collider.handle) ?? 1 : 1),
      touchingSteepWall: climbContact !== null,
      speed: Math.hypot(velocity.x, velocity.z),
      size: sim.style.tier,
      tongueTarget: lickable && hit ? 'hit-' + hit.collider.handle : null,
      climbDistance: player ? this.climbMetres : 0,
    };
    if (player) this.climbMetres = 0;
    if (player && !this.prizes.active) this.stepLandShark(input, dt, wish);
    const shark = player && !this.prizes.active && this.ambientLifeEnabled && (this.landShark.loan || this.keepsakes.equipped.back==='land-shark');
    const rulesIntent: GoatIntent = {
      sprint: input.sprint && (carryEffects?.canSprint ?? true),
      climb: input.climb ?? (goat.locomotion.isClinging || Math.hypot(mx, mz) > .1),
      chargeHeadbutt: (player ? !this.buildMode : true) && input.chargeHeadbutt,
      tongue: !hayHeist && input.tongue, reelTongue: !hayHeist && input.reelTongue,
      flingTongue: !hayHeist && input.flingTongue, bleat: input.bleat, flop: input.flop,
      jump: !shark && input.jump, glide: !shark && input.glide && !(player && this.ambientLifeEnabled && this.keepsakes.equipped.head === 'pinwheel-cap'),
    };
    const result = sim.update(dt, rulesIntent, facts);
    const commands = result.commands[0]!;
    if (player && !match && facts.grounded && !goat.isRagdoll && sim.abilities.headbuttCharge > 0 &&
        Math.hypot(mx, mz) <= .08 && !commands.jump && !commands.ragdoll) {
      this.faceDemolitionCharge(goat, cameraYaw);
    }
    const parcelHeld = towingParcel && commands.tongue?.action !== 'fling';
    const safetyRail = !commands.jump && !commands.ragdoll
      ? this.nearbySafetyRail(goat, wish) : undefined;
    goat.locomotion.setInput({
      aviator: player && this.form==='roman' && !shark && this.prizes.active!=='ufo-claw',
      x: mx, z: mz, cameraYaw, sprint: commands.setSprint || (shark && this.landShark.diving),
      canSprint: commands.setSprint || (shark && this.landShark.diving), canClimb: commands.setClimb, canGlide: commands.setGlide, climbContact,
      inWater: this.water.sample(goat.torso).fraction > 0,
      acceptForwardSupport: parcelHeld ? this.gigs.isCourierRamp : undefined,
      safetyRail,
    });
    this.water.setPaddle(goat.torso, wish);
    this.executeCommands(commands, goat, player, assistedAim?.direction ?? courierAim);
    if (player && !shark && !this.prizes.active) this.stuntGear.step(input, commands, dt);
    else if (player) this.stuntGear.reset();
    if (player && input.graze && this.canGraze()) {
      if (this.gigs.active?.setup.config.kind === 'mow-down') this.gigs.noteAbility({ type: 'eat' });
      else if (this.ambientLifeEnabled && !goat.isRagdoll && this.roadsideBreaks.eat(this.happeningPosition(), this.physics.time)) {
        this.rules.abilities.eatHoneyRolls(1);
        this.sendMaterialAudio({ type: 'eat-roll', position: goat.head.translation() });
      }
    }
  }

  /** Turn the grounded body during the charge when a contract crate is in reach and in view. */
  private faceDemolitionCharge(goat: GoatRagdoll, look: number): void {
    const run = this.gigs.active;
    if (run?.status !== 'running' || run.setup.config.kind !== 'demolition-contract') return;
    const torso = goat.torso.translation();
    const head = goat.head.translation();
    const reach = goat.interactions.tuning.headbuttRange * goat.size +
      Math.hypot(head.x - torso.x, head.z - torso.z);
    const hit = this.physics.raycast(V(torso.x, head.y, torso.z), forward(look), reach, {
      predicate: collider => !goat.ownsBody(collider.parent()),
    });
    const owner = hit?.body && this.physics.bodyData(hit.body.handle)?.owner;
    if (owner && run.setup.config.pieces.some(piece => piece.id === owner)) goat.locomotion.heading = look;
  }

  private nearbySafetyRail(goat: GoatRagdoll, wish: Vec3): MovementInput['safetyRail'] {
    if (!goat.locomotion.grounded || goat.isRagdoll) return;
    const position = goat.torso.translation();
    const scale = this.island.size / 600;
    const inCraneYard = Math.abs(position.x - this.craneCenter.x) <= CRANE_YARD_PLAN.halfWidth * scale &&
      Math.abs(position.z - this.craneCenter.z) <= CRANE_YARD_PLAN.halfDepth * scale;
    if (!inCraneYard) {
      const end = this.boardwalkEnd;
      if (!end || position.z < end.edgeZ - 5 * scale || position.z > end.edgeZ ||
          Math.abs(position.x - end.deck.transform.position.x) > end.deck.size.x / 2) return;
    }
    return goat.locomotion.findSafetyRail(wish, this.safetyRailHandles);
  }

  /** The courier can lick the parcel below a grown goat's normal shallow aim.
   * The usual first-hit ray still needs a clear path from the mouth. */
  private rooftopParcelAim(goat: GoatRagdoll): Vec3 | undefined {
    const run = this.gigs.active;
    const course = run?.setup.config;
    if (run?.status !== 'running' || course?.kind !== 'rooftop-express') return;
    const parcel = this.gigs.props.get(course.parcelId);
    if (!parcel || parcel.broken) return;
    const target = parcel.body.translation();
    const offset = sub(target, goat.torso.translation());
    if (Math.hypot(offset.x, offset.y, offset.z) >= 5 * goat.size) return;
    const facing = forward(goat.locomotion.heading);
    if (facing.x * offset.x + facing.z * offset.z < Math.hypot(offset.x, offset.z) * .7) return;
    return sub(target, goat.interactions.tongueOrigin);
  }

  /** The loose gnome can roll above or below the normal tongue ray on the turnout slope. */
  private coastGnomeAim(goat: GoatRagdoll, directHit: RayHit | null):
    { direction: Vec3; hit: RayHit } | undefined {
    const gnome = this.colliders.bodies.get(COAST_TURNOUT_GNOME_ID);
    if (!gnome?.isValid() || !gnome.isEnabled()) return;
    const target = gnome.translation();
    const offset = sub(target, goat.torso.translation());
    if (Math.hypot(offset.x, offset.y, offset.z) > 3.5) return;
    const facing = forward(goat.locomotion.heading);
    if (facing.x * offset.x + facing.z * offset.z < Math.hypot(offset.x, offset.z) * Math.cos(Math.PI / 9)) return;

    // Keep an ordinary prop or scenery hit, even if only one of the two rays sees it.
    const terrain = this.colliders.terrain.handle;
    const hitsOtherScenery = (hit: RayHit | null): boolean =>
      hit !== null && hit.collider.handle !== terrain && hit.body?.handle !== gnome.handle;
    const tongue = goat.interactions;
    if (hitsOtherScenery(directHit) || hitsOtherScenery(tongue.raycastTongue())) return;
    const direction = sub(target, tongue.tongueOrigin);
    const hit = tongue.raycastTongue(direction);
    if (hit?.body?.handle === gnome.handle) return { direction, hit };
  }

  /** Let a stationary player aim at a nearby marked bale by looking toward it. */
  private hayHaulBaleAim(goat: GoatRagdoll, wish: Vec3, cameraYaw: number,
    directBodyHandle: number | undefined):
    { direction: Vec3; hit: RayHit } | undefined {
    const run = this.gigs.active;
    if (run?.status !== 'running' || run.setup.config.kind !== 'hay-haul') return;
    const bales = run.setup.config.bales.filter(({ id }) => !run.finishedIds.includes(id));
    const tongue = goat.interactions;
    const origin = tongue.tongueOrigin;
    const torso = goat.torso.translation();
    const movement = Math.hypot(wish.x, wish.z);
    const aim = movement > .08 ? mul(wish, 1 / movement) : forward(cameraYaw);
    let bestDistance = Math.min(4, HAY_HAUL_TAG_RADIUS * goat.size);
    let best: { direction: Vec3; hit: RayHit } | undefined;
    for (const { id } of bales) {
      const body = this.colliders.bodies.get(id);
      if (!body?.isValid() || !body.isEnabled()) continue;
      const target = body.translation();
      const offset = sub(target, torso);
      const distance = Math.hypot(offset.x, offset.y, offset.z);
      const alignment = aim.x * offset.x + aim.z * offset.z;
      if (alignment < Math.hypot(offset.x, offset.z) * .7) continue;
      if (body.handle === directBodyHandle && tongue.raycastTongue()?.body?.handle === body.handle) return;
      if (distance > bestDistance) continue;
      const direction = sub(target, origin);
      const hit = tongue.raycastTongue(direction);
      if (hit?.body?.handle !== body.handle) continue;
      bestDistance = distance;
      best = { direction, hit };
    }
    return best;
  }

  /** Test terrain proximity (not an overlapping prop's zero-normal ray).
   * Origin starts above the goat so the ray cannot begin inside the ground. */
  canGraze(): boolean {
    const torso = this.goat.torso.translation();
    const size = this.goat.size;
    const origin = add(torso, V(0, 2 * size, 0));
    const ground = this.physics.raycast(origin, V(0, -1, 0), 3.7 * size, {
      predicate: collider => collider.handle === this.colliders.terrain.handle,
    });
    return !!ground && ground.normal.y >= .55 &&
      torso.y - ground.point.y <= 1.5 * size &&
      torso.y >= ground.point.y - .25 * size;
  }

  /** Cosmetic events come from executed commands, never unaccepted input edges. */
  onVisualCue(listener: (cue: GoatVisualCue) => void): () => void {
    this.visualCueListeners.add(listener);
    return () => { this.visualCueListeners.delete(listener); };
  }

  onVfxCue(listener: (cue: GameVfxCue) => void): () => void {
    this.vfxCueListeners.add(listener);
    return () => { this.vfxCueListeners.delete(listener); };
  }

  sendVfxCue(cue: GameVfxCue): void {
    for (const listener of this.vfxCueListeners) listener(cue);
  }

  onMaterialAudio(listener: (contact: MaterialAudioContact) => void): () => void {
    this.materialAudioListeners.add(listener);
    return () => { this.materialAudioListeners.delete(listener); };
  }

  reportGnomeBreak(position: Vec3): void {
    this.sendMaterialAudio({ type: 'gnome-break', position: { ...position } });
  }

  private sendMaterialAudio(contact: MaterialAudioContact): void {
    for (const listener of this.materialAudioListeners) listener(contact);
  }

  private sendVisualCue(goat: GoatRagdoll, action: GoatVisualCue['action']): void {
    const cue = { goatId: goat.id, action };
    for (const listener of this.visualCueListeners) listener(cue);
  }

  private executeCommands(commands: AbilityCommands, g = this.goat, player = true,
    tongueAim?: Vec3): void {
    if (commands.jump) {
      if (player) this.missions?.noteJump();
      if (commands.jump.kind === 'wall-kick') g.locomotion.kickOffWall();
      else if (commands.jump.kind === 'flip') g.locomotion.requestFlip();
      else if (commands.jump.kind === 'buffered-jump') g.locomotion.bufferGroundJump();
      else g.locomotion.requestJump();
    }
    if (commands.headbutt) {
      this.sendVisualCue(g, 'headbutt');
      if (player) this.lastActionTime = this.physics.time;
      const charge = Math.min(1, commands.headbutt.charge / TUNING.headbutt.maxCharge);
      // The physics lane's downward grazing ray can choose the terrain before a
      // nearby crate. Retain its torso lunge, then resolve an explicitly dynamic
      // forward target in core when that ray did not find one.
      const facing = forward(g.locomotion.heading);
      const origin = add(g.head.translation(), V(0, .04 * g.size, 0));
      const range = g.interactions.tuning.headbuttRange * g.size;
      if (player && !g.isRagdoll) {
        this.missions?.noteHeadbutt(this.happeningPosition(), facing, range);
        this.home?.noteHeadbutt(this.happeningPosition(), range);
        if (this.ambientLifeEnabled) this.cove?.noteHeadbutt(this.happeningPosition(), facing, range);
      }
      if (player && this.winterlightAvailable && !g.isRagdoll) {
        const feet = this.happeningPosition();
        this.winterlight.headbutt(feet, facing, g.size, range, this.physics.time, target => {
          const start = V(feet.x, feet.y + .72 * g.size, feet.z);
          const dx = target.x - start.x, dy = target.y + .52 * this.island.size / 600 - start.y, dz = target.z - start.z;
          const distance = Math.hypot(dx, dy, dz);
          return distance < .1 || !this.physics.raycast(start, V(dx / distance, dy / distance, dz / distance), distance,
            { predicate: collider => !g.ownsBody(collider.parent()) && !collider.isSensor() });
        });
        this.jamboree?.headbutt(feet, facing, g.locomotion.grounded, g.size, range, this.physics.time, true);
      }
      const preferred = this.physics.shapeCast(origin, g.head.rotation(), facing,
        new RAPIER.Ball(.22 * g.size), range, {
          predicate: collider => !g.ownsBody(collider.parent()) &&
            (collider.parent()?.isDynamic() === true || [...this.buildBodies.values()]
              .some(body => body.handle === collider.parent()?.handle)),
        });
      const contact = this.physics.shapeCast(origin, g.head.rotation(), facing,
        new RAPIER.Ball(.22 * g.size), range, {
          predicate: collider => !g.ownsBody(collider.parent()),
        });
      let knock: KnockedBodyEvent | undefined;
      const stopCapture = this.materialAudioListeners.size ? g.events.on(event => {
        if (event.type === 'knockedBody') knock = event;
      }) : undefined;
      let struck: RigidBody | null;
      const rush = player && this.form==='goat' && commands.setSprint && g.locomotion.grounded;
      try {
        struck = g.interactions.headbutt(charge,rush);
      } finally {
        stopCapture?.();
      }
      if (!struck && preferred?.body?.isDynamic()) {
        const target = preferred.body;
        // Do not reach through solid walls just because a movable target
        // happens to be visible to the dynamic-only shape query.
        const wall = this.physics.raycast(origin, facing, preferred.distance, {
          predicate: collider => !g.ownsBody(collider.parent()) && !collider.parent()?.isDynamic(),
        });
        if (!wall || wall.distance >= preferred.distance - .15 * g.size) {
          const impulse = g.mass * (1.1 + 1.9 * charge) * (rush ? 1.45 : 1);
          target.applyImpulseAtPoint(V(facing.x * impulse, impulse * .18,
            facing.z * impulse), preferred.point, true);
          knock = { type: 'knockedBody', goatId: g.id, time: this.physics.time,
            bodyHandle: target.handle, mass: target.mass(), speed: Math.hypot(
              target.linvel().x, target.linvel().y, target.linvel().z),
            impulse };
          g.events.emit(knock);
          struck = target;
        }
      }
      const target = struck ? this.physics.bodyData(struck.handle) : undefined;
      if (!g.isRagdoll) {
        const struckGoatId = target?.kind === 'goat' ? target.owner : undefined;
        this.party.noteHeadbutt(g.id, facing, struckGoatId ?? null);
      }
      if (player) {
        this.rescue?.noteHeadbutt(struck?.handle,
          mul(facing, g.mass * (1.1 + 1.9 * charge) * (rush ? 1.45 : 1)));
        this.gigs.noteAbility({ type: 'headbutt', targetId: target?.owner });
      }
      if (this.materialAudioListeners.size && !g.isRagdoll) {
        // Sample the wood/metal role while the body still exists. A stopped
        // headbutt can also reach a solid scenery collider without a knock.
        const kitSurface = contact && (!struck || contact.body?.handle === struck.handle)
          ? this.scenerySurfaces.get(contact.collider.handle) : undefined;
        const prop = struck ? this.propByBody.get(struck.handle)
          : contact && !kitSurface && !contact.body?.isDynamic() ? this.island.props.find(item =>
            this.colliders.props.get(item.id)?.handle === contact.collider.handle) : undefined;
        const role = struck && !prop ? this.physics.bodyData(struck.handle)?.data : undefined;
        const material = role === 'tower' || role === 'stack-crate' ? 'wood' : kitSurface ?? sceneryAudioMaterial(prop);
        const position = struck?.translation() ?? contact?.point;
        if (material && material !== 'hay' && position) {
          this.sendMaterialAudio({ type: 'headbutt', event: knock, material, position: { ...position },
            goatId: g.id, intensity: Math.min(1, commands.headbutt.impulse / 70) });
        }
      }
      // The preferred body can be removed immediately by the break below.
      const fixedBuildHandle = preferred?.body && !preferred.body.isDynamic() ? preferred.body.handle : undefined;
      if (struck) {
        if (player && this.ambientLifeEnabled) {
          const prop = this.propByBody.get(struck.handle);
          if (prop) this.market.disrupt(prop.id, facing, .8 + charge * 1.4, this.physics.time);
        }
        const impact = commands.headbutt.impulse * .75;
        const shake = commands.headbutt.level === 'meteor' ? Math.max(SODA_POP_IMPULSE, impact) : impact;
        if (!this.chains.shakeSoda(struck, shake)) this.breakables.hit(struck, impact);
      }
      // Fixed Hay-Build pieces cannot be returned from GoatInteractions.headbutt,
      // so use the same forward query to route impact to logical HP.
      let hitPiece = false;
      if (fixedBuildHandle !== undefined) {
        const pieceId = [...this.buildBodies].find(([, body]) => body.handle === fixedBuildHandle)?.[0];
        if (pieceId !== undefined) {
          hitPiece = true;
          this.rules.build.damage(pieceId, commands.headbutt.impulse * 3);
        }
      }
      if (struck || hitPiece || contact) {
        if (player && this.ambientLifeEnabled)
          this.life.react('headbutt', contact?.point ?? preferred?.point ?? origin,
            this.physics.time, .7 + charge);
        this.sendVfxCue({ type: 'headbutt-hit',
          position: contact?.point ?? preferred?.point ?? origin,
          direction: facing, power: .8 + charge * 1.8 });
      }
    }
    if (commands.tongue) {
      const cmd = commands.tongue;
      if (cmd.action === 'attach') {
        if (g.interactions.attachTongue(tongueAim)) {
          if (player) {
            this.lastTongueTime = this.physics.time;
            const body = g.interactions.tongueBody;
            this.gigs.noteAbility({ type: 'tongue', targetId: body ?
              this.physics.bodyData(body.handle)?.owner : undefined });
          }
        }
      } else if (cmd.action === 'reel') {
        if (!player || !this.gigs.startStackLift()) g.interactions.setReel(-1);
      } else if (cmd.action === 'fling') {
        const target = g.interactions.tongueBody;
        if (target?.isDynamic()) {
          const direction = forward(g.locomotion.heading);
          target.applyImpulse(mul(add(direction, V(0, .3, 0)), cmd.impulse), true);
        }
        g.interactions.detachTongue('released');
      } else if (cmd.action === 'detach') {
        const target = g.interactions.tongueBody;
        const escortGnome = player && target && this.physics.bodyData(target.handle)?.data === 'gnome';
        g.interactions.detachTongue('released', !escortGnome);
      } else g.interactions.setReel(0);
    } else g.interactions.setReel(0);
    if (commands.bleat) {
      this.sendVisualCue(g, 'bleat');
      if (player && !g.isRagdoll && (this.missions?.noteBleat(this.happeningPosition()) ||
        (this.ambientLifeEnabled && this.home?.noteBleat(this.happeningPosition())))) {
        g.interactions.bleat();
        return;
      }
      if (player && this.wonders.interact(this.happeningPosition(), g.locomotion.grounded, g.size, this.physics.time,
        this.winterlightAvailable && !g.isRagdoll)) {
        g.interactions.bleat();
        return;
      }
      if (player && this.jamboree?.interact(this.happeningPosition(), forward(g.locomotion.heading), g.locomotion.grounded,
        this.physics.time, this.winterlightAvailable && !g.isRagdoll)) {
        g.interactions.bleat();
        return;
      }
      if (player && this.winterlight.interact(this.happeningPosition(), this.physics.time,
        this.winterlightAvailable && !g.isRagdoll)) {
        g.interactions.bleat();
        return;
      }
      if (player && this.playgrounds?.interact(this.happeningPosition())) return;
      if (player) {
        this.lastActionTime = this.physics.time;
        this.gigs.noteAbility({ type: 'bleat' });
        this.missions?.pet?.noteBleat();
        if (this.ambientLifeEnabled) {
          this.traffic.hail(this.happeningPosition());
          this.life.react('bleat', this.happeningPosition(), this.physics.time, .7 + g.size * .2);
        }
        if (!this.party.match && this.gigs.active?.status !== 'running' && !this.buildMode) {
          const reward = this.happenings.bleat(this.happeningPosition(), this.physics.time, this.postPerformed);
          if (reward) this.rules.wallet.credit(reward, 'island-discovery');
          if (this.season === 'winter' && this.ambientLifeEnabled && g.locomotion.grounded && !g.isRagdoll) {
            const coins = this.snowGoats.bleat(this.happeningPosition(), g.locomotion.heading, g.size, this.physics.time, this.snowExposed);
            if (coins) this.rules.wallet.credit(coins, 'snow-goat');
          }
        }
      }
      g.interactions.bleat();
    }
    if (commands.ragdoll) {
      g.flop();
      if (player) this.missions?.noteFlop();
      if (player) this.gigs.noteAbility({ type: 'flop' });
    }
  }

  /** The authored decking is raised above both the coastline and the offshore rescue boundary. */
  isAbovePierDeck(p: Vec3): boolean {
    const floor = diningFloor(this.island,p);
    if (floor !== undefined && p.y >= floor) return true;
    return this.pierDecks.some(deck => {
      const { position, rotationY } = deck.transform;
      if (p.y < position.y) return false;
      const x = p.x - position.x, z = p.z - position.z;
      const c = Math.cos(rotationY), s = Math.sin(rotationY);
      return Math.abs(c * x - s * z) <= deck.size.x / 2 &&
        Math.abs(s * x + c * z) <= deck.size.z / 2;
    });
  }

  private afterTick(dt: number): void {
    if (this.cart?.ridden && this.aboardPose.length) {
      // The cart is a Rapier body that only reaches this tick's pose in the solve. Seat the
      // rider there too, or the goat is drawn a tick behind its cart and shudders on the deck.
      this.movePassenger(this.cart.seat(),this.cart.heading,this.cart.body.rotation());
      for (const {body} of this.aboardPose) this.physics.refreshInterpolation(body);
    }
    const g = this.goat, p = g.torso.translation();
    let tickClimb = 0;
    if (g.locomotion.isClinging) {
      const climbed = Math.max(0, p.y - this.lastY);
      tickClimb = climbed;
      this.climbMetres += climbed;
      this.climbRunMetres += climbed;
    }
    this.lastY = p.y;
    const offshoreLimit = Math.max(Math.abs(p.x), Math.abs(p.z)) > this.island.size * .57;
    const out = (offshoreLimit && !this.isAbovePierDeck(p)) ||
      p.y < -35 || p.y > 500 || !Number.isFinite(p.y);
    const offshore = heightAt(this.island, Math.max(-this.island.size/2, Math.min(this.island.size/2, p.x)),
      Math.max(-this.island.size/2, Math.min(this.island.size/2, p.z))) < this.water.seaLevel - .3;
    const nearWater = !this.travel.active && offshore && p.y < this.water.seaLevel + 2.1 * g.size;
    const supperPier = nearWater ? diningFloor(this.island, p) : undefined;
    const swimming = nearWater && (supperPier === undefined || supperPier <= this.water.seaLevel || p.y < supperPier);
    this.drownSeconds = swimming ? this.drownSeconds + dt : 0;
    const rescued = (!this.travel.active && out) || (!this.party.match && this.drownSeconds > 2.5);
    if (rescued) this.respawn();
    for (const [handle, piece] of this.fallingPieces) {
      if (!this.physics.raw.getRigidBody(handle) || this.physics.time - piece.born > 14 ||
          piece.body.translation().y < -25) {
        const body = this.physics.raw.getRigidBody(handle);
        if (body) this.physics.removeBody(body);
        this.fallingPieces.delete(handle);
      }
    }
    if (this.exploring && !rescued) this.exploration.step(p, g.size, this.districtAt(p), this.physics.time);
    if (!this.party.match) this.gigs.tick(tickClimb);
    this.party.afterTick();
    if (this.season === 'winter' && this.ambientLifeEnabled && g.locomotion.grounded && !g.isRagdoll) {
      this.snowGoats.walk(this.happeningPosition(), g.locomotion.heading, g.size, this.physics.time, this.snowExposed, this.form==='roman');
    } else this.snowGoats.stopWalking();
    this.updateIslandLife(dt);
    this.playgrounds?.tick(this.happeningPosition());
    this.rescue?.tick(this.happeningPosition());
    this.foreman?.tick(this.happeningPosition());
    const missionsLive = this.travelAvailable && !this.costumeTrial && !this.playgrounds?.activeId;
    this.missions?.tick(this.happeningPosition(), dt, missionsLive && !rescued);
    this.home?.tick(this.happeningPosition(), this.ambientLifeEnabled);
    this.cove?.tick(this.happeningPosition(), dt, this.missions?.active?.giver === 'king-clawd');
    if (missionsLive) this.directions?.tick();
    if (!rescued) this.winterlight.tick(this.happeningPosition(), g.size, this.physics.time,
      this.winterlightAvailable && !g.isRagdoll);
    this.wonders.tick(this.happeningPosition(), g.locomotion.grounded, g.size, this.physics.time, this.wonderWish(),
      !rescued && this.winterlightAvailable && !g.isRagdoll);
    this.jamboree?.tick(this.happeningPosition(), forward(g.locomotion.heading), g.locomotion.grounded, g.size, this.physics.time,
      !rescued && this.winterlightAvailable && !g.isRagdoll);
  }

  /** The player's camera-relative movement wish in world space, for wonders that read steering. */
  private wonderWish(): { x: number; z: number } {
    const yaw = this.intent.cameraYaw ?? this.goat.locomotion.heading;
    const mx = Math.max(-1, Math.min(1, this.intent.moveX ?? 0)), mz = Math.max(-1, Math.min(1, this.intent.moveZ ?? 0));
    const x = Math.sin(yaw) * mz + Math.cos(yaw) * mx, z = -Math.cos(yaw) * mz + Math.sin(yaw) * mx;
    const length = Math.hypot(x, z);
    return length > 1 ? { x: x / length, z: z / length } : { x, z };
  }

  /** The bleat prompt when a Winterlight Wonder would answer it here. */
  get wonderPrompt(): string | undefined {
    const enabled = this.winterlightAvailable && !this.goat.isRagdoll;
    if (this.atSleigh) return this.sleigh.stop ? 'RESUME SLEIGH' : 'DRIVE SLEIGH';
    return this.wonders.prompt(this.happeningPosition(), this.physics.time, enabled) ??
      this.jamboree?.prompt(this.happeningPosition(), this.physics.time, enabled);
  }

  /** The Frost Oracle's riddle card, while a riddle is being asked nearby. */
  get wonderRiddle(): RiddleView | undefined {
    return this.wonders.riddleCard(this.happeningPosition(), this.physics.time, this.winterlightAvailable && !this.goat.isRagdoll);
  }

  /** Keep one of a solved wonder's two gifts. The other is gone for good. */
  keepWonderGift(wonder: WonderId, reward: WonderRewardId): boolean {
    return this.wonders.choose(wonder, reward, this.physics.time, this.happeningPosition());
  }

  /** Unwrap a rare treat from the Wonder Pouch: only out on the island while the festival runs. */
  unwrapWonderTreat(treat: TreatId): boolean {
    return this.winterlightAvailable && !this.goat.isRagdoll && this.wonders.useTreat(treat, this.physics.time, this.happeningPosition());
  }

  /** Metres from the goat to each wonder, for the Wonder Pouch. */
  wonderDistances(): Partial<Record<WonderId, number>> {
    const feet = this.happeningPosition(), distances: Partial<Record<WonderId, number>> = {};
    for (const site of this.wonders.layout.sites) distances[site.id] = Math.hypot(site.position.x - feet.x, site.position.z - feet.z);
    return distances;
  }

  get winterlightAvailable(): boolean {
    return this.winterlight.active && this.ambientLifeEnabled && !this.cart.ridden &&
      !this.prizes.trial && !this.landShark.trial && !this.playgrounds?.activeId;
  }

  get atWinterlightStation(): boolean {
    return this.winterlightAvailable && !!this.winterlight.near(this.happeningPosition());
  }

  get ambientLifeEnabled(): boolean {
    return !this.travel.active && this.travelAvailable;
  }

  private rewardEvidence() {
    return { bakery:this.happenings.hasCompleted('honey-rolls'), encore:this.happenings.hasCompleted('needle-drop'),
      postal:this.post.stamped.size > 0, plane:!!this.travel.trials.best.plane, boat:!!this.travel.trials.best.boat };
  }

  private updateIslandLife(dt: number): void {
    const player = this.goat.torso.translation();
    const enabled = this.ambientLifeEnabled;
    if (enabled) this.keepsakes.collect(this.happeningPosition(), this.goat.size, this.physics.time);
    const milestones = this.keepsakes.found.size + this.post.stamped.size + Number(!!this.travel.trials.best.plane) +
      Number(!!this.travel.trials.best.boat) + Number(this.happenings.hasCompleted('honey-rolls')) + Number(this.happenings.hasCompleted('needle-drop'));
    if (milestones !== this.rewardMilestones) {
      this.rewardMilestones = milestones;
      this.keepsakes.award(this.rewardEvidence(), this.physics.time);
    }
    this.market.update(this.physics.time, player, enabled, this.water.seaLevel);
    const batch = this.happenings.bakery;
    if (enabled && batch?.active(this.physics.time)) {
      const rolls = batch.collect(this.happeningPosition(), this.physics.time);
      if (rolls) {
        this.rules.abilities.eatHoneyRolls(rolls);
        if (batch.count === 3) this.postPerformed('honey-rolls');
      }
    }
    let count = 0;
    const append = (body: RigidBody, radius: number, height: number): void => {
      if (!body.isValid() || !body.isEnabled()) return;
      const obstacle = this.lifeObstacles[count] ?? {position:V(), radius, height};
      Object.assign(obstacle.position, body.translation());
      obstacle.radius = radius; obstacle.height = height;
      this.lifeObstacles[count++] = obstacle;
    };
    for (const source of this.lifeObstacleSources) append(source.body, source.radius, source.height);
    for (const item of this.market.items) if (item.body) append(item.body, item.radius, item.radius*2);
    // The pieces getter sorts and copies the build snapshot. Read it once per
    // active tick, then use the existing body map instead of copying per body.
    const buildPieces = enabled && this.buildBodies.size ? this.rules.build.pieces : [];
    for (const piece of buildPieces) {
      const body = this.buildBodies.get(piece.id);
      if (!body?.isValid()) continue;
      const size = BUILD_PIECE_SIZES[piece.type];
      append(body, Math.hypot(size.x,size.z)/2, size.y);
    }
    this.lifeObstacles.length = count;
    const weather = islandWeather(this.physics.time, this.season);
    const delivery = this.life.bakeryDelivery, wasWaiting = delivery?.waiting;
    this.life.step(dt, { time:this.physics.time, phase:weather.phase, rain:weather.rain,
      tideLevel:this.water.seaLevel, player:{position:player,radius:.65*this.goat.size},
      enabled, obstacles:this.lifeObstacles, bakeryArrivals:this.traffic.bakeryArrivals });
    if (delivery && delivery.waiting !== wasWaiting) this.sendMaterialAudio({
      type:'bakery-cartons',position:delivery.position,pickedUp:!delivery.waiting,
    });
  }

  private onGoatEvent(event: PhysicsEvent): void {
    switch (event.type) {
      case 'flipped': this.missions?.noteFlip(event.rotations); this.award('flip', event.rotations); break;
      case 'landed':
        this.missions?.noteLanding(event.airtime);
        if (event.airtime > .48) this.award('airtime', Math.min(2, event.airtime / 1.3));
        if (event.verticalSpeed > 9 && this.goat.isRagdoll) this.award('ragdoll-bounce', 1.3);
        break;
      case 'wallClingEnd':
        if (this.climbRunMetres > 0.8) {
          this.award('wall-climb', Math.min(2, this.climbRunMetres / 3));
        }
        this.climbRunMetres = 0;
        break;
      case 'tongueAttach':
        this.marketFruitTether = this.physics.bodyData(event.bodyHandle)?.data === MARKET_FRUIT_BODY_TAG ||
          !!this.rescue?.owns(event.bodyHandle);
        break;
      case 'tongueDetach': {
        // Remember the attachment classification even if cleanup removed the body
        // before the detach event. Fruit may move, but it is not a reward anchor.
        const cosmetic = this.marketFruitTether;
        this.marketFruitTether = false;
        if (!cosmetic && this.physics.time - this.lastTongueTime > .5 &&
          Math.hypot(this.goat.torso.linvel().x, this.goat.torso.linvel().z) > 3) {
          this.award('tongue-swing', 1);
        }
        break;
      }
      case 'knockedBody':
        // Physical knock events still reach audio/VFX and retain their impulses.
        // Only the player's progression side effect is excluded for fruit.
        if (event.impulse > 2.5 && !this.rescue?.owns(event.bodyHandle) &&
          this.physics.bodyData(event.bodyHandle)?.data !== MARKET_FRUIT_BODY_TAG)
          this.award('knockback', Math.min(2, event.impulse / 20));
        break;
      case 'impact': this.rules.abilities.applyImpact(Math.min(24, event.impulse / this.goat.mass * 2)); break;
      default: break;
    }
  }

  private award(type: BuiltinTrick, quality = 1): void {
    const now = this.physics.time;
    const previous = this.lastStyle.get(type) ?? -Infinity;
    if (now - previous < (type === 'knockback' ? .28 : .42)) return;
    this.lastStyle.set(type, now);
    this.rules.awardStyle({ type, quality: Math.max(.25, Math.min(2, quality)) });
  }

  private recentChaos(): boolean {
    const v = this.goat.torso.linvel();
    return this.physics.time - this.lastActionTime < 4 || Math.hypot(v.x, v.z) > 3;
  }

  private nearPlayer(position: Vec3, distance: number): boolean {
    const p = this.goat.torso.translation();
    return Math.hypot(p.x - position.x, p.y - position.y, p.z - position.z) < distance;
  }

  /** Incremented on every player warp so presentation can reset its own history. */
  get teleportVersion(): number { return this.teleports; }

  get atPrankCounter(): boolean {
    const site = this.prankCounter;
    if (!site || !this.exploring || this.buildMode || this.travel?.active) return false;
    const p = this.goat.torso.translation();
    return p.x >= site.x - .4*site.scale && Math.abs(p.y-site.y) < 3*this.goat.size &&
      Math.hypot(p.x-site.x,p.z-site.z) < 3.8*site.scale;
  }

  get atDinnerCounter(): boolean {
    return this.exploring && dinnerInReach(this.island, this.goat.torso.translation());
  }

  get exploring(): boolean {
    return !this.sleigh?.flying && !this.party.match && this.gigs.director.status !== 'running' && !this.hasGigResult;
  }

  districtAt(p: Vec3) {
    const zone = this.isAbovePierDeck(p) ? 'baa-ardwalk' : zoneAt(this.island, p.x, p.z);
    return this.island.pois.find(site => site.id === zone) ??
      this.island.pois.find(site => Math.hypot(site.center.x - p.x, site.center.z - p.z) < site.radius * 1.25);
  }

  get location(): string {
    const p = this.goat.torso.translation(), floor = diningFloor(this.island,p);
    if (floor !== undefined && p.y >= floor && p.y < floor + 8) return 'The Copper Claw';
    return this.districtAt(p)?.name ?? 'Billy Isle';
  }

  get travelAvailable(): boolean {
    return !this.sleigh?.flying && this.freeRoam;
  }

  private get freeRoam(): boolean {
    return !this.party.match && this.gigs.active?.status !== 'running' && !this.pendingGigResult && !this.buildMode;
  }

  boardRide(id: Ride, atStation = false): boolean {
    if (!this.travelAvailable || this.travel.active || this.travel.locked.has(id)) return false;
    const feet = this.happeningPosition();
    if (atStation && this.travel.station(feet) !== id) return false;
    if (this.cart?.ridden) this.leaveCart(false);
    this.travel.board(id, atStation ? feet : undefined, this.goat.size);
    if(id==='bumper' && (!atStation || Math.hypot(feet.x-this.ballRack.x,feet.z-this.ballRack.z)<8)){
      this.midwayBall.setTranslation(this.ballRack,true);this.midwayBall.setLinvel(V(),true);this.midwayBall.setAngvel(V(),true);
    }
    this.mountPassenger(this.travel.seat(),this.travel.craft[id].heading,id!=='balloon'&&id!=='tram');
    return true;
  }

  private cartCargo(): CartCargo[] {
    const candidates: CartCargo[]=[];
    for (const fruit of this.market.items)
      if (fruit.body?.isValid() && fruit.body.isEnabled()) candidates.push({name:fruit.model,body:fruit.body});
    for (const [handle,prop] of this.propByBody) {
      if (!prop.lickable || prop.body.type!=='dynamic' || Math.max(prop.size.x,prop.size.y,prop.size.z)>1.24) continue;
      const body=this.physics.raw.getRigidBody(handle);
      if (body?.isEnabled()) candidates.push({name:prop.kind.replaceAll('-',' '),body});
    }
    return candidates;
  }

  get cartPrompt(): string | undefined {
    if (!this.travelAvailable || this.travel.active || this.prizes.trial) return;
    if (this.cart.ridden) return 'STEP OFF CART';
    const feet=this.goat.torso.translation();
    if (this.cart.nearby(feet)) return 'RIDE SHOPPING CART';
    if (this.cart.canRecall(feet)) return 'RETURN SHOPPING CART';
  }

  private get townSite() {
    if (!this.travelAvailable || this.travel.active || this.cart.ridden || this.prizes.trial) return;
    return this.townActivities.nearby(this.happeningPosition());
  }

  get townPrompt(): string | undefined {
    const site = this.townSite;
    if (site) return this.townActivities.prompt(site, this.physics.time);
  }

  interactWithTown(): boolean {
    const site = this.townSite;
    return !!site && this.townActivities.use(site, this.physics.time);
  }

  interactCart(): boolean {
    const action=this.cartPrompt;
    if (!action) return false;
    if (this.cart.ridden) this.leaveCart(false);
    else if (this.cart.canRecall(this.goat.torso.translation())) this.cart.recall();
    else {
      this.cart.mount(this.intent,this.goat.size);
      this.mountPassenger(this.cart.seat(),this.cart.heading,true);
    }
    return true;
  }

  private leaveCart(bail: boolean): void {
    this.cart.dismount(bail);
    const seat=this.cart.seat(), heading=this.cart.heading;
    const side=rotate(yawQuaternion(-heading),V(1.65,bail ? .8 : .15,0));
    this.releasePassenger(add(seat,side),heading);
    if (bail) {
      const velocity=add(this.cart.body.linvel(),V(0,4.8,0));
      this.goat.flop();
      for (const body of this.goat.bodies) body.setLinvel(velocity,true);
    }
  }

  get atSleigh(): boolean {
    return !!this.sleigh && this.winterlightAvailable && !this.goat.isRagdoll && this.sleigh.near(this.happeningPosition());
  }

  leaveSleigh(): void {
    if (!this.sleigh?.flying) return;
    this.sleigh.park();
    this.releasePassenger(this.sleigh.landing,this.sleigh.heading);
  }

  private mountPassenger(seat: Vec3, heading: number, seated: boolean): void {
    // Balloon basket and cable car cabin riders stand at the rail; every other ride seats the goat.
    this.goat.seated = seated;
    this.rules.abilities.cancelActions(this.syncHeldButtons());
    this.positionGoat(seat, -heading);
    // Ride in the rig's rest layout, square to the vehicle. Freezing the boarding pose kept a
    // mid-stride lean or a tilted torso for the whole trip.
    this.aboardPose = goatBodyGeometry(this.goat.size).map(({ part, offset }) => ({
      body: this.goat.getPart(part), offset, rotation: Q(),
    }));
    this.water.untrack(this.goat.torso);
    for (const {body} of this.aboardPose) body.setEnabled(false);
    this.hiccup(this.goat.torso.translation());
  }

  /** Goats have no licence. Whoever the player is on foot, Roman takes the controls of anything with a seat. */
  get driver(): DriverSeat | undefined {
    const steer = this.intent.moveX ?? 0;
    if (this.sleigh?.flying) return { kind: 'sleigh', scale: this.sleigh.size, seat: 1.08, steer, speed: 14 };
    if (this.cart?.ridden) {
      const { x, z } = this.cart.body.linvel();
      return { kind: 'cart', scale: 1, seat: .261, aft: .8 + 1.03 * this.cart.riderSize, steer, speed: Math.hypot(x, z) };
    }
    const id = this.travel?.active;
    if (!id) return;
    const craft = this.travel.craft[id];
    return { kind: id, scale: craft.scale ?? 1, seat: seatOf(id), steer, speed: craft.speed };
  }
  /** The character on screen right now. `form` is the one the player chose to walk around as. */
  get avatar(): 'goat' | 'roman' { return this.driver ? 'roman' : this.form; }

  /** The same magic hiccup as the H key, but it wears off with the ride. */
  private hiccup(position: Vec3): void {
    if (this.form === 'goat') this.sendVfxCue({ type: 'hiccup', position, size: this.goat.size });
  }

  startTravelTrial(id: TrialId): boolean {
    if (!this.boardRide(id)) return false;
    this.travel.trials.start(id, this.travel.craft[id].heading);
    return true;
  }

  /** Carry the disabled ragdoll in the vehicle frame. Rest offsets are measured from the hooves. */
  private movePassenger(seat: Vec3, heading: number, vehicleRotation: Quat): void {
    for(const pose of this.aboardPose){
      pose.body.setTranslation(add(seat,rotate(vehicleRotation,pose.offset)),false);
      pose.body.setRotation(multiplyRotation(vehicleRotation,pose.rotation),false);
    }
    this.goat.locomotion.heading=heading;
  }

  leaveRide(returnHome = false): boolean {
    const id=this.travel.active;
    if(!id)return false;
    const heading=this.travel.craft[id].heading;
    const exit=this.travel.exit(this.water.seaLevel,this.physics.time,returnHome);
    if(!exit)return false;
    this.releasePassenger(exit,heading);
    return true;
  }

  private releasePassenger(exit: Vec3,heading: number): void {
    this.rules.abilities.cancelActions(this.syncHeldButtons());
    for(const {body} of this.aboardPose)body.setEnabled(true);
    this.aboardPose=[];
    this.goat.seated=false;
    this.positionGoat(exit,-heading);
    this.water.track(this.goat.torso,{buoyancyScale:.7,paddleSpeed:2.6});
    this.hiccup(this.goat.torso.translation());
  }

  /** Reposition a whole linked ragdoll without destroying its joints. Also used by rescue. */
  teleport(position: Vec3, uprightHeading?: number): void {
    this.leaveSleigh();
    if(this.cart?.ridden)this.leaveCart(false);
    if(this.travel.active)this.leaveRide(true);
    this.positionGoat(position,uprightHeading);
  }

  private positionGoat(position: Vec3, uprightHeading?: number): void {
    this.town?.reset();
    this.prizes?.reset(); // Saved gigs can restore the goat before the prize sites are created.
    this.landShark.reset();
    this.stuntGear.reset();
    this.snowGoats.stopWalking();
    this.goat.locomotion.leaveTraversal();
    this.goat.interactions.detachTongue('replaced');
    const current = this.goat.torso.translation();
    const target = V(position.x, position.y + .92 * this.goat.size, position.z);
    // Ordinary gig teleports preserve the ragdoll's pose. Respawn instead
    // rotates the complete connected assembly back upright about its torso,
    // preserving all six joints and their current relative rotations.
    const rotation = uprightRotation(this.goat.torso.rotation(), uprightHeading);
    for (const body of this.goat.bodies) {
      const local = sub(body.translation(), current);
      body.setTranslation(add(target, rotation ? rotate(rotation, local) : local), true);
      if (rotation) body.setRotation(multiplyRotation(rotation, body.rotation()), true);
      body.setLinvel(V(), true);
      body.setAngvel(V(), true);
      this.physics.resetInterpolation(body);
    }
    this.physics.raw.propagateModifiedBodyPositionsToColliders();
    if (uprightHeading !== undefined) {
      // Teleport rotates the physical assembly to yaw=uprightHeading;
      // forward() expects the opposite sign for the same facing.
      this.goat.locomotion.heading = -uprightHeading;
      this.goat.setPose('stand');
    }
    this.drownSeconds = 0;
    this.climbMetres = 0;
    this.climbRunMetres = 0;
    this.lastY = this.goat.torso.translation().y;
    this.teleports++;
  }

  respawn(): void {
    this.toys.reset();
    const spawn = this.island.spawns[0]!.position;
    // A rescue is also a physical spawn; don't reapply the world lane's
    // clearance height on top of the ragdoll's own standing torso offset.
    this.teleport(V(spawn.x, this.spawnGround, spawn.z),
      this.island.spawns[0]!.heading);
    this.goat.resetForRespawn();
    this.rules.resetForRespawn(this.syncHeldButtons());
    this.respawns++;
  }

  /** The player's own rescue from a wedge or a bug: a zip to the nearest clear, open ground,
   * facing the same way. When nowhere nearby is clear the goat goes back to the island's spawn. */
  unstick(): boolean {
    const now = this.physics.time;
    if (now < this.unstickReadyAt) return false;
    this.unstickReadyAt = now + UNSTICK_COOLDOWN;
    const g = this.goat, scale = this.island.size / 600;
    const feet = (): Vec3 => { const p = g.torso.translation(); return V(p.x, p.y - .92 * g.size, p.z); };
    const from = feet(), facing = forward(g.locomotion.heading);
    const search = {
      near: 3 * scale + 1.5 * g.size, far: 60 * scale, spacing: 2.5 * scale, facing: Math.atan2(facing.x, facing.z),
    };
    // Keep out of the traffic lanes when anywhere else is clear; a road still beats the long trip home.
    const spot = findSafeSpot(from, search, (x, z) => this.standingRoom(x, z, true)) ??
      findSafeSpot(from, search, (x, z) => this.standingRoom(x, z, false));
    const spawn = this.island.spawns[0]!;
    this.toys.reset();
    // teleport() turns the body to its yaw; the walking heading is that yaw's opposite sign.
    this.teleport(spot ?? V(spawn.position.x, this.spawnGround, spawn.position.z),
      spot ? -g.locomotion.heading : spawn.heading);
    g.resetForRespawn();
    this.rules.resetForRespawn(this.syncHeldButtons());
    this.respawns++;
    this.unsticks++;
    const to = feet();
    const left = [from.x, from.y, from.z].every(Number.isFinite) ? from : to;
    this.sendVfxCue({ type: 'respawn', from: left, to, size: g.size });
    this.sendMaterialAudio({ type: 'respawn', position: to, from: left });
    return true;
  }

  /** Open, level ground with elbow room for the goat at a point, or undefined when the
   * sea, water, a slope, a roof or anything solid is in the way. */
  private standingRoom(x: number, z: number, offRoad: boolean): Vec3 | undefined {
    const island = this.island, g = this.goat, scale = island.size / 600;
    const reach = 1.3 * g.size + .8 * scale;
    if (Math.max(Math.abs(x), Math.abs(z)) > island.size * .5 - reach - 2 * scale) return undefined;
    const terrain = heightAt(island, x, z);
    if (!(terrain > this.water.seaLevel + .35 * scale)) return undefined;
    if (offRoad) {
      try { this.pavedRoad ??= pavedRoadOverlap(island); } catch { this.pavedRoad = () => false; }
      if (this.pavedRoad({ x, z }, reach)) return undefined;
    }
    // Level footing: no bank or drop inside the goat's own length.
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (Math.abs(heightAt(island, x + dx * reach, z + dz * reach) - terrain) > .35 * reach) return undefined;
    }
    const notGoat = (collider: Collider): boolean => !g.ownsBody(collider.parent());
    // Open sky: the first thing under a drop from well overhead has to be the ground itself.
    const drop = 30 * scale + 4 * g.size;
    const hit = this.physics.raycast(V(x, terrain + drop, z), V(0, -1, 0), drop + 2 * scale, { predicate: notGoat });
    if (!hit || hit.normal.y < .94 || Math.abs(hit.point.y - terrain) > .75 * scale) return undefined;
    const ground = hit.point.y;
    for (const volume of this.water.listVolumes()) {
      const inside = Math.abs(x - volume.center.x) <= volume.halfExtents.x + reach &&
        Math.abs(z - volume.center.z) <= volume.halfExtents.z + reach && (volume.containsXZ?.(x, z) ?? true);
      if (inside && volume.center.y + volume.halfExtents.y > ground - .2 * scale) return undefined;
    }
    // Elbow room: nothing solid but the ground inside a ball around the standing goat.
    const floor = hit.body?.isDynamic() ? -1 : hit.collider.handle;
    let clear = true;
    this.physics.raw.intersectionsWithShape(V(x, ground + reach + .2 * scale, z), Q(0, 0, 0, 1), new RAPIER.Ball(reach), collider => {
      const body = collider.parent();
      if (!notGoat(collider) || collider.handle === floor ||
          (body && this.physics.bodyData(body.handle)?.kind === 'terrain')) return true;
      clear = false;
      return false;
    }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
    return clear ? V(x, ground, z) : undefined;
  }

  private syncHeldButtons(): PlayerIntent {
    this.grazePending = false;
    const held = { ...this.intent };
    for (const button of EDGE_BUTTONS) {
      const state = this.buttons[button];
      state.pending.length = 0;
      state.applied = state.sampled;
      held[button] = state.sampled;
    }
    return held;
  }

  /** Use the same offshore limits as rescue, including the authored pier. */
  canResumeGigAt(position: Vec3): boolean {
    if (![position.x, position.y, position.z].every(Number.isFinite) ||
        position.y < this.island.seaLevel - .2 || position.y > 500) return false;
    const outside = Math.max(Math.abs(position.x), Math.abs(position.z)) > this.island.size * .57;
    if (outside) return this.isAbovePierDeck(position);
    return position.y >= heightAt(this.island, position.x, position.z) - this.goat.size;
  }

  /** Older saves can carry a bank height below the new timber crossings. */
  gigResumeGround(position: Vec3): Vec3 {
    const clearance = 3 * this.island.size / 600;
    const fromY = position.y + clearance;
    const ray = new RAPIER.Ray(V(position.x, fromY, position.z), V(0, -1, 0));
    let y = position.y;
    // The world query index is still empty while Game restores the running gig.
    for (const [id, collider] of this.colliders.props) {
      const shoreDeck = id.startsWith(BOARDWALK_SHORE_ID + 'deck-');
      const logTread = id.startsWith(PINES_LOG_ENTRY_ID) && id.includes('-tread-');
      if (!shoreDeck && !logTread) continue;
      const hit = collider.castRay(ray, clearance, false);
      if (hit >= 0) y = Math.max(y, fromY - hit);
    }
    return V(position.x, y, position.z);
  }

  private readonly snowExposed = (p: Vec3): boolean => !this.physics.raycast(
    V(p.x,p.y+.08,p.z), V(0,1,0), 36, { predicate: c => c.parent()?.isFixed() ?? true });

  /** Where the goat's hooves are. */
  get feet(): Vec3 { return this.happeningPosition(); }
  private happeningPosition(): Vec3 {
    const p = this.goat.torso.translation();
    return { x: p.x, y: p.y - .92 * this.goat.size, z: p.z };
  }

  /** The pavement overlaps the Downtown gig-board radius. Give the listening
   * counter the action here, while retaining the board prompt beside the board. */
  get atRecordCounter(): boolean {
    const site = this.happenings.records?.site;
    if (!site || !this.ambientLifeEnabled) return false;
    const feet = this.happeningPosition();
    return Math.hypot(feet.x-site.position.x, feet.z-site.position.z) <= 5*site.scale &&
      Math.abs(feet.y-site.position.y) <= 2.5*site.scale && !this.gigs.nearBoard(2*site.scale);
  }

  private readonly postPerformed = (id: HappeningId): void => {
    const reward = this.post.perform(id, this.physics.time);
    if (reward) this.rules.wallet.credit(reward, 'island-post');
  };

  get atMailbox(): boolean {
    if (!this.travelAvailable || this.travel.active || !this.post.routes.length) return false;
    const at = this.happeningPosition(), scale = this.island.size / 600;
    return this.postmaster.nearby(at) || this.mailboxes.some(box => Math.abs(at.y - box.y) <= 1.8 * scale &&
      Math.hypot(at.x - box.x, at.z - box.z) <= 2.8 * scale);
  }

  get atPostalStop(): boolean {
    const site = this.post.target;
    if (!site || !this.travelAvailable || this.travel.active) return false;
    const feet = this.happeningPosition();
    return Math.hypot(feet.x - site.position.x, feet.z - site.position.z) <= 5 * site.scale &&
      Math.abs(feet.y - site.position.y) <= 2.5 * site.scale;
  }

  get atSharkStand(): boolean {
    return this.ambientLifeEnabled && this.landShark.near(this.happeningPosition());
  }

  tryLandShark(): boolean {
    if (!this.atSharkStand || this.landShark.trial || this.prizes.trial) return false;
    this.prizes.reset();
    const owned=this.keepsakes.earned.has('land-shark');
    if (owned && this.keepsakes.equipped.back!=='land-shark') this.keepsakes.toggle('land-shark');
    this.landShark.start(owned);
    return true;
  }

  private stepLandShark(input: PlayerIntent, dt: number, wish: Vec3): void {
    const shark=this.landShark, goat=this.goat, floor=goat.locomotion.groundHit;
    if (!shark.trial && !shark.diving && !shark.splash && this.keepsakes.equipped.back!=='land-shark') return;
    const support = !goat.isRagdoll && goat.locomotion.grounded && floor && floor.normal.y>.55 && !floor.body?.isDynamic() ? floor.point.y : undefined;
    const feet=this.happeningPosition(), cleared=shark.cleared;
    if (goat.isRagdoll) shark.diving=false;
    shark.update(feet,this.physics.time,this.ambientLifeEnabled,this.keepsakes.equipped.back==='land-shark',
      !goat.isRagdoll && !!input.jump,support,()=>{
        const lift=Math.max(0,10.8*Math.sqrt(shark.scale)-goat.torso.linvel().y);
        goat.applyVelocityChange(V(0,lift,0));
        this.sendMaterialAudio({type:'shark-breach',position:feet});
      },()=>this.keepsakes.winLandShark(this.physics.time));
    if (shark.cleared>cleared) this.sendMaterialAudio({type:'shark-ring',position:feet});
    if (!shark.diving) return;
    const speed=8.3*Math.sqrt(shark.scale), velocity=goat.torso.linvel();
    const length=Math.max(1,Math.hypot(wish.x,wish.z));
    const dx=(wish.x/length*speed-velocity.x)*Math.min(1,dt*5);
    const dz=(wish.z/length*speed-velocity.z)*Math.min(1,dt*5);
    for(const body of goat.bodies) body.applyImpulse(V(dx*body.mass(),0,dz*body.mass()),true);
  }
  get atPlayground(): boolean { return !!this.playgrounds?.near(this.happeningPosition()); }

  get costumeTrial(): CostumeId | undefined {
    return this.landShark.trial ? 'land-shark' : this.prizes.trial?.id;
  }

  endCostumeTrial(): void {
    if (this.prizes.trial) this.prizes.reset();
    if (this.landShark.trial) this.landShark.reset();
  }

  get happeningMessage(): HappeningMessage | undefined {
    if (this.atSleigh && (this.sleigh.flying || !this.missions?.active)) {
      const mail = this.sleigh;
      return { source:'winterlight', title:mail.flight.title, task:mail.flight.how,
        detail:mail.receipt || `Wave 3 · Route ${mail.route+1}/3 · ${mail.stop}/${mail.flight.stops.length} stops` };
    }
    if (this.party.match || this.gigs.active?.status === 'running' || this.pendingGigResult || this.buildMode) return;
    const feet = this.happeningPosition(), time = this.physics.time;
    const shark = this.landShark.message(feet,time,this.keepsakes.earned.has('land-shark'));
    if (this.prizes.trial) return this.prizes.message;
    if (this.landShark.trial) return shark;
    // A job the goat has taken on keeps the card, except in the middle of another activity's round.
    const elsewhere = this.playgrounds?.activeId || this.foreman?.speaking ||
      (this.winterlightAvailable && (this.wonders.engaged(time) || this.jamboree?.engaged(time)));
    const tracked = this.keepsakes.tracked;
    // Following a prize or a clue replaces following somebody with a job, whichever was picked last.
    const mission = !elsewhere && (this.missions?.active || !tracked) && this.missions?.message(feet);
    if (mission) return mission;
    if (this.ambientLifeEnabled && !this.cart.ridden && isCostume(tracked)) {
      const target = tracked === 'land-shark' ? this.landShark.station : this.prizes.sites.find(s=>s.id===tracked)?.at;
      const ready = tracked === 'land-shark' ? this.atSharkStand : this.prizes.booth?.id===tracked;
      const item = WEARABLES.find(w=>w.id===tracked)!;
      if (target) return { source:'costume', title:item.name, target,
        task:ready?'Press Interact to play!':'Follow the arrow to the costume stand.',
        detail:ready?'READY TO PLAY':item.clue };
    }
    // Nearby stations use the interaction footer. Explicit field-guide routes
    // keep the objective card, including while a festive receipt is still live.
    const wonder = this.winterlightAvailable ? this.wonders.message(feet, time, true) : undefined;
    if (wonder && this.wonders.engaged(time)) return wonder;
    // A Jamboree round, happening or fresh prize outranks the festival's standing hints.
    const party = this.winterlightAvailable ? this.jamboree?.message(feet, forward(this.goat.locomotion.heading),
      this.goat.locomotion.grounded, time, true) : undefined;
    if (party && this.jamboree?.engaged(time)) return party;
    const festival = this.winterlightAvailable && !this.exploration.destination &&
      this.winterlight.message(feet, time, false);
    if (festival) return festival;
    if (wonder) return wonder;
    if (party) return party;
    const streetNotice = this.townActivities.notice(time);
    if (streetNotice) return streetNotice;
    const prize=this.ambientLifeEnabled && this.prizes.message;
    if (shark && this.ambientLifeEnabled) return shark;
    const post = this.post.message(feet, time);
    const target = this.post.target?.definition.id;
    if (post && this.atPostalStop && (target === 'needle-drop' || target === 'honey-rolls')) {
      const counter = this.happenings.message(feet, time);
      if (counter) return { ...counter, source: post.source };
    }
    return this.foreman?.message(feet) ?? this.rescue?.message(feet) ?? this.playgrounds?.message(feet) ?? post ?? (this.ambientLifeEnabled && !this.cart.ridden ? this.town.message : undefined) ?? this.happenings.message(feet, time) ?? (prize || undefined) ??
      (this.ambientLifeEnabled ? this.roadsideBreaks.message(feet, time) : undefined) ??
      (this.season === 'winter' && this.ambientLifeEnabled && !this.exploration.destination
        ? this.snowGoats.message(time, !this.winterlight.active, this.form==='roman') : undefined) ?? this.keepsakes.direction(feet) ??
      // With nothing else going on, point at somebody who has a job.
      (this.exploration.destination ? undefined : this.missions?.invitation());
  }

  exportProgress(): GameProgress {
    const progress: GameProgress = { gameplay: this.rules.toJSON(), gigs: this.gigs.director.toJSON(),
      gigBodies: this.gigs.saveBodies(), acknowledgedGigAttempt: this.acknowledgedGigAttempt,
      exploration: this.exploration.toJSON(),
      winterlight: this.winterlight.event.toJSON(),
      wonders: this.wonders.ledger.toJSON(),
      ...(this.jamboree && { jamboree: this.jamboree.ledger.toJSON() }),
      ...(this.sleigh && { sleigh: this.sleigh.toJSON() }),
      townActivities: this.townActivities.snapshot(),
      keepsakes: this.keepsakes.snapshot(), post: this.post.snapshot(), happenings: this.happenings.snapshot(), trialBests: { ...this.travel.trials.best } };
    if (this.playgrounds) progress.playgroundBests = this.playgrounds.snapshot();
    if (this.toys.unlocked.size) progress.toyUnlocks = this.toys.snapshot();
    if (this.missions?.touched) progress.missions = this.missions.snapshot();
    if (this.town.found.size) progress.townSecrets=this.town.snapshot();
    if (this.snowGoats.sculptures.length) progress.snowGoats = this.snowGoats.sculptures.map(s => ({...s}));
    const run = this.gigs.active;
    if (run?.status === 'running') {
      const { x, y, z } = this.goat.torso.translation();
      const position = { x, y: y - .92 * this.goat.size, z };
      if (this.canResumeGigAt(position)) {
        progress.gigPlayerPose = { attemptId: run.attemptId, position, heading: this.goat.locomotion.heading };
      }
    }
    return progress;
  }

  private get hasGigResult(): boolean {
    const { status, attemptId } = this.gigs.director;
    return (status === 'completed' || status === 'failed') && attemptId > this.acknowledgedGigAttempt;
  }

  get pendingGigResult() { return this.hasGigResult ? this.gigs.active : null; }

  acknowledgeGigResult(): void {
    const result = this.pendingGigResult;
    if (result) this.acknowledgedGigAttempt = result.attemptId;
  }

  get bodyCount(): number {
    let count = 0;
    this.physics.raw.forEachRigidBody(() => { count++; });
    return count;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    delete this.rules.build.isPlacementObstructed;
    for (const unsub of this.off.splice(0)) unsub();
    this.visualCueListeners.clear();
    this.vfxCueListeners.clear();
    this.materialAudioListeners.clear();
    this.winterlight.dispose(this.physics);
    this.wonders.dispose(this.physics);
    this.jamboree?.dispose();
    this.life.dispose();
    this.residentCapsules.dispose();
    this.traffic.dispose();
    this.crew.dispose();
    this.postmaster.dispose();
    this.rescue?.dispose();
    this.playgrounds?.dispose();
    this.market.dispose();
    this.party.dispose();
    this.gigs.dispose();
    this.goat.dispose();
    this.surfaces.dispose();
    this.chains.dispose();
    this.breakables.dispose();
    this.water.dispose();
    this.budget.dispose();
    this.buildBodies.clear();
    this.fallingPieces.clear();
    this.physics.dispose();
  }
}
