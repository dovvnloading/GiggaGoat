import { BoxGeometry, CanvasTexture, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  MeshToonMaterial, SphereGeometry, SRGBColorSpace } from 'three';
import type { IslandData, PropDescriptor, Vec3 } from './types';
import { boardwalkBerths, boardwalkPierDecks, boardwalkShoreEntry, SPLASH_DIVE_BOARD_ID } from './boardwalk';
import { accessPathVisual } from './visual-access-path';
import { TOON_RAMP } from './visual-props';

// The timber profile and paint from public/assets/library/custom/baaardwalk/pier-rail.glb.
const RAIL_WHITE = new Color().setRGB(.964686, .930111, .863157);
const CAP_SHADE = new Color().setRGB(.814847, .760525, .672443);
const MODEL_LENGTH = 8.06;
const MODEL_HEIGHT = 2.65;
const MODEL_DEPTH = .5;

interface RailPart {
  matrix: Matrix4;
  colour: Color;
}

function along(rail: PropDescriptor, side: boolean): number {
  return side ? rail.transform.position.z : rail.transform.position.x;
}

function across(rail: PropDescriptor, side: boolean): number {
  return side ? rail.transform.position.x : rail.transform.position.z;
}

function joined(rails: PropDescriptor[], side: boolean): boolean {
  if (rails.length < 2) return false;
  rails.sort((a, b) => along(a, side) - along(b, side));
  const first = rails[0]!;
  return rails.every((rail, i) => {
    if (Math.abs(across(rail, side) - across(first, side)) > .01 ||
        Math.abs(rail.transform.position.y - first.transform.position.y) > .01 ||
        rail.size.y !== first.size.y || rail.size.z !== first.size.z) return false;
    const next = rails[i + 1];
    if (!next) return true;
    const end = along(rail, side) + rail.size.x / 2;
    const nextStart = along(next, side) - next.size.x / 2;
    return nextStart - end <= .01;
  });
}

/** The frame a straight guard is drawn in, and where its posts stand along it. */
function railLayout(rails: PropDescriptor[], side: boolean) {
  const first = rails[0]!, last = rails.at(-1)!;
  const horizontal = first.size.x * .98 / MODEL_LENGTH;
  const vertical = first.size.y * .98 / MODEL_HEIGHT;
  const depth = first.size.z * .98 / MODEL_DEPTH;
  const floor = first.transform.position.y - first.size.y * .49;
  const cross = across(first, side);
  const start = along(first, side) - 4 * horizontal;
  const end = along(last, side) + 4 * last.size.x * .98 / MODEL_LENGTH;
  const centre = (start + end) / 2;
  if (rails.length === 1) {
    // Preserve the stock bays along the approach and the narrow Splash Dive entrance.
    const posts = [-3.89, -2, 0, 2, 3.89].map(offset => centre + offset * horizontal);
    return { horizontal, vertical, depth, floor, cross, start, end, centre, posts };
  }
  const seams = rails.slice(1).map((rail, i) => {
    const previous = rails[i]!;
    return (along(previous, side) + previous.size.x / 2 +
      along(rail, side) - rail.size.x / 2) / 2;
  });
  const ends = [start + .11 * horizontal, ...seams, end - .11 * horizontal];
  const posts = ends.slice(0, -1).flatMap((from, i) =>
    Array.from({ length: 4 }, (_, bay) => from + (ends[i + 1]! - from) * bay / 4));
  posts.push(ends.at(-1)!);
  return { horizontal, vertical, depth, floor, cross, start, end, centre, posts };
}

