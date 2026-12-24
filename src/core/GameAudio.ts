import { DEFAULT_AUDIO_SETTINGS, GAMEPLAY_EVENT_TYPES, mapChaos, mapPhysics } from '../audio';
import type {
  AudioCue, AudioEngine, CameraAudioPose, ChaosEvent, GameplayAudioEvent, ResultAudioKind,
  SoundId, Surface, WalkingGoat,
} from '../audio';
import { isGarage, isMidway } from './MidwayRides';
import type { TrafficEmitter } from '../audio/TrafficAudio';
import { dot } from '../physics/math';
import { biomeAt, zoneAt, type IslandWeather } from '../world';
import type { GoatRagdoll, PhysicsEvent, Vec3 } from '../physics';
import type { Game, MaterialAudioContact, PlayerIntent } from './Game';
import type { GameSettings } from './Persistence';
import type { HappeningSite } from './IslandHappenings';
import { LocationFoley, locationCue } from './LocationFoley';
import { IslandLifeAudio } from './IslandLifeAudio';
import { wonderSounds } from './wonder-audio';
import { jamboreeSounds } from './jamboree-audio';
import { isExtraordinary } from '../gameplay/snow-pals';

/** The narrow audio interface allows a fake AudioEngine in headless core tests. */
export type AudioSink = Pick<AudioEngine, 'updateFrame' | 'setSettings' | 'audioContext' |
  'beginResultAudio' | 'endResultAudio' | 'setMenuAudio' | 'clearVoices' | 'stopCue' | 'playRecordedUi' | 'play' | 'hush'>;

type MenuSound = Extract<SoundId, `ui-${string}`>;

function surfaceAt(game: Game, position: Vec3, goat: GoatRagdoll): Surface {
  const hit = goat.locomotion.groundHit;
  const surface = hit && game.scenerySurfaces.get(hit.collider.handle);
  if (surface) return surface === 'stone' ? 'rock' : surface === 'soft' ? 'grass' : surface;
  const body = hit?.body;
  const support = body && game.physics.bodyData(body.handle);
  if (support?.kind === 'build-piece') return 'wood';
  switch (support?.data) {
    case 'log': case 'ramp': case 'crate': case 'deck': case 'dock':
    case 'bridge': case 'pier': case 'scaffold': return 'wood';
    case 'container': case 'beam': case 'crane': case 'ac-unit': return 'metal';
    case 'ledge': case 'rock': case 'dam-wall': return 'rock';
    case 'hay-bale': return 'grass';
  }
  if (position.y <= game.water.seaLevel + .25) return 'water';
  if (game.isAbovePierDeck(position)) return 'wood';
  const biome = biomeAt(game.island, position.x, position.z);
  if (biome === 'ocean' || biome === 'freshwater') return 'water';
  if (biome === 'beach') return 'sand';
  if (biome === 'industrial') return 'rock';
  if (biome === 'cliff' || biome === 'highlands' || biome === 'town') return 'rock';
  return 'grass';
}

function landmarkGain(listener: Vec3, emitters: readonly Vec3[], range: number): number {
  let nearest = range;
  for (const p of emitters) nearest = Math.min(nearest, Math.hypot(
    p.x - listener.x, p.y - listener.y, p.z - listener.z));
  const t = Math.min(1, (range - nearest) / (range * .75));
  return t * t * (3 - 2 * t);
}

function observeGoat(game: Game, goat: GoatRagdoll): WalkingGoat {
  const position = { ...goat.torso.translation() };
  const velocity = goat.torso.linvel();
  return {
    id: goat.id, position, size: goat.size, roman: goat===game.goat && game.avatar==='roman',
    speed: goat.locomotion.isClinging ? Math.abs(dot(velocity, goat.locomotion.climbStride)) : Math.hypot(velocity.x, velocity.z),
    grounded: goat.locomotion.grounded && !goat.isRagdoll && !goat.locomotion.isClinging,
    gait: goat.locomotion.isClinging ? 'climb' : goat.pose === 'gallop' ? 'gallop' : goat.pose === 'walk' ? 'walk' : 'still',
    surface: surfaceAt(game, position, goat),
  };
}

