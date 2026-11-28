import { AudioRandom, type AudioCue, type AudioLocation, type SoundId, type Vec3 } from '../audio';
import type { LocationEffect } from '../audio/recordings';
import type { IslandData } from '../world';
import type { DistrictModel } from '../world/district-sets';
import type { HappeningSite, IslandHappenings } from './IslandHappenings';

interface Source {
  effect: LocationEffect;
  position: Vec3;
  range: number;
  due: number;
  inside: boolean;
}

const kitEffects: Partial<Record<DistrictModel, LocationEffect>> = {
  produceStall: 'produce-crate', orchardCrate: 'produce-crate', harvestCart: 'produce-crate',
  chickenCoop: 'hen-cluck', skiff: 'dock-rope', canoe: 'dock-rope', cableDrum: 'yard-ratchet',
  pump: 'dam-valve', summitPost: 'summit-gust', netFloat: 'cape-bell',
};
const outdoorVoices: Partial<Record<LocationEffect, SoundId>> = {
  'pine-bird': 'ambient-bird', 'hen-cluck': 'ambient-bird', 'summit-gust': 'ambient-wind',
  'dock-rope': 'ambient-stream', 'dam-valve': 'ambient-dam',
};

export function locationCue(effect: LocationEffect, position: Vec3, intensity: number, pitch = 1): AudioCue {
  return { sound: outdoorVoices[effect] ?? 'ambient-town', recordedEffect: effect, position, intensity, pitch };
}

/** Short, positional accents. Arrival, interaction and idle sounds have different triggers. */
export class LocationFoley {
  private readonly sources = new Map<AudioLocation, Source[]>();
  private readonly random: AudioRandom;
  private nextScan = 0;
  private nextAccent = 0;
  private previousTime = -Infinity;
  private district?: AudioLocation;

  constructor(island: IslandData, happenings?: IslandHappenings) {
    this.random = new AudioRandom(String(island.seed) + '/location-foley');
    const scale = island.size / 600;
    const add = (district: AudioLocation, effect: LocationEffect, p: Vec3, range: number, height: number) => {
      const sources = this.sources.get(district) ?? [];
      if (sources.some(s => s.effect === effect && Math.hypot(p.x-s.position.x,p.z-s.position.z) < 12*scale)) return;
      sources.push({ effect, position: { x:p.x, y:p.y+height*scale, z:p.z }, range:range*scale, due:0, inside:false });
      this.sources.set(district, sources);
    };
    for (const set of island.districtSets ?? []) for (const piece of set.pieces) {
      const effect = kitEffects[piece.model];
      if (!effect || (effect === 'cape-bell' && set.district !== 'old-lighthouse')) continue;
      add(set.district, effect, piece.bottom, effect === 'summit-gust' ? 28 : 17, .65);
    }
    for (const prop of island.props) {
      const p = prop.transform.position;
      if (prop.poiId === 'whispering-pines' && prop.kind === 'tree-pine') {
        add(prop.poiId, 'pine-bird', {x:p.x,y:p.y+prop.size.y*.22,z:p.z}, 23, 0);
      } else if (prop.poiId === 'crane-yard' && prop.kind === 'crane') {
        add(prop.poiId, 'yard-ratchet', {x:p.x,y:p.y-prop.size.y*.36,z:p.z}, 20, 0);
      }
    }
    const shop = (site: HappeningSite, effect: LocationEffect, range: number, lateral: number) => {
      const p = site.position;
      add(site.definition.district, effect, {x:p.x+Math.cos(site.yaw)*lateral*scale,
        y:p.y,z:p.z-Math.sin(site.yaw)*lateral*scale}, range, 1);
    };
    if (happenings?.records) {
      shop(happenings.records.site, 'record-sleeves', 13, -1.6);
      shop(happenings.records.site, 'door-bell', 3.7, 2.4);
    }
    if (happenings?.bakery) shop(happenings.bakery.site, 'door-bell', 3.7, 2);
  }

  sample(time: number, district: AudioLocation, at: Vec3, enabled: boolean, night: boolean,
    rain: number, playingRecords: boolean): AudioCue | undefined {
    if (!Number.isFinite(time)) return;
    const enteringDistrict = this.district !== district || time < this.previousTime;
    if (!enabled || enteringDistrict) {
      if (this.district) for (const source of this.sources.get(this.district) ?? []) {
        source.inside = false;
        if (time < this.previousTime) source.due = 0;
      }
      this.nextScan = time;
      this.nextAccent = time;
      this.district = enabled ? district : undefined;
    }
    this.previousTime = time;
    if (!enabled || time < this.nextScan) return;
    this.nextScan = time + .20;
    let nearest: Source | undefined, best = Infinity;
    for (const source of this.sources.get(district) ?? []) {
      const p = source.position;
      const distance = Math.hypot(p.x-at.x,p.y-at.y,p.z-at.z);
      if (distance > source.range * (source.inside ? 1.12 : 1)) { source.inside = false; continue; }
      const arriving = !source.inside;
      source.inside = true;
      if (source.effect === 'door-bell') {
        if (arriving && !enteringDistrict && time >= source.due && time >= this.nextAccent) {
          source.due = time + 18;
          this.nextAccent = time + 2.4;
          return locationCue(source.effect, p, .55, this.random.range(.97,1.03));
        }
        continue;
      }
      if (arriving) source.due = time + this.random.range(.85,2.7);
      if (time < source.due || time < this.nextAccent) continue;
      if ((night || rain > .65) && (source.effect === 'hen-cluck' || source.effect === 'pine-bird')) continue;
      if (source.effect === 'record-sleeves' && playingRecords) continue;
      if (distance < best) { nearest = source; best = distance; }
    }
    if (!nearest) return;
    nearest.due = time + this.random.range(13,29);
    this.nextAccent = time + this.random.range(4.5,8);
    return locationCue(nearest.effect, nearest.position, .48, this.random.range(.95,1.05));
  }
}
