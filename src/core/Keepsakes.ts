import { SHOP_STOCK, shopItem, isStock, type StockId } from './SnotShop';
import { MISSION_WEAR, type MissionWearId } from '../missions/catalogue';
import type { CudWallet } from '../gameplay/progression';
import { PRIZES, isPrize, type PrizeId } from './PrizeSites';
import { terrainFaceHeight } from '../world/terrain';
import type { IslandData, PoiId, Vec3 } from '../world/types';
import type { HappeningId, HappeningMessage, HappeningSite } from './IslandHappenings';

export const ARTIFACTS = [
  { id: 'tomorrow-bell', name: 'The Bell That Rings Tomorrow', district: 'hoofington', site: 'breakfast-bell', clue: 'Look beside the breakfast bell in Hoofington.', note: 'The clapper is tied up. The farmer still hears it at six.' },
  { id: 'bottled-midway', name: 'Bottled Midway', district: 'baa-ardwalk', site: 'wind-up-parade', clue: 'Check the planks beside the games stall on Baa-ardwalk.', note: 'Someone built a prize wheel inside a bottle narrower than its axle.' },
  { id: 'crooked-bob', name: 'Crooked Plumb Bob', district: 'crane-yard', site: 'shift-whistle', clue: 'The crew left it beside the shift whistle at Crane Yard.', note: 'The line hangs straight. The brass point insists the world is tilted.' },
  { id: 'moon-side', name: 'The Moon’s B-Side', district: 'downtown-bleatsville', site: 'needle-drop', clue: 'Search the pavement outside Noni’s Metal Records.', note: 'One silver crescent is pressed into the grooves. The label lists a running time of one lunar month.' },
  { id: 'downhill-compass', name: 'Downhill Compass', district: 'mt-gigga', site: 'summit-mail', clue: 'Search the entrance to the rock shelter on Mt. Gigga.', note: 'The red needle points to the quickest way down. The scratched rim suggests someone tried it.' },
  { id: 'starseed-cone', name: 'Starseed Cone', district: 'whispering-pines', site: 'lantern-circle', clue: 'Search the ground beside the lantern circle in Whispering Pines.', note: 'A gold star is caught between the scales. The campers water it every night.' },
  { id: 'backflow-glass', name: 'Backflow Hourglass', district: 'the-dam', site: 'pressure-check', clue: 'Look by the inspection gauge at The Dam.', note: 'The lower bulb is nearly empty. A thread of blue silt is climbing into the upper one.' },
  { id: 'pocket-fresnel', name: 'Pocket Fresnel', district: 'old-lighthouse', site: 'signal-home', clue: 'Check beside the keeper’s signal lantern on the headland.', note: 'Five stepped rings gather the light of one match. The keeper used it to read charts in a gale.' },
] as const satisfies readonly { id: string; name: string; district: PoiId; site: HappeningId; clue: string; note: string }[];