/**
 * Render-only audio adapter. Each lane's drain is owned here and called exactly
 * once per frame, after all completed fixed substeps. Never steps simulation.
 */
export class GameAudio {
  private readonly gameplay: GameplayAudioEvent[] = [];
  private readonly cues: AudioCue[] = [];
  private readonly materialContacts = new WeakMap<PhysicsEvent | ChaosEvent,
    Pick<AudioCue, 'position' | 'recordedEffect'>>();
  private readonly off: Array<() => void> = [];
  private readonly positions = new Map<string, Vec3>();
  private readonly sizes = new Map<string, number>();
  // Stable lookup closures avoid allocating three callbacks for every audio tick.
  private readonly positionForGoat = (id: string): Vec3 | undefined => this.positions.get(id);
  private readonly sizeForGoat = (id: string): number | undefined => this.sizes.get(id);
  private readonly positionForBody = (handle: number): Vec3 | undefined => {
    const body = this.game.physics.raw.getRigidBody(handle);
    if (!body) return undefined;
    const p = body.translation();
    return { x: p.x, y: p.y, z: p.z };
  };
  private readonly audioKindForBody = (handle: number): 'goat' | undefined =>
    this.game.physics.bodyData(handle)?.kind === 'goat' ? 'goat' : undefined;

  private readonly useUnmodifiedCue = (event: PhysicsEvent | ChaosEvent): boolean => {
    if (event.type === 'landed') this.clinkChain(event);
    if (event.type !== 'knockedBody' && event.type !== 'destruction') return true;
    const contact = this.materialContacts.get(event);
    if (!contact) return true;
    const cues = event.type === 'knockedBody' ? mapPhysics(event) : mapChaos(event);
    for (const cue of cues) this.cues.push({ ...cue, ...contact });
    return false;
  };
  /** A gold chain settles with a clink after the thump of landing. */
  private clinkChain(event: Extract<PhysicsEvent, { type: 'landed' }>): void {
    const { goat, keepsakes } = this.game, speed = event.approachSpeed ?? Math.abs(event.verticalSpeed);
    if (event.goatId !== goat.id || speed < 2.5 || !Object.values(keepsakes.equipped).includes('goat-chain')) return;
    this.queueCue({ sound: 'chain-clink', position: { ...goat.head.translation() }, intensity: Math.min(.7, .2 + speed / 24), pitch: 1 });
  }
  private lastSnowGreeting = -Infinity;
  private nextFestivalChime = 14;
  private objectiveAttempt = -1;
  private objectiveCount = 0;
  private readonly barns: Vec3[];
  private readonly mills: Vec3[];
  private readonly turbines: Vec3[];
  private readonly pines: Vec3[];
  private charging = false;
  private reeling = false;
  private hidden = false;
  private pendingMenuCue: { sound: MenuSound; expiresAt: number } | null = null;
  private wasUnlocked = false;
  private transition: Promise<void> | null = null;
  private readonly lifeAudio: IslandLifeAudio;
  private readonly locationFoley: LocationFoley;
  private menuOpen = false;
  private postalAudioVersion = 0;

