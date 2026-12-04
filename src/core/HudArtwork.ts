import { biomeAt, type Biome, type IslandData, type PropDescriptor } from '../world';
import { boardwalkPierDecks } from '../world/boardwalk';
import { copperClaw } from '../world/copper-claw';
import { gridIndex } from '../world/terrain';
import { projectHudMap } from './GameHudState';
import { HUD_SPRITES, hudSpriteImage, hudSpriteUrl, type HudSpriteName } from './HudSprites';

const n = (value: number): string => value.toFixed(1);

/** The growth tiers are distinct pre-sliced illustrations, not a repeated SVG. */
export function goatArtwork(tier: 'Kid' | 'Billy' | 'Big' | 'GIGGA'): string {
  const sprites = {
    Kid: HUD_SPRITES.goatKid, Billy: HUD_SPRITES.goatBilly,
    Big: HUD_SPRITES.goatBig, GIGGA: HUD_SPRITES.goatGigga,
  };
  return hudSpriteImage(sprites[tier], 'gg-goat-art');
}

/** Keep the gameplay piece identifiers unchanged; only their artwork changes. */
export function buildArtwork(type: string): string {
  const sprite = type === 'floor' ? HUD_SPRITES.hayFloor :
    type === 'wall' ? HUD_SPRITES.fenceWall :
    type === 'ramp' ? HUD_SPRITES.hayRamp :
    type === 'launch-pad' ? HUD_SPRITES.launchPad : HUD_SPRITES.suppliesCrate;
  return hudSpriteImage(sprite, 'gg-piece-art');
}

const biomeColors: Record<Biome, string> = {
  ocean: '#59bcdc', beach: '#eedb93', meadow: '#a5d974', farmland: '#a6d26b',
  town: '#a5d078', industrial: '#bdcda0', 'pine-forest': '#619e68',
  highlands: '#8fbd82', cliff: '#a8a997', freshwater: '#61bed4',
};
const MAP_TILES = 16;
const MAP_TILE = 280 / MAP_TILES;
/** Street zoom in pixels per metre; flying zooms out (see GameHud). */
export const MAP_SCALE = 1.05;
const MAX_SHORE_TILES = 96;

interface MapHeight {
  x: number;
  y: number;
  height: number;
}

function shorePaths(island: IslandData, origin: { x: number; z: number }, scale: number): string {
  const { resolution, size, heights } = island;
  const halfSize = size / 2;
  const cell = size / (resolution - 1);
  const mapRadius = 140 / scale;
  // Use the same grid as the world mesh at normal resolutions. Bound the
  // work for high-resolution worlds or island sizes under the minimap span.
  const stride = Math.max(1, Math.ceil(2 * mapRadius / cell / MAX_SHORE_TILES));
  const axis = (center: number) => {
    const first = Math.floor((center - mapRadius + halfSize) / (cell * stride));
    const last = Math.ceil((center + mapRadius + halfSize) / (cell * stride));
    return Array.from({ length: last - first + 1 }, (_, i) => {
      const index = (first + i) * stride;
      const pixel = 140 + (index * cell - halfSize - center) * scale;
      return { index, pixel };
    });
  };
  const columns = axis(origin.x);
  const samples = axis(origin.z).map(row => columns.map((column): MapHeight => {
    const ix = column.index, iz = row.index;
    const height = ix < 0 || iz < 0 || ix >= resolution || iz >= resolution
      ? -2 : heights[gridIndex(resolution, ix, iz)]! - island.seaLevel;
    return { x: column.pixel, y: row.pixel, height };
  }));
  return '<path data-map-beach d="' + sublevelPath(samples, 2.5 * island.size / 600) +
    '" fill="' + biomeColors.beach + '"/>' +
    '<path data-map-ocean d="' + sublevelPath(samples, 0) + '" fill="' + biomeColors.ocean + '"/>';
}