export const WEARABLES = [
  ...PRIZES, ...SHOP_STOCK, ...MISSION_WEAR,
  { id: 'land-shark', name: 'Land Shark Suit', slot: 'back', clue: 'Borrow the blue fin by the boardwalk ice cream stall. Breach three gold rings to keep it.', note: 'Hold Jump on solid ground to swim as a fin. Steer beneath a ring, then release Jump to launch back into the air.' },
  { id: 'soda-jumper', name: 'Pop Rocket Jetpack Jumper', slot: 'back', clue: 'Your starter stunt rig. Equip it in the wardrobe.', note: 'Tap Jump again in midair for a fizzy forward boost. Aim before you jump. Recharges when your hooves land.' },
  { id: 'chalk-saddle', name: 'Carnival Chalk Saddle', slot: 'back', clue: 'In your wardrobe from the start.', note: 'Run to stamp a trail of split hoofprints. Bleat to change chalk colours. Follow your trail back before it fades.' },
  { id: 'crane-winch', name: 'Crane Beetle Winch', slot: 'back', clue: 'Find the Crooked Plumb Bob at Crane Yard.', note: 'Latch your tongue onto fixed scenery, then bleat to zip towards the attachment.' },
  { id: 'scratch-deck', name: 'Noni’s Scratch Deck', slot: 'back', clue: 'Find The Moon’s B-Side outside Noni’s.', note: 'Face a loose prop and bleat to turn it into a spinning top. Each scratch changes pitch.' },
  { id: 'meteor-mail', name: 'Meteor Mailbag', slot: 'back', clue: 'Finish an Island Post dispatch.', note: 'Bleat while airborne to dive. Land on your hooves to send nearby loose cargo flying.' },
  { id: 'beacon-crown', name: 'Firefly Beacon Crown', slot: 'head', clue: 'Find the Pocket Fresnel beside the lighthouse.', note: 'Bleat to send fireflies towards your tracked artifact or the nearest missing one. Once the collection is complete, they point home to the lighthouse.' },
  { id: 'pinwheel-cap', name: 'Whirlybird Cap', slot: 'head', clue: 'Find any island artifact to earn the cap.', note: 'Hold Jump while falling to spin the propeller and drift down. Release to dive. Pairs with the jetpack.' },
  { id: 'bubble-organ', name: 'Midway Bubble Organ', slot: 'back', clue: 'Find the Bottled Midway beside the games stall on Baa-ardwalk.', note: 'Face a loose prop and bleat to catch it in a giant soap bubble. Chase it as it rises, then catch it when it pops!' },
  { id: 'honey-panniers', name: 'Honey-Roll Panniers', slot: 'back', clue: 'Call for a fresh batch at EAP’s Bakery.', note: 'Two flour-canvas pockets, with a hot honey roll tucked into each.' },
  { id: 'backstage-rosette', name: 'Backstage Rosette', slot: 'neck', clue: 'Play three downbeats at Noni’s to unlock the B-side.', note: 'Noni punched a tour pass out of a scratched seven-inch single.' },
  { id: 'dispatch-satchel', name: 'Dispatch Satchel', slot: 'back', clue: 'Finish any Island Post dispatch for Marnie.', note: 'Waxed blue canvas keeps the letters dry. The red flap means outgoing mail.' },
  { id: 'saltwind-goggles', name: 'Saltwind Goggles', slot: 'head', clue: 'Complete the Saltwind checkride in a plane.', note: 'Sea-green lenses, brass rims and a bridge cut to fit between a goat’s horns.' },
  { id: 'harbour-cap', name: 'Harbour Watch Cap', slot: 'head', clue: 'Finish the Harbourmaster’s ticket in the runabout.', note: 'A soft wool watch cap with a turned cuff and a little harbour badge.' },
  { id: 'lamp-charm', name: 'Lamplighter’s Lantern', slot: 'neck', clue: 'Find three different island artifacts.', note: 'Wear it to hunt by night. The amber light brightens within 24 metres of an undiscovered artifact.' },
  { id: 'surveyor-roll', name: 'Surveyor’s Bedroll', slot: 'back', clue: 'Find all eight island artifacts.', note: 'The survey crew stitched eight brass stars onto the straps. There is a map tube under the roll.' },
] as const;
export const KEEPSAKES = [...ARTIFACTS, ...WEARABLES] as const;
export type ArtifactId = typeof ARTIFACTS[number]['id'];
export type WearableId = typeof WEARABLES[number]['id'];
export type ItemId = ArtifactId | WearableId;
export type Slot = typeof WEARABLES[number]['slot'];
export type ArtifactSite = { id: ArtifactId; position: Vec3; yaw: number };
export type CostumeId = PrizeId | 'land-shark';
export function isCostume(id: unknown): id is CostumeId { return id === 'land-shark' || isPrize(id); }
const isGift = (id: WearableId): id is MissionWearId => MISSION_WEAR.some(item => item.id === id);
export interface KeepsakeSave { purchases?: StockId[]; gifts?: MissionWearId[]; prizes?: PrizeId[]; landSharkWon?: true; found: ArtifactId[]; equipped: Partial<Record<Slot, WearableId>>; tracked?: ArtifactId | CostumeId; }
export interface RewardEvidence { bakery: boolean; encore: boolean; postal: boolean; plane: boolean; boat: boolean }

