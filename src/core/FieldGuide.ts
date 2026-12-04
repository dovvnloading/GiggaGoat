import { BIOMES, type Biome, type IslandData, type PoiId, type Vec2 } from '../world';
import { boardwalkFarEnd } from '../world/boardwalk';
import type { Game } from './Game';
import { DISTRICT_REWARD, RELIC_REWARD } from './IslandExploration';

const art = import.meta.glob<string>('./assets/guide/*.webp', { eager: true, query: '?url', import: 'default' });
export const guideArt = (id: PoiId | 'cover' | 'rising-tide'): string => art['./assets/guide/' + id + '.webp']!;

const mapNames: Record<PoiId, string> = {
  'hoofington': 'Hoofington', 'baa-ardwalk': 'Baa-ardwalk', 'crane-yard': 'Crane Yard',
  'downtown-bleatsville': 'Downtown', 'mt-gigga': 'Mt. Gigga', 'whispering-pines': 'The Pines',
  'the-dam': 'The Dam', 'old-lighthouse': 'Lighthouse',
};
const mapSize = 560;
const paperMaps = new WeakMap<IslandData, HTMLCanvasElement>();
interface ChartBounds { west: number; north: number; span: number }
function chartBounds(island: IslandData): ChartBounds {
  const north = -island.size * .55;
  const end = boardwalkFarEnd(island)?.edgeZ ?? 0;
  const south = Math.max(-north, end + island.size * .04);
  const span = south - north;
  return { west: -span / 2, north, span };
}
const positionStyle = (point: Vec2, bounds: ChartBounds): string =>
  'left:' + ((point.x - bounds.west) * 100 / bounds.span).toFixed(2) + '%;top:' +
  ((point.z - bounds.north) * 100 / bounds.span).toFixed(2) + '%';

const palette: Record<Biome, readonly [number, number, number]> = {
  ocean: [50, 118, 126], beach: [226, 206, 151], meadow: [150, 174, 130],
  farmland: [176, 184, 128], town: [191, 183, 147], industrial: [178, 177, 157],
  'pine-forest': [101, 153, 129], highlands: [158, 165, 132], cliff: [171, 163, 137],
  freshwater: [95, 161, 163],
};

