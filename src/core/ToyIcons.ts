import { publicAssetUrl } from '../world/public-assets';
import { TOYS } from './Toybox';
import toyIcons from './assets/toybox.webp?url';
// Keep the picture as a file: an inlined SVG data URI carries quotes that break a style attribute.
import foamIcon from './assets/toy-foam.svg?url&no-inline';

/** The first six toys share one painted 3×2 sheet; later toys bring their own picture. */
export function toyIconBackground(index: number): string {
  if (index < 6) return `url('${toyIcons}') ${(index % 3) * 50}% ${Math.floor(index / 3) * 100}%/300% 200%`;
  const id = TOYS[index]!.id, picture = id === 'foam' ? foamIcon : publicAssetUrl(`assets/ui/missions/${id}.webp`);
  return `url('${picture}') center/contain no-repeat`;
}