  constructor(private readonly game: Game, private readonly audio: AudioSink) {
    this.locationFoley = new LocationFoley(game.island, game.happenings);
    if (game.happenings) {
      const play = (effect: 'bakery-tray' | 'needle-lever', site: HappeningSite) => {
        if (game.ambientLifeEnabled && !this.hidden && !this.menuOpen) {
          const p = site.position;
          this.queueCue(locationCue(effect, {x:p.x,y:p.y+site.scale,z:p.z}, .83));
        }
      };
      game.happenings.shopSounds.add(play);
      this.off.push(() => game.happenings.shopSounds.delete(play));
    }
    this.lifeAudio = new IslandLifeAudio(game.island.props.filter(p => p.kind === 'fountain')
      .map(p => p.transform.position));
    if (game.market) {
      const rustle = (position: Vec3): void => this.queueCue({sound:'market-rustle',recordedEffect:'produce-crate',position,intensity:.55});
      game.market.listeners.add(rustle);
      this.off.push(()=>game.market.listeners.delete(rustle));
    }
    this.mills = game.island.props.filter(p => p.kind === 'windmill').map(p => p.transform.position);
    this.turbines = game.island.colliders.flatMap(c =>
      c.shape !== 'heightfield' && c.id === 'the-dam-control-house' ? [c.transform.position] : []);
    this.barns = game.island.props.filter(p => p.poiId === 'hoofington' && p.kind === 'barn').map(p => p.transform.position);
    this.pines = game.island.props.filter(p => p.poiId === 'whispering-pines' && p.kind === 'tree-pine').map(p => p.transform.position);
    if (game.toys) {
      const toySound = (e: import('./Toybox').ToyCue) =>
        this.queueCue({sound: `toy-${e.toy}`, position:e.position, intensity: Math.min(1,e.strength*.72)});
      game.toys.listeners.add(toySound);
      this.off.push(() => game.toys.listeners.delete(toySound));
    }
    this.off.push(game.rules.events.on('coins:changed', event => {
      if (event.reason === 'island-post') this.playPostalRecording('postmark', .9);
    }));
    this.off.push(game.onMaterialAudio(this.onMaterialContact));
    if (game.rescue) {
      const rescueSound = (cue: import('./RhinoRescue').RescueCue): void => {
        if (cue.type === 'bust') {
          this.queueCue({ sound: 'crate-break', position: cue.position, intensity: .85 });
          this.queueCue({ sound: 'rhino-kid', position: cue.position, delay: .18, intensity: .85 });
        } else {
          // The big rhino's bellow, when the last little one is out and again as he hands over his gift.
          this.queueCue({ sound: 'rhino-cheer', position: cue.position, delay: cue.type === 'complete' ? .45 : 0, intensity: 1 });
        }
      };
      game.rescue.listeners.add(rescueSound);
      this.off.push(() => game.rescue.listeners.delete(rescueSound));
    }
    if (game.winterlight) {
      const festiveSound = (cue: import('./WinterlightFestival').WinterlightCue): void => {
        const kind = cue.change.kind;
        this.queueCue({ sound: kind === 'pickup' ? 'winterlight-pickup' : kind === 'finale' ? 'winterlight-finale' : 'winterlight-build',
          position: cue.position, intensity: kind === 'pickup' ? .55 : .8 });
      };
      game.winterlight.listeners.add(festiveSound);
      this.off.push(() => game.winterlight.listeners.delete(festiveSound));
      const pop = ({ site, pal }: import('./WinterlightFestival').ParcelCue) => {
        const position = site.position;
        this.queueCue({ sound: 'wonder-poof', position, intensity: .68 });
        this.queueCue({ sound: pal ? 'wonder-gift' : 'winterlight-pickup', position, delay: .11, intensity: .8 });
        if (pal && isExtraordinary(pal)) this.queueCue({ sound: 'wonder-fanfare', position, delay: .52, intensity: .88 });
      };
      game.winterlight.parcelListeners?.add(pop);
      this.off.push(() => game.winterlight.parcelListeners?.delete(pop));
    }
    if (game.wonders) {
      const wonderSound = (cue: import('./WinterlightWonders').WonderCue): void => {
        for (const sound of wonderSounds(cue)) this.queueCue(sound);
      };
      game.wonders.listeners.add(wonderSound);
      this.off.push(() => game.wonders.listeners.delete(wonderSound));
    }
    if (game.jamboree) {
      const jamboreeSound = (cue: import('./WinterlightJamboree').JamboreeCue): void => {
        for (const sound of jamboreeSounds(cue)) this.queueCue(sound);
      };
      game.jamboree.listeners.add(jamboreeSound);
      this.off.push(() => game.jamboree.listeners.delete(jamboreeSound));
    }
    for (const type of GAMEPLAY_EVENT_TYPES) {
      this.off.push(game.rules.events.on(type, data => {
        this.gameplay.push({ type, data } as GameplayAudioEvent);
      }));
    }
  }