export function placeArtifacts(island: IslandData, sites: readonly HappeningSite[]): ArtifactSite[] {
  const scale = island.size / 600;
  return ARTIFACTS.flatMap(def => {
    const station = sites.find(site => site.definition.id === def.site);
    const poi = island.pois.find(p => p.id === def.district);
    if (!poi) return [];
    const fallback = island.relics.find(r => r.poiId === def.district);
    let yaw = station?.yaw ?? 0;
    let {x,y,z} = fallback?.position ?? poi.center;
    y = terrainFaceHeight(island,x,z);
    if (station) {
      // Keep the Noni's display clear of the planter and the dam exhibit behind the road edge.
      const [side,forward] = def.id === 'moon-side' ? [-2.6,1.8] as const
        : def.id === 'backflow-glass' ? [3.85,0] as const : [1.35,2.3] as const;
      x = station.position.x + (side*Math.cos(yaw) + forward*Math.sin(yaw))*scale;
      z = station.position.z + (-side*Math.sin(yaw) + forward*Math.cos(yaw))*scale;
      y = terrainFaceHeight(island,x,z) + .006*scale;
    }
    if (def.id === 'bottled-midway') {
      const stall = island.props.find(p=>p.kind === 'kiosk-games' && p.poiId === poi.id);
      if (stall) {
        yaw = stall.transform.rotationY;
        x = stall.transform.position.x + Math.sin(yaw)*(stall.size.z/2 + 1.1*scale);
        z = stall.transform.position.z + Math.cos(yaw)*(stall.size.z/2 + 1.1*scale) + 1.25*scale;
        y = stall.transform.position.y - stall.size.y/2 - .006*scale;
      }
    } else if (def.id === 'downhill-compass') {
      const cave = island.props.find(p=>p.kind === 'cave-mouth' && p.poiId === poi.id);
      if (cave) {
        yaw = cave.transform.rotationY;
        x = cave.transform.position.x + (1.5*Math.cos(yaw) + 1.1*Math.sin(yaw))*scale;
        z = cave.transform.position.z + (1.1*Math.cos(yaw) - 1.5*Math.sin(yaw))*scale;
        y = Math.max(terrainFaceHeight(island,x,z), cave.transform.position.y - cave.size.y*.465);
      }
    }
    return [{id:def.id,position:{x,y,z},yaw}];
  });
}

export class Keepsakes {
  readonly found = new Set<ArtifactId>();
  readonly earned = new Set<WearableId>();
  readonly equipped: Partial<Record<Slot, WearableId>> = {};
  tracked?: ArtifactId | CostumeId;
  revision = 0;
  private receipt?: { name: string; detail: string; until: number; costume?: boolean };

  constructor(readonly sites: readonly ArtifactSite[], saved: Partial<KeepsakeSave> | undefined, evidence: RewardEvidence) {
    for (const item of ARTIFACTS) if (Array.isArray(saved?.found) && saved.found.includes(item.id)) this.found.add(item.id);
    for(const {id} of PRIZES) if(Array.isArray(saved?.prizes) && saved.prizes.includes(id))this.earned.add(id);
    if (saved?.landSharkWon === true) this.earned.add('land-shark');
    for (const item of SHOP_STOCK) if (Array.isArray(saved?.purchases) && saved.purchases.includes(item.id)) this.earned.add(item.id);
    for (const item of MISSION_WEAR) if (Array.isArray(saved?.gifts) && saved.gifts.includes(item.id)) this.earned.add(item.id);
    this.award(evidence);
    for (const item of WEARABLES) if (this.earned.has(item.id) && saved?.equipped?.[item.slot] === item.id)
      this.equipped[item.slot] = item.id;
    this.tracked = isCostume(saved?.tracked) && !this.earned.has(saved.tracked) ? saved.tracked :
      ARTIFACTS.find(item => item.id === saved?.tracked && !this.found.has(item.id))?.id;
  }

  award(e: RewardEvidence, time?: number): void {
    const qualified: Record<Exclude<WearableId,PrizeId | StockId | MissionWearId>,boolean> = {
      'land-shark':this.earned.has('land-shark'), 'chalk-saddle':true,'crane-winch':this.found.has('crooked-bob'),'scratch-deck':this.found.has('moon-side'),
      'meteor-mail':e.postal,'beacon-crown':this.found.has('pocket-fresnel'),
      'soda-jumper':true,'pinwheel-cap':this.found.size>0,'bubble-organ':this.found.has('bottled-midway'),
      'honey-panniers':e.bakery,'backstage-rosette':e.encore,'dispatch-satchel':e.postal,
      'saltwind-goggles':e.plane,'harbour-cap':e.boat,'lamp-charm':this.found.size>=3,'surveyor-roll':this.found.size===ARTIFACTS.length,
    };
    for (const item of WEARABLES) if (!isStock(item.id) && !isPrize(item.id) && !isGift(item.id) && qualified[item.id] && !this.earned.has(item.id)) {
      this.earned.add(item.id);
      this.revision++;
      if (time !== undefined) {
        if (this.receipt?.until===time+5) this.receipt.detail+=' · Earned '+item.name;
        else this.receipt = {name:item.name, detail:'Wearable earned · Pause → Keepsakes', until:time+5};
      }
    }
  }

