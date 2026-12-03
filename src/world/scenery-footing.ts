import { segmentProjection, terrainFaceHeight } from './terrain';
import type { IslandData } from './types';

/** Fit exposed fence spans and sign legs to the final terrain shared by the game and the artwork. */
export function fitSceneryFootings(island: IslandData): void {
  const scale = island.size / 600;
  const colliders = new Map(island.colliders.flatMap(collider =>
    'id' in collider ? [[collider.id, collider] as const] : []));
  for (const prop of island.props) {
    if (prop.body.type !== 'static') continue;
    const { position, rotationY } = prop.transform;
    const { x, z } = position;
    const { size } = prop;
    const cosine = Math.cos(rotationY), sine = Math.sin(rotationY);
    const floor = (across: number, depth = 0) => terrainFaceHeight(island,
      x + across * cosine + depth * sine, z - across * sine + depth * cosine);
    if (prop.kind === 'lamp' && prop.id.startsWith('scenery-lamp-')) {
      const ramps = island.roads.filter(road => road.type === 'trail');
      const nearest = ramps.flatMap(road => road.points.slice(1).flatMap((b, i) => {
        const a = road.points[i]!;
        const probe = segmentProjection(position, a, b);
        return probe.distance < road.width / 2 + size.x / 2 + .3 * scale ? [{ a, b, road, ...probe }] : [];
      })).sort((a, b) => a.distance - b.distance)[0];
      if (nearest) {
        const { a, b, road, t } = nearest;
        const dx = b.x - a.x, dz = b.z - a.z, run = Math.hypot(dx, dz);
        const cx = a.x + dx * t, cz = a.z + dz * t;
        const side = Math.sign((x - cx) * dz - (z - cz) * dx) || 1;
        const offset = road.width / 2 + size.x / 2 + .7 * scale;
        const solid = island.props.filter(other => other !== prop && other.collidable &&
          Math.hypot(other.transform.position.x - x, other.transform.position.z - z) < 7 * scale + other.size.x / 2);
        for (const sign of [side, -side]) {
          const at = { x: cx + sign * dz * offset / run, z: cz - sign * dx * offset / run };
          if (solid.some(other => Math.hypot(other.transform.position.x - at.x, other.transform.position.z - at.z) <
            (other.size.x + size.x) / 2 + .25 * scale)) continue;
          Object.assign(position, at, { y: terrainFaceHeight(island, at.x, at.z) + size.y / 2 - .03 * scale });
          const collider = colliders.get(prop.id);
          if (collider) Object.assign(collider.transform.position, at, {
            y: position.y - (size.y - collider.size.y) / 2,
          });
          break;
        }
      }
    }
    if (prop.kind === 'sign' && !prop.id.startsWith('roadside-')) {
      const post = size.x * .47, depth = size.z * .31;
      if (Math.abs(position.y - size.y / 2 - floor(0)) > .36 * scale) continue;
      const low = Math.min(floor(-post, -depth), floor(-post, depth), floor(post, -depth), floor(post, depth));
      position.y = low + size.y * .49 - .055 * scale;
    }
    const gradeChain = prop.kind === 'chain-fence' && Math.abs(sine) > .9;
    if (!((prop.kind === 'fence' && prop.poiId === 'hoofington') || gradeChain)) continue;
    const span = size.x, left = floor(-span / 2), right = floor(span / 2);
    const roll = Math.atan2(right - left, span), across = -Math.sin(roll) * size.y / 2;
    const inset = .13 * scale;
    if (!gradeChain) {
      position.x = x + across * cosine;
      position.z = z - across * sine;
    }
    position.y = (left + right) / 2 + Math.cos(roll) * size.y / 2 - inset;
    prop.transform.rotationZ = roll;
    size.x = Math.hypot(span, right - left);
    const collider = colliders.get(prop.id);
    if (collider) collider.size.x = size.x;
  }
}
