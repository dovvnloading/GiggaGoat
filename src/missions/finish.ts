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
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type Finish = keyof typeof FINISHES;
const NAMES = Object.keys(FINISHES) as Finish[];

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
float fRelief(vec3 p, int kind) {
  if (kind == F_SHELL) return .55 * fNoise(p * 6.) + .5 * fPits(p * 13.) + .13 * fNoise(p * 44.);
  if (kind == F_BARK || kind == F_HUSK || kind == F_WOOD) return .8 * fNoise(p * vec3(24., 2.6, 24.)) + .3 * fNoise(p * 17.);
  if (kind == F_STONE) return .7 * fNoise(p * 15.) + .4 * fPits(p * 24.);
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
    shader.vertexShader = 'attribute float finish;\nvarying float vFinish;\nvarying vec3 vSpot;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;\nvSpot = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int madeOf = clamp(int(vFinish + .5), 0, ${NAMES.length - 1});
        vec4 surface = FINISHES[madeOf];
        float footprint = length(fwidth(vSpot)), detail = 1. - smoothstep(.02, .085, footprint);
        if (surface.w > 0.) {
          vec3 plain = diffuseColor.rgb, deep = plain * vec3(.60, .47, .55), warm = min(vec3(1.), plain * 1.24 + vec3(.05, .032, .008));
          float broad = fNoise(vSpot * 2.7 + 3.), fine = fNoise(vSpot * 15.);
          plain = mix(plain, deep, surface.w * smoothstep(.48, .86, broad));
          plain = mix(plain, warm, surface.w * smoothstep(.5, .16, broad));
          plain = mix(plain, warm, detail * surface.w * smoothstep(.56, .86, fine));
          if (madeOf == F_SHELL) {
            plain *= mix(1., mix(.76, 1., fPits(vSpot * 13.)), detail);
            plain = mix(plain, warm * 1.08, .5 * smoothstep(.30, .16, distance(fract(vSpot * 5.3), vec3(.5) + .3 * (fHash(floor(vSpot * 5.3)) - .5))));
          }
          if (madeOf == F_BARK || madeOf == F_HUSK || madeOf == F_WOOD)
            plain = mix(plain, deep, .55 * smoothstep(.45, .8, fNoise(vSpot * vec3(24., 2.6, 24.))));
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
          outgoingLight += around * mirror * daylight * (1. - .7 * roughnessFactor);
        }
        #include <opaque_fragment>`);
  };
  return material;
}
