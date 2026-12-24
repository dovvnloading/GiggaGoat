import * as THREE from 'three';
import { TownVisuals } from './TownVisuals';
import { MissionScene } from '../missions/MissionScene';
import { NpcCapsules } from './NpcCapsules';
import { PrizeVisuals } from './PrizeVisuals';
import { LandSharkVisuals } from './LandSharkVisuals';
import { buildSnotCounter } from './SnotCounter';
import { KeepsakeVisuals } from './KeepsakeVisuals';
import {
  createWorldScene, heightAt, type PropDescriptor, type WorldScene,
  buildAmbientLifeVisuals, buildMarketFruitVisuals, islandWeather,
} from '../world';
import type { Vec3 } from '../physics';
import { TalkShot, type Pair } from '../missions/TalkShot';
import { aimSightCutout, installSightCutout, keepSolid, type SightLine } from './SightCutout';
import { WinterVisuals } from './WinterVisuals';
import { isWinterlightActive } from '../gameplay/winterlight';
import { buildWinterlightVisuals } from '../world/winterlight-visuals';
import { SnowParcelVisuals } from './SnowParcelVisuals';
import { IslandAtmosphere } from './IslandAtmosphere';
import { SKY_HORIZON_COLOR } from '../world/visual-sky';
import { DEFAULT_SETTINGS, type GameSettings } from './Persistence';
import { AdaptiveResolution } from './AdaptiveResolution';
import { FrameTriangleBudget } from './FrameTriangleBudget';
import { GRAPHICS_PRESETS, nearSceneryBoost, sceneryDetailScale, type GraphicsQuality } from './GraphicsQuality';
import type { GameAudio } from './GameAudio';
import { PropFactory, InstancedPropRenderer } from '../props';
import { HEIST_BALE_SIZE } from '../props/PropFactory';
import { Game } from './Game';
import { LANTERN_HEIGHT } from '../world/lantern';
import { HappeningVisuals } from './HappeningVisuals';
import type { GameRenderer } from './game-renderer';
import { GameCharacters } from './GameCharacters';
import { GameVfx } from './GameVfx';
import { RelicDisplay } from './RelicDisplay';
import { GameInput } from './GameInput';
import { BuildPlacementGhost } from './BuildPlacementGhost';
import { CAMERA_TARGET_HEIGHT, PLAY_CAMERA_PITCH, SPAWN_CAMERA_PITCH, SPAWN_CAMERA_YAW_OFFSET,
  goatCameraLookAhead, goatCameraOffset, goatCameraVerticalOffset, goatOrbitOffset,
  goatViewDirection } from './GoatCamera';
import { isMidway } from './MidwayRides';
import type { Ride } from './IslandTravel';
import { MarketCartVisuals } from './MarketCartVisuals';
import { TravelVisuals } from './TravelVisuals';
import { TrafficVisuals } from '../world/visual-traffic';
import { IslandCrewVisual } from '../world/visual-island-crew';
import { PostmasterVisual } from '../world/visual-postmaster';
import { GameHud, type FramePerformance } from './GameHud';
import { GOAT_GLB_FILES } from '../character/rigged';
import { buildShortfall } from './GameHudState';
import { createSplashDiveMarkers, createSummitTrailMarker, hayHaulGuidance, type HayHaulGuidance } from './GigPresentation';
import { MowDownPresentation } from './MowDownPresentation';
import {
  WORLD_LIBRARY_KINDS, createWorldLibraryProp, createBoardLibraryProp,
  createSurfaceLibraryProp, createSpawnLibraryProp, createHeistHayLibraryProp,
  createBuildLibraryProp, createDebrisLibraryProp,
} from './GamePropMapping';

interface PropVisual {
  mesh: THREE.InstancedMesh;
  index: number;
  prop: PropDescriptor;
  wasSleeping?: boolean;
  wasHidden?: boolean;
}
interface LibraryWorldVisual {
  root: THREE.Group;
  prop: PropDescriptor;
  wasSleeping?: boolean;
  wasHidden?: boolean;
}

const lerpAlpha = (speed: number, dt: number): number => 1 - Math.exp(-speed * dt);
const vec = (p: Vec3): THREE.Vector3 => new THREE.Vector3(p.x, p.y, p.z);
/** The only thing that can move the follow lens is the ground under it. */
const CAMERA_GROUND_CLEARANCE = .45;
const PAUSED_SCENE_INTERVAL_MS = 1000 / 12;
// These moving residents and vehicles live inside the otherwise static world
// group. Their shadows have the same protection as the separate player/crew.
const ACTIVE_WORLD_SHADOW_ROOTS = new Set([
  'Island guests', 'copper-claw-delivery-truck', 'harbor-life', 'everyday-town-scenes',
]);
function protectsWorldShadow(mesh: THREE.Mesh): boolean {
  if (mesh instanceof THREE.SkinnedMesh) return true;
  for (let node: THREE.Object3D | null = mesh; node; node = node.parent)
    if (ACTIVE_WORLD_SHADOW_ROOTS.has(node.name) || node.userData.role) return true;
  return false;
}

/** All graphics, time sampling, DOM and input live outside the headless Game. */
import { ToyEffects } from './ToyEffects';
import { RescueRhinos } from './RescueRhinos';
import { buildWonderVisuals, type WonderVisuals } from './WonderVisuals';
import { buildJamboreeVisuals, type JamboreeVisuals } from './JamboreeVisuals';
import { SleighVisuals } from './SleighVisuals';

/** Soft additive light column marking a gig objective from a distance. */
function gigBeaconBeam(color: number): THREE.Mesh {
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.34, .6, 18, 14, 1, true).translate(0, 9, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .3, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.name = 'gig-beacon-beam';
  beam.renderOrder = 2;
  return beam;
}

export class GameView {
  private readonly winter: WinterVisuals;
  private festivalVisuals?: ReturnType<typeof buildWinterlightVisuals>;
  private snowParcels?: SnowParcelVisuals;
  private readonly stopFestival: () => void;
  private wonderVisuals?: WonderVisuals;
  private readonly stopWonders: () => void;
  private jamboreeVisuals?: JamboreeVisuals;
  private sleighVisuals?: SleighVisuals;
  private readonly stopJamboree: () => void;
  private readonly reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly atmosphere: IslandAtmosphere;
  private clearFogDensity = .0016;
  private giftHeld = false;
  /** Both kinds of toy share Roman's one hand, so his arm stays up while either is out. */
  private readonly holdGift = (held: boolean, out: THREE.Vector3): boolean => { this.giftHeld = held; return held && this.characters.player.holdToy(true, out); };
  private readonly toyEffects: ToyEffects;
  private skylineBudgetOrigin: THREE.Vector3 | null = null;
  private sceneryBudgetBoost = Infinity;
  /** The last frame's forecast against the triangle budget. */
  private sceneLoad = 0;
  private festivalBudgetActive = false;
  private sceneryShadowLimit = Infinity;
  private readonly selectedSceneryShadows: THREE.Mesh[] = [];
  private readonly frameTriangleBudget = new FrameTriangleBudget();
  private cameraRide: Ride | 'cart' | null = null;
  private lastCraftHeading = 0;
  private readonly vehicles: TravelVisuals;
  private readonly cartVisuals: MarketCartVisuals;
  private readonly traffic: TrafficVisuals;
  private readonly postmaster: PostmasterVisual;
  private readonly crew: IslandCrewVisual;
  private framedClawDepth=0;
  readonly townVisuals: TownVisuals;
  readonly missionScene: MissionScene;
  readonly prizeVisuals: PrizeVisuals;
  readonly sharkVisuals: LandSharkVisuals;
  private readonly snotCounter?: ReturnType<typeof buildSnotCounter>;
  readonly keepsakeVisuals: KeepsakeVisuals;
  private readonly happeningVisuals: HappeningVisuals;
  private readonly residents: ReturnType<typeof buildAmbientLifeVisuals>;
  private readonly marketVisuals: ReturnType<typeof buildMarketFruitVisuals>;
  readonly camera = new THREE.PerspectiveCamera(DEFAULT_SETTINGS.fov, 1, .07, 2200);
  readonly scene = new THREE.Scene();
  readonly world: WorldScene;
  private readonly sceneCapsules: NpcCapsules;
  private readonly stopPeople: () => void;
  readonly input: GameInput;
  readonly hud: GameHud;
  readonly characters: GameCharacters;
  readonly vfx: GameVfx;
  private readonly relics: RelicDisplay;
  private readonly boardRoots: THREE.Group[] = [];
  private readonly boardMarkers = new THREE.Group();
  private readonly playgroundSigns = new THREE.Group();
  private readonly playgroundCourse = new THREE.Group();
  private readonly playgroundRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly playgroundProps = new Map<number, THREE.Group>();
  private foremanGift?: THREE.Sprite;
  private rescueRhinos?: RescueRhinos;
  /** A bobbing gold arrow over each crate that still holds a little rhino. */
  private readonly crateTags: THREE.Sprite[] = [];
  private foremanActor?: THREE.Object3D;
  private readonly gigMarkers = new THREE.Group();
  private readonly partyMarkers = new THREE.Group();
  private readonly gigProps = new Map<string, THREE.Group>();
  private readonly heistBales = new Map<string, THREE.Group>();
  private readonly textTextures = new Set<THREE.Texture>();
  private displayedGig = -1;
  private hayHaul: HayHaulGuidance | null = null;
  private hayHaulPickup: THREE.Sprite | null = null;
  /** A tall light column over the next bale, visible from across the island. */
  private hayHaulBeam: THREE.Mesh | null = null;
  private hayHaulDelivery: THREE.Group | null = null;
  private mowDown: MowDownPresentation | null = null;
  private splashDive: ReturnType<typeof createSplashDiveMarkers> | null = null;
  private displayedMode: string | null = null;
  private currentSettings: GameSettings = { ...DEFAULT_SETTINGS };
  paused = false;
  menuCoversScene = false;
  onFrame: (() => void) | null = null;
  onInteract: (() => boolean) | null = null;
  private readonly propFactory = new PropFactory();
  private readonly instancedProps = new InstancedPropRenderer(this.scene);
  private readonly propVisuals: PropVisual[] = [];
  private readonly libraryWorldProps: LibraryWorldVisual[] = [];
  private readonly buildVisuals = new Map<number, THREE.Group>();
  private readonly buildGhost = new BuildPlacementGhost();
  private readonly debrisVisuals = new Map<number, THREE.Group>();
  private readonly activeBuildIds = new Set<number>();
  private readonly activeDebrisIds = new Set<number>();
  private readonly changedPropMeshes = new Set<THREE.InstancedMesh>();
  private readonly shadowSilhouettes = new THREE.Group();
  private readonly shadowDefaults = new WeakMap<THREE.Mesh, boolean>();
  private readonly resolution = new AdaptiveResolution('high', 1);
  private appliedGraphics: GraphicsQuality | null = null;
  private appliedDpr = 1;
  private shadowTimer = 1;
  private hudTimer = 1;
  private lastTide = Number.NaN;
  private showingTideRoutes = false;
  private readonly perfStats: FramePerformance = {
    fps: 60, frameMs: 16.67, renderMs: 0, physicsMs: 0,
    drawCalls: 0, triangles: 0, triangleBudget: GRAPHICS_PRESETS.high.triangleBudget, nearDetailScale: 1, textures: 0, pixelRatio: 1,
  };
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraOffset = new THREE.Vector3();
  private readonly sunDirection = new THREE.Vector3();
  private readonly shadowFocus = new THREE.Vector3();
  private readonly shadowAcross = new THREE.Vector3();
  private readonly shadowRise = new THREE.Vector3();
  private readonly cameraAim = new THREE.Vector3();
  /** Scenery between the lens and this point turns see-through (SightCutout). */
  private readonly sightLine: SightLine = { target: new THREE.Vector3(), radius: 0, margin: 0, lens: 0 };
  private sightActive = false;
  private readonly solidMaterials = new WeakSet<THREE.Material>();
  private cameraTeleportVersion = 0;
  private titleCamera = true;
  private readonly audioForward = new THREE.Vector3();
  private readonly audioPose = {
    position: this.camera.position, forward: this.audioForward, up: { x: 0, y: 1, z: 0 },
  };
  private readonly cameraViewport = new THREE.Vector2();
  private cameraShiftY = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly onResize: () => void;
  private lastTimestamp = 0;
  private lastSceneTimestamp = 0;
  private nextPausedRender = 0;
  private readonly resetFrameClock = (): void => {
    this.lastTimestamp = this.lastSceneTimestamp = this.nextPausedRender = 0;
  };
  private fps = 60;
  private simMs = 0;
  private frameMs = 16.67;
  private awaitingRoman = false;
  private renderMs = 0;
  private disposed = false;
  private travelShadersPrepared = false;

