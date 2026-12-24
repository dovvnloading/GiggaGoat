import type { Vec3 } from '../world/types';
import type { Game } from '../core/Game';

/** Everything the jobs add to the little map. Each kind of mark has its own outline, so nobody has to tell gold from green. */
type Kind = 'offer' | 'ready' | 'talk' | 'home' | 'item' | 'gate' | 'after' | 'target' | 'ring' | 'rim';
export interface Mark { kind: Kind; x: number; y: number; turn?: number }
interface Point { x: number; y: number }

const CENTRE = 140, RIM = 106, MAX = 48;
const INK = 'stroke="#2b1950" stroke-linejoin="round" stroke-linecap="round"';
const star = (r: number, inner: number): string => Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, k = i % 2 ? inner : r; return `${i ? 'L' : 'M'}${(Math.sin(a) * k).toFixed(1)} ${(-Math.cos(a) * k).toFixed(1)}`; }).join('') + 'Z';
const ART: Record<Kind, string> = {
  // A gold tag with an exclamation mark: somebody has a job.
  offer: `<path d="M0 12-6 4.6h-1.2a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4H7.2a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4H6Z" fill="#ffc93a" ${INK} stroke-width="1.8"/><path d="M0-9v6.4" stroke="#4b2482" stroke-width="3.4" stroke-linecap="round"/><circle cy="1.4" r="1.9" fill="#4b2482"/>`,
  // A star: somebody is waiting to pay.
  ready: `<path d="${star(13, 6)}" fill="#ffe27a" ${INK} stroke-width="2"/><path d="${star(6.4, 3)}" fill="#fff8dc"/>`,
  // A speech bubble: the person whose job you are on.
  talk: `<path d="M-8-9H8a3.4 3.4 0 0 1 3.4 3.4v6A3.4 3.4 0 0 1 8 3.8H1.6L-4 9.4V3.8h-4A3.4 3.4 0 0 1-11.4.4v-6A3.4 3.4 0 0 1-8-9Z" fill="#c9a8ff" ${INK} stroke-width="1.8"/><path d="M-5.4-2.6h.1M0-2.6h.1M5.4-2.6h.1" stroke="#4b2482" stroke-width="3" stroke-linecap="round"/>`,
  // The house, horns and all.
  home: `<path d="M-6-6.5C-13-8-12-14-7-13M6-6.5C13-8 12-14 7-13" fill="none" stroke="#2b1950" stroke-width="4.6" stroke-linecap="round"/><path d="M-6-6.5C-13-8-12-14-7-13M6-6.5C13-8 12-14 7-13" fill="none" stroke="#f1c27d" stroke-width="2.2" stroke-linecap="round"/><path d="M0-10-11 0h3v9H8V0h3Z" fill="#fff0cf" ${INK} stroke-width="1.8"/><path d="M-2.4 9V3.4h4.8V9Z" fill="#c23a58"/><path d="M0-10-11 0h22Z" fill="#7a45c9" ${INK} stroke-width="1.6"/>`,
  item: `<circle r="3.6" fill="#7ff0e4" stroke="#2b1950" stroke-width="1.6"/>`,
  // Two chevrons, pointing the way through.
  gate: `<circle r="10" fill="#33205f" stroke="#ff9d3c" stroke-width="2.4"/><path d="M-4.6 1.6 0-4l4.6 5.6M-4.6 6 0 .4 4.6 6" fill="none" stroke="#ffd9a0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  after: `<circle r="6.4" fill="#33205f" stroke="#ff9d3c" stroke-width="2"/>`,
  target: `<circle class="ms-pulse" r="13" fill="none" stroke="#fff3c4" stroke-width="2.6"/><path d="M0-9.5 7.4 0 0 9.5-7.4 0Z" fill="#ff5d8f" ${INK} stroke-width="1.8"/><circle r="2.4" fill="#fff"/>`,
  ring: `<circle class="ms-pulse" r="15" fill="none" stroke="#fff3c4" stroke-width="2.8"/>`,
  // The same pink diamond with a point on it: keep going that way.
  rim: `<circle class="ms-pulse" r="13" fill="none" stroke="#fff3c4" stroke-width="2.6"/><path d="M0-21 9-2 5 7H-5L-9-2Z" fill="#ff5d8f" ${INK} stroke-width="1.8"/><circle cy="-1" r="2.4" fill="#fff"/>`,
};

/** Which marks to show, back to front. `spot` turns a place on the island into a place on the map. */
export function marksFor(game: Game, feet: Vec3, spot: (at: Vec3) => Point): Mark[] {
  const { missions, home, directions } = game, marks: Mark[] = [], state = missions.active && !missions.ready ? missions.step : undefined;
  const put = (kind: Kind, at: Vec3): void => { const p = spot(at); if (Math.hypot(p.x - CENTRE, p.y - CENTRE) <= RIM) marks.push({ kind, x: p.x, y: p.y }); };
  if (home) put('home', home.position);
  for (const pin of missions.pins) put(pin.kind, pin.position);
  if (state) {
    const reach = 45 * missions.scale, asked = directions?.helping ?? false;
    if (state.gates.length) state.gates.slice(state.done, state.done + 2).reverse().forEach((gate, i, two) => put(i === two.length - 1 ? 'gate' : 'after', gate.position));
    else for (const thing of state.things) if (thing.state === 'idle' && (asked || Math.hypot(thing.position.x - feet.x, thing.position.z - feet.z) < reach)) put('item', thing.position);
  }
  const target = missions.target(feet);
  if (target) {
    const p = spot(target), dx = p.x - CENTRE, dy = p.y - CENTRE, far = Math.hypot(dx, dy);
    if (far > RIM) marks.push({ kind: 'rim', x: CENTRE + dx / far * RIM, y: CENTRE + dy / far * RIM, turn: Math.atan2(dx, -dy) * 180 / Math.PI });
    // A gate or a person already has a mark of its own: ring it instead of covering it.
    else marks.push({ kind: marks.some(m => m.kind !== 'item' && Math.hypot(m.x - p.x, m.y - p.y) < 9) ? 'ring' : 'target', x: p.x, y: p.y });
  }
  return marks.slice(-MAX);
}

export class MapMarks {
  private readonly layer: SVGGElement;
  private readonly pool: SVGGElement[] = [];
  constructor(parent: SVGElement) {
    this.layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.layer.setAttribute('data-map-missions', '');
    parent.append(this.layer);
  }
  draw(marks: readonly Mark[]): void {
    marks.forEach(({ kind, x, y, turn = 0 }, i) => {
      let g = this.pool[i];
      if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); this.layer.append(g); this.pool.push(g); }
      if (g.dataset.kind !== kind) { g.dataset.kind = kind; g.innerHTML = ART[kind]; }
      const at = `translate(${x.toFixed(1)} ${y.toFixed(1)})${turn ? ` rotate(${turn.toFixed(0)})` : ''} scale(1.22)`;
      if (g.getAttribute('transform') !== at) g.setAttribute('transform', at);
      if (g.hasAttribute('visibility')) g.removeAttribute('visibility');
    });
    for (let i = marks.length; i < this.pool.length; i++) this.pool[i]!.setAttribute('visibility', 'hidden');
  }
}