  private readonly onMaterialContact = (contact: MaterialAudioContact): void => {
    const { position } = contact;
    if(contact.type==='hiccup'){
      this.queueCue({sound:'soda-pop',position,intensity:.76,pitch:contact.roman?1.36:.80});
      this.queueCue({sound:contact.roman?'roman-hiccup':'bleat',position,intensity:.57,pitch:1.22});
      return;
    }
    if (contact.type === 'respawn') {
      // Smoke where the goat was, the zip across, and a second puff as it lands.
      this.queueCue({ sound: 'wonder-poof', position: contact.from, intensity: .7 });
      this.queueCue({ sound: 'respawn-zip', position, intensity: .9 });
      this.queueCue({ sound: 'wonder-poof', position, intensity: .75, delay: .17 });
      return;
    }
    if(contact.type==='town-secret'){
      const voices:Record<typeof contact.id,SoundId>={pumpkin:'domino',sock:'toy-sock',tractor:'build-snap',egg:'market-rustle',sunflower:'splash',
        scarecrow:'footstep-grass',striker:'footstep-metal',churn:'toy-brew',apple:'footstep-wood',regatta:'splash',
        echo:'bleat',pedals:'combo',biscuit:'build-place',photo:'build-snap',hydrant:'splash',magnet:'footstep-metal',
        saturn:'checkpoint',foley:'prop-break',zip:'tongue-reel',ducks:'toy-duck'};
      const sound=contact.kind==='miss'?'ragdoll-flop':voices[contact.id];
      this.queueCue({sound,position,intensity:contact.kind==='win'?.86:.60,pitch:contact.pitch ?? (contact.kind==='win'?1.22:1)});
      return;
    }
    if(contact.type==='prize-grab' || contact.type==='prize-drop' || contact.type==='prize-sling' || contact.type==='prize-win' || contact.type==='prize-stomp'){
      const cue={'prize-grab':'build-snap','prize-drop':'soda-pop','prize-sling':'launch-pad','prize-win':'checkpoint','prize-stomp':'landing'} as const;
      this.queueCue({sound:cue[contact.type],position,intensity:.76});return;
    }
    if(contact.type==='shark-breach' || contact.type==='shark-ring'){
      const ring=contact.type==='shark-ring';
      this.queueCue({sound:ring?'checkpoint':'splash',position,intensity:ring ? .74 : .63,
        pitch:ring ? 1+.15*(this.game.landShark.cleared-1) : 1.12});
      return;
    }
    if(contact.type==='record-scratch' || contact.type==='winch-zip' || contact.type==='meteor-land' || contact.type==='beacon-call'){
      const sound = {'record-scratch':'build-snap','winch-zip':'tongue-reel','meteor-land':'landing','beacon-call':'checkpoint'} as const;
      this.queueCue({sound:sound[contact.type],position,intensity:.72,
        pitch:contact.type==='record-scratch' ? [.75,1,1.25,1.5][this.game.stuntGear.scratchBeat] : 1});
      return;
    }
    if (contact.type === 'jet-burst' || contact.type === 'bubble-pop' || contact.type === 'bubble-blow') {
      const jet = contact.type === 'jet-burst';
      this.queueCue({sound:jet?'launch-pad':'soda-pop',position,intensity:jet ? .8 : .44,
        pitch:contact.type === 'bubble-blow' ? .74 : 1.18});
      return;
    }
    if (contact.type === 'bakery-cartons') {
      this.queueCue({sound:'market-rustle',recordedEffect:'produce-crate',position,
        intensity:contact.pickedUp ? .36 : .64, pitch:contact.pickedUp ? 1.06 : .91});
      return;
    }
    if (contact.type === 'eat-roll') {
      this.queueCue({ sound: 'graze', position, intensity: .7 });
      return;
    }
    if (contact.type === 'gnome-break') {
      this.cues.push({ sound: 'crate-break', position, intensity: .9, recordedEffect: 'break-stone', result: 'gig' });
      return;
    }
    if (contact.type === 'headbutt') {
      const recordedEffect = contact.material === 'soft' ? 'ragdoll-flop' : `headbutt-${contact.material}` as const;
      if (contact.event) this.materialContacts.set(contact.event, { position, recordedEffect });
      else this.cues.push({ sound: 'headbutt-impact', position, recordedEffect,
        goatId: contact.goatId, intensity: contact.intensity });
      return;
    }
    if (contact.type === 'break') this.materialContacts.set(contact.event, { position, recordedEffect: `break-${contact.material}` });
  };

