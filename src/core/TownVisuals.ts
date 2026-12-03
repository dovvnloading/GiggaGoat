import * as T from 'three';
import { terrainFaceHeight } from '../world/terrain';
import type { IslandData, Vec3 } from '../world/types';
import { buildTownModel, type TownModel } from './TownArt';
import { freshPlay, magnetX, pedalOrder, type TownPlay, type TownSecrets } from './TownSecrets';
import { townWorld, type TownSite } from './TownSites';

const rest = freshPlay();
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function animateTownModel(model: TownModel, site: TownSite, p: TownPlay, clock: number): void {
  const parts = model.parts,
    active = p.phase === 'playing',
    won = p.phase === 'won',
    miss = p.phase === 'missed',
    t = p.age;
  const actor = parts.actor?.mesh,
    wheel = parts.wheel?.mesh;
  // Return every articulated component to its authored pivot before applying the current pose.
  for (const part of Object.values(parts)) {
    part.mesh.position.set(part.x, part.y, part.z);
    part.mesh.rotation.set(0, 0, 0);
    part.mesh.scale.setScalar(1);
    part.mesh.visible = true;
  }
  switch (site.entry[0]) {
    case 'pumpkin':
      if (active || won || miss) {
        actor!.position.x = p.x;
        actor!.position.z = p.z;
        actor!.rotation.z = -(p.x + 1.9) * 2.6;
      }
      for (let i = 0; i < 3; i++) {
        if (p.pins & (1 << i)) {
          const pin = parts['pin' + i]!.mesh;
          pin.rotation.z = -1.37;
          pin.position.x += 0.24;
        }
      }
      break;
    case 'sock':
      if (active && !p.count) {
        actor!.position.y -= 0.16 * p.work;
        actor!.scale.y = 1 + p.work * 0.32;
      }
      if ((active && p.count) || won) {
        const u = won ? 1 : clamp(t / 0.78);
        actor!.position.x += 3.67 * u;
        actor!.position.z += 0.54 * u;
        actor!.position.y += 1.2 * Math.sin(u * Math.PI) - u;
        actor!.rotation.z = 2 * Math.PI * u + 0.2 * u;
      }
      break;
    case 'tractor':
      wheel!.rotation.z = won ? clock * 13 : p.count * 0.9 + (!active ? 0 : Math.min(2, t) * 3);
      if (won) {
        const u = clamp(t / 1.25);
        actor!.position.y += 2.1 * Math.sin(Math.PI * u);
        actor!.rotation.z = Math.sin(u * Math.PI) * 2;
      }
      break;
    case 'egg':
      if (active) {
        actor!.position.set(p.x, p.y, p.z);
        actor!.rotation.z = 0.12 * Math.sin(clock * 7);
      }
      if (won) actor!.position.set(2, 0.87, 0);
      if (miss) {
        actor!.position.set(p.x, 0.1, p.z);
        actor!.scale.set(1.3, 0.35, 1.1);
      }
      break;
    case 'sunflower':
      if (active) {
        actor!.position.x = p.x;
        actor!.rotation.z = -0.48;
      }
      for (let i = 0; i < 3; i++) {
        const plant = parts['plant' + i]!.mesh;
        const grown = won ? 1 : i < p.count ? 1 : i === p.count ? clamp(p.work / 0.32) : 0;
        plant.scale.setScalar(0.13 + grown * (i === 2 ? 1.55 : 0.65));
        plant.rotation.z = 0.04 * Math.sin(clock * 2 + i);
      }
      break;
    case 'scarecrow':
      if (active || won) {
        actor!.position.z = p.z;
        actor!.rotation.z = (won ? 0.19 : 0.035) * Math.sin(clock * (won ? 8 : 3));
      }
      break;
    case 'striker':
      if (won) actor!.position.y += 1.88 * (t < 0.23 ? clamp(t / 0.23) : Math.max(0, 1 - (t - 0.23) * 0.77));
      else if (active) actor!.position.y += 0.11 * clamp(p.work);
      break;
    case 'churn':
      wheel!.rotation.y = -p.work * 2;
      actor!.visible = won;
      if (won) actor!.position.y += 0.62 * Math.sin(Math.PI * clamp(t / 0.85));
      break;
    case 'apple':
      if (active) actor!.position.set(p.x, p.y, 0);
      if (won) {
        actor!.position.set(p.x, 1.12 + 0.23 * Math.sin(t * 5) * Math.max(0, 1 - t), 0);
        actor!.scale.setScalar(Math.max(0.15, 1 - t * 2));
      }
      if (miss) {
        actor!.position.set(p.x, 0.17, 0);
        actor!.rotation.z = 1.1;
      }
      break;
    case 'regatta':
      actor!.position.x = -1.85 + 1.23 * (p.count > 0 ? p.count - 1 + clamp(t * 4) : 0);
      actor!.rotation.x = 0.06 * Math.sin(clock * 4);
      break;
    case 'echo':
      actor!.visible = active || won;
      if (actor!.visible) {
        const u = won ? 1 : clamp(t / 1.25);
        actor!.position.x = -2 + 4 * u;
        actor!.position.y += 0.48 * Math.sin(Math.PI * u);
        actor!.scale.setScalar(1 + 0.13 * Math.sin(clock * 12));
      }
      break;
    case 'pedals':
      for (let i = 0; i < 3; i++) {
        const lit =
          won || (active && (t < 2.4 ? pedalOrder[Math.floor(t / 0.8)] === i && t % 0.8 < 0.57 : i === p.drift));
        const bulb = parts['lamp' + i]!.mesh;
        bulb.scale.setScalar(lit ? 1.7 : 0.74);
      }
      break;
    case 'biscuit':
      parts.press!.mesh.position.y -= active
        ? 0.58 * clamp((t - 1.43) / 0.42)
        : won
          ? 0.58 * Math.max(0, 1 - t * 2)
          : 0;
      actor!.visible = won;
      if (won) actor!.rotation.y = Math.sin(t * 2) * 0.32;
      break;
    case 'photo':
      actor!.visible = won;
      if (won) {
        const u = clamp(t / 0.55);
        actor!.scale.y = Math.max(0.04, u);
        actor!.rotation.z = -0.09 * u;
      }
      break;
    case 'hydrant':
      actor!.visible = won || miss || active;
      if (actor!.visible) {
        const h = active ? 0.04 + 0.06 * t : (won ? 2.15 : 1.35) * Math.max(0.045, 1 - t / 1.8);
        actor!.scale.set(1 + 0.08 * Math.sin(clock * 19), h, 1);
        actor!.rotation.y = clock * 3;
      }
      break;
    case 'magnet':
      if (active) wheel!.position.x = magnetX(t);
      if (won) {
        wheel!.position.x = 1.05;
        const lift = clamp(t * 2) * 0.62;
        wheel!.position.y += lift;
        wheel!.scale.y = 1 - 0.44 * lift;
        actor!.position.y += lift + 0.15;
      }
      break;
    case 'saturn':
      actor!.visible = won || active;
      if (actor!.visible) {
        actor!.scale.setScalar(won ? 1 : clamp(t / 0.75));
        actor!.rotation.y = clock * 0.8;
      }
      break;
    case 'foley':
      if (active) wheel!.rotation.x = 0.31 * Math.sin(clock * 25) * Math.exp(-t * 1.9);
      actor!.visible = won;
      if (won) {
        actor!.position.y += 0.1 * Math.sin(t * 6);
        actor!.position.x += 0.27 * Math.sin(t * 3);
      }
      break;
    case 'zip':
      if (active) actor!.position.x = p.x;
      else if (won) actor!.position.x = 2.2;
      break;
    case 'ducks':
      if (active || won || miss) {
        actor!.position.x = p.x;
        actor!.position.z = p.z;
        actor!.rotation.z = 0.085 * Math.sin(clock * (won ? 8 : 11));
      }
      break;
  }
}
export class TownVisuals {
  readonly root = new T.Group();
  private readonly models = new Map<TownSite, TownModel>();
  private readonly paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.77, metalness: 0.06 });
  constructor(
    private readonly island: IslandData,
    private readonly town: TownSecrets,
  ) {}
  update(camera: Vec3, player: Vec3, enabled: boolean, time: number, crowded: boolean): void {
    this.root.visible = enabled;
    if (!enabled) return;
    let nearest: TownSite | undefined,
      best = Infinity;
    for (const site of this.town.sites) {
      const cameraDistance = Math.hypot(camera.x - site.at.x, camera.z - site.at.z) / site.scale;
      const playerDistance = Math.hypot(player.x - site.at.x, player.z - site.at.z) / site.scale;
      const playing = site === this.town.site;
      // Draw the active puzzle through camera moves. Distant idle street toys
      // give way to residents, traffic and scenery when a view is crowded.
      const visible = playing || (cameraDistance < 26 && playerDistance < (crowded ? 8 : 16));
      const model = this.models.get(site);
      if (!model) {
        if ((playing || playerDistance < 19) && playerDistance < best) {
          best = playing ? -1 : playerDistance;
          nearest = site;
        }
        continue;
      }
      const wasVisible = model.root.visible;
      model.root.visible = visible;
      if (!visible) continue;
      const castShadow = playing || playerDistance < 7;
      if (model.root.userData.castShadow !== castShadow) {
        model.root.traverse(child => { if (child instanceof T.Mesh) child.castShadow = castShadow; });
        model.root.userData.castShadow = castShadow;
      }
      if (playing || !wasVisible || model.root.userData.wasPlaying)
        animateTownModel(model, site, playing ? this.town.play : rest, time);
      model.root.userData.wasPlaying = playing;
    }
    if (nearest) {
      const site = nearest;
      const ground = (x: number, z: number) => {
        const p = townWorld(site, x, z);
        return (terrainFaceHeight(this.island, p.x, p.z) - site.at.y) / site.scale;
      };
      const model = buildTownModel(site.entry[0], this.paint, ground);
      model.root.name = 'town-' + site.entry[0];
      model.root.position.set(site.at.x, site.at.y, site.at.z);
      model.root.rotation.y = site.yaw;
      model.root.scale.setScalar(site.scale);
      model.root.visible = false;
      animateTownModel(model, site, site === this.town.site ? this.town.play : rest, time);
      this.models.set(site, model);
      this.root.add(model.root);
    }
  }
  dispose(): void {
    this.root.traverse(o => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    this.root.clear();
    this.models.clear();
    this.paint.dispose();
  }
}