function sublevelPath(samples: MapHeight[][], level: number): string {
  const path: string[] = [];
  const add = (points: readonly Pick<MapHeight, 'x' | 'y'>[]): void => {
    if (points.length > 2) path.push('M' + points.map(p => n(p.x) + ',' + n(p.y)).join('L') + 'Z');
  };
  function clipTriangle(triangle: readonly MapHeight[]): void {
    const under: Pick<MapHeight, 'x' | 'y'>[] = [];
    for (const [index, a] of triangle.entries()) {
      const b = triangle[(index + 1) % triangle.length]!;
      if (a.height <= level) under.push(a);
      if ((a.height <= level) !== (b.height <= level)) {
        const t = (a.height - level) / (a.height - b.height);
        under.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    add(under);
  }
  const cols = samples[0]!.length - 1;
  for (let row = 0; row < samples.length - 1; row++) {
    const top = samples[row]!, bottom = samples[row + 1]!;
    let run = -1;
    for (let col = 0; col < cols; col++) {
      const a = top[col]!, b = top[col + 1]!, c = bottom[col]!, d = bottom[col + 1]!;
      if (Math.max(a.height, b.height, c.height, d.height) <= level) {
        if (run < 0) run = col;
        continue;
      }
      // Paint the filled part of each scanline as a single polygon.
      if (run >= 0) {
        add([top[run]!, a, c, bottom[run]!]);
        run = -1;
      }
      if (Math.min(a.height, b.height, c.height, d.height) <= level) {
        clipTriangle([a, b, c]);
        clipTriangle([b, d, c]);
      }
    }
    if (run >= 0) add([top[run]!, top[cols]!, bottom[cols]!, bottom[run]!]);
  }
  return path.join('');
}

/** Sprite markers sit on top of the live biome and road SVG. */
function mapImage(name: HudSpriteName, x: number, y: number, w: number, h: number): string {
  return '<image data-sprite="' + name + '" href="' + hudSpriteUrl(name) +
    '" x="' + n(x - w / 2) + '" y="' + n(y - h / 2) +
    '" width="' + w + '" height="' + h + '" preserveAspectRatio="xMidYMid meet"/>';
}
const tree = (x: number, y: number, pine: boolean): string =>
  mapImage(pine ? HUD_SPRITES.markerTreePine :
    (Math.floor(x + y) % 5 === 0 ? HUD_SPRITES.markerTreeApple : HUD_SPRITES.markerTreeRound),
  x, y, 16, 17);

const building = (prop: PropDescriptor, x: number, y: number): string => {
  const name = prop.kind === 'barn' ? HUD_SPRITES.markerBarn :
    prop.kind === 'cottage' ? HUD_SPRITES.markerHousePink : HUD_SPRITES.markerHouseBlue;
  return mapImage(name, x, y, 20, 19);
};

// A gold five-point star marks the free-roam playgrounds, which sit off the district paths.
const PLAYGROUND_STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 4.2 : 9.5, a = -Math.PI / 2 + i * Math.PI / 5;
  return (i ? 'L' : 'M') + (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2);
}).join('') + 'Z';