  buy(id: StockId, wallet: CudWallet): boolean {
    const item = shopItem(id);
    if (!item || this.earned.has(id) || !wallet.spend(item.price, 'shop:' + id)) return false;
    this.earned.add(id);
    this.equipped[item.slot] = id;
    this.revision++;
    return true;
  }

  /** A grateful islander's outfit goes straight on. */
  gift(id: MissionWearId): void {
    this.earned.add(id);
    this.equipped[MISSION_WEAR.find(item => item.id === id)!.slot] = id;
    this.revision++;
  }

  winPrize(id: CostumeId, time: number): void {
    this.earned.add(id);
    this.equipped.back = id;
    if (this.tracked === id) this.tracked = undefined;
    const name = WEARABLES.find(item => item.id === id)!.name;
    this.receipt = { name, detail:'You won! It’s yours to keep.', until:time+6, costume:true };
    this.revision++;
  }
  winLandShark(time: number): void { this.winPrize('land-shark', time); }

  collect(at: Vec3, size: number, time: number): boolean {
    for (const site of this.sites) {
      if (this.found.has(site.id) || Math.abs(at.y-site.position.y) > 1.1*size + .45 ||
        Math.hypot(at.x-site.position.x,at.z-site.position.z) > .85*size+.6) continue;
      this.found.add(site.id);
      if (this.tracked===site.id) this.tracked=undefined;
      const name=ARTIFACTS.find(item=>item.id===site.id)!.name;
      this.receipt={name,detail:this.found.size+' / 8 ARTIFACTS · Pause → Keepsakes',until:time+5};
      this.revision++;
      return true;
    }
    return false;
  }

  toggle(id: ItemId): boolean {
    const item = WEARABLES.find(w=>w.id===id);
    if (item) {
      if (!this.earned.has(item.id)) return false;
      if (this.equipped[item.slot]===id) delete this.equipped[item.slot];
      else this.equipped[item.slot]=item.id;
    } else {
      const artifact = ARTIFACTS.find(a=>a.id===id);
      if (!artifact || this.found.has(artifact.id)) return false;
      this.tracked=this.tracked===artifact.id ? undefined : artifact.id;
    }
    this.revision++;
    return true;
  }
  trackCostume(id: CostumeId): void {
    if (this.earned.has(id)) return;
    this.tracked = this.tracked === id ? undefined : id;
    this.revision++;
  }
  notice(time: number): HappeningMessage | undefined {
    if (this.receipt && time < this.receipt.until) return {source:'keepsakes', title:this.receipt.name,task:this.receipt.costume?'Costume won':'Added to your collection',detail:this.receipt.detail};
  }
  lanternStrength(at: Vec3, range: number): number {
    let nearest=range*range;
    for(const {id,position:p} of this.sites){
      if(!this.found.has(id)) nearest=Math.min(nearest,(p.x-at.x)**2+(p.y-at.y)**2+(p.z-at.z)**2);
    }
    return 1-Math.sqrt(nearest)/range;
  }
  direction(at: Vec3): HappeningMessage | undefined {
    const site=this.tracked && this.sites.find(s=>s.id===this.tracked);
    if (!site) return;
    const dx=site.position.x-at.x, dz=site.position.z-at.z;
    const bearing=['N','NE','E','SE','S','SW','W','NW'][(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8];
    const def=ARTIFACTS.find(a=>a.id===site.id)!;
    const meters=Math.round(Math.hypot(dx,dz));
    return {source:'keepsakes',title:def.name,task:def.clue,detail:meters<3?'WALK UP TO COLLECT':bearing+' · '+meters+' M'};
  }
  snapshot(): KeepsakeSave {
    const prizes=PRIZES.map(p=>p.id).filter(id=>this.earned.has(id));
    const purchases=SHOP_STOCK.map(item=>item.id).filter(id=>this.earned.has(id));
    const gifts=MISSION_WEAR.map(item=>item.id).filter(id=>this.earned.has(id));
    return {...(purchases.length?{purchases}:{}),...(gifts.length?{gifts}:{}),...(prizes.length?{prizes}:{}),...(this.earned.has('land-shark') ? {landSharkWon:true as const} : {}),found:[...this.found],equipped:{...this.equipped},tracked:this.tracked}; }
}