/** The map is drawn once per island from its actual heightfield, waterways and roads. */
function terrainChart(island: IslandData, bounds: ChartBounds): HTMLCanvasElement {
  const cached = paperMaps.get(island);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = mapSize;
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.createImageData(mapSize, mapSize);
  const { heights, biomeMap, resolution: side, seaLevel } = island;
  for (let y = 0; y < mapSize; y++) {
    const gz = ((bounds.north + y / mapSize * bounds.span) / island.size + .5) * (side - 1);
    const v = Math.min(side - 1.001, Math.max(0, gz));
    const row = Math.floor(v) * side, fy = v % 1;
    for (let x = 0; x < mapSize; x++) {
      const gx = ((bounds.west + x / mapSize * bounds.span) / island.size + .5) * (side - 1);
      const u = Math.min(side - 1.001, Math.max(0, gx));
      const i = row + Math.floor(u), fx = u % 1;
      const nw = heights[i]!, ne = heights[i + 1]!, sw = heights[i + side]!, se = heights[i + side + 1]!;
      const offshore = Math.hypot(gx - u, gz - v) * island.size / (side - 1);
      const height = (nw + fx * (ne - nw)) * (1 - fy) + (sw + fx * (se - sw)) * fy - seaLevel - offshore;
      const biome = BIOMES[biomeMap[i]!]!;
      const base = height < 0 ? palette.ocean : height < 1.1 ? palette.beach : palette[biome];
      const relief = Math.max(-28, Math.min(30, (ne - nw + sw - nw) * 3.4));
      const contour = height > 2 && height % 7 < .7 ? -14 : 0;
      const shade = height < 0 ? Math.max(-24, 18 + height * 2.1) - (height > -12 && -height % 4 < .32 ? 8 : 0)
        : relief + contour + Math.min(16, height * .2);
      const at = (y * mapSize + x) * 4;
      pixels.data[at] = base[0] + shade;
      pixels.data[at + 1] = base[1] + shade;
      pixels.data[at + 2] = base[2] + shade;
      pixels.data[at + 3] = 255;
    }
  }
  // Soften the per-pixel relief so the coast reads as an inked chart edge, not stair-stepped pixels.
  const raw = document.createElement('canvas');
  raw.width = raw.height = mapSize;
  raw.getContext('2d')!.putImageData(pixels, 0, 0);
  ctx.fillStyle = 'rgb(' + palette.ocean.join(',') + ')';
  ctx.fillRect(0, 0, mapSize, mapSize);
  ctx.filter = 'blur(1.1px)';
  ctx.drawImage(raw, 0, 0);
  ctx.filter = 'none';
  const scale = mapSize / bounds.span;
  const mapX = (x: number) => (x - bounds.west) * scale;
  const mapY = (z: number) => (z - bounds.north) * scale;
  ctx.lineCap = ctx.lineJoin = 'round';
  function path(points: readonly Vec2[]): void {
    ctx.beginPath();
    points.forEach((p, index) => {
      if (index) ctx.lineTo(mapX(p.x), mapY(p.z));
      else ctx.moveTo(mapX(p.x), mapY(p.z));
    });
  }
  const groveCells = new Set<number>();
  for (const prop of island.props) {
    if (prop.kind !== 'tree-pine' && prop.kind !== 'tree-oak') continue;
    const px = mapX(prop.transform.position.x), py = mapY(prop.transform.position.z);
    const cell = Math.floor(px / 13) + 64 * Math.floor(py / 13);
    if (groveCells.has(cell)) continue;
    groveCells.add(cell);
    ctx.beginPath();
    if (prop.kind === 'tree-pine') {
      ctx.moveTo(px, py - 3.6); ctx.lineTo(px + 2.8, py + 2.2); ctx.lineTo(px - 2.8, py + 2.2); ctx.closePath();
    } else ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#457d65'; ctx.fill();
    ctx.strokeStyle = '#d6dbad'; ctx.lineWidth = .65; ctx.stroke();
  }
  for (const road of island.roads) {
    path(road.points);
    ctx.lineWidth = road.type === 'road' ? 3.5 : 2;
    ctx.strokeStyle = '#756e56'; ctx.stroke();
    ctx.lineWidth = road.type === 'road' ? 2 : 1;
    ctx.strokeStyle = '#fff1bc'; ctx.stroke();
  }
  for (const street of island.streets ?? []) {
    path(street.points);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#f2dab1'; ctx.stroke();
  }
  const roofs = new Set(['house', 'barn', 'silo', 'windmill', 'shop', 'tower', 'lighthouse', 'control-house', 'dam-wall']);
  const decks = new Set(['pier', 'bridge', 'log-bridge', 'dock']);
  // Decks keep their true outline; buildings read as soft painted roof dots
  // instead of a scatter of tiny rotated squares.
  for (const prop of island.props) {
    if (!decks.has(prop.kind)) continue;
    const { position, rotationY } = prop.transform;
    const w = Math.max(2, prop.size.x * scale), h = Math.max(2, prop.size.z * scale);
    ctx.save(); ctx.translate(mapX(position.x), mapY(position.z)); ctx.rotate(-rotationY);
    ctx.fillStyle = '#c9ab7a'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  for (const prop of island.props) {
    if (!roofs.has(prop.kind)) continue;
    const { position } = prop.transform;
    const radius = Math.max(1.6, Math.min(4.6, Math.sqrt(prop.size.x * prop.size.z) * scale * .5));
    ctx.beginPath(); ctx.arc(mapX(position.x), mapY(position.z), radius, 0, Math.PI * 2);
    ctx.fillStyle = '#b4684d'; ctx.fill();
    ctx.strokeStyle = '#f3dfb4'; ctx.lineWidth = .8; ctx.stroke();
  }
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(236,245,211,.15)';
  for (let t = mapSize / 8; t < mapSize; t += mapSize / 8) {
    ctx.beginPath(); ctx.moveTo(t, 0); ctx.lineTo(t, mapSize);
    ctx.moveTo(0, t); ctx.lineTo(mapSize, t); ctx.stroke();
  }
  paperMaps.set(island, canvas);
  return canvas;
}

export function drawGuideMap(canvas: HTMLCanvasElement, game: Game): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { island } = game;
  const bounds = chartBounds(island);
  ctx.drawImage(terrainChart(island, bounds), 0, 0);
  const target = game.exploration.destination?.position;
  if (!target) return;
  const player = game.goat.torso.translation();
  const scale = mapSize / bounds.span;
  ctx.save();
  ctx.setLineDash([4, 6]); ctx.lineWidth = 2; ctx.strokeStyle = '#fff2a3';
  ctx.beginPath(); ctx.moveTo((player.x - bounds.west) * scale, (player.z - bounds.north) * scale);
  ctx.lineTo((target.x - bounds.west) * scale, (target.z - bounds.north) * scale); ctx.stroke();
  ctx.restore();
}