/** Rebuild only when the map's area changes. Every feature is from island data. */
export function renderHudMinimap(island: IslandData, origin: { x: number; z: number }, scale = MAP_SCALE,
  playgrounds: readonly { x: number; z: number }[] = []): string {
  const zoom = scale / MAP_SCALE;
  const terrain: string[] = [];
  for (let row = 0; row < MAP_TILES; row++) for (let col = 0; col < MAP_TILES; col++) {
    const mapX = (col + .5) * MAP_TILE, mapY = (row + .5) * MAP_TILE;
    const worldX = origin.x + (mapX - 140) / scale;
    const worldZ = origin.z + (mapY - 140) / scale;
    const biome = biomeAt(island, worldX, worldZ);
    // Reserve the shoreline colors for the finer elevation contours.
    const color = biome === 'ocean' || biome === 'beach' ? biomeColors.meadow : biomeColors[biome];
    terrain.push('<rect x="' + n(col * MAP_TILE) + '" y="' + n(row * MAP_TILE) +
      '" width="' + n(MAP_TILE + .2) + '" height="' + n(MAP_TILE + .2) + '" fill="' + color + '"/>');
  }
  const roads: string[] = [];
  for (const road of [...island.roads, ...(island.streets ?? [])]) {
    const points = road.points.map(p => {
      const m = projectHudMap(p, origin, scale);
      return n(m.x) + ',' + n(m.y);
    }).join(' ');
    const paved = !('type' in road) || road.type === 'road';
    const width = ('sidewalk' in road ? road.width * scale : paved ? 12 : 5) * Math.max(.4, Math.sqrt(zoom));
    roads.push('<polyline points="' + points +
      '" stroke="#dfd1a3" stroke-width="' + (width + 3) +
      '" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<polyline points="' + points + '" stroke="' + (paved ? '#c3b79c' : '#f3e6b5') +
      '" stroke-width="' + width + '" fill="none" stroke-linecap="round" stroke-linejoin="round"/>');
  }
  const decking = boardwalkPierDecks(island).map(deck => {
    const { position, rotationY } = deck.transform;
    const c = Math.cos(rotationY), s = Math.sin(rotationY);
    const w = deck.size.x / 2, d = deck.size.z / 2;
    const corners = [[-w, -d], [w, -d], [w, d], [-w, d]] as const;
    const points = corners.map(([x, z]) => {
      const m = projectHudMap({ x: position.x + c * x + s * z,
        z: position.z + c * z - s * x }, origin, scale);
      return n(m.x) + ',' + n(m.y);
    }).join(' ');
    return '<polygon data-pier-deck points="' + points +
      '" fill="#d6a072" stroke="#775537" stroke-width="2" stroke-linejoin="round"/>';
  }).join('');
  // Crane Yard freight: containers draw as blocks in their own paint and crane
  // bases as gold dots, so the yard is not a pale empty square on the map.
  const freight = island.props.flatMap(prop => {
    if (prop.kind !== 'container' && prop.kind !== 'crane') return [];
    const { position, rotationY } = prop.transform;
    const centre = projectHudMap(position, origin, scale);
    if (centre.x < -20 || centre.x > 300 || centre.y < -20 || centre.y > 300) return [];
    if (prop.kind === 'crane') {
      return ['<circle data-map-freight cx="' + n(centre.x) + '" cy="' + n(centre.y) +
        '" r="4.5" fill="#f0b63c" stroke="#5a3b28" stroke-width="2"/>'];
    }
    const c = Math.cos(rotationY), s = Math.sin(rotationY);
    const w = prop.size.x / 2, d = prop.size.z / 2;
    const points = ([[-w, -d], [w, -d], [w, d], [-w, d]] as const).map(([x, z]) => {
      const m = projectHudMap({ x: position.x + c * x + s * z, z: position.z + c * z - s * x }, origin, scale);
      return n(m.x) + ',' + n(m.y);
    }).join(' ');
    const paint = '#' + (prop.color ?? 0x4589ba).toString(16).padStart(6, '0');
    return ['<polygon data-map-freight points="' + points + '" fill="' + paint +
      '" stroke="#3d3a36" stroke-width="1.6" stroke-linejoin="round"/>'];
  }).join('');
  const supper = copperClaw(island);
  const pier = projectHudMap(supper.origin, origin, scale), unit = supper.scale * scale;
  const start = supper.walk[0]!.z;
  const restaurant = '<g data-map-copper-claw transform="translate(' + n(pier.x) + ' ' + n(pier.y) +
    ') scale(' + unit + ')"><title>The Copper Claw</title><path d="M-2 ' + n(start) + 'H2V0H12.5V18.4H-8.5V0H-2Z" ' +
    'fill="#d6a072" stroke="#775537" stroke-width="1.2"/><rect x="-6.4" y="3" width="12.8" height="10.5" fill="#ab533e"/></g>';
  // Reserve space for destinations first, then buildings, then trees. The
  // same island and map origin always select the same landmarks.
  const occupied: { x: number; y: number }[] = [];
  const reserve = (point: { x: number; y: number }) => {
    if (occupied.some(p => Math.abs(p.x - point.x) < 21 && Math.abs(p.y - point.y) < 21)) return false;
    occupied.push(point);
    return true;
  };
  const boards = island.pois.flatMap(poi => {
    const point = projectHudMap(poi.center, origin, scale);
    if (point.x < 0 || point.x > 280 || point.y < 0 || point.y > 280) return [];
    occupied.push(point);
    return [mapImage(HUD_SPRITES.mapPin, point.x, point.y - 2, 16, 20)];
  });
  const toys = playgrounds.flatMap(site => {
    const point = projectHudMap(site, origin, scale);
    if (point.x < 0 || point.x > 280 || point.y < 0 || point.y > 280) return [];
    occupied.push(point);
    return ['<path data-map-playground transform="translate(' + n(point.x) + ' ' + n(point.y) + ')" d="' +
      PLAYGROUND_STAR + '" fill="#ffd34d" stroke="#5a2f4f" stroke-width="2.4" stroke-linejoin="round"/>'];
  });
  const trees: string[] = [], structures: string[] = [];
  const treeCandidates: { x: number; y: number; pine: boolean }[] = [];
  let count = 0;
  for (const prop of island.props) {
    const point = projectHudMap({ x: prop.transform.position.x, z: prop.transform.position.z }, origin, scale);
    if (point.x < -18 || point.x > 298 || point.y < -18 || point.y > 298) continue;
    if (prop.kind === 'tree-oak' || prop.kind === 'tree-pine') {
      // The actual forest contains many trees: limit SVG work without random motion.
      if (++count % 3 === 0) treeCandidates.push({ ...point, pine: prop.kind === 'tree-pine' });
    } else if (['barn', 'house', 'shop', 'silo', 'windmill', 'cottage'].includes(prop.kind) &&
      structures.length < 52 && reserve(point)) {
      structures.push(building(prop, point.x, point.y));
    }
  }
  for (const point of treeCandidates) {
    if (trees.length === 95) break;
    if (reserve(point)) trees.push(tree(point.x, point.y, point.pine));
  }
  return '<defs>' +
    '<radialGradient id="gg-hud-map-clearance"><stop offset=".35" stop-color="#373737"/>' +
    '<stop offset="1" stop-color="white"/></radialGradient>' +
    '<mask id="gg-hud-map-scenery" maskUnits="userSpaceOnUse" x="0" y="0" width="280" height="280">' +
    '<rect width="280" height="280" fill="white"/>' +
    '<circle data-map-player-clearance r="43" fill="url(#gg-hud-map-clearance)"/></mask></defs>' +
    '<g shape-rendering="crispEdges">' + terrain.join('') + '</g>' + shorePaths(island, origin, scale) +
    roads.join('') + decking + freight + restaurant + '<g data-map-scenery mask="url(#gg-hud-map-scenery)">' +
    trees.join('') + structures.join('') + boards.join('') + toys.join('') + '</g>' +
    '<g data-map-objectives><path data-map-climb-target visibility="hidden" ' +
    'd="M-8 10v-21h18l-4 5 4 5H-8" stroke="#463227" stroke-width="2.5" ' +
    'stroke-linejoin="round" fill="#ffdf74"/>' +
    '<g data-map-waypoint visibility="hidden"><path d="M0 -13 10 0 0 13 -10 0Z" ' +
    'fill="#ffe087" stroke="#214849" stroke-width="3"/><circle r="3.5" fill="#23746c"/></g></g>' +
    '<g data-player><path d="M0 -17 L12 14 L0 8 L-12 14Z" fill="#fff7df" stroke="#88411d" stroke-width="6" stroke-linejoin="round"/>' +
    '<path d="M0 -17 L12 14 L0 8 L-12 14Z" fill="#ff8e28" stroke="#ffe883" stroke-width="2"/></g>';
}