function appendRail(parts: RailPart[], rails: PropDescriptor[], side: boolean): void {
  const { horizontal, vertical, depth, floor, cross, start, end, centre, posts } = railLayout(rails, side);

  const box = (position: number, bottom: number, width: number,
    height: number, thickness: number, colour = RAIL_WHITE) => {
    const matrix = new Matrix4().makeScale(side ? thickness * depth : width,
      height * vertical, side ? width : thickness * depth);
    matrix.setPosition(side ? cross : position, floor + (bottom + height / 2) * vertical,
      side ? position : cross);
    parts.push({ matrix, colour });
  };
  const post = (position: number) => {
    box(position, 0, .20 * horizontal, 1.25, .20);
    box(position, 1.25, .28 * horizontal, .10, .28, CAP_SHADE);
    box(position, 1.35, .16 * horizontal, .08, .16);
  };
  const picket = (position: number) => box(position, .12, .05 * horizontal, .52, .05);

  const length = end - start;
  box(centre, .06, length, .12, .12);
  box(centre, .575, length, .09, .09, CAP_SHADE);
  box(centre, 1.13, length, .12, .16);

  if (rails.length === 1) {
    for (const position of posts) post(position);
    for (let bay = 0; bay < 4; bay++) {
      for (let i = 0; i < 6; i++) picket(start + (2 * bay + .375 + .25 * i) * horizontal);
    }
    return;
  }

  for (const [i, position] of posts.entries()) {
    post(position);
    const next = posts[i + 1];
    if (next !== undefined) {
      for (let p = 1; p <= 6; p++) picket(position + (next - position) * p / 7);
    }
  }
}

function appendShoreEntry(parts: RailPart[], island: IslandData): void {
  const entry = boardwalkShoreEntry(island);
  if (!entry) return;
  const { scale, sections, guards, thickness, piles } = entry;
  const [start, end] = sections;
  const { outer, inner } = start;
  const width = inner.x - outer.x;
  const cap = end.outer;
  const timber = [0xa57548, 0xaf8052, 0x986942, 0xac7b4b].map(hex => new Color(hex));
  const fascia = new Color(0x855832);
  // Anchor the upper edge of each rectangular piece to the actual sloped plane.
  const span = (x: number, dx: number, top: number, endTop: number,
    from: number, to: number, depth: number, colour: Color) => {
    const theta = Math.atan2(endTop - top, to - from);
    const sin = Math.sin(theta), cos = Math.cos(theta);
    const matrix = new Matrix4().makeRotationX(-theta)
      .multiply(new Matrix4().makeScale(dx, depth, Math.hypot(to - from, endTop - top)));
    matrix.setPosition(x, (top + endTop) / 2 - cos * depth / 2, (from + to) / 2 + sin * depth / 2);
    parts.push({ matrix, colour });
  };
  span((outer.x + inner.x) / 2, width, outer.y, cap.y, outer.z, cap.z, thickness, fascia);
  const plankCount = 12;
  const plank = width / plankCount;
  for (let index = 0; index < plankCount; index++) {
    span(outer.x + (index + .5) * plank, plank - .016 * scale, outer.y + .003 * scale,
      cap.y + .003 * scale, outer.z, cap.z, .035 * scale, timber[index % timber.length]!);
  }
  for (const [first, last] of guards) {
    const a = first!.outer, b = last!.outer;
    const x = (a.x + first!.inner.x) / 2;
    for (const [offset, depth, colour] of [[0, .115, RAIL_WHITE], [.62, .095, CAP_SHADE], [1.08, .095, RAIL_WHITE]] as const) {
      span(x, .135 * scale, a.y - offset * scale, b.y - offset * scale, a.z, b.z, depth * scale, colour);
    }
    for (let index = 0; index <= 12; index++) {
      const t = index / 12;
      const post = index % 4 === 0;
      const width = (post ? .19 : .048) * scale;
      const height = (post ? 1.22 : .49) * scale;
      const top = a.y + (b.y - a.y) * t - (post ? 0 : .64 * scale);
      const matrix = new Matrix4().makeScale(width, height, width);
      matrix.setPosition(x, top - height / 2, a.z + (b.z - a.z) * t);
      parts.push({ matrix, colour: RAIL_WHITE });
    }
  }
  for (const { size, transform: { position } } of piles) {
    const matrix = new Matrix4().makeScale(size.x, size.y, size.z);
    matrix.setPosition(position.x, position.y, position.z);
    parts.push({ matrix, colour: fascia });
  }
}

