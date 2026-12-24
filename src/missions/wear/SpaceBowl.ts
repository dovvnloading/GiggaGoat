import * as T from 'three';
import { Clay, bell, noise, type V3 } from '../Clay';
import { glassMaterial, livingMaterial } from '../finish';
import { ink, mixed, part, type Wearer } from './kit';

const { smoothstep, lerp } = T.MathUtils;
const { sin, cos, PI, max, abs, acos } = Math;

interface BowlFit { /** Half sizes of the glass. */ r: V3; at: V3; pitch: number; /** The opening for the neck. */ neck: number; pad: number; water: number }
/** Goat: big enough for the horns, both ears and the beard. Roman: a proper fishbowl with room above his hair. */
const FITS: Record<Wearer, BowlFit> = {
  goat: { r: [.61, .62, .63], at: [0, -.2, .05], pitch: .07, neck: .39, pad: .062, water: -.66 },
  roman: { r: [.25, .25, .255], at: [0, -.045, .012], pitch: .03, neck: .155, pad: .034, water: -.6 },
};

/** Thick curved glass. It reflects a four-pane window in front and one behind; both stay where they are in the world, so they slide over the bowl as the head turns. */
function bowlGlass(): T.MeshStandardMaterial {
  const glass = glassMaterial(0xe4f6ff, .05), base = glass.onBeforeCompile; glass.name = 'bowl-glass'; glass.customProgramCacheKey = () => 'bowl-glass';
  glass.onBeforeCompile = (shader, renderer) => {
    base.call(glass, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('float shine = clamp(.06 + .72 * rim + .3 * window, 0., 1.),', `
      vec3 far = (vec4(reflect(-toEye, normal), 0.) * viewMatrix).xyz; vec2 at = vec2(mod(atan(far.x, far.z) + 1.05, 3.14159) - 1.5708, asin(clamp(far.y, -1., 1.)) - .62) / vec2(.46, .3);
      vec2 frame = 1. - smoothstep(vec2(.92), vec2(1.), abs(at)), bars = smoothstep(vec2(.05), vec2(.1), abs(at)); float panes = frame.x * frame.y * bars.x * bars.y * step(0., dot(normal, toEye) * (gl_FrontFacing ? 1. : -1.)) * (gl_FrontFacing ? 1. : .3);
      // Light bends round the thick edge: a dark line, a bright one, and a thread of colour between them.
      float lip = smoothstep(.2, .3, face) * (1. - smoothstep(.3, .46, face)); sky = mix(sky, sky * vec3(.35, .5, .62), lip); sky += vec3(.5, .12, -.1) * daylight * smoothstep(.13, .17, face) * (1. - smoothstep(.17, .21, face)); sky = mix(sky, vec3(1., 1.02, 1.05) * max(daylight, .3), panes);
      float shine = clamp(.05 + .85 * rim + .16 * lip + .06 * window + .62 * panes, 0., 1.),`);
  };
  return glass;
}
/** Neil's old bowl: thick glass, a padded collar with brass bolts, an air hose, an aerial, and a little water he left behind. */
export function makeSpaceBowl(wearer: Wearer): T.Group {
  const fit = FITS[wearer], [rx, ry, rz] = fit.r, k = (rx + rz) / 2, low = -Math.sqrt(1 - (fit.neck / k) ** 2);
  const quilt = ink(0xf3f0ea), seam = ink(0xb6aea6), orange = ink(0xff7d1f), brass = ink(0xe6ad42), old = ink(0x80561c), grey = ink(0x5d6572), chrome = ink(0xffffff), stone = ink(0xe9b07c), roof = ink(0xc4445c);
  const solid = livingMaterial(), suit = new T.Group(), seat = new T.Group();
  // Glass: an outer and an inner skin, joined by a rolled rim round the neck.
  const g = new Clay(), bottom = acos(low), clear = ink(0xffffff);
  g.surface(96, 60, (u, v, out) => { const a = u * PI * 2, b = v * bottom, s = sin(b); out.set(sin(a) * s * rx, cos(b) * ry, -cos(a) * s * rz); }, () => clear, 'gloss');
  const rim = (thick: number, y: number, tint: T.Color, clay: Clay, finish: 'gloss' | 'brass'): void => { clay.surface(96, 16, (u, v, out) => { const a = u * PI * 2, b = v * PI * 2, d = 1 + thick / fit.neck * cos(b); out.set(sin(a) * fit.neck * d * rx / k, low * ry + y + sin(b) * thick, -cos(a) * fit.neck * d * rz / k); }, () => tint, finish); };
  rim(k * .035, k * .01, clear, g, 'gloss');
  const glass = part('glass', g, bowlGlass(), [0, 0, 0], false); glass.renderOrder = 3; seat.add(glass);
  // Breath on the inside, thickest in front of the mouth.
  const f = new Clay(); f.surface(56, 34, (u, v, out) => { const a = (u - .5) * PI * 1.25, b = lerp(.95, bottom * .92, v); out.set(sin(a) * sin(b) * rx * .985, cos(b) * ry * .985, -cos(a) * sin(b) * rz * .985); }, () => clear, 'matte', true);
  const mist = new T.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
  mist.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vMist;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMist = position;');
    shader.fragmentShader = 'varying vec3 vMist;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `vec3 m = vMist / ${k.toFixed(3)}; float blotch = .5 + .5 * sin(m.x * 9. + sin(m.y * 11.)) * sin(m.y * 8. + sin(m.x * 7.));
      diffuseColor.a = opacity * .85 * (1. - smoothstep(.25, .95, length(m - vec3(0., -.3, -.92)) + .22 * blotch));\n#include <opaque_fragment>`);
  };
  mist.customProgramCacheKey = () => 'bowl-mist-' + wearer;
  const fog = part('fog', f, mist, [0, 0, 0], false); fog.visible = false; fog.renderOrder = 2; seat.add(fog);
  // Whatever way the bowl tips, water turning about its middle always stays level and inside the glass.
  const w = new Clay(), level = fit.water, top = acos(level), hole = fit.neck / k * .96;
  w.surface(72, 30, (u, v, out) => {
    const a = u * PI * 2; let s: number, y: number;
    if (v < .45) { const t = v / .45, ripple = .006 * sin(a * 5 + t * 6) + .004 * sin(a * 3 - t * 9); s = lerp(hole * .75, sin(top) * .982, t); y = level + ripple + .02 * bell(t - 1, .12); }
    else { const b = lerp(top, bottom * .985, (v - .45) / .55); s = sin(b) * .982; y = cos(b) * .982; }
    out.set(sin(a) * s * rx, y * ry, -cos(a) * s * rz);
  }, () => clear, 'gloss');
  const pool = part('water', w, glassMaterial(0x58c3ee, .42), [0, 0, 0], false); pool.renderOrder = 1; seat.add(pool);
  // Neil's castle, bubbles and gravel, all still where he left them.
  const c = new Clay(), home = -.8, spot = (a: number, h: number, inn = 1): V3 => { const s = Math.sqrt(max(0, 1 - h * h)) * inn; return [sin(a) * s * rx, h * ry, -cos(a) * s * rz]; };
  const base = spot(home, lerp(low, level, .32), .84), e = k * .1;
  const sand = (p: T.Vector3): T.Color => mixed(stone, ink(0x9d6843), .6 * noise(p.x * 14 / k, p.y * 14 / k, p.z * 14 / k));
  c.place(base, [0, -home, 0]);
  const tower = (x: number, z: number, r: number, h: number, cone: boolean): void => {
    c.place(new T.Vector3(x * e, 0, z * e).applyAxisAngle(new T.Vector3(0, 1, 0), -home).add(new T.Vector3(...base)).toArray(), [0, -home, 0], e);
    c.turned([[r * 1.15, -.9], [r * 1.02, .1], [r * .95, h], [r * 1.18, h + .12], [r * 1.18, h + .36], [r * 1.18, h + .36], [0, h + .36]], (_, __, p) => sand(p), 'stone', 26, 4);
    if (cone) c.turned([[r * 1.35, h + .34], [r * .6, h + 1.05], [0, h + 1.7]], (_, a) => mixed(roof, ink(0x7a2036), .5 * max(0, sin(a * 9)) ** 3), 'slate', 26, 6);
    else for (let i = 0; i < 6; i++) { const a = i * PI / 3; c.block([sin(a) * r, h + .5, cos(a) * r], [r * .55, .36, r * .42], .06, sand, 'stone', { steps: 2 }); }
    c.ball([0, h * .62, -r * .98], [r * .27, r * .42, r * .12], ink(0x3a2430), 'matte', 14);
  };
  tower(0, .2, .72, 1.75, true); tower(-1.05, -.1, .5, .95, false); tower(1.05, 0, .55, 1.25, true);
  c.place(base, [0, -home, 0], e).block([0, .2, -.35], [1.9, 1.3, .55], .1, sand, 'stone').ball([0, 0, -.62], [.34, .5, .08], ink(0x3a2430), 'matte', 20).place();
  let seed = 5; const roll = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pebbles = [0xf27aa5, 0x68c7d8, 0xf5d063, 0xb58be0, 0xf4efe6].map(ink);
  for (let i = 0; i < 90; i++) { const a = roll() * PI * 2, h = lerp(low, level, .04 + .2 * roll()), p = spot(a, h, .95), s = k * (.012 + .012 * roll()); c.ball(p, [s * 1.2, s, s], pebbles[i % 5]!, 'gloss', 8); }
  // Collar: fat stitched pads between two brass rings, bolted down.
  const PADS = 14, y0 = low * ry - fit.pad * .55, ring = (a: number, d: number, y: number): V3 => [sin(a) * (fit.neck * rx / k + d), y, -cos(a) * (fit.neck * rz / k + d)];
  c.surface(PADS * 16, 28, (u, v, out) => {
    const a = u * PI * 2, b = v * PI * 2, cell = ((u * PADS) % 1 + 1) % 1, puff = Math.pow(sin(cell * PI), .4), o = ring(a, fit.pad * (.55 + cos(b) * (.62 + .42 * puff)), y0 + sin(b) * fit.pad * (.7 + .42 * puff)); out.set(...o);
  }, (u, v) => { const cell = ((u * PADS) % 1 + 1) % 1, gap = bell(cell, .05) + bell(cell - 1, .05); return mixed(mixed(quilt, orange, abs(v - .25) < .055 ? 1 : 0), seam, .8 * gap); }, 'canvas');
  for (const [y, d, r] of [[y0 + fit.pad * .92, .2, .24], [y0 - fit.pad * .9, .3, .2]] as const) c.surface(120, 14, (u, v, out) => { const a = u * PI * 2, b = v * PI * 2; out.set(...ring(a, fit.pad * (d + r * cos(b)), y + sin(b) * fit.pad * r)); }, (_, __, p) => mixed(brass, old, .5 * noise(p.x * 9 / k, p.y * 9 / k, p.z * 9 / k)), 'brass');
  for (let i = 0; i < PADS; i++) { const a = (i + .5) / PADS * PI * 2, o = ring(a + PI / PADS, fit.pad * 1.42, y0); c.placeOn(new T.Vector3(...o), new T.Vector3(sin(a + PI / PADS), .1, -cos(a + PI / PADS)).normalize(), i, fit.pad * .3).turned([[0, .55], [.4, .5], [.62, .25], [.66, .1], [.66, .1], [1, .1], [1, -.35]], mixed(brass, old, .15), 'brass', 6, 3).place(); }
  // A ribbed hose loops from the front of the collar round to a valve on the glass.
  const p1 = ring(.75, fit.pad * 1.2, y0), p2 = ring(1.25, fit.pad * 3.1, y0 - fit.pad * .8), p3 = ring(1.95, fit.pad * 2.8, y0 + fit.pad * 1.2), p4 = spot(2.2, -.32, 1.02);
  c.loft([p1, p2, p3, p4], [fit.pad * .34, fit.pad * .34], [fit.pad * .34, fit.pad * .34], (t) => mixed(grey, ink(0x2b3038), .8 * (sin(t * 190) < 0 ? 1 : 0)), 'rubber', { rings: 190, sides: 18, side: [0, 1, .1], caps: [0, 0], bump: t => 1 + .13 * sin(t * 190) });
  for (const [p, n] of [[p1, .75], [p4, 2.2]] as const) c.placeOn(new T.Vector3(...p), new T.Vector3(sin(n), n > 1 ? -.32 : 0, -cos(n)).normalize(), 0, fit.pad * .5).turned([[0, .5], [.7, .5], [.7, .5], [1, .42], [1, .42], [1, -.3], [1, -.3], [1.3, -.34], [1.3, -.6]], brass, 'brass', 30, 3).place();
  c.placeOn(new T.Vector3(0, ry * .99, 0), new T.Vector3(0, 1, 0), 0, k * .1).turned([[0, .42], [.45, .4], [.62, .2], [.62, .2], [1, .14], [1.05, 0], [1, -.1]], (_, __, p) => mixed(brass, old, .4 * noise(p.x * 30, 1, p.z * 30)), 'brass', 40).place();
  seat.add(part('collar', c, solid));
  const a = new Clay(), tall = k * .5; a.loft([[0, 0, 0], [0, tall * .5, 0], [0, tall, 0]], [k * .013, k * .007], [k * .013, k * .007], chrome, 'chrome', { rings: 12, sides: 12 });
  a.surface(14, 90, (u, v, out) => { const x = u * PI * 2, b = v * PI * 12, r = k * .02 * (1 - .3 * v), t = k * .0045; out.set(cos(b) * (r + t * cos(x)), v * tall * .32 + t * sin(x), sin(b) * (r + t * cos(x))); }, () => chrome, 'chrome');
  const aerial = part('aerial', a, solid, [0, ry + k * .035, 0]); seat.add(aerial);
  for (const [name, hue, finish] of [['lamp-on', 0xff5a3c, 'glow'], ['lamp-off', 0x8f1f1c, 'gloss']] as const) { const l = new Clay().ball([0, tall + k * .02, 0], [k * .038, k * .038, k * .038], ink(hue), finish, 28); const lamp = part(name, l, solid); lamp.visible = name === 'lamp-off'; aerial.add(lamp); }
  seat.position.set(...fit.at); seat.rotation.x = fit.pitch; suit.add(seat); suit.name = 'astro-bubble'; return suit;
}
