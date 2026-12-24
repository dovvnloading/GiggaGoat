import * as T from 'three';
import type { ToyPaint } from '../core/PrizeArt';

/** What a surface is made of: [roughness, metalness, relief depth in model units, colour variation]. */
const FINISHES = {
  matte: [.7, 0, 0, 0],
  shell: [.29, 0, .013, .36],
  belly: [.5, 0, .004, .16],
  eye: [.05, 0, 0, 0],
  gloss: [.1, 0, 0, 0],
  gold: [.23, 1, .003, .1],
  pearl: [.14, 0, 0, .05],
  stone: [.88, 0, .014, .32],
  weed: [.25, 0, .011, .34],
  bark: [.9, 0, .02, .38],
  leaf: [.42, 0, .006, .3],
  husk: [.88, 0, .012, .36],
  wood: [.64, 0, .008, .3],
  /** Timber laid along x, and along z. Plain `wood` stands upright. */
  beamx: [.7, 0, .008, .3],
  beamz: [.7, 0, .008, .3],
  /** A pressed record: centred on the origin, facing along z. */
  vinyl: [.34, 0, 0, 0],
  /** Signs that float over people and places. They stay bright on their shady side. */
  sign: [.32, 0, 0, 0],
  /** Old iron that has been in the sea. */
  iron: [.52, .55, .012, .4],
  /** Damp sand, packed in a bucket. */
  sand: [.93, 0, .009, .2],
  // Cloth. All of it has a soft edge glow.
  cloth: [.86, 0, .0011, 0],
  canvas: [.92, 0, .0022, .06],
  felt: [.97, 0, .0016, .05],
  satin: [.34, 0, .0005, 0],
  wool: [.95, 0, .005, .06],
  /** Thin and lit from behind: petals, young leaves, feathers. */
  petal: [.62, 0, .0014, .06],
  feather: [.7, 0, .0016, .08],
  // Metal.
  chrome: [.06, 1, 0, 0],
  brass: [.27, 1, .0008, .12],
  steel: [.4, .9, .0006, .04],
  rust: [.86, .15, .005, .5],
  /** Car body: colour, a little metal flake and a clear coat on top. */
  paint: [.2, 0, 0, 0],
  rubber: [.8, 0, .0009, 0],
  plastic: [.33, 0, .0003, 0],
  // Things to eat.
  baked: [.6, 0, .004, .3],
  icing: [.16, 0, .0016, 0],
  fruit: [.24, 0, .0016, .16],
  fish: [.17, .25, .0022, .1],
  // Ground and building.
  snow: [.88, 0, .005, 0],
  clay: [.8, 0, .003, .16],
  plaster: [.9, 0, .007, .12],
  slate: [.6, 0, .006, .3],
  /** Lamps, neon and flame. Lit from inside. */
  glow: [.5, 0, 0, 0],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type Finish = keyof typeof FINISHES;
const NAMES = Object.keys(FINISHES) as Finish[];
export const FINISH_ID = Object.fromEntries(NAMES.map((name, i) => [name, i])) as Record<Finish, number>;

const current = new WeakMap<ToyPaint, { finish: number }>();
/** Say what the next shapes are made of. Call it before the first shape goes in, so every piece carries the same data. */
export function made<A extends ToyPaint>(a: A, finish: Finish): A {
  const known = current.get(a);
  if (known) { known.finish = NAMES.indexOf(finish); return a; }
  const state = { finish: NAMES.indexOf(finish) }, add = a.add.bind(a);
  current.set(a, state);
  a.add = (g, ...rest) => {
    g.setAttribute('finish', new T.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(state.finish), 1));
    add(g, ...rest);
  };
  return a;
}