  setVolumes(settings: GameSettings): void {
    this.audio.setSettings({
      master: settings.volume, music: settings.musicVolume, sfx: settings.effectsVolume,
      ui: settings.effectsVolume * DEFAULT_AUDIO_SETTINGS.ui / DEFAULT_AUDIO_SETTINGS.sfx,
      ambience: settings.effectsVolume * DEFAULT_AUDIO_SETTINGS.ambience / DEFAULT_AUDIO_SETTINGS.sfx,
    });
  }

  setHush(on: boolean): void { this.audio.hush = on; }

  queueCue(cue: AudioCue): void { this.cues.push(cue); }

  /** UI feedback is anchored to the screen and independent of the island listener. */
  playMenuCue(sound: MenuSound): void {
    const context = this.audio.audioContext;
    if (this.hidden || !context) return;
    this.pendingMenuCue = null;
    if (context.state === 'running') this.audio.play(sound);
    // A trusted event may have just created the context without finishing resume.
    else if (context.state === 'suspended') {
      this.pendingMenuCue = { sound, expiresAt: performance.now() + 250 };
    }
  }

  /** Charge start is an input-only edge; gameplay's release is still authoritative. */
  onInput(intent: PlayerIntent): void {
    const charging = !!intent.chargeHeadbutt && !this.game.buildMode;
    const reeling = !!intent.reelTongue && !!this.game.goat.interactions.tongueBody;
    if (!charging && this.charging) {this.audio.stopCue('headbutt-charge');this.audio.stopCue('roman-brace');}
    if (!reeling && this.reeling) {this.audio.stopCue('tongue-reel');this.audio.stopCue('roman-reel');}
    if (reeling && !this.reeling) this.queueCue({ sound: 'tongue-reel', intensity: .5 });
    this.reeling = reeling;
    if (charging && !this.charging) this.queueCue({ sound: 'headbutt-charge', intensity: .35 });
    this.charging = charging;
  }

  private playPostalRecording(effect: 'postmark' | 'ui-postmaster', intensity: number): void {
    const version = this.postalAudioVersion;
    void this.audio.playRecordedUi(effect, () => version === this.postalAudioVersion && !this.hidden, intensity);
  }

  playPostmaster(): void { this.playPostalRecording('ui-postmaster', .8); }
  stopPostmaster(): void {
    this.postalAudioVersion++;
    this.audio.stopCue('ui-confirm', 'ui-postmaster');
  }

  setMenuOpen(open: boolean): void {
    if (this.menuOpen !== open) this.postalAudioVersion++;
    this.menuOpen = open;
    this.audio.setMenuAudio(open);
    this.audio.endResultAudio();
    if (open) { this.charging = false; this.reeling = false; }
  }

  playResultAudio(result: ResultAudioKind): void {
    this.charging = false;
    this.audio.beginResultAudio(result);
    this.audio.setMenuAudio(true);
  }

  setHidden(hidden: boolean): void {
    if (hidden) this.postalAudioVersion++;
    this.hidden = hidden;
    if (hidden) {
      this.charging = false;
      this.pendingMenuCue = null;
      this.reeling = false;
      this.cues.length = 0;
      this.audio.endResultAudio();
      this.audio.clearVoices();
    }
    this.syncContext();
  }

  private syncContext(): void {
    const context = this.audio.audioContext;
    if (!context || this.transition) return;
    if (context.state === 'running') this.wasUnlocked = true;
    const suspending = this.hidden && context.state === 'running';
    const resuming = !this.hidden && this.wasUnlocked && context.state === 'suspended';
    if (!suspending && !resuming) return;
    const action = suspending ? context.suspend() : context.resume();
    this.transition = action.then(() => {
      this.transition = null;
      // A visibility/menu transition may have occurred during the async operation.
      this.syncContext();
    }, () => { this.transition = null; });
  }