export function fieldGuideBody(game: Game, selected: PoiId): string {
  const { island, exploration: guide } = game;
  const bounds = chartBounds(island);
  const district = island.pois.find(p => p.id === selected)!;
  const player = game.goat.torso.translation();
  const here = game.districtAt(player)?.id;
  const relics = guide.relicsIn(selected);
  const found = relics.filter(r => guide.collected.has(r.id)).length;
  const clue = guide.nextRelic(selected, player);
  const target = guide.waypoint;
  const trackingClue = clue && target?.kind === 'relic' && target.id === clue.id;
  const trackingDistrict = target?.kind === 'district' && target.id === selected;
  const pinned = guide.destination;
  return `<header class="gg-guide-head"><div><span class="gg-guide-kicker">BILLY ISLE</span>
    <h2 id="gg-guide-title">Field guide</h2></div>
    <div class="gg-guide-tally"><strong>${guide.collected.size}<small> / ${island.relics.length}</small></strong><span>GOAT RELICS</span></div>
    <button type="button" class="gg-guide-back" data-action="back" aria-label="Close field guide">×</button></header>
    <div class="gg-guide-body"><div class="gg-chart-column">
    <div class="gg-guide-map" role="group" aria-label="Billy Isle district map">
      <canvas width="${mapSize}" height="${mapSize}" aria-hidden="true" data-guide-map></canvas>
      <span class="gg-chart-north" aria-hidden="true">N</span>
      ${island.pois.map(poi => `<button type="button" class="gg-chart-pin" data-guide-pin="${poi.id}"
        aria-label="${poi.name}" aria-pressed="${poi.id === selected}" tabindex="-1"
        style="${positionStyle(poi.center, bounds)}"><i></i><span>${mapNames[poi.id]}</span></button>`).join('')}
      ${target && pinned ? `<i class="gg-chart-waypoint" aria-label="Tracked waypoint" style="${positionStyle(pinned.position, bounds)}"></i>` : ''}
      <i class="gg-chart-player" aria-label="Your position" style="${positionStyle(player, bounds)};--heading:${game.goat.locomotion.heading}rad"></i>
      <span class="gg-chart-scale" aria-hidden="true" style="width:${100 * 50 / bounds.span}%">50 m</span>
    </div>
    <div class="gg-chart-legend"><span><i></i>You</span>${pinned ? '<span><i></i>Waypoint</span>' : ''}
      <strong>${guide.visited.size} / ${island.pois.length} districts visited</strong></div></div>
    <section class="gg-district-card" aria-label="Selected district">
      <label class="gg-district-select">DISTRICT<select id="gg-guide-district">${island.pois.map(poi =>
        `<option value="${poi.id}" ${poi.id === selected ? 'selected' : ''}>${poi.name}</option>`).join('')}</select></label>
      <div class="gg-guide-postcard"><img alt="" src="${guideArt(selected)}">
        <span>${here === selected ? 'YOU ARE HERE' : guide.visited.has(selected) ? 'VISITED' : 'UNEXPLORED'}</span></div>
      <p class="gg-district-description">${district.description}.</p>
      <div class="gg-guide-collection"><strong>District relics</strong><b>${found} / ${relics.length}</b>
        <progress aria-label="District relics collected" value="${found}" max="${relics.length}"></progress></div>
      <div class="gg-guide-clue"><strong>${clue ? 'RELIC CLUE' : 'COLLECTION COMPLETE'}</strong>
        <p>${clue ? clue.hint + '.' : 'Every Goat Relic in this district is yours.'}</p>
        <small>${clue ? RELIC_REWARD + ' Cud Coins per find · ' + DISTRICT_REWARD + ' extra for the set' : ''}</small></div>
    </section></div>
    <footer class="gg-guide-bar"><span class="gg-guide-shortcuts">M / Esc close · Gamepad View / B close</span>
      <div class="gg-guide-actions">
        ${!game.exploring ? '<small>Finish or leave your gig to follow a waypoint.</small>' : ''}
        ${clue && (game.exploring || trackingClue) ? `<button type="button" class="gg-guide-primary" data-action="${trackingClue ? 'untrack' : 'track-clue'}">${trackingClue ? 'Clear relic waypoint' : 'Track this relic'}</button>` : ''}
        ${(game.exploring && here !== selected) || trackingDistrict ? `<button type="button" data-action="${trackingDistrict ? 'untrack' : 'track-district'}">${trackingDistrict ? 'Clear district waypoint' : 'Pin district'}</button>` : ''}
      </div></footer>`;
}
