import * as T from 'three';
import { remember, type Patch } from './Lighter';

/** How the wig sits on one head. `phi` runs from 0 at the face to PI at the nape. */
interface WigFit {
  axis: number; middle: number; up: number; down: number; wide: number; deep: number; back: number;
  scalp(y: number): number;
  hem(phi: number): number;
  band: { y: number; x: number; z: number; tall: number };
}
const { smoothstep, lerp } = T.MathUtils;
const FITS: Record<'goat' | 'roman', WigFit> = {
  goat: {
    axis: .035, middle: .27, up: .33, down: .3, wide: .37, deep: .345, back: .01,
    scalp: y => .222 * Math.sqrt(Math.max(.05, 1 - (Math.max(0, y) / .34) ** 2)), hem: () => .075,
    band: { y: .052, x: .243, z: .25, tall: .072 },
  },
  // Measured from his head: it is narrow, and his own hair has to disappear underneath.
  roman: {
    axis: -.015, middle: .155, up: .35, down: .46, wide: .352, deep: .345, back: .035,
    scalp: y => .212 * Math.sqrt(Math.max(.05, 1 - (Math.max(0, y) / .29) ** 2)) * (1 + .12 * smoothstep(y, -.12, .02)),
    hem: phi => .05 - .12 * smoothstep(phi, .74, .98) - .1 * smoothstep(phi, 1, 1.32) - .065 * smoothstep(phi, 1.9, 2.7),
    band: { y: .008, x: .226, z: .264, tall: .084 },
  },
};

