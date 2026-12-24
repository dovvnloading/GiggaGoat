import * as T from 'three';
import type { Clay, V3 } from '../Clay';
import { PI, TAU, abs, cos, hypot, ink, mix, rough, sin, smoothstep, type Kit } from '../things/kit';

const oval = (x: number, y: number, w: number, h: number, from = 0, to = TAU, n = 28): V3[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [x + sin(a) * w, y + cos(a) * h, 0] as V3; });
const DIGITS: Record<string, V3[][]> = {
  0: [oval(0, 0, .034, .058)], 1: [[[-.022, .034, 0], [-.004, .05, 0], [.004, .058, 0], [.004, 0, 0], [.004, -.058, 0]]],
  7: [[[-.034, .056, 0], [0, .057, 0], [.034, .055, 0], [.012, .005, 0], [-.008, -.058, 0]]], 8: [oval(0, .029, .027, .028), oval(0, -.028, .034, .031)], 9: [oval(0, .025, .031, .033), [[.031, .025, 0], [.03, -.012, 0], [.012, -.046, 0], [-.018, -.058, 0]]],
};
/** A judge's paddle: a cream card with a copper rim and a fat hand-painted number, read from either side. The handle is at the origin. */
export function scoreCard(kit: Kit, score: number): T.Group {
  const root = new T.Group(), cream = ink(0xfff6e2), copper = ink(0xb5632e), wood = ink(0xb0763f), purple = ink(0x4a2590);
  kit.mesh('score card', (c: Clay) => {
    c.loft([[0, -.09, 0], [0, 0, 0], [0, .13, 0]], [.013, .012, .01], [.013, .012, .01], (_, __, p) => mix(wood, ink(0x7b4a24), .5 * rough(p, 20)), 'wood', { rings: 16, sides: 16, caps: [.3, 0] });
    c.place([0, .235, 0], [PI / 2, 0, 0]).turned([[0, -.008], [.115, -.008], [.115, -.008], [.13, -.012], [.137, 0], [.13, .012], [.115, .008], [.115, .008], [0, .008]], (_, a, p) => { const r = hypot(p.x, p.z); return r > .116 ? mix(copper, ink(0x7c3f1a), .4 * rough(p, 30)) : mix(cream, copper, .7 * smoothstep(.004 - abs(r - .102), 0, .002) * (cos(a * 24) > -.4 ? 1 : 0)); }, 'gloss', 72).place();
  }, root);
  const text = String(score), wide = text.length > 1 ? .05 : 0;
  for (const back of [0, 1]) { const m = kit.mesh('score ' + score, (c: Clay) => { [...text].forEach((d, i) => { c.place([(i - (text.length - 1) / 2) * wide * 1.55, 0, 0]); for (const line of DIGITS[d]!) c.cord(line, .0115, purple, 'paint', { rings: 44, sides: 12 }); }); c.place(); }, root); m.position.set(0, .235, back ? -.009 : .009); m.rotation.y = back * PI; m.scale.z = .45; }
  return root;
}