  /** Called on every visible animation frame, including while menus are open. */
  frame(dt: number, camera: CameraAudioPose, night: boolean,
    weather?: Pick<IslandWeather, 'rain' | 'wet' | 'snow'>, sheltered = false): void {
    this.syncContext();
    const menuCue = this.pendingMenuCue;
    if (menuCue && performance.now() > menuCue.expiresAt) {
      this.pendingMenuCue = null;
    } else if (menuCue && this.audio.audioContext?.state === 'running') {
      this.playMenuCue(menuCue.sound);
    }
    const match = this.game.party.match;
    const goats = [observeGoat(this.game, this.game.goat)];
    const physics = this.game.goat.events.drain();
    for (const bot of this.game.party.bots.values()) {
      goats.push(observeGoat(this.game, bot.goat));
      physics.push(...bot.goat.events.drain());
    }
    this.positions.clear();
    this.sizes.clear();
    for (const goat of goats) {
      this.positions.set(goat.id, goat.position);
      this.sizes.set(goat.id, goat.size);
    }
    const player = goats[0]!;
    const festival = this.game.winterlight;
    if (festival?.active && !this.menuOpen && !this.hidden && this.game.winterlightAvailable &&
      this.game.physics.time >= this.nextFestivalChime) {
      this.nextFestivalChime = this.game.physics.time + 24;
      const station = festival.layout.stations.find(site =>
        Math.hypot(site.position.x - player.position.x, site.position.z - player.position.z) < 24);
      if (station) this.queueCue({ sound: 'winterlight-chimes', intensity: .22, position: station.position });
    }
    if (this.game.life) this.cues.push(...this.lifeAudio.sample(this.game.physics.time,
      this.game.life.residents, camera.position, !this.hidden && !this.menuOpen && this.game.ambientLifeEnabled));
    const sculpture = this.game.snowGoats;
    if (weather?.snow && sculpture && sculpture.celebratedAt > this.lastSnowGreeting) {
      this.lastSnowGreeting = sculpture.celebratedAt;
      const at = sculpture.sculptures[sculpture.celebrated];
      if (at && !this.menuOpen && !this.hidden) this.queueCue({ sound: 'checkpoint', intensity:.48,
        position:{x:at.x,y:player.position.y+.4,z:at.z} });
    }
    const atPier = this.game.isAbovePierDeck(player.position);
    const zone = atPier ? 'baa-ardwalk' : zoneAt(this.game.island, player.position.x, player.position.z);
    const poi = zone ?? this.game.island.pois.find(site =>
      Math.hypot(site.center.x - player.position.x, site.center.z - player.position.z) <
      site.radius * 1.25)?.id ?? 'hoofington';
    const levels = this.game.island.tideLevels;
    const low = levels[0] ?? this.game.island.seaLevel;
    const high = levels[levels.length - 1] ?? low;
    const tide = match?.mode === 'rising-tide'
      ? Math.max(0, Math.min(1, (match.tideLevel - low) / Math.max(.001, high - low))) : 0;

    const gigs = this.game.gigs.director.drainEvents();
    for (const event of gigs) {
      if (event.type !== 'objective.progress') continue;
      if (event.attemptId !== this.objectiveAttempt) {
        this.objectiveAttempt = event.attemptId;
        this.objectiveCount = 0;
      }
      const goal = event.objective;
      const count = 'reached' in goal ? goal.reached : goal.kind === 'coverage' ? goal.eaten :
        goal.kind === 'deliver' ? goal.done : 0;
      if (count > this.objectiveCount) {
        this.queueCue({ sound: goal.kind === 'coverage' ? 'graze' : 'checkpoint', intensity: .62 });
      }
      this.objectiveCount = count;
    }

    // These are the sole drain sites for audio. Do not read latestEvents (which
    // only retains the last catch-up tick), or drain a queue again this frame.
    const ride=this.game.travel?.active;
    const vehicle=ride ? this.game.travel.craft[ride] : null;
    const records = this.game.happenings?.records;
    const road = !this.menuOpen && !this.hidden ? this.game.traffic?.sounds(player.position) : undefined;
    const moving=vehicle && Math.abs(vehicle.speed)>.25;
    const roadMotor=vehicle && (vehicle.kind==='roller'||vehicle.kind==='sofa'?'diesel':
      vehicle.kind==='pizza'||vehicle.kind==='bumper'||vehicle.kind==='duck'?'motor':undefined);
    const driver:TrafficEmitter|undefined=roadMotor && vehicle && moving && !this.menuOpen && !this.hidden ? {
      id:'occupied-'+vehicle.kind,engine:roadMotor,position:vehicle.position,
      rate:.73+Math.min(1.1,Math.abs(vehicle.speed)/18),gain:roadMotor==='diesel'?.16:.11,
    }:undefined;
    const age = records?.age(this.game.physics.time);
    const accent = this.locationFoley.sample(this.game.physics.time, poi, player.position,
      !match && !this.hidden && !this.menuOpen && this.game.ambientLifeEnabled, night, weather?.rain ?? 0,
      age !== undefined);
    if (accent) this.queueCue(accent);
    const record = records && age !== undefined && this.game.ambientLifeEnabled && !this.menuOpen && !this.hidden
      ? {side: records.side, age, gain: landmarkGain(player.position, [records.site.position], 21 * records.site.scale)}
      : undefined;
    this.audio.updateFrame({
      record:record && record.gain>.005 ? record : road?.radio,
      traffic:driver?[driver,...(road?.emitters??[]).slice(0,1)]:road?.emitters,
      vehicle: !vehicle || this.menuOpen || this.hidden ? undefined : isGarage(vehicle.kind) ?
        {kind:vehicle.kind,speed:vehicle.speed,lift:vehicle.vertical,boost:Math.min(1,this.game.travel.midway.pulse)} :
        !isMidway(vehicle.kind) ? {kind:vehicle.kind,speed:vehicle.speed,lift:vehicle.vertical} : undefined,
      dt, camera,
      environment: weather && {
        rain: weather.rain, wet: weather.wet, snow: weather.snow, sheltered,
        atPier,
        mill: poi === 'hoofington' ? landmarkGain(player.position, this.mills, 30) : 0,
        turbine: landmarkGain(player.position, this.turbines, 36),
      },
      habitat: poi === 'hoofington' && this.barns.some(p =>
        (p.x - player.position.x) ** 2 + (p.z - player.position.z) ** 2 < 17 ** 2) ? 'farm-paddock' :
        poi === 'whispering-pines' && this.pines.some(p =>
          (p.x - player.position.x) ** 2 + (p.z - player.position.z) ** 2 < 6 ** 2) ? 'pines-understory' : undefined,
      state: {
        mode: match ? 'party' : 'free',
        deliveringMail: this.game.post?.carrying && this.game.travelAvailable,
        combo: this.game.rules.style.combo.count,
        meter: this.game.rules.style.meter,
        tide, poi, night,
      },
      physics: physics.filter(this.useUnmodifiedCue),
      chaos: [
        ...this.game.water.events.drain(),
        ...this.game.breakables.events.drain().filter(this.useUnmodifiedCue),
        ...this.game.chains.events.drain(),
        ...this.game.surfaces.events.drain(),
      ],
      gameplay: this.gameplay.splice(0),
      modes: match?.drainEvents() ?? [],
      gigs,
      cues: this.cues.splice(0),
      goats,
      goatPosition: player.position,
      positionForGoat: this.positionForGoat,
      positionForBody: this.positionForBody,
      audioKindForBody: this.audioKindForBody,
      sizeForGoat: this.sizeForGoat,
    });
  }

  dispose(): void {
    this.postalAudioVersion++;
    for (const unsubscribe of this.off.splice(0)) unsubscribe();
    this.gameplay.length = 0;
    this.cues.length = 0;
    this.positions.clear();
    this.sizes.clear();
    this.lifeAudio.dispose();
  }
}