const isBoardwalk = (prop: PropDescriptor) => prop.poiId === 'baa-ardwalk';
interface RailRun { rails: PropDescriptor[]; side: boolean }
/** The straight guards as drawn: joined runs first, then each remaining stock rail. */
function railRuns(island: IslandData): { middle: Vec3; drawn: RailRun[] } | null {
  const [deck] = island.props.filter(prop => isBoardwalk(prop) && prop.kind === 'pier')
    .sort((a, b) => b.size.x - a.size.x);
  if (!deck) return null;

  const rails = island.props.filter(prop => isBoardwalk(prop) && prop.kind === 'pier-rail' &&
    prop.body.type === 'static' && (Math.abs(Math.sin(prop.transform.rotationY)) < .001 ||
      Math.abs(Math.cos(prop.transform.rotationY)) < .001));
  const middle = deck.transform.position;
  const nearEdge = middle.z - deck.size.z / 2;
  const sideRails = rails.filter(prop => prop.transform.position.z > nearEdge &&
    Math.abs(Math.cos(prop.transform.rotationY)) < .001);
  const runs = [
    { rails: rails.filter(prop => prop.transform.position.z > middle.z &&
      Math.abs(Math.sin(prop.transform.rotationY)) < .001), side: false },
    { rails: sideRails.filter(prop => prop.transform.position.x < middle.x), side: true },
    { rails: sideRails.filter(prop => prop.transform.position.x > middle.x), side: true },
  ];

  const drawn: RailRun[] = [], used = new Set<string>();
  for (const run of runs) {
    // The corners have intentional openings. Only join the straight runs where
    // the guard footprints meet.
    if (!joined(run.rails, run.side)) continue;
    drawn.push(run);
    for (const rail of run.rails) used.add(rail.id);
  }
  for (const rail of rails) {
    if (used.has(rail.id)) continue;
    drawn.push({ rails: [rail], side: Math.abs(Math.cos(rail.transform.rotationY)) < .001 });
    used.add(rail.id);
  }
  return { middle, drawn };
}

/** Each drawn guard's post tops (the finial crowns) in world space, in order along it, with
 * the horizontal unit direction from the guard toward the middle of the deck. */
export function boardwalkRailPostTops(island: IslandData): { posts: Vec3[]; inward: { x: number; z: number } }[] {
  const layout = railRuns(island);
  if (!layout) return [];
  return layout.drawn.map(({ rails, side }) => {
    const { vertical, floor, cross, posts } = railLayout(rails, side);
    const y = floor + 1.43 * vertical;
    const toward = Math.sign((side ? layout.middle.x : layout.middle.z) - cross) || 1;
    return {
      posts: posts.map(position => side ? { x: cross, y, z: position } : { x: position, y, z: cross }),
      inward: side ? { x: toward, z: 0 } : { x: 0, z: toward },
    };
  });
}