  constructor(private readonly host: HTMLElement, readonly game: Game,
    readonly renderer: GameRenderer, private readonly audio?: GameAudio) {
    // Before any material compiles: blocking scenery dissolves, the camera never dodges it.
    installSightCutout();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(1); // The saved graphics preset is applied by GameMenu.
    this.renderer.shadowMap.enabled = !('isSoftwareRenderer' in renderer);
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Colour renders at 60 Hz; only refresh the shadow pass periodically.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:none';
    host.appendChild(this.renderer.domElement);
    this.camera.position.set(0, 5, 8);
    this.scene.background = new THREE.Color(0x87c5f0);
    this.scene.fog = new THREE.FogExp2(SKY_HORIZON_COLOR, .0016);
    this.sceneCapsules = new NpcCapsules(game.physics);
    this.world = createWorldScene(game.island, {
      syncNpcCapsule: this.sceneCapsules.sync.bind(this.sceneCapsules),
      gameplaySelectsCasters: true,
      bitmapGroundTextures: !('isSoftwareRenderer' in renderer),
      chunkSegments: 24,
      cullingDistance: 340,
      externallyRenderedPropKinds: WORLD_LIBRARY_KINDS,
      destroyedProps: game.destroyedProps,
      townActivities: game.townActivities,
    });
    this.stopPeople = game.physics.onBeforeStep(dt =>
      this.world.updatePeople(game.physics.time + dt, game.water.seaLevel, game.delivery.renderTime));
    this.winter = new WinterVisuals(game.island, game.snowGoats);
    this.scene.add(this.winter.root);
    const celebrate = (cue: import('./WinterlightFestival').WinterlightCue): void => {
      this.festivalVisuals?.celebrate(cue.change.id, cue.time);
    };
    game.winterlight.listeners.add(celebrate);
    this.stopFestival = () => game.winterlight.listeners.delete(celebrate);
    const wonderCue = (cue: import('./WinterlightWonders').WonderCue): void => this.wonderVisuals?.cue(cue);
    game.wonders.listeners.add(wonderCue);
    // Frost Breath turns the player's own bleats into glittering clouds.
    const stopBleats = game.onVisualCue(cue => {
      if (cue.action === 'bleat' && cue.goatId === game.goat.id) this.wonderVisuals?.bleat();
    });
    this.stopWonders = () => { game.wonders.listeners.delete(wonderCue); stopBleats(); };
    const jamboreeCue = (cue: import('./WinterlightJamboree').JamboreeCue): void => this.jamboreeVisuals?.cue(cue);
    game.jamboree?.listeners.add(jamboreeCue);
    if (game.sleigh) game.sleigh.sound = sound =>
      this.audio?.queueCue({ sound, position:{...game.sleigh.position}, intensity:.85, size:1 });
    this.stopJamboree = () => { game.jamboree?.listeners.delete(jamboreeCue); };
    this.atmosphere = new IslandAtmosphere(game);
    this.scene.add(this.world.group, this.atmosphere.group, this.shadowSilhouettes);
    // The ground stays whole; the lens rides above it instead.
    const terrainMaterials = new Set<THREE.Material>();
    this.world.group.traverse(object => {
      if (object instanceof THREE.Mesh && object.userData['terrainChunk']) {
        for (const material of [object.material].flat()) terrainMaterials.add(material);
      }
    });
    for (const material of terrainMaterials) keepSolid(material);
    // Layer 1 is drawn by the sun's shadow camera only.
    this.world.sun.shadow.camera.layers.enable(1);
    this.relics = new RelicDisplay(game.island, this.world.group);
    this.scene.add(this.relics.root);
    if (this.scene.fog) this.scene.fog.color.copy(this.world.fogColor);
    this.renderer.setClearColor(this.world.fogColor);
    this.world.sun.castShadow = this.renderer.shadowMap.enabled;
    this.world.sun.shadow.mapSize.set(1024, 1024);
    this.world.sun.shadow.camera.left = -42;
    this.world.sun.shadow.camera.right = 42;
    this.world.sun.shadow.camera.top = 42;
    this.world.sun.shadow.camera.bottom = -42;
    this.world.sun.shadow.camera.near = .2;
    this.world.sun.shadow.camera.far = 300;
    this.world.sun.shadow.bias = -.00035;
    this.scene.add(this.world.sun.target);
    // Physics yawQuaternion rotates local -Z toward the opposite sign of the
    // locomotion heading; compose the opening shot from the rendered facing.
    this.input = new GameInput(this.renderer.domElement,
      game.goat.locomotion.heading + SPAWN_CAMERA_YAW_OFFSET);
    this.input.pitch = SPAWN_CAMERA_PITCH;
    this.hud = new GameHud(host);
    this.vehicles = new TravelVisuals(game.travel,game.island);
    this.cartVisuals = new MarketCartVisuals(game.cart);
    this.scene.add(this.vehicles.root,this.cartVisuals.root);
    const prepareModel = 'compileAsync' in renderer && renderer.extensions.has('KHR_parallel_shader_compile')
      ? async (model: THREE.Object3D) => {
        try { await renderer.compileAsync(model, this.camera, this.scene); }
        catch (error) { console.warn('Could not precompile a streamed model. Its first draw will compile it.', error); }
      }
      : undefined;
    this.traffic = new TrafficVisuals(game.traffic, prepareModel);
    this.scene.add(this.traffic.root);
    this.crew = new IslandCrewVisual(game.crew, host, this.cameraViewport, prepareModel,
      () => this.traffic.companionRoot);
    this.scene.add(this.crew.root);
    this.postmaster = new PostmasterVisual(game.postmaster, prepareModel);
    this.scene.add(this.postmaster.root);
    this.toyEffects = new ToyEffects(game.toys);
    this.toyEffects.hand = (active, out) => this.characters.player.holdToy(active || this.giftHeld, out) && active;
    this.toyEffects.riderPosition = handle => {
      const body = game.physics.raw.getRigidBody(handle);
      return body?.isValid() ? game.physics.getInterpolatedTransform(body).translation : undefined;
    };
    this.scene.add(this.toyEffects.root);
    this.happeningVisuals = new HappeningVisuals(game.island, game.happenings, game.roadsideBreaks, game.life.bakeryDelivery);
    this.scene.add(this.happeningVisuals.root);
    this.residents = buildAmbientLifeVisuals(game.life.residents, { surfaceAt: game.life.plan.navigation.surfaceAt });
    this.marketVisuals = buildMarketFruitVisuals(game.market.items);
    this.scene.add(this.residents.root, this.marketVisuals.root);
    this.characters = new GameCharacters(this.scene, game);
    this.keepsakeVisuals = new KeepsakeVisuals(game.keepsakes, this.characters.player, game.island.size/600,game);
    if (game.prankCounter) {
      this.snotCounter = buildSnotCounter(game.prankCounter,this.keepsakeVisuals);
      this.scene.add(this.snotCounter.root);
    }
    this.sharkVisuals = new LandSharkVisuals(game.landShark);
    this.prizeVisuals=new PrizeVisuals(game,game.prizes,this.keepsakeVisuals.material);
    this.townVisuals=new TownVisuals(game.island,game.town);
    this.scene.add(this.townVisuals.root);
    this.scene.add(this.keepsakeVisuals.root,this.sharkVisuals.root,this.prizeVisuals.root);
    this.missionScene = new MissionScene(game, (sound, position, intensity, size = 1) =>
      this.audio?.queueCue({ sound, position, intensity, size }));
    this.scene.add(this.missionScene.root);
    this.vfx = new GameVfx(this.scene, game,
      this.characters.player.root, this.characters.player.mounts.neck);
    this.bindWorldProps();
    this.createSurfaceMarkers();
    this.createBoardMarkers();
    this.createPlaygroundMarkers();
    this.scene.add(this.gigMarkers);
    this.scene.add(this.partyMarkers, this.buildGhost.root);
    const p = vec(game.goat.torso.translation());
    const size = game.rules.style.scale;
    this.cameraTeleportVersion = game.teleportVersion;
    this.cameraTarget.copy(p).add(new THREE.Vector3(0, CAMERA_TARGET_HEIGHT * size, 0));
    // Keep the presentation view ready for the first title frame.
    this.camera.position.copy(this.cameraTarget).add(vec(
      goatCameraOffset(size, this.input.yaw, this.input.pitch)));
    this.camera.lookAt(this.cameraTarget.clone().add(vec(
      goatCameraLookAhead(size, this.input.yaw))));
    this.onResize = () => {
      const dpr = window.devicePixelRatio || 1;
      if (this.appliedGraphics !== null && dpr !== this.appliedDpr) {
        this.appliedDpr = dpr;
        const ratio = this.resolution.updateDpr(dpr);
        if (ratio !== null) this.renderer.setPixelRatio(ratio);
      }
      const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight);
      if (width !== this.cameraViewport.x || height !== this.cameraViewport.y) {
        this.cameraViewport.set(width, height);
        this.applyCameraFraming(this.desiredCameraFraming());
      }
      this.renderer.setSize(width, height, false);
      this.nextPausedRender = 0;
    };
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.resetFrameClock);
    this.onResize();
    this.renderer.setAnimationLoop(time => { this.frame(time); });
  }

  /** First-time departures can expose several districts at once. Link their programs in the travel menu. */
  prepareTravel(): void {
    const renderer = this.renderer;
    if (this.travelShadersPrepared || !('compileAsync' in renderer) ||
        !renderer.extensions.has('KHR_parallel_shader_compile')) return;
    this.travelShadersPrepared = true;
    void renderer.compileAsync(this.scene, this.camera).catch(() => { this.travelShadersPrepared = false; });
  }

  alignCameraForPlay(): void {
    this.resetFrameClock();
    const { x, y, z } = this.game.goat.torso.translation();
    this.titleCamera = false;
    this.input.yaw = this.game.goat.locomotion.heading;
    this.input.pitch = PLAY_CAMERA_PITCH;
    this.cameraTarget.set(x, y + CAMERA_TARGET_HEIGHT * this.game.rules.style.scale, z);
    this.applyCameraFraming(this.desiredCameraFraming());
  }

  /** Bind physics bodies to the view that owns their art. */
  private bindWorldProps(): void {
    const batches = new Map<string, PropDescriptor[]>();
    for (const prop of this.game.island.props) {
      const root = createWorldLibraryProp(this.propFactory, prop);
      if (!root) {
        const list = batches.get(prop.kind) ?? [];
        list.push(prop);
        batches.set(prop.kind, list);
        continue;
      }
      root.position.copy(vec(prop.transform.position));
      root.rotation.y = prop.transform.rotationY;
      this.instancedProps.add(root);
      if (this.game.colliders.bodies.has(prop.id)) {
        this.libraryWorldProps.push({ root, prop });
      }
    }
    this.world.group.traverse(object => {
      if (!(object instanceof THREE.InstancedMesh) || !object.name.startsWith('props-')) return;
      const kind = object.name.substring('props-'.length);
      const entries = batches.get(kind);
      if (!entries) return;
      for (let index = 0; index < Math.min(entries.length, object.count); index++) {
        const prop = entries[index]!;
        if (this.game.colliders.bodies.has(prop.id)) {
          this.propVisuals.push({ mesh: object, index, prop });
        }
      }
      object.frustumCulled = true;
    });
  }

  private updateProps(alpha: number): void {
    for (const visual of this.libraryWorldProps) {
      const { root, prop } = visual;
      const body = this.game.colliders.bodies.get(prop.id);
      const live = body && this.game.physics.raw.getRigidBody(body.handle);
      const hidden = !live || this.game.destroyedProps.has(prop.id);
      if (hidden && visual.wasHidden) continue;
      if (!hidden && live?.isSleeping() && visual.wasSleeping && !visual.wasHidden) continue;
      visual.wasHidden = hidden;
      visual.wasSleeping = !!live?.isSleeping();
      root.visible = !hidden;
      if (live && !hidden) {
        const pose = this.game.physics.getInterpolatedTransform(live, alpha);
        root.position.set(pose.translation.x, pose.translation.y, pose.translation.z);
        root.quaternion.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
      }
    }
    const changed = this.changedPropMeshes;
    changed.clear();
    for (const visual of this.propVisuals) {
      const { mesh, index, prop } = visual;
      const body = this.game.colliders.bodies.get(prop.id);
      const live = body && this.game.physics.raw.getRigidBody(body.handle);
      const hidden = !live || this.game.destroyedProps.has(prop.id);
      if (hidden && visual.wasHidden) continue;
      if (!hidden && live?.isSleeping() && visual.wasSleeping && !visual.wasHidden) continue;
      visual.wasHidden = hidden;
      visual.wasSleeping = !!live?.isSleeping();
      if (live && !hidden) {
        const pose = this.game.physics.getInterpolatedTransform(live, alpha);
        this.dummy.position.set(pose.translation.x, pose.translation.y, pose.translation.z);
        this.dummy.quaternion.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
        this.dummy.scale.set(prop.size.x, prop.kind === 'lamp' ? LANTERN_HEIGHT : prop.size.y, prop.size.z);
      } else {
        this.dummy.position.set(0, -1000, 0);
        this.dummy.quaternion.identity();
        this.dummy.scale.setScalar(0);
      }
      this.dummy.updateMatrix();
      mesh.setMatrixAt(index, this.dummy.matrix);
      changed.add(mesh);
    }
    for (const mesh of changed) mesh.instanceMatrix.needsUpdate = true;
  }

  private createSurfaceMarkers(): void {
    for (const marker of this.game.surfaceMarkers) {
      if (marker.hasWorldArt) continue;
      const root = createSurfaceLibraryProp(this.propFactory, marker);
      root.position.copy(vec(marker.position));
      if (marker.kind === 'launch' && marker.direction)
        root.rotation.y = Math.atan2(-marker.direction.x, -marker.direction.z);
      this.instancedProps.add(root);
    }
  }

  /** Factory signposts share geometry while their wayfinding overlays are separate. */
  private createBoardMarkers(): void {
    this.boardMarkers.name = 'gig-board-markers';
    this.scene.add(this.boardMarkers);
    for (const board of this.game.gigs.boards) {
      const root = createBoardLibraryProp(this.propFactory);
      const mountain = board.poiId === 'mt-gigga';
      const lighthouse = board.poiId === 'old-lighthouse';
      const craneYard = board.poiId === 'crane-yard';
      const smallBadge = mountain || craneYard;
      const roadside = board.poiId === 'the-dam' || board.poiId === 'baa-ardwalk' ||
        board.poiId === 'whispering-pines';
      root.scale.multiplyScalar(.58);
      const lane = roadside && this.game.traffic.lanes[0];
      if (lane) {
        const index = Math.round(lane.nearest(board.position) / lane.step) % lane.poses.length;
        const road = lane.poses[index]!;
        root.rotation.y = Math.atan2(road.x - board.position.x, road.z - board.position.z);
      } else if (!craneYard) {
        root.rotation.y = mountain ? 2.67 : lighthouse ? Math.PI / 2 : -Math.PI / 2;
      }
      const base = smallBadge || lighthouse || roadside ? 0 : .15;
      root.position.set(board.position.x, board.position.y + base, board.position.z);
      this.instancedProps.add(root);
      this.boardRoots.push(root);
      if (!smallBadge) continue;

      const overlay = new THREE.Group();
      overlay.position.copy(root.position);
      overlay.add(this.textSprite('E · GIGS', 2.4, .64, 2.9));
      this.boardMarkers.add(overlay);
    }
  }

  private createPlaygroundMarkers(): void {
    const foreman = this.game.foreman;
    if (foreman?.position) {
      this.foremanGift = this.textSprite('A GIFT FOR YOU!', 3.1, .78, 0);
      this.foremanGift.position.copy(vec(foreman.position));
      this.foremanGift.visible = false;
      this.scene.add(this.foremanGift);
    }
    this.rescueRhinos = new RescueRhinos(foreman?.height || 1.92 * this.game.island.size / 600);
    this.scene.add(this.rescueRhinos.group);
    this.playgroundSigns.name = 'free-roam-playground-signs';
    this.playgroundCourse.name = 'toybox-stunt-course';
    this.scene.add(this.playgroundSigns, this.playgroundCourse);
    for (const site of this.game.playgrounds.sites) {
      const sign = new THREE.Group();
      sign.position.copy(vec(site.position));
      sign.name = site.id;
      const label = this.textSprite(site.id === 'chain' ? 'RHINO RESCUE' : 'TOYBOX STUNTS', 3.2, .8, 2.4);
      label.name = 'station-label';
      sign.add(label);
      const mat = new THREE.MeshBasicMaterial({color:0x43d8e8,transparent:true,opacity:.65,depthWrite:false});
      const pad = new THREE.Mesh(new THREE.RingGeometry(1.1*site.scale,1.3*site.scale,32),mat);
      pad.rotation.x = -Math.PI/2;pad.position.y=.05;
      sign.add(pad);this.playgroundSigns.add(sign);
      if (site.id !== 'stunt') continue;
      for (const gate of site.gates) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65*site.scale,.09*site.scale,8,32),
          new THREE.MeshBasicMaterial({color:0xffd833}));
        ring.position.copy(vec(gate));ring.rotation.y=Math.atan2(site.direction.x,site.direction.z);
        this.playgroundRings.push(ring);this.playgroundCourse.add(ring);
      }
      const last=site.gates[site.gates.length-1];
      if (last) {
        const land = new THREE.Mesh(new THREE.RingGeometry(3.25*site.scale,3.5*site.scale,40),
          new THREE.MeshBasicMaterial({color:0x43e3b0,transparent:true,opacity:.7,depthWrite:false}));
        land.rotation.x=-Math.PI/2;land.position.set(last.x,heightAt(this.game.island,last.x,last.z)+.1,last.z);
        this.playgroundCourse.add(land);
      }
    }
    this.playgroundCourse.visible=false;
  }

  private updatePlaygrounds(alpha:number, dt:number):void {
    const activities=this.game.playgrounds;
    if (!activities) return;
    this.playgroundSigns.visible=this.game.ambientLifeEnabled;
    if (this.foremanGift) {
      const foreman=this.game.foreman;
      // The foreman turns from his loader to face the goat while he has something to say.
      const actor=this.foremanActor??=this.scene.getObjectByName('port-foreman');
      if (actor) {
        const home=(actor.userData.homeYaw??=actor.rotation.y) as number, goat=this.game.goat.torso.translation();
        const dx=goat.x-actor.position.x, dz=goat.z-actor.position.z;
        const attentive=foreman.speaking || (foreman.pending && Math.hypot(dx,dz)<14*this.game.island.size/600);
        const turn=Math.atan2(Math.sin((attentive?Math.atan2(dx,dz):home)-actor.rotation.y),Math.cos((attentive?Math.atan2(dx,dz):home)-actor.rotation.y));
        actor.rotation.y+=turn*Math.min(1,dt*5);
      }
      this.foremanGift.visible=foreman.pending;
      if (foreman.pending) this.foremanGift.position.y=foreman.position!.y+foreman.height+.75+.12*Math.sin(this.game.physics.time*3.2);
    }
    for (const sign of this.playgroundSigns.children) {
      const label = sign.getObjectByName('station-label');
      if (label) label.visible = sign.name !== activities.activeId;
    }
    this.playgroundCourse.visible=this.game.ambientLifeEnabled && activities.activeId==='stunt';
    for (const [index,ring] of this.playgroundRings.entries()) {
      ring.material.color.setHex(index<activities.gateIndex?0x61e997:index===activities.gateIndex?0xffd833:0x74d8ff);
    }
    const rescue=this.game.rescue, now=this.game.physics.time;
    if (!rescue) return;
    this.rescueRhinos?.update(rescue.rhinos,this.game.goat.torso.translation(),now,dt);
    let tagged=0;
    for (const crate of rescue.crates.values()) {
      if (!crate.body.isValid()) continue;
      let tag=this.crateTags[tagged];
      if (!tag) {tag=this.crateTags[tagged]=this.arrowSprite(.95*this.game.island.size/600);this.scene.add(tag);}
      const at=crate.body.translation();
      tag.visible=true;
      tag.position.set(at.x,at.y+crate.size.y*.5+.8+.2*Math.sin(now*4.2+tagged*1.3),at.z);
      tagged++;
    }
    for (let i=tagged;i<this.crateTags.length;i++) this.crateTags[i]!.visible=false;
    for (const [handle,root] of this.playgroundProps) {
      const target=rescue.crates.get(handle);
      if (!target || !target.body.isValid() || root.userData.playgroundBody!==target.body) {
        this.releaseLibraryProp(root);this.playgroundProps.delete(handle);
      }
    }
    for (const [handle,target] of rescue.crates) {
      if (!target.body.isValid()) continue;
      let root=this.playgroundProps.get(handle);
      if (!root) {
        root=createWorldLibraryProp(this.propFactory,target) ?? undefined;
        if (!root) continue;
        root.userData.playgroundBody=target.body;
        this.instancedProps.add(root);this.playgroundProps.set(handle,root);
      }
      const pose=this.game.physics.getInterpolatedTransform(target.body,alpha);
      root.position.copy(vec(pose.translation));
      root.quaternion.set(pose.rotation.x,pose.rotation.y,pose.rotation.z,pose.rotation.w);
    }
  }

  private updateBoardMarkers(): void {
    const visible = this.game.party.match === null;
    if (this.boardMarkers.visible === visible) return;
    this.boardMarkers.visible = visible;
    for (const root of this.boardRoots) root.visible = visible;
  }

  private releaseLibraryProp(root: THREE.Group): void {
    this.instancedProps.remove(root);
    this.propFactory.release(root);
  }

  /** A small downward gold arrow. It stays readable when several stand close together. */
  private arrowSprite(size: number): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(46, 10); ctx.lineTo(82, 10); ctx.lineTo(82, 58); ctx.lineTo(114, 58);
      ctx.lineTo(64, 118); ctx.lineTo(14, 58); ctx.lineTo(46, 58); ctx.closePath();
      ctx.fillStyle = '#ffd833'; ctx.fill();
      ctx.lineJoin = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = '#32254f'; ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    this.textTextures.add(texture);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    sprite.scale.set(size, size, 1);
    return sprite;
  }

  private textSprite(label: string, width: number, height: number, y: number): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#32254f'; ctx.fillRect(6, 10, 500, 108);
      ctx.strokeStyle = '#ffd833'; ctx.lineWidth = 9; ctx.strokeRect(6, 10, 500, 108);
      ctx.fillStyle = '#fff2bd'; ctx.font = '900 51px system-ui';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label.slice(0, 20), 256, 67, 475);
    }
    const texture = new THREE.CanvasTexture(canvas);
    this.textTextures.add(texture);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, transparent: true, depthWrite: false,
    }));
    sprite.position.y = y; sprite.scale.set(width, height, 1);
    return sprite;
  }

  private clearGroup(group: THREE.Group): void {
    for (const child of [...group.children]) {
      child.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          if (object instanceof THREE.InstancedMesh) object.dispose();
          object.geometry.dispose();
          if (Array.isArray(object.material)) object.material.forEach(m => m.dispose());
          else object.material.dispose();
        } else if (object instanceof THREE.Sprite) {
          const map = object.material.map;
          if (map) { map.dispose(); this.textTextures.delete(map); }
          object.material.dispose();
        }
      });
      child.removeFromParent();
    }
  }

  private updateGigVisuals(alpha: number): void {
    const run = this.game.gigs.active;
    const attempt = run?.status === 'running' ? run.attemptId : -1;
    if (attempt !== this.displayedGig) {
      this.displayedGig = attempt;
      this.clearGroup(this.gigMarkers);
      this.hayHaulPickup = this.hayHaulDelivery = null;
      this.hayHaulBeam = null;
      this.mowDown = this.splashDive = null;
      for (const root of this.gigProps.values()) this.releaseLibraryProp(root);
      this.gigProps.clear();
      if (run?.status === 'running') {
        const config = run.setup.config;
        if (config.kind === 'hay-haul') {
          const pickup = this.textSprite('PICK UP BALE', 2.6, .65, 0);
          this.hayHaulPickup = pickup;
          this.gigMarkers.add(pickup);
          this.hayHaulBeam = gigBeaconBeam(0xffd768);
          this.gigMarkers.add(this.hayHaulBeam);
          const delivery = new THREE.Group();
          const radius = config.radius * .65;
          const ring = new THREE.Mesh(new THREE.RingGeometry(radius, radius + .24, 40),
            new THREE.MeshBasicMaterial({ color: 0x88ffcb, side: THREE.DoubleSide,
              transparent: true, opacity: .7, depthWrite: false }));
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = -.85;
          const dropBeam = gigBeaconBeam(0x88ffcb);
          dropBeam.position.y = -.85;
          delivery.add(ring, dropBeam, this.textSprite('BARN DROP', 3.2, .8, 2.25));
          this.hayHaulDelivery = delivery;
          this.gigMarkers.add(delivery);
        } else if (config.kind === 'mow-down') {
          this.mowDown = new MowDownPresentation(this.game.island, config.patches,
            this.textSprite('G / X GRAZE', .24, .06, 0));
          this.gigMarkers.add(this.mowDown);
        } else if (config.kind === 'splash-dive') {
          const scale = this.game.island.size / 600;
          const start = run.setup.markers.find(marker => marker.type === 'start');
          const target = run.setup.markers.find(marker => marker.type === 'destination');
          const { x, y, z } = config.jumpPoint;
          const surface = this.game.physics.raycast({ x, y: y + .15, z }, { x: 0, y: -1, z: 0 },
            2 * scale, { predicate: collider => !collider.parent()?.isDynamic() });
          const deckY = surface?.point.y ?? y - (config.requiresFlop ? .60 : .55 * scale);
          const caption = start?.label ?? (config.requiresFlop ? 'Flop from here' : 'Leap seaward');
          const approach = this.textSprite(caption.toUpperCase(), 3.1 * scale, .70 * scale, 0);
          this.splashDive = createSplashDiveMarkers(config, target?.radius ?? 3.6, deckY, approach, scale);
          this.gigMarkers.add(this.splashDive.root);
        }
        const customMarkers = config.kind === 'hay-haul' || config.kind === 'mow-down' || config.kind === 'splash-dive';
        const markers = customMarkers ? [] : run.setup.markers;
        const summitTrail = config.kind === 'summit-sprint' && markers[0]?.type === 'start';
        const trailSurfaces = summitTrail ? new Set([this.game.colliders.terrain.handle,
          ...this.game.colliders.paths.map(path => path.handle)]) : null;
        for (const [index, marker] of markers.entries()) {
          if (trailSurfaces) {
            const previous = markers[index - 1]?.position ?? marker.position;
            const next = markers[index + 1]?.position ?? marker.position;
            const facing = Math.atan2(next.x - previous.x, next.z - previous.z);
            const scale = this.game.island.size / 600;
            const sampleGround = (x: number, z: number): number => {
              const ground = this.game.physics.raycast({ x, y: marker.position.y + 3 * scale, z },
                { x: 0, y: -1, z: 0 }, 6 * scale,
                { predicate: collider => trailSurfaces.has(collider.handle) });
              return ground?.point.y ?? heightAt(this.game.island, x, z);
            };
            this.gigMarkers.add(createSummitTrailMarker(marker.position, facing, scale,
              marker.type === 'destination', sampleGround));
            continue;
          }
          const demolitionApproach = config.kind === 'demolition-contract' && marker.type === 'start';
          const group = new THREE.Group();
          group.position.copy(vec(marker.position));
          const ring = new THREE.Mesh(new THREE.RingGeometry(
            Math.max(1.15, marker.radius * .65), Math.max(1.5, marker.radius * .65 + .38), 32),
            new THREE.MeshBasicMaterial({ color: marker.type === 'destination' ? 0x88ffcb : 0xffd833,
              side: THREE.DoubleSide, transparent: !demolitionApproach,
              opacity: demolitionApproach ? 1 : .78, depthWrite: demolitionApproach }));
          ring.rotation.x = -Math.PI / 2; ring.position.y = .15; group.add(ring);
          // The painted approach stays below the tower silhouette as the player lines up a strike.
          if (demolitionApproach) {
            ring.name = 'demolition-approach-ring';
          } else {
            const arrow = new THREE.Mesh(new THREE.ConeGeometry(.7, 1.2, 5),
              new THREE.MeshToonMaterial({ color: 0xffd833, emissive: 0x7a4cff, emissiveIntensity: .5 }));
            arrow.position.y = 3; group.add(arrow);
            group.add(this.textSprite(marker.label, 4.6, 1.15, 4.2));
          }
          this.gigMarkers.add(group);
        }
        for (const spawn of run.setup.spawns) {
          const root = createSpawnLibraryProp(this.propFactory, spawn);
          this.instancedProps.add(root);
          this.gigProps.set(spawn.id, root);
        }
      }
    }
    this.splashDive?.update(run);
    if (run?.objective.kind === 'summit') {
      const markers = this.gigMarkers.children;
      const next = Math.min(run.objective.reached, markers.length - 1);
      for (const [index, marker] of markers.entries()) marker.visible = index === next;
    }
    this.hayHaul = hayHaulGuidance(this.game, run, this.input.device);
    if (this.hayHaulPickup) {
      this.hayHaulPickup.visible = this.hayHaul?.kind === 'pickup';
      if (this.hayHaul?.kind === 'pickup') {
        const { x, y, z } = this.hayHaul.position;
        this.hayHaulPickup.position.set(x, y + 1.25, z);
      }
    }
    if (this.hayHaulBeam) {
      this.hayHaulBeam.visible = this.hayHaul?.kind === 'pickup';
      if (this.hayHaul?.kind === 'pickup') {
        const { x, y, z } = this.hayHaul.position;
        this.hayHaulBeam.position.set(x, y + .4, z);
      }
    }
    if (this.hayHaulDelivery) {
      this.hayHaulDelivery.visible = this.hayHaul?.kind === 'delivery';
      if (this.hayHaul?.kind === 'delivery') {
        const { x, y, z } = this.hayHaul.position;
        this.hayHaulDelivery.position.set(x, y, z);
      }
    }
    if (this.mowDown && run?.status === 'running') {
      this.mowDown.update(run.finishedIds, this.game.goat.torso.translation());
    }
    for (const [id, root] of this.gigProps) {
      const prop = this.game.gigs.props.get(id);
      if (!prop) { root.visible = false; continue; }
      root.visible = !prop.broken;
      const pose = this.game.physics.getInterpolatedTransform(prop.body, alpha);
      root.position.set(pose.translation.x, pose.translation.y, pose.translation.z);
      root.quaternion.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
    }
    for (const group of this.gigMarkers.children) {
      if (group === this.mowDown) continue;
      const ring = group.children[0];
      if (ring instanceof THREE.Mesh && ring.material instanceof THREE.MeshBasicMaterial && ring.material.transparent) {
        ring.material.opacity = .6 + .22 * Math.sin(this.game.physics.time * 3);
      }
    }
  }

  private partyGroundRing(center: Vec3, radius: number, color: number): THREE.Mesh {
    const geometry = new THREE.RingGeometry(radius - .32, radius, 80).rotateX(-Math.PI / 2);
    const positions = geometry.attributes['position']!;
    const { terrain, paths } = this.game.colliders;
    const surfaceHandles = new Set([terrain.handle, ...paths.map(path => path.handle)]);
    for (let index = 0; index < positions.count; index++) {
      const x = center.x + positions.getX(index), z = center.z + positions.getZ(index);
      const ground = this.game.physics.raycast({ x, y: center.y + 18, z }, { x: 0, y: -1, z: 0 }, 42,
        { predicate: collider => surfaceHandles.has(collider.handle) });
      const y = ground?.point.y ?? heightAt(this.game.island, x, z);
      positions.setY(index, y - center.y + .065);
    }
    geometry.computeBoundingSphere();
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide,
      transparent: true, opacity: .87, depthWrite: false }));
  }

  private heistGoalSign(teamId: string, color: number): THREE.Group {
    const sign = new THREE.Group();
    sign.name = 'hay-heist-goal-' + teamId;
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = teamId === 'red' ? '#86213c' : '#144e78';
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = '#' + color.toString(16);
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, 250, 58);
      ctx.fillStyle = '#fff5db';
      ctx.font = '900 30px system-ui';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(teamId.toUpperCase() + ' GOAL', 128, 33);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const lettering = new THREE.MeshBasicMaterial({ map: texture });
    const frame = new THREE.MeshToonMaterial({ color: 0x514750 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.18, .52, .13),
      [frame, frame, frame, frame, lettering, lettering]);
    panel.geometry.addEventListener('dispose', () => texture.dispose());
    panel.position.y = .48;
    sign.add(panel);
    for (const x of [-.79, .79]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(.13, .45, .30), frame);
      leg.position.set(x, .21, 0);
      sign.add(leg);
    }
    return sign;
  }

  private updatePartyVisuals(alpha: number): void {
    const roster = this.game.party.bots;
    const match = this.game.party.match;
    const mode = match ? match.mode : null;
    if (this.displayedMode !== mode) {
      for (const root of this.heistBales.values()) this.releaseLibraryProp(root);
      this.heistBales.clear(); this.displayedMode = mode;
      this.clearGroup(this.partyMarkers);
      if (match?.mode === 'king-of-the-peak') {
        const summit = match.view().arena.summit;
        const radius = match.view().config.peakRadius;
        const zone = new THREE.Group();
        zone.position.copy(vec(summit));
        zone.add(this.partyGroundRing(summit, radius, 0xffd833));
        zone.add(this.partyGroundRing(summit, 1.05 * this.game.island.size / 600, 0xffedaa));
        this.partyMarkers.add(zone);
      } else if (match?.mode === 'hay-heist') {
        const barns = match.view().arena.barns;
        for (const barn of barns) {
          const zone = new THREE.Group();
          zone.position.copy(vec(barn.position));
          const color = barn.teamId === 'red' ? 0xff7890 : 0x68cdff;
          zone.add(this.partyGroundRing(barn.position, barn.radius, color));
          const rival = barns.find(other => other !== barn)!;
          const inbound = new THREE.Vector2(rival.position.x - barn.position.x,
            rival.position.z - barn.position.z).normalize();
          // Both signs sit outside the haul lane, across from the player's start.
          const side = barn.teamId === 'red' ? -.54 : .54;
          const sideX = barn.radius * (-.80 * inbound.x + side * inbound.y);
          const sideZ = barn.radius * (-.80 * inbound.y - side * inbound.x);
          const y = heightAt(this.game.island, barn.position.x + sideX, barn.position.z + sideZ);
          const sign = this.heistGoalSign(barn.teamId, color);
          sign.position.set(sideX, y - barn.position.y, sideZ);
          sign.rotation.y = Math.atan2(inbound.x, inbound.y);
          sign.scale.setScalar(this.game.island.size / 600);
          zone.add(sign);
          this.partyMarkers.add(zone);
        }
      }
    }
    if (match?.mode === 'king-of-the-peak') {
      const zone = this.partyMarkers.children[0]?.children[0];
      if (zone instanceof THREE.Mesh && zone.material instanceof THREE.MeshBasicMaterial) {
        const peak = match.toJSON().peak;
        zone.material.color.setHex(peak?.contested ? 0xff7590 :
          peak?.ownerId === 'player' ? 0x79ffd1 : 0xffd833);
      }
    }
    if (match?.mode === 'hay-heist') {
      for (const bale of match.bales) {
        let root = this.heistBales.get(bale.id);
        if (!root) {
          root = createHeistHayLibraryProp(this.propFactory, bale.homeTeam);
          this.instancedProps.add(root);
          this.heistBales.set(bale.id, root);
        }
        const carrier = bale.carrierId === 'player' ? this.game.goat :
          roster.get(bale.carrierId ?? '')?.goat;
        const point = carrier
          ? this.game.physics.getInterpolatedTransform(carrier.torso, alpha).translation : bale.position;
        const y = carrier ? point.y + 1 : heightAt(this.game.island, point.x, point.z) + HEIST_BALE_SIZE.y / 2;
        root.position.set(point.x, y, point.z);
        root.rotation.y = carrier ? -carrier.locomotion.heading : 0;
      }
    }
  }

  /** Settings now control the same render budgets, including draw distance. */
  applySettings(settings: GameSettings): void {
    this.nextPausedRender = 0;
    this.game.winterlight.active = isWinterlightActive(new Date(), settings.winterlight ?? 'auto');
    this.game.wonders.active = this.game.winterlight.active;
    this.game.season = this.game.winterlight.active ? 'winter' : settings.season;
    this.currentSettings = { ...settings };
    this.input.sensitivity = settings.mouseSensitivity;
    this.input.invertY = settings.invertY;
    if (this.appliedGraphics === settings.graphics) {
      if ((window.devicePixelRatio || 1) !== this.appliedDpr) this.onResize();
      return;
    }
    this.appliedGraphics = settings.graphics;
    this.appliedDpr = window.devicePixelRatio || 1;
    this.skylineBudgetOrigin = null;
    this.sceneryBudgetBoost = Infinity;
    this.sceneryShadowLimit = Infinity;
    const preset = GRAPHICS_PRESETS[settings.graphics];
    const ratio = this.resolution.configure(settings.graphics, this.appliedDpr,
      'isSoftwareRenderer' in this.renderer ? 30 : 60);
    this.renderer.setPixelRatio(ratio);
    this.renderer.shadowMap.enabled = preset.shadowMapSize > 0 && !('isSoftwareRenderer' in this.renderer);
    this.world.sun.castShadow = this.renderer.shadowMap.enabled;
    if (this.world.sun.shadow.mapSize.x !== Math.max(1, preset.shadowMapSize)) {
      this.world.sun.shadow.map?.dispose();
      this.world.sun.shadow.map = null;
      this.world.sun.shadow.mapSize.set(Math.max(1, preset.shadowMapSize),
        Math.max(1, preset.shadowMapSize));
    }
    const camera = this.world.sun.shadow.camera;
    camera.left = camera.bottom = -Math.max(1, preset.shadowDistance);
    camera.right = camera.top = Math.max(1, preset.shadowDistance);
    camera.near = 1;
    camera.far = 260;
    camera.updateProjectionMatrix();
    // ~1.5 shadow texels of normal offset and a single-texel PCF filter:
    // no self-shadow acne on large flat walls, contact shadows stay attached.
    const texel = 2 * Math.max(1, preset.shadowDistance) / Math.max(1, preset.shadowMapSize);
    this.world.sun.shadow.normalBias = texel * 1.5;
    this.world.sun.shadow.bias = -0.0005;
    this.world.sun.shadow.radius = 1;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.clearFogDensity = settings.graphics === 'low' ? .0032 :
        settings.graphics === 'medium' ? .0023 : .0016;
      // Preset changes must take effect on the very next software frame, even paused.
      if ('isSoftwareRenderer' in this.renderer) this.renderer.invalidateAtmosphereGrade();
    }
    this.shadowTimer = 1;
    this.renderer.shadowMap.needsUpdate = true;
    this.onResize();
  }

  /** Select only meshes whose world-space bounds overlap the shadow area.
   * Keep the existing caster cap and 10 Hz refresh budget. */
  private refreshShadowCasters(): void {
    const preset = GRAPHICS_PRESETS[this.currentSettings.graphics];
    const candidates: Array<{ mesh: THREE.Mesh; dist: number }> = [];
    const worldBounds = new THREE.Sphere();
    this.world.group.updateMatrixWorld(true);
    this.world.group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      if (!this.shadowDefaults.has(object)) this.shadowDefaults.set(object, object.castShadow);
      const eligible = this.shadowDefaults.get(object);
      object.castShadow = false;
      if (!eligible || !object.visible || preset.maxShadowCasters === 0) return;
      if (object instanceof THREE.InstancedMesh) {
        if (object.count === 0) return;
        // Culling can change the active instance matrices between shadow updates.
        object.computeBoundingSphere();
      } else if (!object.geometry.boundingSphere) {
        object.geometry.computeBoundingSphere();
      }
      const bounds = object instanceof THREE.InstancedMesh
        ? object.boundingSphere : object.geometry.boundingSphere;
      if (!bounds) return;
      worldBounds.copy(bounds).applyMatrix4(object.matrixWorld);
      const dist = worldBounds.center.distanceTo(this.cameraTarget) - worldBounds.radius;
      if (dist <= preset.shadowDistance) candidates.push({ mesh: object, dist });
    });
    for (const proxy of this.shadowSilhouettes.children) proxy.visible = false;
    this.selectedSceneryShadows.length = 0;
    let used = 0;
    candidates.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < Math.min(candidates.length, preset.maxShadowCasters); i++) {
      const { mesh } = candidates[i]!;
      const protectedShadow = protectsWorldShadow(mesh);
      if (!protectedShadow && this.selectedSceneryShadows.length >= this.sceneryShadowLimit) continue;
      const silhouette = mesh.userData.shadowSilhouette as THREE.BufferGeometry | undefined;
      if (!silhouette || silhouette === mesh.geometry) {
        mesh.castShadow = true;
        if (!protectedShadow) this.selectedSceneryShadows.push(mesh);
        continue;
      }
      let proxy = this.shadowSilhouettes.children[used++] as THREE.Mesh | undefined;
      if (!proxy) {
        proxy = new THREE.Mesh(silhouette,mesh.material);
        proxy.layers.set(1);
        proxy.castShadow = true;
        proxy.matrixAutoUpdate = false;
        this.shadowSilhouettes.add(proxy);
      }
      proxy.visible = true;
      proxy.castShadow = true;
      proxy.geometry = silhouette;
      proxy.material = mesh.material;
      proxy.matrix.copy(mesh.matrixWorld);
      proxy.matrixWorldNeedsUpdate = true;
      if (!protectedShadow) this.selectedSceneryShadows.push(proxy);
    }
  }

  /** Last seasonal pressure step: retain every visible model and its colour
   * pass, then trim the farthest selected scenery shadows. The saved cap also
   * applies to later 10 Hz refreshes, so they cannot reinstate the overrun. */
  private fitSceneryShadows(sun: THREE.DirectionalLight, triangleBudget: number): void {
    this.refreshShadowCasters();
    const selected = this.selectedSceneryShadows;
    let forecast = this.frameTriangleBudget.measure(this.scene, this.camera, sun);
    let removed = false;
    while (forecast.total > triangleBudget && selected.length) {
      selected.pop()!.castShadow = false;
      removed = true;
      this.sceneryShadowLimit = selected.length;
      forecast = this.frameTriangleBudget.measure(this.scene, this.camera, sun);
    }
    // Clear removed casters from the cached texture on this same frame.
    if (removed) this.renderer.shadowMap.needsUpdate = true;
  }

  private updateBuildings(): void {
    const entries = this.game.rules.build.pieces;
    const active = this.activeBuildIds;
    active.clear();
    for (const piece of entries) active.add(piece.id);
    for (const [id, root] of this.buildVisuals) {
      if (!active.has(id)) {
        this.releaseLibraryProp(root);
        this.buildVisuals.delete(id);
      }
    }
    for (const piece of entries) {
      if (this.buildVisuals.has(piece.id)) continue;
      const body = this.game.buildBodies.get(piece.id);
      if (!body) continue;
      const root = createBuildLibraryProp(this.propFactory, piece.type);
      const p = body.translation();
      root.position.set(p.x, p.y, p.z);
      const q = body.rotation();
      root.quaternion.set(q.x, q.y, q.z, q.w);
      this.instancedProps.add(root);
      this.buildVisuals.set(piece.id, root);
    }
    const preview = this.paused ? null : this.game.buildPreview(this.input.yaw);
    this.buildGhost.update(preview);
    const missing = preview && !preview.validation.valid && preview.validation.reason === 'cost'
      ? buildShortfall(preview.placement.type, this.game.rules.inventory.all) : '';
    this.hud.setBuildPreview(preview?.validation ?? null, this.input.device, missing);
  }

  private updateDebris(alpha: number): void {
    const handles = this.activeDebrisIds;
    handles.clear();
    for (const handle of this.game.breakables.debrisHandles) handles.add(handle);
    for (const handle of this.game.fallingPieces.keys()) handles.add(handle);
    for (const [handle, root] of this.debrisVisuals) if (!handles.has(handle) ||
      !this.game.physics.raw.getRigidBody(handle)) {
      this.releaseLibraryProp(root);
      this.debrisVisuals.delete(handle);
    }
    for (const handle of handles) {
      const body = this.game.physics.raw.getRigidBody(handle);
      if (!body) continue;
      let root = this.debrisVisuals.get(handle);
      if (!root) {
        const post = this.game.breakables.postSection(handle);
        if (post) {
          const collider = body.collider(0);
          root = this.propFactory.createPostSection(collider.radius(), 2 * collider.halfHeight(), post.index, post.count);
        } else {
          const radius = Math.max(.12, Math.min(.65, Math.cbrt(body.mass()) * .24));
          root = createDebrisLibraryProp(this.propFactory, radius);
        }
        this.instancedProps.add(root);
        this.debrisVisuals.set(handle, root);
      }
      const pose = this.game.physics.getInterpolatedTransform(body, alpha);
      root.position.set(pose.translation.x, pose.translation.y, pose.translation.z);
      root.quaternion.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
    }
  }

  /** Terrain height under the lens. Scenery never pushes the camera; see SightCutout. */
  private cameraFloor(x: number, z: number): number {
    return heightAt(this.game.island, x, z);
  }

  /** The goat is the subject of the sight line: it never dissolves, even pressed against a wall. */
  private keepPlayerSolid(): void {
    this.characters.player.root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of [object.material as THREE.Material | THREE.Material[]].flat()) {
        if (this.solidMaterials.has(material)) continue;
        this.solidMaterials.add(material);
        keepSolid(material);
      }
    });
  }

  private aimSight(target: THREE.Vector3, radius: number, margin: number, lens: number): void {
    this.sightLine.target.copy(target);
    this.sightLine.radius = radius;
    this.sightLine.margin = margin;
    this.sightLine.lens = lens;
    this.sightActive = true;
  }

  private applyCameraFraming(lift: number): void {
    const { x: width, y: height } = this.cameraViewport;
    this.cameraShiftY = lift;
    this.camera.setViewOffset(width, height, 0, lift, width, height);
  }

  private desiredCameraFraming(): number {
    return goatCameraVerticalOffset(this.game.rules.style.scale, this.input.pitch,
      this.currentSettings.fov, this.cameraViewport.y, this.titleCamera);
  }

  /** Who the player is chatting to and how much of the screen the speech panel leaves free. The menus set it. */
  chat?: { id: string; position: Vec3; height: number; clear: number; looks?: number };
  private readonly talkShot = new TalkShot();
  private talking?: string;
  private frameChat(dt: number): void {
    const { chat, game } = this, tall = this.characters.player.isRoman ? 1.8 : 1.5;
    const pair: Pair | undefined = chat && { player: game.feet, playerHeight: tall * game.goat.size, speaker: chat.position, speakerHeight: chat.height, face: chat.looks,
      blocked: (from, to) => !!game.missions?.ground.blocked(from, to, 0) };
    const middle = this.talkShot.update(this.camera, pair, chat?.id, chat?.clear ?? 1, dt, (x, z) => heightAt(game.island, x, z), this.reducedMotion);
    if (chat) this.talking = chat.id;
    if (this.talking) this.world.meet(this.talking, game.feet, this.talkShot.amount);
    if (!middle) this.talking = undefined;
    if (middle && chat) {
      // Scenery in front of the two of them goes see-through, but never the person talking.
      const at = chat.position, eye = this.camera.position, x = eye.x - middle.x, z = eye.z - middle.z;
      const nearer = Math.max(0, ((at.x - middle.x) * x + (at.z - middle.z) * z) / Math.max(.01, Math.hypot(x, z)));
      this.aimSight(middle, Math.max(tall * game.goat.size, chat.height) * .6 + Math.hypot(at.x - game.feet.x, at.z - game.feet.z) / 2, nearer + .45 * chat.height, .6);
    }
  }
  private updateCameraFraming(dt: number): void {
    const delta = this.desiredCameraFraming() - this.cameraShiftY;
    if (Math.abs(delta) > .01) {
      this.applyCameraFraming(this.cameraShiftY + delta * lerpAlpha(8, dt));
    }
  }

  private updateHud(): void {
    if (this.input.debugVisible) {
      const player = this.characters.player;
      this.perfStats.playerRig = player.isRoman ? 'roman.glb / '+player.action : player.isReady ? GOAT_GLB_FILES[player.variant] + ' / ' + player.action : 'Legacy sculpt';
    }
    const tideTarget = this.showingTideRoutes
      ? this.world.tideRouteTarget(this.game.goat.torso.translation()) : undefined;
    this.hud.update(this.game, this.fps, this.simMs, this.input.debugVisible,
      document.pointerLockElement === this.renderer.domElement, this.perfStats, this.hayHaul,
      this.input.device, this.input.pointerLockUnavailable, tideTarget, this.input.lookHintNeeded, this.input.yaw);
  }

  private updateCamera(alpha: number, dt: number): void {
    const mail = this.game.sleigh;
    if (mail?.flying) {
      const {heading, position:p, size:s} = mail;
      this.input.yaw = heading;
      this.input.pitch = PLAY_CAMERA_PITCH;
      this.cameraTarget.set(p.x,p.y+2.3*s,p.z);
      this.camera.position.set(3.7*s,3.3*s,7.4*s).applyAxisAngle(THREE.Object3D.DEFAULT_UP,-heading).add(this.cameraTarget);
      this.camera.lookAt(p.x+Math.sin(heading)*4*s,p.y+2.65*s,p.z-Math.cos(heading)*4*s);
      this.updateFieldOfView(this.currentSettings.fov,dt);
      return;
    }
    const ride = this.game.cart?.ridden ? 'cart' : this.game.travel?.active;
    if (ride) {
      const midway = isMidway(ride);
      // Follow the same interpolated pose the vehicle and its rider are drawn with. Chasing the
      // raw fixed-tick state stepped the camera at 60 Hz and made every ride judder.
      const { position: p, heading } = ride === 'cart'
        ? { position: this.game.physics.getInterpolatedTransform(this.game.cart.body,alpha).translation,
          heading: this.game.cart.heading }
        : this.game.travel.pose(ride, alpha);
      if (this.cameraRide !== ride) {
        this.cameraRide = ride;
        this.input.yaw = heading + (midway || ride === 'cart' || ride === 'tram' ? .72 : .28);
        this.input.pitch = ride === 'cart' || midway ? .11 : PLAY_CAMERA_PITCH;
      } else {
        this.input.yaw += heading - this.lastCraftHeading;
      }
      this.lastCraftHeading = heading;
      const yaw = this.input.yaw;
      const radius = midway ? 6.3*Math.max(1,this.game.goat.size/1.15) : { boat: 8, plane: 12.5, balloon: 11.5, tram: 9, cart: 4.8+this.game.goat.size*1.06 }[ride];
      const pitch = Math.max(-.17, Math.min(1.36, this.input.pitch + .2));
      const reach = radius * Math.cos(pitch);
      const aim = ride === 'balloon' ? 2.3 : midway ? (.82+.64*this.game.goat.size) : ride === 'cart' ? .65+this.game.goat.size*.61 : 1.15;
      this.cameraOffset.set(p.x - Math.sin(yaw) * reach, p.y + aim + radius * Math.sin(pitch),
        p.z + Math.cos(yaw) * reach);
      this.cameraOffset.y = Math.max(this.cameraOffset.y, this.game.water.seaLevel + .55,
        heightAt(this.game.island, this.cameraOffset.x, this.cameraOffset.z) + 1.1);
      if (this.camera.position.distanceToSquared(this.cameraOffset) > 38 ** 2) this.camera.position.copy(this.cameraOffset);
      else this.camera.position.lerp(this.cameraOffset, lerpAlpha(7, dt));
      this.cameraTarget.set(p.x, p.y + aim, p.z);
      // A standard chase camera: it holds its orbit, and scenery between the lens and the
      // ride (the marina pier, the seaplane deck, town walls) turns see-through instead.
      // The cut stops short of the craft so the ride itself stays solid.
      const craft = midway ? .8 : ride === 'cart' ? 1.5 : radius * .4;
      this.aimSight(this.cameraTarget, Math.max(1, radius * .18), craft, 1.2);
      this.camera.lookAt(p.x + Math.sin(yaw), p.y + aim, p.z - Math.cos(yaw));
      this.updateFieldOfView(this.currentSettings.fov, dt);
      return;
    }
    this.cameraRide = null;
    const pose = this.game.physics.getInterpolatedTransform(this.game.goat.torso, alpha);
    const size = this.game.rules.style.scale;
    const { yaw, pitch } = this.input;
    const flyingClaw = !this.titleCamera && this.game.prizes?.active === 'ufo-claw';
    const clawLoad=flyingClaw ? this.game.prizes.cargo.held ?? this.game.prizes.lowering?.cargo ?? this.game.prizes.cargo.target : undefined;
    const loadDepth=clawLoad?.body.isValid() ? Math.max(size,pose.translation.y-clawLoad.body.translation().y) : 1.65*size;
    this.framedClawDepth=flyingClaw ? this.framedClawDepth+(loadDepth-this.framedClawDepth)*lerpAlpha(6,dt) : 0;
    const cableDepth=this.framedClawDepth;
    this.cameraAim.set(pose.translation.x, pose.translation.y + (flyingClaw ? 0 : CAMERA_TARGET_HEIGHT) * size,
      pose.translation.z);
    if (this.cameraTeleportVersion !== this.game.teleportVersion ||
        this.cameraTarget.distanceToSquared(this.cameraAim) > 16 * 16) {
      this.cameraTeleportVersion = this.game.teleportVersion;
      this.cameraTarget.copy(this.cameraAim);
    } else {
      this.cameraTarget.lerp(this.cameraAim, lerpAlpha(12, dt));
    }
    const offset = this.titleCamera ? goatCameraOffset(size, yaw, pitch) :
      goatOrbitOffset(size, yaw, flyingClaw?Math.min(1.22,pitch+.12):pitch);
    this.cameraOffset.set(offset.x, offset.y, offset.z);
    if(flyingClaw)this.cameraOffset.setLength(Math.max(5.1,6.1*size)+Math.min(8.4,cableDepth)*.78);
    // A standard follow camera: it always holds the player's orbit. Walls, trees, props and
    // people behind the goat never shove it in or swing it round; they turn see-through
    // (SightCutout). Only the ground under the lens can lift it.
    this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
    const floor = this.cameraFloor(this.camera.position.x, this.camera.position.z) +
      CAMERA_GROUND_CLEARANCE * size;
    const lifted = floor - this.camera.position.y;
    if (lifted > 0) this.camera.position.y = floor;
    if (this.titleCamera) {
      const ahead = goatCameraLookAhead(size, yaw);
      this.cameraAim.copy(this.cameraTarget).add(this.cameraOffset.set(ahead.x, ahead.y, ahead.z));
    } else if(flyingClaw){
      this.cameraAim.copy(this.cameraTarget);this.cameraAim.y-=Math.min(5.3,cableDepth*.45);
    } else {
      const direction = goatViewDirection(yaw, pitch);
      this.cameraAim.copy(this.camera.position)
        .add(this.cameraOffset.set(direction.x, direction.y, direction.z));
    }
    if (lifted > 0) {
      // A hillside behind the goat raises the lens; tip it back down onto the goat. Blend
      // directions of equal length so the player's movement heading never changes.
      const framing = Math.min(1, lifted / Math.max(.5, 1.5 * size));
      this.cameraOffset.copy(this.cameraTarget).sub(this.camera.position).normalize();
      this.cameraAim.sub(this.camera.position).normalize()
        .lerp(this.cameraOffset, framing).add(this.camera.position);
    }
    this.aimSight(this.cameraTarget, Math.max(.6, .95 * size), .1 * size, Math.max(.5, .7 * size));
    this.camera.lookAt(this.cameraAim);
    const tremor = this.reducedMotion ? 0 : this.missionScene.tremor;
    if (tremor > .01) { const t = this.game.physics.time; this.camera.rotateX(Math.sin(t * 47) * .006 * tremor); this.camera.rotateZ(Math.sin(t * 39 + 1) * .008 * tremor); }

    const velocity = this.game.goat.torso.linvel();
    const speed = Math.hypot(velocity.x, velocity.z);
    const kick = this.game.goat.locomotion.input.sprint ?
      7 : Math.min(14, Math.max(0, speed - 8) * 1.4);
    this.updateFieldOfView(this.currentSettings.fov + kick, dt);
  }

  private updateFieldOfView(target: number, dt: number): void {
    const nextFov = this.camera.fov + (target - this.camera.fov) * lerpAlpha(5, dt);
    if (Math.abs(this.camera.fov - nextFov) > .001) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private frame(timestamp: number): void {
    if (this.disposed || document.hidden) return;
    // A monitor change can update DPR without changing the CSS viewport size.
    if (this.appliedGraphics !== null && (window.devicePixelRatio || 1) !== this.appliedDpr) this.onResize();
    const elapsed = this.lastTimestamp ?
      Math.max(0, (timestamp - this.lastTimestamp) / 1000) : 1 / 60;
    const dt = Math.min(.07, elapsed);
    this.lastTimestamp = timestamp;
    if (!this.paused && elapsed > 0) {
      this.frameMs += (elapsed * 1000 - this.frameMs) * lerpAlpha(2.6, dt);
      this.fps = 1000 / this.frameMs;
    }
    let alpha = this.game.physics.alpha;
    if (!this.paused) {
      let intent = this.input.sample(dt, this.game.buildMode);
      // Load the extra skin only on first use. Keep the current avatar playable
      // while it decodes and consume the request once, even across a pause.
      const player = this.characters.player;
      if (intent.switchForm && !player.canSwitch) {
        this.awaitingRoman = !this.awaitingRoman;
        if (this.awaitingRoman) player.prepareRoman();
        intent.switchForm = false;
      }
      if (this.awaitingRoman && !player.preparingRoman) {
        this.awaitingRoman = false;
        intent.switchForm = player.canSwitch;
        if (!intent.switchForm) this.game.formUnavailableUntil=this.game.physics.time+3;
      }
      if (intent.interact && this.onInteract?.()) {
        intent = { ...intent, interact: false, bleat: false };
      }
      if (!this.paused) {
        this.audio?.onInput(intent);
        const start = performance.now();
        const result = this.game.advance(elapsed, intent);
        alpha = result.alpha;
        this.simMs += (performance.now() - start - this.simMs) * lerpAlpha(5, dt);
      }
    }
    const weather = islandWeather(this.game.physics.time, this.game.season);
    const dayPhase = weather.phase;
    const night = dayPhase < .25 || dayPhase > .75;
    const throttleScene = this.paused && !this.titleCamera && !this.talkShot.moving && !(this.chat && !this.talkShot.settled);
    if ((this.menuCoversScene && this.lastSceneTimestamp > 0) || (throttleScene && timestamp < this.nextPausedRender)) {
      // Keep menu gamepad input and audio context transitions on the browser frame loop.
      this.audio?.frame(dt, this.audioPose, night, weather, this.atmosphere.playerUnderCover);
      this.onFrame?.();
      return;
    }
    this.nextPausedRender = throttleScene ? timestamp + PAUSED_SCENE_INTERVAL_MS : 0;

    const sceneDt = throttleScene && this.lastSceneTimestamp ?
      Math.min(.1, (timestamp - this.lastSceneTimestamp) / 1000) : dt;
    this.lastSceneTimestamp = timestamp;
    const preset = GRAPHICS_PRESETS[this.currentSettings.graphics];
    const range = preset.drawDistance;
    const software = 'isSoftwareRenderer' in this.renderer;
    const triangleBudget = software ? GRAPHICS_PRESETS.low.triangleBudget : preset.triangleBudget;
    this.characters.update(sceneDt, alpha, this.camera, range);
    this.vfx.frame(sceneDt, this.camera, range, this.characters.player);
    const goat = this.game.goat;
    const playerPosition = goat.torso.translation();
    this.relics.update(this.game.exploration, playerPosition, this.game.physics.time, this.game.exploring, range);
    this.toyEffects.update(this.game.physics.time, playerPosition, goat.size, goat.locomotion.heading, goat.locomotion.grounded);
    this.updatePartyVisuals(alpha);
    this.updateBoardMarkers();
    this.updateGigVisuals(alpha);
    this.updateProps(alpha);
    this.updatePlaygrounds(alpha, dt);
    this.updateBuildings();
    this.updateDebris(alpha);
    const match = this.game.party.match;
    const showTideRoutes = match?.mode === 'rising-tide' && match.phase !== 'results';
    if (this.lastTide !== this.game.water.seaLevel || this.showingTideRoutes !== showTideRoutes) {
      this.lastTide = this.game.water.seaLevel;
      this.showingTideRoutes = showTideRoutes;
      this.world.setTideLevel(this.lastTide, showTideRoutes);
    }
    this.world.setDayNight(dayPhase, weather);
    const recordSet = this.game.happenings.records;
    const recordAge = recordSet?.age(this.game.physics.time);
    // One soft swell per two-second bar. The encore opens the rehearsal room lights further.
    const recordGlow = recordAge === undefined ? 0 :
      (.6 + .4 * Math.cos(recordAge * Math.PI)) * (recordSet?.side === 1 ? 1 : .65);
    const baking = this.game.ambientLifeEnabled && (this.game.happenings.bakery?.active(this.game.physics.time) ?? false);
    this.world.setShopLighting(baking, recordGlow);
    // A chat stops the clock, but everybody stays where they are.
    const present = !this.titleCamera && (!this.paused || !!this.chat);
    const ambientPlayer = present && this.game.ambientLifeEnabled ? playerPosition : undefined;
    this.world.update(this.game.physics.time, ambientPlayer, this.game.delivery.renderTime);
    const mail = this.game.sleigh;
    const snowfall = this.currentSettings.snowfall === 'off' ? 0 : this.currentSettings.snowfall === 'gentle' ? .3 : 1;
    const storm = mail?.flying && snowfall ? mail.lift * (this.reducedMotion ? .35 :
      (.68+.32*Math.cos(weather.time*1.24))*snowfall) : 0;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = storm ? (.012+.029*storm)/Math.max(1,mail.size) :
        this.clearFogDensity + weather.mist * .0062 + weather.cloud * .0009;
      if (storm) this.scene.fog.color.setHex(0xb0c9e2);
      else this.scene.fog.color.copy(this.world.fogColor);
    }
    this.renderer.setClearColor(this.world.fogColor);
    this.updateCamera(alpha, sceneDt);
    this.frameChat(sceneDt);
    // Move the shadow frame in whole texels across the light, so distant roofs and
    // snow do not crawl and shimmer as the camera glides.
    const sunDirection = this.sunDirection.copy(this.world.sun.position).normalize();
    const shadowFocus = this.shadowFocus.copy(this.cameraTarget);
    const shadowCamera = this.world.sun.shadow.camera;
    const shadowTexel = (shadowCamera.right - shadowCamera.left) / Math.max(1, this.world.sun.shadow.mapSize.x);
    const across = this.shadowAcross.set(0, 1, 0).cross(sunDirection);
    if (across.lengthSq() > 1e-6 && shadowTexel > 0) {
      across.normalize();
      const rise = this.shadowRise.crossVectors(sunDirection, across);
      const side = shadowFocus.dot(across), height = shadowFocus.dot(rise);
      shadowFocus.addScaledVector(across, Math.round(side / shadowTexel) * shadowTexel - side)
        .addScaledVector(rise, Math.round(height / shadowTexel) * shadowTexel - height);
    }
    this.world.sun.position.copy(sunDirection).multiplyScalar(145).add(shadowFocus);
    this.world.sun.target.position.copy(shadowFocus);
    this.world.sun.target.updateMatrixWorld();
    const ball=this.game.physics.getInterpolatedTransform(this.game.midwayBall,alpha);
    this.vehicles.pinball.position.copy(ball.translation);this.vehicles.pinball.quaternion.copy(ball.rotation);
    this.vehicles.pinball.visible=this.vehicles.pinball.position.distanceToSquared(this.camera.position)<80**2;
    this.vehicles.update(this.game.physics.time,this.camera.position,alpha,sceneDt,night);
    this.cartVisuals.update(this.game.physics,this.game.physics.alpha,this.camera.position);
    this.updateCameraFraming(sceneDt);
    this.snotCounter?.update(this.camera);
    const sharkRoam=!match && !this.titleCamera && this.game.ambientLifeEnabled;
    this.characters.player.root.visible=!(sharkRoam && (this.game.landShark.diving || (this.game.prizes.active==='ghost-sheet' && !!this.game.prizes.cargo.held)));
    this.keepsakeVisuals.update(this.camera.position,sharkRoam,this.game.stuntGear,this.game.physics.time,
      this.game.prizes.trial?.id || (this.game.landShark.loan && 'land-shark'),this.currentSettings.graphics==='low' || software);
    this.townVisuals.update(this.camera.position, playerPosition, sharkRoam, this.game.physics.time,
      this.perfStats.triangles > triangleBudget * .88);
    this.prizeVisuals.update(this.camera.position,sharkRoam,alpha);
    this.sharkVisuals.update(sharkRoam,this.game.physics.getInterpolatedTransform(goat.torso,alpha).translation,
      goat.locomotion.heading,goat.size,this.game.physics.time,this.camera.position);
    this.happeningVisuals.update(this.game.physics.time, this.camera.position, !match, this.game.ambientLifeEnabled);
    this.residents.update(this.game.life.residents, this.game.physics.time, this.camera.position, this.currentSettings.graphics);
    this.traffic.update(this.game.physics.time,alpha,this.camera.position,this.currentSettings.graphics,night);
    this.postmaster.update(this.game.physics.time, sceneDt, this.camera.position, playerPosition,
      !this.titleCamera && this.game.ambientLifeEnabled, this.currentSettings.graphics === 'low' || 'isSoftwareRenderer' in this.renderer);
    this.marketVisuals.update(this.game.market.items, this.camera.position);
    this.winter.update(!!weather.snow, weather.time, this.camera.position);
    const festivalActive = this.game.winterlight.active && !match;
    if (festivalActive !== this.festivalBudgetActive) {
      // Seasonal scenery can need a closer LOD transition in the busiest
      // streets. Reforecast from full quality when the event or match changes;
      // its cached constraint must not follow the player into ordinary play.
      this.festivalBudgetActive = festivalActive;
      this.skylineBudgetOrigin = null;
      this.sceneryBudgetBoost = Infinity;
      this.sceneryShadowLimit = Infinity;
      this.shadowTimer = 1;
    }
    if (festivalActive && !this.festivalVisuals) {
      this.festivalVisuals = buildWinterlightVisuals(this.game.island, this.game.winterlight.layout);
      this.scene.add(this.festivalVisuals.group);
    }
    this.festivalVisuals?.update(weather.time, this.game.winterlight.snapshot,
      this.camera.position, festivalActive, this.reducedMotion);
    if (!this.snowParcels && (festivalActive || this.game.winterlight.event.equippedPal)) {
      this.snowParcels = new SnowParcelVisuals(this.game.winterlight, this.game.island.size / 600);
      this.scene.add(this.snowParcels.root);
    }
    this.snowParcels?.update(this.game.physics.time, this.camera.position, playerPosition,
      goat.locomotion.heading, goat.size, this.game.winterlightAvailable, !match && this.game.ambientLifeEnabled, this.reducedMotion);
    if (festivalActive && !this.wonderVisuals) {
      // Fireworks, parades and passing sleighs voice their own moments through the island mix.
      this.wonderVisuals = buildWonderVisuals(this.game.island, this.game.wonders, (sound, position, intensity, combo) =>
        this.audio?.queueCue(combo === undefined ? { sound, position, intensity, size: 1 } : { sound, position, intensity, size: 1, combo }));
      this.scene.add(this.wonderVisuals.group);
    }
    this.wonderVisuals?.update({ time: weather.time, phase: dayPhase, view: this.camera.position, player: playerPosition,
      heading: goat.locomotion.heading, size: goat.size, grounded: goat.locomotion.grounded,
      active: festivalActive, reducedMotion: this.reducedMotion });
    const jamboree = this.game.jamboree;
    if (jamboree && !this.jamboreeVisuals && (festivalActive || jamboree.ledger.equipped)) {
      this.jamboreeVisuals = buildJamboreeVisuals(this.game.island, jamboree, (sound, position, intensity) =>
        this.audio?.queueCue({ sound, position, intensity, size: 1 }));
      this.scene.add(this.jamboreeVisuals.group);
    }
    // The Jamboree keeps the rules' own clock, so a round looks exactly as it plays.
    this.jamboreeVisuals?.update({ time: this.game.physics.time, phase: dayPhase, view: this.camera.position, player: playerPosition,
      heading: goat.locomotion.heading, size: goat.size, active: festivalActive,
      companions: !match && this.game.ambientLifeEnabled, reducedMotion: this.reducedMotion });
    if (festivalActive && mail && !this.sleighVisuals) {
      this.sleighVisuals = new SleighVisuals();
      this.scene.add(this.sleighVisuals.root);
    }
    if (this.sleighVisuals) {
      this.sleighVisuals.root.visible = festivalActive;
      if (festivalActive) this.sleighVisuals.update(mail,weather.time,this.reducedMotion,storm);
    }
    this.atmosphere.update(weather, this.camera.position, playerPosition, this.currentSettings.graphics === 'low', snowfall,storm);
    if ('isSoftwareRenderer' in this.renderer) {
      this.renderer.setEnvironment(weather, this.world.sun.position, this.world.sun.target.position);
    }
    // Keep live HUD text and counters current without rebuilding them every frame.
    this.hudTimer += sceneDt;
    if (this.hudTimer >= .05) {
      this.hudTimer = 0;
      this.updateHud();
    }
    // A street or pier can see as much distant architecture as the floatplane.
    // Reuse its distant meshes when a natural view crosses the island budget.
    const triangles = this.perfStats.triangles;
    if (triangles > triangleBudget) {
      (this.skylineBudgetOrigin ??= new THREE.Vector3()).copy(this.camera.position);
    } else if (triangles < triangleBudget * .68 && this.skylineBudgetOrigin &&
        this.skylineBudgetOrigin.distanceToSquared(this.camera.position) > 45 ** 2) {
      this.skylineBudgetOrigin = null;
      this.sceneryBudgetBoost = Infinity;
      this.sceneryShadowLimit = Infinity;
      this.shadowTimer = 1;
    }
    const detailScale = sceneryDetailScale(this.camera.fov, this.camera.aspect);
    const distantView = this.game.traffic.enabled || this.game.buildMode ||
      !!this.game.travel.active || !!this.skylineBudgetOrigin || detailScale < .8;
    const characterBoost = software ? 1 :
      nearSceneryBoost(this.currentSettings.graphics, this.resolution.ratio, this.resolution.maximum);
    const nearBoost = Math.min(this.sceneryBudgetBoost, this.skylineBudgetOrigin ? 1 : characterBoost);
    this.perfStats.triangleBudget = triangleBudget;
    this.perfStats.nearDetailScale = nearBoost;
    this.crew.update(this.game.physics.time, this.camera, this.currentSettings.graphics === 'low' || software,
      present && (this.game.ambientLifeEnabled || !!this.game.travel.active), characterBoost, !!this.chat || !!this.game.missions?.active, this.talking);
    // After everybody has moved: the scenery puts trays, cards and microphones into hands that are already posed.
    this.missionScene.update({ time: this.game.physics.time, dt: sceneDt, camera: this.camera.position,
      player: { x: playerPosition.x, y: playerPosition.y - .92 * goat.size, z: playerPosition.z }, heading: goat.locomotion.heading,
      size: goat.size, load: this.sceneLoad, mounts: this.characters.player.mounts, isRoman: this.characters.player.isRoman, goat: this.characters.player.root, night, hold: this.holdGift, active: sharkRoam, reducedMotion: this.reducedMotion });
    this.world.updateCulling(this.camera, distantView, range, detailScale, nearBoost);
    this.traffic.fitDistance(this.camera.position, this.currentSettings.graphics, nearBoost);
    this.festivalVisuals?.updateCulling(this.camera.position, nearBoost, this.camera);
    this.wonderVisuals?.updateCulling(this.camera.position, nearBoost);
    this.jamboreeVisuals?.updateCulling(this.camera.position, nearBoost);
    this.instancedProps.update(this.camera, range * detailScale);
    this.shadowTimer += sceneDt;
    if (this.shadowTimer >= .1 && this.renderer.shadowMap.enabled) {
      this.shadowTimer = 0;
      this.refreshShadowCasters();
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (!software) {
      const sun = this.renderer.shadowMap.enabled ? this.world.sun : undefined;
      let forecast = this.frameTriangleBudget.measure(this.scene, this.camera, sun);
      this.sceneLoad = forecast.total / triangleBudget;
      // A newly visited street or arriving asset can exceed the budget before
      // last frame's statistics catch up. The detailed fleet and buildings
      // share this pressure response year-round without reducing draw distance.
      // Boardwalk crossings can still exceed the cap on a shadow refresh
      // at half range. Tighten only scenery LODs, never the player rig.
      for (const boost of [1, .9, .8, .7, .6, .55, .5, .45, .4]) {
        if (forecast.total <= triangleBudget) break;
        if (boost >= nearBoost || boost >= this.sceneryBudgetBoost) continue;
        this.sceneryBudgetBoost = boost;
        (this.skylineBudgetOrigin ??= new THREE.Vector3()).copy(this.camera.position);
        this.world.updateCulling(this.camera, true, range, detailScale, boost);
        this.traffic.fitDistance(this.camera.position, this.currentSettings.graphics, boost);
        this.festivalVisuals?.updateCulling(this.camera.position, boost, this.camera);
        this.wonderVisuals?.updateCulling(this.camera.position, boost);
        this.jamboreeVisuals?.updateCulling(this.camera.position, boost);
        if (sun) {
          this.refreshShadowCasters();
          this.renderer.shadowMap.needsUpdate = true;
        }
        forecast = this.frameTriangleBudget.measure(this.scene, this.camera, sun);
        this.perfStats.nearDetailScale = boost;
      }
      if (sun && forecast.total > triangleBudget) {
        this.fitSceneryShadows(sun, triangleBudget);
        (this.skylineBudgetOrigin ??= new THREE.Vector3()).copy(this.camera.position);
      }
    }
    this.camera.getWorldDirection(this.audioForward);
    this.audio?.frame(dt, this.audioPose, night, weather, this.atmosphere.playerUnderCover);
    const canvas = this.renderer.domElement;
    this.keepPlayerSolid();
    aimSightCutout(this.camera, canvas.width, canvas.height, this.sightActive ? this.sightLine : null);
    const renderStart = performance.now();
    this.renderer.render(this.scene, this.camera);
    const renderElapsed = performance.now() - renderStart;
    if (!this.paused) {
      this.renderMs += (renderElapsed - this.renderMs) * lerpAlpha(5, dt);
    }
    const info = this.renderer.info;
    this.perfStats.fps = this.fps;
    this.perfStats.frameMs = this.frameMs;
    this.perfStats.physicsMs = this.simMs;
    this.perfStats.renderMs = this.renderMs;
    this.perfStats.drawCalls = info.render.calls;
    this.perfStats.triangles = info.render.triangles;
    this.perfStats.textures = info.memory.textures;
    this.perfStats.pixelRatio = this.renderer.getPixelRatio();
    const nextRatio = this.resolution.sample(elapsed * 1000, renderElapsed, elapsed, !this.paused);
    if (nextRatio !== null) {
      this.renderer.setPixelRatio(nextRatio);
      this.onResize();
    }
    this.onFrame?.();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.stopPeople();
    this.sceneCapsules.dispose();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.resetFrameClock);
    this.input.dispose();
    this.hud.dispose();
    this.relics.dispose();
    this.buildGhost.dispose();
    this.winter.dispose();
    this.stopFestival();
    this.festivalVisuals?.dispose();
    this.stopWonders();
    this.snowParcels?.dispose();
    this.wonderVisuals?.dispose();
    this.stopJamboree();
    if (this.game.sleigh) this.game.sleigh.sound = undefined;
    this.sleighVisuals?.dispose();
    this.jamboreeVisuals?.dispose();
    this.atmosphere.dispose();
    this.toyEffects.dispose();
    this.vehicles.dispose();
    this.cartVisuals.dispose();
    this.traffic.dispose();
    this.crew.dispose();
    this.postmaster.dispose();
    this.townVisuals.dispose();
    this.missionScene.dispose();
    this.prizeVisuals.dispose();
    this.sharkVisuals.dispose();
    this.snotCounter?.dispose();
    this.keepsakeVisuals.dispose();
    this.happeningVisuals.dispose();
    this.residents.dispose();
    this.marketVisuals.dispose();
    this.vfx.dispose();
    this.characters.dispose();
    this.clearGroup(this.boardMarkers);
    this.clearGroup(this.playgroundSigns);
    if (this.foremanGift) { this.foremanGift.removeFromParent(); this.foremanGift.material.dispose(); }
    this.rescueRhinos?.dispose();
    for (const tag of this.crateTags) { tag.removeFromParent(); tag.material.dispose(); }
    this.clearGroup(this.playgroundCourse);
    for (const root of this.playgroundProps.values()) this.releaseLibraryProp(root);
    this.playgroundProps.clear();
    this.boardRoots.length = 0;
    this.clearGroup(this.gigMarkers);
    this.clearGroup(this.partyMarkers);
    this.gigProps.clear(); this.heistBales.clear();
    this.buildVisuals.clear(); this.debrisVisuals.clear();
    this.libraryWorldProps.length = 0;
    for (const texture of this.textTextures) texture.dispose();
    this.instancedProps.dispose();
    this.propFactory.dispose();
    this.world.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