const HEAD = `
varying float vFinish;
varying vec3 vSpot;
varying vec3 vRound;
uniform float uWet;
${NAMES.map((name, i) => `#define F_${name.toUpperCase()} ${i}`).join('\n')}
const vec4 FINISHES[${NAMES.length}] = vec4[${NAMES.length}](${NAMES.map(name => `vec4(${FINISHES[name].map(v => v.toFixed(4)).join(',')})`).join(',')});
float fHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(mix(mix(fHash(i), fHash(i + vec3(1,0,0)), f.x), mix(fHash(i + vec3(0,1,0)), fHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(fHash(i + vec3(0,0,1)), fHash(i + vec3(1,0,1)), f.x), mix(fHash(i + vec3(0,1,1)), fHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// 1 on the open shell, falling to 0 in the middle of each pit.
float fPits(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  vec3 c = .5 + .3 * (vec3(fHash(i), fHash(i + 19.), fHash(i + 47.)) - .5);
  return smoothstep(.06, .33, distance(f, c));
}
// A scatter of small holes, with plenty of gaps so no rows show.
float fPores(vec3 x) {
  vec3 i = floor(x), f = fract(x), c = .5 + .56 * (vec3(fHash(i), fHash(i + 19.), fHash(i + 47.)) - .5);
  return mix(1., smoothstep(.04, .22, distance(f, c)), step(.6, fHash(i + 7.)));
}
// Threads and scales are too fine to draw from far off, so they fade out before they can shimmer.
float fNear;
float fWeave(vec3 p) { vec3 s = sin(p); return s.x * s.y + s.y * s.z + s.z * s.x; }
vec2 fScale(vec3 p) {
  vec2 q = vec2(p.z * 26., (p.y + .35 * p.x) * 34.); float row = floor(q.y); q.x += .5 * mod(row, 2.);
  vec2 c = vec2(fract(q.x) - .5, fract(q.y)); return vec2(length(c * vec2(1.5, 1.)), fHash(vec3(floor(q.x), row, 3.)));
}
// Small round feathers lying over one another, tips towards the tail (+z).
// x: how high this spot lies, highest just before a tip and lowest right behind it. y: a number for each feather.
vec2 fPlume(vec3 p) {
  vec2 q = vec2((p.y - abs(p.x)) * 30. + 1.1 * fNoise(p * 13.), p.z * 25. + 1.3 * fNoise(p * 11. + 7.)); float row = floor(q.y), along = q.y - row;
  float x = q.x + .5 * mod(row - 1., 2.), side = fract(x) - .5, tip = .15 + .7 * sqrt(max(0., 1. - 4. * side * side));
  if (along < tip) return vec2(.45 + .55 * along / tip, fHash(vec3(floor(x), row - 1., 5.)));
  return vec2(.45 * smoothstep(0., .5, along - tip), fHash(vec3(floor(q.x + .5 * mod(row, 2.)), row, 5.)));
}
vec3 fGrain(vec3 p, int kind) { return p * (kind == F_BEAMX ? vec3(2.6, 24., 24.) : kind == F_BEAMZ ? vec3(24., 24., 2.6) : vec3(24., 2.6, 24.)); }
float fRelief(vec3 p, int kind) {
  if (kind == F_CLOTH || kind == F_SATIN) return fNear * .4 * fWeave(p * 900.) + 1.2 * fNoise(p * 7.);
  if (kind == F_CANVAS) return fNear * .5 * fWeave(p * 520.) + .8 * fNoise(p * 9.);
  if (kind == F_FELT) return fNear * (.6 * fNoise(p * 210.) + .5 * fNoise(p * vec3(420., 90., 300.))) + .6 * fNoise(p * 24.);
  if (kind == F_WOOL) { float u = (p.x + p.z) * 34., v = p.y * 46. + 1.1 * abs(fract(u) - .5) * 2.; return .55 * sqrt(abs(sin(v * 3.14159))) * smoothstep(0., .22, .5 - abs(fract(u) - .5)) + .25 * fNear * fNoise(p * 260.); }
  if (kind == F_FEATHER) { vec2 f = fPlume(p); return .42 * f.x + .1 * f.y + .3 * fNear * fNoise(p * vec3(330., 330., 40.)); }
  if (kind == F_PETAL) return .8 * fNoise(p * vec3(48., 9., 48.)) + .3 * fNear * fNoise(p * 160.);
  if (kind == F_STEEL || kind == F_BRASS) return fNear * fNoise(p * vec3(14., 420., 14.)) + .4 * fNoise(p * 12.);
  if (kind == F_BAKED) return .8 * fNoise(p * 22.) + .35 * fPores(p * 40.) + .25 * fNear * fNoise(p * 150.);
  if (kind == F_FRUIT) return .5 * fPores(p * 70.) * fNear + .5 * fNoise(p * 10.);
  if (kind == F_FISH) return (1. - smoothstep(.4, .95, fScale(p).x)) * fNear;
  if (kind == F_SNOW) return .9 * fNoise(p * 11.) + .3 * fNoise(p * 70.);
  if (kind == F_PLASTER) return .7 * fNoise(p * 5.) + .5 * fNoise(p * vec3(26., 60., 26.)) + .3 * fNoise(p * 90.);
  if (kind == F_SLATE) return .7 * fNoise(p * vec3(9., 60., 9.)) + .5 * fNoise(p * 18.);
  if (kind == F_RUBBER || kind == F_PLASTIC) return fNear * fNoise(p * 240.);
  if (kind == F_RUST) return .7 * fNoise(p * 30.) + .5 * fNoise(p * 80.);
  if (kind == F_SHELL) return .55 * fNoise(p * 6.) + .5 * fPits(p * 13.) + .13 * fNoise(p * 44.);
  if (kind == F_BARK || kind == F_HUSK || kind == F_WOOD || kind == F_BEAMX || kind == F_BEAMZ) return .8 * fNoise(fGrain(p, kind)) + .3 * fNoise(p * 17.);
  if (kind == F_SAND) return .6 * fNoise(p * 52.) + .5 * fNoise(p * 110.) + .35 * fNoise(p * 9.);
  if (kind == F_STONE) return .7 * fNoise(p * 15.) + .3 * fNoise(p * 47.) + .3 * fPores(p * 21.);
  if (kind == F_WEED) return fNoise(p * vec3(8., 22., 8.));
  return fNoise(p * 19.);
}`;

export type LivingMaterial = T.MeshStandardMaterial & { readonly wet: { value: number } };
/** One material for everything a job puts into the world. Shell pits, bark, brushed gold and wet shine are all drawn from the
 * model's own coordinates, so there are no textures to load and the detail stays put while the piece moves. */
export function livingMaterial(): LivingMaterial {
  const wet = { value: 0 };
  const material = Object.assign(new T.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: T.DoubleSide }), { wet });
  material.name = 'living-finish';
  material.customProgramCacheKey = () => 'living-finish';
  material.onBeforeCompile = shader => {
    shader.uniforms.uWet = wet;
    shader.vertexShader = 'attribute float finish;\nvarying float vFinish;\nvarying vec3 vSpot;\nvarying vec3 vRound;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;\nvSpot = position;\nvRound = mat3(modelViewMatrix) * vec3(-position.y, position.x, 0.);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int madeOf = clamp(int(vFinish + .5), 0, ${NAMES.length - 1});
        vec4 surface = FINISHES[madeOf];
        float footprint = length(fwidth(vSpot)), detail = 1. - smoothstep(.02, .085, footprint);
        fNear = 1. - smoothstep(.0009, .0035, footprint);
        vec2 scales = madeOf == F_FISH ? fScale(vSpot) : madeOf == F_FEATHER ? fPlume(vSpot) : vec2(0.);
        if (surface.w > 0.) {
          vec3 plain = diffuseColor.rgb, deep = plain * vec3(.60, .47, .55), warm = min(vec3(1.), plain * 1.24 + vec3(.05, .032, .008));
          float broad = fNoise(vSpot * 2.7 + 3.), fine = fNoise(vSpot * 15.);
          plain = mix(plain, deep, surface.w * smoothstep(.48, .86, broad));
          plain = mix(plain, warm, surface.w * (1. - smoothstep(.16, .5, broad)));
          plain = mix(plain, warm, detail * surface.w * smoothstep(.56, .86, fine));
          if (madeOf == F_SHELL) {
            plain *= mix(1., mix(.76, 1., fPits(vSpot * 13.)), detail);
            plain = mix(plain, warm * 1.08, .5 * (1. - smoothstep(.16, .30, distance(fract(vSpot * 5.3), vec3(.5) + .3 * (fHash(floor(vSpot * 5.3)) - .5)))));
          }
          if (madeOf == F_BARK || madeOf == F_HUSK || madeOf == F_WOOD || madeOf == F_BEAMX || madeOf == F_BEAMZ)
            plain = mix(plain, deep, .55 * smoothstep(.45, .8, fNoise(fGrain(vSpot, madeOf))));
          if (madeOf == F_RUST) plain = mix(plain, vec3(.34, .115, .035), smoothstep(.4, .62, fNoise(vSpot * 9.) * .6 + fNoise(vSpot * 41.) * .4));
          if (madeOf == F_FEATHER) plain *= mix(1., 1.02 - .04 * scales.y - .09 * (1. - smoothstep(0., .4, scales.x)), detail);
          if (madeOf == F_FISH) plain *= mix(1., .72 + .5 * scales.y - .35 * smoothstep(.55, .95, scales.x), detail);
          diffuseColor.rgb = plain;
        }
        diffuseColor.rgb *= 1. - .2 * uWet * (1. - surface.y);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(surface.x * (.82 + .36 * fNoise(vSpot * 9.)) * (1. - .55 * uWet), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = surface.y;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (surface.z > 0. && detail > 0.) {
          vec3 across = dFdx(vSpot), down = dFdy(vSpot), sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          float here = fRelief(vSpot, madeOf), depth = surface.z * detail * length(sx) / max(length(across), 1e-6);
          float hx = (fRelief(vSpot + across, madeOf) - here) * depth, hy = (fRelief(vSpot + down, madeOf) - here) * depth;
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float facing = dot(sx, r1);
          normal = normalize(abs(facing) * normal - sign(facing) * (hx * r1 + hy * r2));
        }`)
      .replace('#include <opaque_fragment>', `
        {
          // A soft beach sky to reflect: warm sand below, a bright horizon, blue overhead.
          vec3 toEye = normalize(vViewPosition);
          float face = clamp(dot(normal, toEye), 0., 1.), up = dot(reflect(-toEye, normal), viewMatrix[1].xyz);
          float soft = mix(.05, .75, roughnessFactor);
          vec3 around = mix(vec3(.60, .47, .30), vec3(.50, .74, 1.), smoothstep(-soft, soft, up));
          around += vec3(.52, .47, .38) * (1. - smoothstep(0., .24 + soft, abs(up - .22)));
          float grazing = pow(1. - face, 5.);
          vec3 mirror = mix(vec3(.045 + .75 * grazing * (1. - roughnessFactor)), diffuseColor.rgb * (1. + .5 * grazing), metalnessFactor);
          float daylight = clamp(dot(irradiance, vec3(.3, .5, .2)), .03, 1.5);
          if (madeOf == F_VINYL) {
            // Light catches the grooves as two bow ties that stay put while the record turns under them.
            float r = length(vSpot.xy), pressed = smoothstep(.172, .186, r) * (1. - smoothstep(.438, .45, r));
            vec3 along = normalize(vRound + vec3(1e-5));
            float sheen = 0.;
            #if NUM_DIR_LIGHTS > 0
              float a = dot(along, normalize(directionalLights[0].direction + toEye));
              sheen += .62 * pow(max(0., 1. - a * a), 70.);
            #endif
            float b = dot(along, normalize(viewMatrix[1].xyz * 1.2 + toEye));
            sheen += .34 * pow(max(0., 1. - b * b), 150.);
            float close = 1. - smoothstep(.002, .009, fwidth(r)), track = .5 + .5 * sin(r * 640.);
            float songs = .55 + .75 * fNoise(vec3(r * 46., 2., 5.));
            for (int i = 0; i < 4; i++) songs *= 1. - .8 * (1. - smoothstep(.0015, .004, abs(r - .235 - float(i) * .052)));
            sheen *= songs * mix(1., .62 + .7 * track, close);
            vec3 glint = mix(vec3(1., .94, .88), diffuseColor.rgb * 2.2 + .12, step(.25, diffuseColor.r));
            outgoingLight += glint * sheen * pressed * daylight;
            outgoingLight += around * (.02 + .5 * grazing) * (1. - pressed) * daylight;
          } else if (madeOf == F_SIGN) {
            outgoingLight = mix(outgoingLight, diffuseColor.rgb, .62) + around * (.05 + .35 * grazing);
          } else if (madeOf == F_GLOW) {
            outgoingLight = diffuseColor.rgb * (1.15 + .5 * face);
          } else if (madeOf == F_CHROME) {
            // Chrome lives on contrast: a dark band of ground right under a bright horizon.
            vec3 room = mix(vec3(.10, .085, .075), vec3(.46, .68, .96), smoothstep(-.03, .03, up));
            room = mix(room, vec3(.62, .52, .40), (1. - smoothstep(-.7, -.12, up))) + vec3(.85, .82, .76) * (1. - smoothstep(0., .22, abs(up - .1))) * step(0., up);
            outgoingLight = outgoingLight * .5 + room * diffuseColor.rgb * daylight * 1.1;
          } else if (madeOf == F_PAINT) {
            float flake = fNear * step(.965, fHash(floor(vSpot * 900.)));
            outgoingLight *= .82 + .3 * face;
            outgoingLight += diffuseColor.rgb * flake * .9 * daylight;
            vec3 coat = mix(vec3(.16, .13, .11), vec3(.55, .78, 1.05), smoothstep(-.06, .06, up)) + vec3(.7, .66, .56) * (1. - smoothstep(0., .16, abs(up - .1)));
            outgoingLight += coat * (.055 + .8 * grazing) * daylight;
          } else outgoingLight += around * mirror * daylight * (1. - .7 * roughnessFactor);
          if (madeOf >= F_CLOTH && madeOf <= F_WOOL) outgoingLight += (diffuseColor.rgb * .8 + .06) * (madeOf == F_SATIN ? .25 : .55) * pow(1. - face, 2.5) * daylight;
          #if NUM_DIR_LIGHTS > 0
            if (madeOf == F_PETAL || madeOf == F_FEATHER) outgoingLight += diffuseColor.rgb * diffuseColor.rgb * .3 * directionalLights[0].color * max(0., dot(-normal, directionalLights[0].direction));
            if (madeOf == F_SNOW) outgoingLight += fNear * step(.985, fHash(floor(vSpot * 260.) + floor(toEye * 9.))) * directionalLights[0].color * .5;
            if (madeOf == F_BAKED || madeOf == F_FRUIT) outgoingLight += diffuseColor.rgb * vec3(1., .55, .3) * .1 * directionalLights[0].color * pow(1. - face, 2.);
          #endif
          if (madeOf == F_FISH) outgoingLight += (.5 + .5 * cos(6.283 * (vec3(0., .33, .67) + 1.3 * face + scales.y * .2))) * .06 * daylight;
        }
        #include <opaque_fragment>`);
  };
  return material;
}

/** Clear or tinted glass, plastic domes and bottles: you see through the middle and the sky catches the rim. */
export function glassMaterial(color: T.ColorRepresentation = 0xdff3ff, body = .1): T.MeshStandardMaterial {
  const material = new T.MeshStandardMaterial({ color, roughness: .05, transparent: true, opacity: body, depthWrite: false, side: T.DoubleSide });
  material.name = 'living-glass';
  material.customProgramCacheKey = () => 'living-glass';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      float face = clamp(abs(dot(normal, toEye)), 0., 1.), up = dot(reflect(-toEye, normal), viewMatrix[1].xyz);
      float rim = pow(1. - face, 3.), daylight = clamp(dot(irradiance, vec3(.3, .5, .2)), .04, 1.5);
      // A tall soft window and a small one opposite, the way glass is painted.
      float window = smoothstep(.55, .62, up) * (1. - smoothstep(.8, .88, up));
      vec3 sky = mix(vec3(.5, .42, .32), vec3(.68, .87, 1.08), smoothstep(-.2, .2, up)) * daylight;
      float shine = clamp(.06 + .72 * rim + .3 * window, 0., 1.), spark = clamp(dot(reflectedLight.directSpecular, vec3(.4)), 0., 1.);
      outgoingLight = mix(outgoingLight * 1.3, sky, shine) + reflectedLight.directSpecular;
      diffuseColor.a = clamp(opacity + shine * .75 + spark, 0., 1.);
      #include <opaque_fragment>`);
  };
  return material;
}