/** The timber shore entry and Baa-ardwalk railings share one draw. */
export function buildBoardwalkRailVisuals(island: IslandData) {
  const layout = railRuns(island);
  if (!layout) return null;
  const parts: RailPart[] = [], deckTrim: RailPart[] = [];
  const replacedIds = new Set<string>();
  for (const run of layout.drawn) {
    appendRail(parts, run.rails, run.side);
    for (const rail of run.rails) replacedIds.add(rail.id);
  }
  appendShoreEntry(parts, island);
  const scale = island.size / 600;
  const main = boardwalkPierDecks(island).find(prop => prop.kind === 'pier');
  const trim = (x: number, y: number, z: number, w: number, d: number, color: number) => {
    const matrix = new Matrix4().makeScale(w, .025 * scale, d);
    matrix.setPosition(x, y, z);
    deckTrim.push({ matrix, colour: new Color(color) });
  };
  if (main) {
    const { x, y, z } = main.transform.position;
    const join = z + main.size.z / 2 - .5 * scale, surface = y + main.size.y / 2;
    for (let board = 0; board < 4; board++) {
      trim(x, surface + .027 * scale, join + (board - 1.5) * .45 * scale,
        main.size.x, .45 * scale, [0xb37b50, 0xba865b, 0xb0784e, 0xb88455][board]!);
    }
    const dive = island.props.find(prop => prop.id === SPLASH_DIVE_BOARD_ID);
    if (dive) for (const edge of [-1, 1]) {
      const p = dive.transform.position;
      trim(p.x - 1.8 * scale, surface + .033 * scale, p.z + edge * 1.15 * scale,
        6.8 * scale, .22 * scale, 0xd9e4d7);
      trim(p.x + 1.7 * scale, surface + .035 * scale, p.z + edge * .52 * scale,
        .24 * scale, .95 * scale, 0xe1ac52);
    }
  }

  if (!parts.length) return null;
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshToonMaterial({ gradientMap: TOON_RAMP }),
    parts.length);
  for (const [i, { matrix, colour }] of parts.entries()) {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, colour);
  }
  mesh.name = 'baaardwalk-painted-rails';
  mesh.computeBoundingSphere();
  const trimMesh = new InstancedMesh(mesh.geometry, mesh.material, deckTrim.length + 1);
  trimMesh.name = 'baa-ardwalk-pier-seam-and-arrival-trim';
  deckTrim.forEach(({ matrix, colour }, i) => {
    trimMesh.setMatrixAt(i, matrix);
    trimMesh.setColorAt(i, colour);
  });
  const posts = island.props.filter(prop => prop.id.startsWith('baa-ardwalk-entry-gate-'));
  if (posts.length === 2) {
    const [{ transform: { position: a } }, { transform: { position: b } }] = posts as [PropDescriptor, PropDescriptor];
    const matrix = new Matrix4().makeScale(Math.abs(b.x - a.x) + .5 * scale, .34 * scale, .42 * scale);
    matrix.setPosition((a.x + b.x) / 2, a.y + 2.45 * scale, (a.z + b.z) / 2);
    trimMesh.setMatrixAt(deckTrim.length, matrix);
    trimMesh.setColorAt(deckTrim.length, new Color(0xb45d4c));
    const sign = archSign(scale);
    if (sign) {
      sign.position.set((a.x + b.x) / 2, a.y + 2.45 * scale, (a.z + b.z) / 2);
      trimMesh.add(sign);
    }
  } else trimMesh.count--;
  trimMesh.computeBoundingSphere();
  const boarding = boardwalkBerths(island);
  const berths = boarding.length ? [accessPathVisual('baa-ardwalk-boarding-docks',
    boarding.map(berth => berth.sections), boarding.flatMap(berth => berth.guards), .32 * scale, scale, 0x9a6d4a, 0xcfd9cf,
    boarding.flatMap(berth => berth.piles.map(({ size, transform: { position } }) => ({
      geometry: new BoxGeometry(size.x, size.y, size.z).translate(position.x, position.y, position.z), color: 0x79533a,
    }))))] : [];
  const wheel = island.props.find(prop => isBoardwalk(prop) && prop.kind === 'ferris-wheel');
  let wheelLights: InstancedMesh | undefined;
  if (wheel) {
    const p = wheel.transform.position;
    const points = 48;
    const bulbs = new SphereGeometry(.12 * scale, 5, 4);
    wheelLights = new InstancedMesh(bulbs, new MeshBasicMaterial({ color: 0xfad79b }), points * 2);
    wheelLights.name = 'baaardwalk-ferris-rim-lights';
    const hubY = p.y + .736 * scale;
    for (const side of [-1, 1]) for (let i = 0; i < points; i++) {
      const a = i / points * 2 * Math.PI, radius = 12.25 * scale;
      const matrix = new Matrix4().makeTranslation(p.x + radius * Math.cos(a),
        hubY + radius * Math.sin(a), p.z + side * 1.15 * scale);
      wheelLights.setMatrixAt((side > 0 ? points : 0) + i, matrix);
      wheelLights.setColorAt((side > 0 ? points : 0) + i, new Color(i % 4 === 0 ? 0xff9b6a : 0xffe1a7));
    }
    wheelLights.computeBoundingSphere();
  }
  return { mesh, berths, trimMesh, wheelLights, replacedIds };
}

/** The arrival arch's painted name board, centred on the beam and readable from both approaches. */
function archSign(scale: number): Mesh | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#5b2a6e';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = '#e8b04a'; ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 996, 164);
  ctx.strokeStyle = '#3a1747'; ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, 968, 136);
  ctx.font = 'bold 112px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 12; ctx.strokeStyle = '#2b1235';
  ctx.strokeText('BAA-ARDWALK', 512, 102);
  ctx.fillStyle = '#fff1c9';
  ctx.fillText('BAA-ARDWALK', 512, 102);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new MeshStandardMaterial({ map: texture, roughness: .78 });
  material.addEventListener('dispose', () => texture.dispose());
  // Deeper than the .42 m beam it is centred on, so both painted faces stand proud of
  // the beam instead of the beam running across the middle of the lettering.
  const board = new Mesh(new BoxGeometry(6.2 * scale, 1.16 * scale, .52 * scale), material);
  board.name = 'baa-ardwalk-arch-sign';
  board.castShadow = false;
  return board;
}
