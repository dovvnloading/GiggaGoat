import type { IslandData, PoiDescriptor, PoiId } from './types';
import { gridSample } from './terrain';

/** Noticeboards stand on the same public approaches used by the gig and scenery planners. */
const offsets: Record<PoiId, readonly [number, number]> = {
  hoofington: [6.4, 3],
  'downtown-bleatsville': [8.1, 2.2],
  'crane-yard': [7.6, 2],
  'mt-gigga': [-1, 17.5],
  'old-lighthouse': [7.2, 4.8],
  'whispering-pines': [5.3, 3.8],
  'baa-ardwalk': [-1.3, -6],
  'the-dam': [0, 0],
};
export function gigBoardPosition(island: IslandData, poi: PoiDescriptor) {
  const [dx, dz] = offsets[poi.id],
    scale = island.size / 600;
  if (!dx && !dz) return { ...poi.center };
  const x = poi.center.x + dx * scale,
    z = poi.center.z + dz * scale;
  return { x, y: gridSample(island, x, z), z };
}
