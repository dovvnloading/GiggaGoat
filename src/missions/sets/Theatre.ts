import * as T from 'three';
import { PI, TAU, abs, cos, ink, lerp, max, min, mix, roll, rough, sin, smoothstep, type Kit } from '../things/kit';
import { Painted, flecks } from './Painted';

/** Metres across and front to back. */
export const WIDE = 4.4, DEEP = 2.8;
const HIGH = 3.05, LAMPS = 7;
/** The painted cloth: a sunburst, a goat with a microphone halo, and the word everybody is shouting. */
function backdrop(c: CanvasRenderingContext2D, w: number, h: number): void {
  const g = c.createRadialGradient(w / 2, h * .62, 20, w / 2, h * .62, w * .62); g.addColorStop(0, '#8a3fd0'); g.addColorStop(.5, '#4c1f96'); g.addColorStop(1, '#220c55'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.save(); c.translate(w / 2, h * .62); for (let i = 0; i < 28; i++) { c.rotate(PI / 14); c.beginPath(); c.moveTo(0, 0); c.lineTo(-w * .042, -w * .75); c.lineTo(w * .042, -w * .75); c.closePath(); c.fillStyle = i % 2 ? 'rgba(255,190,60,.34)' : 'rgba(255,110,170,.20)'; c.fill(); } c.restore();
  // Brush marks, all going one way.
  c.save(); c.globalAlpha = .07; for (let i = 0; i < 900; i++) { c.strokeStyle = i % 2 ? '#fff' : '#12042e'; c.lineWidth = 1 + 3 * Math.random(); const x = Math.random() * w, y = Math.random() * h, l = 30 + 90 * Math.random(); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + 6 * Math.random(), x + l, y); c.stroke(); } c.restore();
  // Horns, curling round a gold disc.
  c.save(); c.translate(w / 2, h * .64); c.lineCap = 'round'; c.fillStyle = '#ffc63a'; c.strokeStyle = '#7a3a08'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 92, 0, TAU); c.fill(); c.stroke();
  for (const s of [-1, 1]) { for (const [wide, hue] of [[52, '#5a2606'], [38, '#e8892a'], [12, '#ffd27a']] as const) { c.strokeStyle = hue; c.lineWidth = wide; c.beginPath(); c.moveTo(s * 40, -86); c.bezierCurveTo(s * 120, -210, s * 268, -120, s * 210, -8); c.bezierCurveTo(s * 180, 46, s * 122, 18, s * 142, -30); c.stroke(); } }
  c.fillStyle = '#4c1f96'; c.beginPath(); c.roundRect(-24, -58, 48, 82, 24); c.fill(); c.strokeStyle = '#4c1f96'; c.lineWidth = 9; c.beginPath(); c.arc(0, -4, 42, .15, PI - .15); c.moveTo(0, 38); c.lineTo(0, 62); c.moveTo(-26, 62); c.lineTo(26, 62); c.stroke(); c.restore();
  c.save(); c.translate(w / 2, h * .30); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.font = '900 176px "Arial Black", Impact, sans-serif'; const word = 'ENCORE!', step = 128;
  [...word].forEach((ch, i) => { const a = (i - 3) * .075; c.save(); c.translate((i - 3) * step, abs(i - 3) ** 2 * 7); c.rotate(a); c.lineWidth = 40; c.strokeStyle = '#1c0745'; c.strokeText(ch, 0, 8); c.lineWidth = 18; c.strokeStyle = '#ff4f94'; c.strokeText(ch, 0, 0); const f = c.createLinearGradient(0, -80, 0, 80); f.addColorStop(0, '#fff4c4'); f.addColorStop(.5, '#ffcf45'); f.addColorStop(1, '#f08a1c'); c.fillStyle = f; c.fillText(ch, 0, 0); c.restore(); }); c.restore();
  flecks(c, w, h, 9000, '#ffffff', 2, .05); flecks(c, w, h, 9000, '#12042e', 2, .08);
}
/** A little plank stage with a painted cloth, velvet drapes and footlights. The audience is on the −z side. */
export class Theatre {
  readonly root = new T.Group(); private readonly cloth = new T.Group(); private readonly frame = new T.Group(); private readonly deck = new T.Group(); private readonly drapes: T.Mesh[] = []; private readonly bulbs: T.Mesh[] = [];
  private readonly picture = new Painted(1024, 704, backdrop, { rough: .95, both: true, glow: .01 }); private readonly sheet: T.BufferGeometry; private readonly wash: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private rolled = 0;
  constructor(kit: Kit) {
    this.root.name = 'theatre'; this.root.add(this.deck, this.frame); this.frame.position.z = DEEP / 2 - .12; this.frame.add(this.cloth); this.cloth.position.y = HIGH - .1;
    const oak = ink(0xb98a55), dark = ink(0x6e4523), gold = ink(0xf0b235), purple = ink(0x4a2392), velvet = ink(0xa3122f), shade = ink(0x3c0412), brass = ink(0xe0a83e);
    kit.mesh('theatre deck', c => {
      const rows = 14, d = DEEP / rows;
      for (let i = 0; i < rows; i++) { const cut = (roll(i + 3) - .5) * 1.7, z = -DEEP / 2 + (i + .5) * d; for (const s of [-1, 1]) { const from = s < 0 ? -WIDE / 2 : cut + .003, to = s < 0 ? cut - .003 : WIDE / 2, worn = roll(i * 7 + s + 9), tone = mix(oak, dark, .1 + .5 * worn);
        c.block([(from + to) / 2, .012 + .003 * roll(i + s), z], [to - from, .036, d - .007], .005, p => mix(tone, ink(0xd9b27c), .5 * smoothstep(rough(p, 1.6, 4), .5, .8)), 'beamx', { steps: 1, fill: [8, 2, 2] });
        for (const x of [from + .05, to - .05]) for (const o of [-.055, .055]) c.ball([x, .031, z + o], [.0075, .003, .0075], ink(0x5b5a62), 'steel', 7); } }
      // The edge the audience sees: purple, with gold beading.
      for (const [x, z, w, l] of [[0, -DEEP / 2 - .03, WIDE + .12, .05], [0, DEEP / 2 + .03, WIDE + .12, .05], [-WIDE / 2 - .03, 0, .05, DEEP + .1], [WIDE / 2 + .03, 0, .05, DEEP + .1]] as const) { c.block([x, -.08, z], [w, .25, l], .014, purple, 'gloss', { steps: 3 }); }
      c.cord([[-WIDE / 2 - .05, .04, -DEEP / 2 - .055], [0, .04, -DEEP / 2 - .055], [WIDE / 2 + .05, .04, -DEEP / 2 - .055]], .013, gold, 'brass', { rings: 6, sides: 12 });
    }, this.deck).castShadow = false;
    kit.mesh('theatre frame', c => {
      for (const s of [-1, 1]) c.place([s * WIDE / 2, 0, 0]).turned([[0, 0], [.13, 0], [.13, 0], [.13, .16], [.13, .16], [.1, .2], [.066, .27], [.058, .4], [.056, 1.5], [.058, 2.7], [.075, 2.76], [.06, 2.82], [.085, 2.9], [.09, 3.12], [.09, 3.12], [.05, 3.14], [.05, 3.17], [.1, 3.26], [.085, 3.36], [.03, 3.42], [0, 3.47]], (_, __, p) => p.y > 3.13 || abs(p.y - 2.76) < .035 || abs(p.y - .2) < .035 ? gold : purple, 'gloss', 32, 4).place();
      c.loft([[-WIDE / 2, HIGH, 0], [0, HIGH, 0], [WIDE / 2, HIGH, 0]], [.05, .05], [.05, .05], purple, 'gloss', { rings: 8, sides: 24, side: [0, 0, 1] });
      // The frill along the top: soft pleats, scalloped, with a gold fringe.
      c.surface(150, 10, (u, v, p) => { const x = (u - .5) * (WIDE - .1), wave = abs(sin(u * PI * 7)), drop = .26 + .2 * wave ** .8; p.set(x, HIGH + .05 - drop * v, -.24 - .03 * sin(u * TAU * 21) * (.3 + .7 * v) - .02 * v); }, (u, v) => v > .86 ? gold : mix(velvet, shade, .5 + .5 * sin(u * TAU * 21) - .1), (_, v) => v > .86 ? 'wool' : 'felt', true);
    }, this.frame);
    for (const s of [-1, 1]) {
      const m = kit.mesh('theatre drape', c => c.surface(84, 26, (u, v, p) => { const fold = sin(u * TAU * 7 + .5 * sin(v * 5)), deep = .04 + .035 * v; p.set(u * (WIDE / 2 + .06), -v * (HIGH - .12), -.02 + fold * deep); }, (u, v) => v > .965 ? gold : mix(shade, velvet, .5 - .5 * sin(u * TAU * 7 + .5 * sin(v * 5)) + .12), (_, v) => v > .965 ? 'wool' : 'felt', true), this.frame);
      m.position.set(s * (WIDE / 2 - .06), HIGH - .02, -.13); m.scale.x = -s; this.drapes.push(m);
    }
    const g = new T.PlaneGeometry(WIDE - .16, HIGH - .16, 72, 20).translate(0, -(HIGH - .16) / 2, 0), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), t = -y / HIGH; p.setZ(i, .022 * t * sin(x * 5.2 + 1.4 * t) + .012 * t * sin(x * 11 + 3)); } g.computeVertexNormals(); this.sheet = g;
    const back = new T.Mesh(g, this.picture.material); back.rotation.y = PI; back.castShadow = back.receiveShadow = true; this.cloth.add(back);
    const roller = kit.mesh('theatre roller', c => c.loft([[-WIDE / 2 + .1, 0, 0], [0, 0, 0], [WIDE / 2 - .1, 0, 0]], [.035, .035], [.035, .035], dark, 'wood', { rings: 8, sides: 18, side: [0, 0, 1] }), this.cloth); roller.position.y = -(HIGH - .16); this.roller = roller;
    for (let i = 0; i < LAMPS; i++) {
      const x = (i / (LAMPS - 1) - .5) * (WIDE - .5), lamp = kit.mesh('footlight', c => {
        c.turned([[0, 0], [.055, 0], [.06, .008], [.05, .018], [.03, .024], [.02, .03]], brass, 'brass', 22, 2); c.surface(28, 9, (u, v, q) => { const a = (u - .5) * PI * 1.06, b = v * PI * .5, rib = 1 + .045 * abs(sin(u * PI * 7)); q.set(sin(a) * cos(b * .82) * .092 * rib, .02 + sin(b) * .125 * rib, -cos(a) * cos(b * .9) * .06); }, (_, v) => v < .06 || v > .95 ? gold : brass, 'brass', true);
      }, this.deck), bulb = kit.mesh('footlight bulb', c => c.ball([0, .06, .004], [.026, .032, .026], ink(0xffd98a), 'glow', 18), lamp); lamp.position.set(x, .03, -DEEP / 2 + .07); bulb.castShadow = false; this.bulbs.push(bulb);
    }
    this.wash = new T.Mesh(new T.PlaneGeometry(WIDE, DEEP).rotateX(-PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uPower: { value: 0 } }, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uPower; varying vec2 vAt; void main() { float s = 0.; for (int i = 0; i < ${LAMPS}; i++) { vec2 d = vAt - vec2((float(i) / ${LAMPS - 1}. - .5) * ${(WIDE - .5).toFixed(2)}, ${(-DEEP / 2 + .07).toFixed(2)}); s += exp(-dot(d, d) * vec2(3.4, 1.).x) * .8 + .5 * exp(-(d.x * d.x * 5. / (1. + d.y * d.y * 2.) + d.y * .9)) * step(0., d.y); } gl_FragColor = vec4(vec3(1., .66, .30) * s * uPower, 1.); }` }));
    this.wash.position.y = .046; this.deck.add(this.wash);
  }
  private readonly roller: T.Mesh;
  /** `up` 0 to 1 raises it all; `close` 0 to 1 draws the drapes; `roll` 0 to 1 rolls the painted cloth up out of the way. */
  update(dt: number, time: number, up: number, close: number, roll_: number, glow: number, calm: boolean, night: boolean): void {
    this.root.visible = up > .004; if (!this.root.visible) return; const lay = smoothstep(up, 0, .4), stand = smoothstep(up, .3, 1), wind = calm ? .3 : 1; this.rolled += (roll_ - this.rolled) * min(1, dt * 7); const r = this.rolled;
    this.deck.scale.set(.02 + .98 * lay, 1, .02 + .98 * lay); this.deck.position.y = -.5 * (1 - smoothstep(up, 0, .16)); this.frame.scale.set(.05 + .95 * lay, .004 + .996 * stand, 1); this.frame.visible = stand > .01;
    const long = max(.03, 1 - .96 * r); this.cloth.children[0]!.scale.set(1, long, 1); this.roller.position.y = -(HIGH - .16) * long; const fat = 1 + 1.3 * r; this.roller.scale.set(1, fat, fat); this.roller.rotation.x = r * 40; this.cloth.rotation.x = .012 * sin(time * 1.1) * wind * (1 - r);
    this.drapes.forEach((m, i) => { const s = i ? 1 : -1, w = lerp(.13, 1.005, close); m.scale.set(-s * w, max(.02, 1 - .9 * r), lerp(1.5, 1, close)); m.rotation.z = s * .012 * sin(time * 1.3 + i) * wind; });
    this.bulbs.forEach((b, i) => b.scale.setScalar(1 + (calm ? 0 : .25 * glow * (.5 + .5 * sin(time * 9 + i * 1.7))))); this.picture.material.emissiveIntensity = (night ? .34 : .06) * (.8 + .5 * glow) * lay; this.wash.material.uniforms.uPower!.value = lay * (night ? .42 : .10) * (.8 + .7 * glow);
  }
  dispose(): void { this.picture.dispose(); this.sheet.dispose(); this.wash.geometry.dispose(); this.wash.material.dispose(); }
}