const STRANDS = /* glsl */`
varying vec3 vHair;
float hairHash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float hairNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hairHash(i),hairHash(i+vec2(1,0)),f.x),mix(hairHash(i+vec2(0,1)),hairHash(i+vec2(1,1)),f.x),f.y); }
float strands(vec2 at){ float s=vHair.z, sway=hairNoise(vec2(at.y*3.+s*17.,s*5.))*1.1;
  return .44*hairNoise(vec2(at.x*9.+sway+s*31.,at.y*1.6+s*7.))+.34*hairNoise(vec2(at.x*27.+sway*2.+s*13.,at.y*2.4+s*3.))
    +.22*hairNoise(vec2(at.x*66.+sway*3.+s*41.,at.y*3.2)); }
`;
function hairMaterial(): T.MeshPhysicalMaterial {
  const hair = new T.MeshPhysicalMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .47, anisotropy: .85,
    sheen: .55, sheenRoughness: .45, sheenColor: new T.Color(0x9a63ff) });
  hair.customProgramCacheKey = () => 'wig-hair';
  hair.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 hair;\nvarying vec3 vHair;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHair=hair;');
    shader.fragmentShader = STRANDS + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float hairBody=strands(vHair.xy);
        if(vHair.z>0.){
          float hairEdge=1.-smoothstep(.42,1.04,abs(vHair.x*2.-1.));
          if(hairEdge*1.15-(1.-hairBody)*.78-.55*smoothstep(.72,1.,vHair.y)<0.) discard;
        }
        diffuseColor.rgb*=.34+1.32*hairBody;
        if(!gl_FrontFacing) diffuseColor.rgb*=.62;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 lock=normalize(vBitangent), eye=normalize(vViewPosition), sky=normalize((viewMatrix*vec4(.25,1.,.2,0.)).xyz);
          float along=dot(lock,normalize(sky+eye)), shift=(hairBody-.5)*.5;
          float gleam=pow(max(0.,1.-pow(along+shift,2.)),14.), soft=pow(max(0.,1.-pow(along-.25+shift,2.)),4.);
          float lit=.5+.5*dot(normalize(vNormal),sky);
          totalEmissiveRadiance+=diffuseColor.rgb*(.16+.5*soft*lit)+vec3(.30,.17,.52)*gleam*lit*.34*hairBody*smoothstep(.02,.22,diffuseColor.b); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=normalize(normal+normalize(vTangent)*(strands(vHair.xy-vec2(.02,0.))-strands(vHair.xy+vec2(.02,0.)))*2.2);`);
  };
  return hair;
}

/** Repeatable, so everybody's wig is the same wig. */
function dice(seed: number): () => number {
  return () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

class Ribbons {
  readonly position: number[] = []; readonly normal: number[] = []; readonly tangent: number[] = [];
  readonly color: number[] = []; readonly hair: number[] = []; readonly index: number[] = [];
  private readonly patches: Patch[] = [];
  /** A strip of strands along `path`, splayed at the edges so it catches light like a rounded lock. */
  strip(steps: number, at: (t: number, p: T.Vector3, out: T.Vector3) => void, half: (t: number) => number, shade: (t: number, p: T.Vector3, n: T.Vector3) => T.Color, seed: number): void {
    const p = new T.Vector3(), n = new T.Vector3(), q = new T.Vector3(), m = new T.Vector3(), along = new T.Vector3(), across = new T.Vector3(), face = new T.Vector3();
    const base = this.position.length / 3; this.patches.push({ start: this.index.length, base, around: 1, down: steps, sheet: true, flip: false });
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, e = .004;
      at(Math.min(1, t + e), q, m); at(Math.max(0, t - e), along, m); along.subVectors(q, along).normalize();
      at(t, p, n); n.addScaledVector(along, -n.dot(along)).normalize(); across.crossVectors(n, along);
      const w = half(t), tint = shade(t, p, n);
      for (const u of [-1, 1]) {
        this.position.push(p.x + across.x * w * u - n.x * w * .24 * u * u, p.y + across.y * w * u - n.y * w * .24 * u * u, p.z + across.z * w * u - n.z * w * .24 * u * u);
        face.copy(n).addScaledVector(across, u * .75).normalize(); this.normal.push(face.x, face.y, face.z);
        this.tangent.push(across.x, across.y, across.z, 1); this.color.push(tint.r, tint.g, tint.b); this.hair.push(u * .5 + .5, t, seed);
      }
      if (k < steps) { const i = base + k * 2; this.index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    }
  }
  geometry(): T.BufferGeometry {
    const g = new T.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['tangent', 4], ['color', 3], ['hair', 3]] as const) g.setAttribute(name, new T.Float32BufferAttribute(this[name], size));
    g.setIndex(this.index); remember(g, this.patches); return g;
  }
}

function growHair(fit: WigFit): { curls: T.BufferGeometry; under: T.BufferGeometry } {
  const roll = dice(7041), between = (a: number, b: number): number => a + (b - a) * roll();
  const bulk = (phi: number, y: number): number => {
    const k = y > fit.middle ? (y - fit.middle) / fit.up : (fit.middle - y) / fit.down, deep = fit.deep - fit.back * Math.cos(phi);
    const round = Math.sqrt(Math.max(0, 1 - k ** 2.2)) / Math.hypot(Math.sin(phi) / fit.wide, Math.cos(phi) / deep);
    const near = fit.scalp(y) + .02;
    return y > fit.middle ? round : Math.max(near, lerp(near, round, .3 + .7 * smoothstep(y - fit.hem(phi), 0, .17)));
  };
  // The dark mass underneath, so a gap between curls shows more hair and never his head.
  const around = 84, rows = 30, points: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i < around; i++) {
    const s = j / rows, a = i / around * Math.PI * 2, phi = a > Math.PI ? Math.PI * 2 - a : a;
    let y: number, r: number;
    if (s < .5) { const c = s * Math.PI; y = fit.middle + fit.up * .91 * Math.cos(c); r = bulk(phi, fit.middle) * .885 * Math.sin(c); }
    else { const q = (s - .5) * 2; y = lerp(fit.middle, fit.hem(phi), q); r = lerp(bulk(phi, y) * lerp(.885, .94, q), fit.scalp(y) + .006, smoothstep(q, .86, 1)); }
    points.push(Math.sin(a) * r, y, fit.axis - Math.cos(a) * r);
    if (j < rows) { const p = j * around + i, n = j * around + (i + 1) % around; index.push(p, n, p + around, n, n + around, p + around); }
  }
  const under = new T.BufferGeometry(); under.setAttribute('position', new T.Float32BufferAttribute(points, 3)); under.setIndex(index); under.computeVertexNormals();

  const ribbons = new Ribbons(), root = new T.Color(0x240c50), tones = [0x6428c4, 0x7434dc, 0x5620a8, 0x8a4cf0, 0xa874ff].map(c => new T.Color(c));
  const up = new T.Vector3(0, 1, 0);
  /** One corkscrew curl, rooted at an angle round the head and a height. `fringe` ones finish off the hairline. */
  const curl = (a: number, y: number, fringe: boolean): void => {
    const phi = Math.abs(a), low = y - fit.hem(phi), over = y > fit.middle;
    const r = bulk(phi, y) * (fringe ? between(.94, 1) : between(.86, .99)), spot = new T.Vector3(Math.sin(a) * r, y, fit.axis - Math.cos(a) * r);
    const out = new T.Vector3(spot.x / fit.wide ** 2, (y - fit.middle) / (over ? fit.up : fit.down) ** 2, (spot.z - fit.axis) / fit.deep ** 2).normalize();
    const side = new T.Vector3().crossVectors(up, out); if (side.lengthSq() < .01) side.set(1, 0, 0); side.normalize();
    const high = new T.Vector3().crossVectors(out, side);
    // They tumble from the crown, each a little off course. At the brow they lie along the band.
    const turn = low < .1 && phi < .95 ? (roll() < .5 ? -1 : 1) * between(.95, 1.5) : y > fit.middle + fit.up * .86 ? roll() * 6.28 : between(-1.05, 1.05);
    const go = high.clone().multiplyScalar(-Math.cos(turn)).addScaledVector(side, Math.sin(turn)).addScaledVector(out, fringe ? .12 : between(.15, .75)).normalize();
    const kind = roll(), wide = fringe ? between(.011, .018) : kind < .34 ? between(.009, .014) : kind < .88 ? between(.014, .021) : between(.022, .027);
    const long = (fringe ? between(.09, .13) : between(.12, .2)) * lerp(.7, 1, smoothstep(low, 0, .12)), pitch = lerp(.026, .04, (wide - .009) / .018);
    const twists = long / pitch * (roll() < .5 ? -1 : 1), across = out.clone().addScaledVector(go, -out.dot(go)).normalize(), third = new T.Vector3().crossVectors(go, across), first = roll() * 6.28;
    const tint = tones[Math.floor(roll() ** 1.15 * 4.99)]!.clone().offsetHSL(between(-.014, .02), 0, between(-.03, .035)), lock = pitch * between(.27, .36), shade = new T.Color(), v = new T.Vector3();
    ribbons.strip(Math.round(Math.abs(twists) * 7.5), (t, p, n) => {
      const d = (t - .4) * long, w = first + twists * t * Math.PI * 2, fat = wide * (.5 + .5 * smoothstep(t, 0, .2)) * (1 - .4 * t * t);
      n.copy(across).multiplyScalar(Math.cos(w)).addScaledVector(third, Math.sin(w));
      p.copy(spot).addScaledVector(go, d).addScaledVector(out, -.014 - d * d * 1.8).addScaledVector(n, fat);
    }, t => lock * (.4 + .6 * smoothstep(t, 0, .12)) * Math.sqrt(Math.max(.04, 1 - t ** 6)),
    (t, p, n) => shade.copy(root).lerp(tint, smoothstep(v.copy(p).sub(spot).dot(out), -.05, .016) * (.3 + .7 * smoothstep(n.dot(out), -.8, .75))), roll() + .01);
  };
  const count = 980;
  for (let i = 0; i < count; i++) {
    const h = 1 - (i + .5) / count * 2, spin = i * 2.399963 + between(-.1, .1), a = Math.atan2(Math.sin(spin), Math.cos(spin));
    const y = fit.middle + (h > 0 ? fit.up : fit.down) * h;
    if (y - fit.hem(Math.abs(a)) > .03) curl(a, y, false);
  }
  // The lower half curves away underneath, so it needs a second helping or the mass below shows through.
  for (let i = 0; i < 330; i++) {
    const a = ((i * .618034) % 1 - .5) * Math.PI * 2, low = fit.hem(Math.abs(a)), y = lerp(low + .03, fit.middle + .06, ((i * .754878) % 1) ** 1.25);
    curl(a, y, i % 3 === 0);
  }
  // Along the hairline itself, evenly, however steeply it drops past the temples.
  const line: Array<[number, number]> = []; let walked = 0;
  for (let i = 0; i < 720; i++) {
    const a = (i / 720 - .5) * Math.PI * 2, n = a + Math.PI / 360, y = fit.hem(Math.abs(a));
    walked += Math.hypot(.27 * (n - a), fit.hem(Math.abs(n)) - y);
    if (walked > .0125) { walked = 0; line.push([a, y]); }
  }
  for (const [a, y] of line) curl(a, y + (Math.abs(a) < .8 ? between(-.012, .022) : between(.005, .05)), true);
  // Loose single hairs round the outside, which is what makes the edge read as hair.
  for (let i = 0; i < 260; i++) {
    const h = 1 - (i + .5) / 260 * 1.7, a = Math.atan2(Math.sin(i * 2.4), Math.cos(i * 2.4)), y = fit.middle + (h > 0 ? fit.up : fit.down) * h, phi = Math.abs(a);
    if (y < fit.hem(phi) + .06) continue;
    const r = bulk(phi, y), spot = new T.Vector3(Math.sin(a) * r, y, fit.axis - Math.cos(a) * r);
    const out = new T.Vector3(spot.x, (y - fit.middle), spot.z - fit.axis).normalize(), side = new T.Vector3(roll() - .5, roll() - .5, roll() - .5).cross(out).normalize(), other = new T.Vector3().crossVectors(out, side);
    const reach = between(.02, .05), loop = between(.008, .018), first = roll() * 6.28, tint = tones[3 + (i & 1)]!;
    ribbons.strip(14, (t, p, n) => { const w = first + t * 7; n.copy(side).multiplyScalar(Math.cos(w)).addScaledVector(other, Math.sin(w)); p.copy(spot).addScaledVector(out, reach * t - .01).addScaledVector(side, t * .03).addScaledVector(n, loop); },
      t => .0011 * (1 - .6 * t), () => tint, -1);
  }
  return { curls: ribbons.geometry(), under };
}

/** A towelling sweatband: a soft rounded strip with looped pile and two gold stripes. */
function sweatband(fit: WigFit): T.Mesh {
  const { y, x, z, tall } = fit.band, around = 112, ring = 22, position: number[] = [], pile: number[] = [], index: number[] = [];
  for (let i = 0; i <= around; i++) for (let j = 0; j <= ring; j++) {
    const a = i / around * Math.PI * 2, b = j / ring * Math.PI * 2, c = Math.cos(b), s = Math.sin(b);
    const thick = Math.sign(c) * Math.abs(c) ** .7 * .0125, ruck = .0016 * Math.sin(a * 17 + Math.sin(a * 5) * 2) * Math.abs(s);
    position.push(Math.sin(a) * (x + thick), y + Math.sign(s) * Math.abs(s) ** .75 * tall / 2 + ruck, fit.axis - Math.cos(a) * (z + thick));
    pile.push(i / around, s * .5 + .5);
    if (i < around && j < ring) { const p = i * (ring + 1) + j; index.push(p, p + ring + 1, p + 1, p + 1, p + ring + 1, p + ring + 2); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('pile', new T.Float32BufferAttribute(pile, 2)); g.setIndex(index); g.computeVertexNormals();
  const cloth = new T.MeshPhysicalMaterial({ color: 0xf0641c, roughness: .96, sheen: 1, sheenRoughness: .55, sheenColor: new T.Color(0xffb27a), side: T.DoubleSide });
  cloth.customProgramCacheKey = () => 'wig-band';
  cloth.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 pile;\nvarying vec2 vPile;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPile=pile;');
    shader.fragmentShader = `varying vec2 vPile;
      float loops(vec2 p){ p*=vec2(330.,19.); p.x+=.5*mod(floor(p.y),2.); vec2 c=fract(p)-.5; float h=fract(sin(dot(floor(p),vec2(12.9,78.2)))*43758.5); return (1.-smoothstep(.12,.62,length(c)))*(.7+.3*h); }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float stripe=smoothstep(.075,.06,abs(abs(vPile.y-.5)-.21));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.66,.12),stripe)*(.74+.42*loops(vPile));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float h=loops(vPile); vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1);
          vec3 slope=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)*.0011; normal=normalize(abs(det)*normal+slope); }`);
  };
  return new T.Mesh(g, cloth);
}

function starPin(radius: number): T.Mesh {
  const around = 140, rings = 12, points = [0, 0, -radius * .34], index: number[] = [];
  for (let j = 1; j <= rings; j++) for (let i = 0; i < around; i++) {
    const s = j / rings, a = i / around * Math.PI * 2, r = radius * (.47 + .53 * (.5 + .5 * Math.cos(5 * a)) ** 1.7) * s;
    points.push(Math.sin(a) * r, Math.cos(a) * r, -radius * .34 * Math.sqrt(1 - s ** 2.6));
  }
  for (let i = 0; i < around; i++) { const n = (i + 1) % around; index.push(0, 1 + n, 1 + i); for (let j = 0; j < rings - 1; j++) { const p = 1 + j * around; index.push(p + i, p + n, p + around + i, p + n, p + around + n, p + around + i); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(points, 3)); g.setIndex(index); g.computeVertexNormals();
  return new T.Mesh(g, new T.MeshPhysicalMaterial({ color: 0xffb51c, roughness: .3, metalness: .12, clearcoat: 1, clearcoatRoughness: .1, emissive: new T.Color(0x4a2600), side: T.DoubleSide }));
}

/** A proper afro pick: a moulded handle and long tapered teeth, pushed into the hair and forgotten. */
function pick(): T.Mesh {
  const s = new T.Shape(), teeth = 9, half = .062;
  s.moveTo(-half, 0); s.lineTo(-half, .016); s.bezierCurveTo(-half - .004, .125, half + .004, .125, half, .016); s.lineTo(half, 0);
  for (let i = teeth - 1; i >= 0; i--) { const c = -half + (i + .5) / teeth * half * 2; s.lineTo(c + .0036, 0); s.lineTo(c + .0012, -.13); s.lineTo(c - .0012, -.13); s.lineTo(c - .0036, 0); }
  const grip = new T.Path(); grip.moveTo(-half + .017, .02); grip.lineTo(half - .017, .02); grip.bezierCurveTo(half - .02, .094, -half + .02, .094, -half + .017, .02); s.holes.push(grip);
  const g = new T.ExtrudeGeometry(s, { depth: .007, bevelEnabled: true, bevelThickness: .005, bevelSize: .0028, bevelSegments: 6, curveSegments: 20 }); g.translate(0, 0, -.003);
  return new T.Mesh(g, new T.MeshPhysicalMaterial({ color: 0xff2f7a, roughness: .3, clearcoat: 1, clearcoatRoughness: .08, side: T.DoubleSide }));
}

/** Noni's prize, cut for whoever is wearing it. */
export function makeWig(wearer: 'goat' | 'roman'): T.Group {
  const fit = FITS[wearer], wig = new T.Group(), { curls, under } = growHair(fit);
  const mass = new T.Mesh(under, new T.MeshStandardMaterial({ color: 0x35146e, roughness: 1, side: T.DoubleSide, emissive: 0x0d0420 }));
  const pin = starPin(.047); pin.position.set(0, fit.band.y, fit.axis - fit.band.z - .011);
  const comb = pick(), lean = .5; comb.rotation.set(-.12, -.25, -lean); comb.position.set(Math.sin(lean) * fit.wide * 1.13, fit.middle + Math.cos(lean) * fit.up * 1.13, fit.axis - .03);
  wig.add(mass, new T.Mesh(curls, hairMaterial()), sweatband(fit), pin, comb);
  wig.traverse(o => { o.receiveShadow = true; o.castShadow = o === mass; }); wig.name = 'party-afro';
  return wig;
}
