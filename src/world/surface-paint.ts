import * as THREE from 'three';
import { clamp, GradientNoise, hashString, smoothstep } from './random';
import { groundGrainTexture } from './ground-kit-grain';
import type { IslandData } from './types';
import { DOWNTOWN_FINISH_GLSL } from './material-detail';

const MAP_RESOLUTION = 256;
/** The software renderer samples the same authored masks as the terrain shaders. */
export const surfacePaintMaps = new WeakMap<THREE.Material, {
  kind: 'road' | 'lawn'; data: Uint8Array; samples: number; width: number; cx: number; cz: number;
}>();
type ToonShader = Parameters<THREE.MeshToonMaterial['onBeforeCompile']>[0];

function filteredPaint(data: Uint8Array, format: THREE.PixelFormat): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, MAP_RESOLUTION, MAP_RESOLUTION, format);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** World-space patches across the island, filtered at distance with no repeating grain. */
export function paintAsphalt(material: THREE.MeshToonMaterial, island: IslandData): void {
  const noise = new GradientNoise(hashString(String(island.seed) + ':asphalt-wear'));
  const data = new Uint8Array(MAP_RESOLUTION * MAP_RESOLUTION);
  for (let z = 0; z < MAP_RESOLUTION; z++) for (let x = 0; x < MAP_RESOLUTION; x++) {
    const u = (x + .5) / MAP_RESOLUTION * 600, v = (z + .5) / MAP_RESOLUTION * 600;
    const wear = .52 + noise.sample(u / 12.4, v / 11.8) * .46 +
      noise.sample(u / 4.9 + 4.2, v / 4.5 - 6.2) * .14;
    data[z * MAP_RESOLUTION + x] = Math.round(clamp(wear, 0, 1) * 255);
  }
  const map = filteredPaint(data, THREE.RedFormat);
  const grain = groundGrainTexture();
  surfacePaintMaps.set(material, { kind: 'road', data, samples: MAP_RESOLUTION,
    width: island.size, cx: 0, cz: 0 });
  material.addEventListener('dispose', () => { map.dispose(); grain.dispose(); });
  material.onBeforeCompile = shader => {
    shader.uniforms['uRoadGrain'] = { value: grain };
    shader.uniforms['uAsphaltWear'] = { value: map };
    shader.uniforms['uAsphaltMapScale'] = { value: 1 / island.size };
    shader.uniforms['uAsphaltEdgeScale'] = { value: 600 / island.size };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
attribute vec2 roadCrossSection;
varying vec2 vAsphaltXZ;
varying vec2 vAsphaltSection;`,
    ).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vAsphaltXZ = (modelMatrix * vec4(transformed, 1.0)).xz;
vAsphaltSection = roadCrossSection;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform sampler2D uAsphaltWear, uRoadGrain;
uniform float uAsphaltMapScale;
uniform float uAsphaltEdgeScale;
varying vec2 vAsphaltXZ;
varying vec2 vAsphaltSection;`,
    ).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
float asphaltWear = texture2D(uAsphaltWear, vAsphaltXZ * uAsphaltMapScale + 0.5).r;
float metresToRoadEdge = (1.0 - abs(vAsphaltSection.x)) *
  vAsphaltSection.y * uAsphaltEdgeScale;
float shoulder = 1.0 - smoothstep(0.10, 1.03, metresToRoadEdge);
float contact = 1.0 - smoothstep(0.04, 0.29, metresToRoadEdge);
vec2 streetMetres = vAsphaltXZ * uAsphaltEdgeScale;
float chips = texture2D(uRoadGrain, streetMetres * .37).a - .5;
float wheel = 1.0 - smoothstep(.08, .34, abs(abs(vAsphaltSection.x) - .51));
diffuseColor.rgb *= mix(0.88, 1.08, asphaltWear) * (.99 + chips * .17 - wheel * .043);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.28,.254,.203) * (1.0 + chips * .35),
  (1.0 - smoothstep(.05, .30, metresToRoadEdge)) * .62);
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.98, 0.94, 0.86), shoulder);
diffuseColor.rgb *= 1.0 - 0.15 * contact;`,
    );
  };
}

export function paintTrail(material: THREE.MeshToonMaterial, scale: number): void {
  material.onBeforeCompile = shader => {
    shader.uniforms['uTrailScale'] = { value: 1 / scale };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
attribute float trailAcross;
varying float vTrailAcross;
varying vec2 vTrailPosition;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vTrailAcross = trailAcross;
vTrailPosition = position.xz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTrailScale;
varying float vTrailAcross;
varying vec2 vTrailPosition;`).replace('#include <color_fragment>', `#include <color_fragment>
vec2 metres = vTrailPosition * uTrailScale;
float edge = smoothstep(.42, .98, abs(vTrailAcross) + .055 * sin(metres.x * .85 + metres.y * .6));
edge *= smoothstep(11.0, 17.0, length(metres));
float highland = 1.0 - smoothstep(92.0, 125.0, length(metres));
vec3 tread = mix(vec3(.46,.334,.194), vec3(.48,.382,.267), highland);
diffuseColor.rgb = mix(diffuseColor.rgb, tread, .59 * (1.0 - edge));
diffuseColor.rgb *= mix(vec3(1.0), vec3(.89,.91,.80), edge);
float caveWall = (1.0 - smoothstep(7.0, 15.0, length(metres - vec2(57.0, 2.0)))) *
  (1.0 - smoothstep(.25, .64, abs(dot(normalize(vNormal), viewMatrix[1].xyz))));
vec3 stone = vec3(.37, .353, .323) * (.80 + .18 * sin(metres.x * 2.8 + metres.y * 3.3));
diffuseColor.rgb = mix(diffuseColor.rgb, stone, .84 * caveWall);`);
  };
}

export function makeVillageGroundPaint(island: IslandData, material?: THREE.Material): {
  map: THREE.DataTexture; apply(shader: ToonShader): void;
} {
  const village = island.pois.find(poi => poi.id === 'hoofington')!.center;
  const scale = island.size / 600, width = 114 * scale;
  const footprints = island.props.filter(prop => prop.poiId === 'hoofington' &&
    (prop.kind === 'house' || prop.kind === 'cottage')).map(prop => ({
    position: prop.transform.position, cos: Math.cos(prop.transform.rotationY),
    sin: Math.sin(prop.transform.rotationY),
    // The authored fitted houses retain about 92% of the descriptor footprint.
    halfX: prop.size.x * .46, halfZ: prop.size.z * .46,
  }));
  const noise = new GradientNoise(hashString(String(island.seed) + ':hoofington-lawn'));
  const data = new Uint8Array(MAP_RESOLUTION * MAP_RESOLUTION * 2);
  for (let z = 0; z < MAP_RESOLUTION; z++) for (let x = 0; x < MAP_RESOLUTION; x++) {
    const dx = ((x + .5) / MAP_RESOLUTION - .5) * width;
    const dz = ((z + .5) / MAP_RESOLUTION - .5) * width;
    const wx = village.x + dx, wz = village.z + dz;
    let contact = 0;
    for (const { position, cos, sin, halfX, halfZ } of footprints) {
      const relativeX = wx - position.x, relativeZ = wz - position.z;
      const wallX = Math.abs(relativeX * cos - relativeZ * sin) - halfX;
      const wallZ = Math.abs(relativeX * sin + relativeZ * cos) - halfZ;
      const metres = Math.hypot(Math.max(0, wallX), Math.max(0, wallZ)) / scale;
      contact = Math.max(contact, 1 - smoothstep(.05, 1.45, metres));
    }
    const neighbourhood = 1 - smoothstep(.36, .49, Math.max(Math.abs(dx), Math.abs(dz)) / width);
    const lawn = noise.sample(dx / (9.7 * scale), dz / (11.8 * scale)) * neighbourhood;
    const at = (z * MAP_RESOLUTION + x) * 2;
    data[at] = Math.round(contact * neighbourhood * 255);
    data[at + 1] = Math.round(clamp(.5 + lawn * .62, 0, 1) * 255);
  }
  const map = filteredPaint(data, THREE.RGFormat);
  if (material) surfacePaintMaps.set(material, { kind: 'lawn', data, samples: MAP_RESOLUTION,
    width, cx: village.x, cz: village.z });
  return {
    map,
    apply(shader): void {
      shader.uniforms['uVillageGroundPaint'] = { value: map };
      shader.uniforms['uVillagePaintBounds'] = { value: new THREE.Vector3(village.x, village.z, 1 / width) };
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uVillageGroundPaint;
uniform vec3 uVillagePaintBounds;`,
      ).replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 villagePaintUV = (vWorld.xz - uVillagePaintBounds.xy) * uVillagePaintBounds.z + 0.5;
if (all(greaterThan(villagePaintUV, vec2(0.0))) && all(lessThan(villagePaintUV, vec2(1.0)))) {
  vec2 villagePaint = texture2D(uVillageGroundPaint, villagePaintUV).rg;
  diffuseColor.rgb *= 1.0 + (villagePaint.g - 0.5) * vec3(0.26, 0.31, 0.21);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.70, 0.73, 0.63), villagePaint.r);
}`,
      );
    },
  };
}

const PAINTED_JOINT = `
// Fade the drawn joint as its projected spacing approaches a pixel.
float paintedJoint(float position, float width) {
  float aa = max(fwidth(position), 0.004);
  float distanceToJoint = abs(fract(position + 0.5) - 0.5);
  return (1.0 - smoothstep(width, width + aa, distanceToJoint)) *
    (1.0 - smoothstep(0.10, 0.30, aa));
}`;

export function paintHoofingtonFacades(material: THREE.MeshToonMaterial, scale: number,
  night: { value: number } = { value: 0 }): void {
  material.onBeforeCompile = shader => {
    shader.uniforms['uFacadeScale'] = { value: 1 / scale };
    shader.uniforms.uStreetNight = night;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 hoofingtonFacade;
attribute vec3 windowGlass;
varying vec3 vPane;
varying vec4 vHoofingtonFacade;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vHoofingtonFacade = hoofingtonFacade;
vPane = windowGlass;
#ifdef USE_INSTANCING
  vec2 address = instanceMatrix[3].xz;
#else
  vec2 address = vec2(0.);
#endif
if (windowGlass.z > .5) vPane.z = 1.0 + fract(windowGlass.z + dot(address,vec2(.1351,.2837)));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float uFacadeScale, uStreetNight;
varying vec3 vPane;
varying vec4 vHoofingtonFacade;
${PAINTED_JOINT}`).replace('#include <color_fragment>', `#include <color_fragment>
vec3 roomGlow = vec3(0.);
float facadeStyle = vHoofingtonFacade.w;
vec3 localM = vHoofingtonFacade.xyz * uFacadeScale;
float footprint = max(length(dFdx(localM)),length(dFdy(localM)));
float nearPaint = 1. - smoothstep(.055,.21,footprint);
if (vPane.z > .99) {
  vec2 pane = vPane.xy;
  float tenant = fract(vPane.z);
  float aa = max(.002,max(fwidth(pane.x),fwidth(pane.y)));
  float clearPane = 1. - smoothstep(.06,.22,aa);
  vec3 eye = normalize(vViewPosition), n = normalize(vNormal);
  float facing = abs(dot(eye,n));
  vec2 inside = pane - .075 * vec2(dot(eye,cross(viewMatrix[1].xyz,n)),dot(eye,viewMatrix[1].xyz));
  float inset = min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y));
  float edge = smoothstep(.0,.105+aa,inset);
  // Tied-back fabric sits behind the glass and the projecting sash.
  float folds = .5 + .5*cos(inside.x*58.);
  float drape = smoothstep(.38,.40+aa,abs(inside.x-.5) + .22*pow(abs(inside.y-.4),1.45));
  float blind = smoothstep(.93-.32*tenant-aa,.94-.32*tenant,inside.y);
  float fabric = max(drape*step(.31,tenant),blind*step(.14,tenant))*clearPane;
  vec3 cloth = mix(vec3(.49,.24,.15),vec3(.88,.62,.34),tenant)*(.75+.25*folds);
  vec3 room = mix(vec3(.046,.105,.15),cloth,fabric);
  float skyline = smoothstep(.23,.72,pane.y+.27*(pane.x-.5));
  float streak = smoothstep(.86,.94,cos(9.*pane.x-5.*pane.y+tenant*4.))*clearPane;
  vec3 glass = mix(vec3(.07,.22,.29),vec3(.34,.66,.84),skyline);
  vec3 surface = mix(room,glass,.32+.51*pow(max(0.,1.-facing),2.))+vec3(.08,.10,.12)*streak;
  float sash = (1.-smoothstep(.009,.016+aa,abs(pane.x-.5)))*clearPane;
  diffuseColor.rgb = mix(surface * mix(.55,1.,edge),vec3(.77,.65,.46),sash*.85);
  float occupied = smoothstep(.08+tenant*.57,.24+tenant*.57,uStreetNight)*step(.21,tenant);
  roomGlow = occupied * mix(vec3(.89,.38,.10),vec3(1.,.68,.31),tenant) *
    (1.-sash*.88) * (.53+.47*edge) * (1.-.54*fabric);
} else if (facadeStyle > 0.5 && facadeStyle < 3.5) {
  vec3 metres = vHoofingtonFacade.xyz * uFacadeScale;
  float wall = 1.0 - smoothstep(0.12, 0.35, abs(dot(normalize(vNormal), viewMatrix[1].xyz)));
  float along = metres.x + metres.z * 0.82;
  float weathering = 0.5 + 0.5 * sin(along * 0.81 + metres.y * .58) *
    cos(along * 1.04 - metres.y * .47);
  float footing = 1.0 - smoothstep(0.14, 0.82, metres.y);
  float siding = 0.0;
  if (facadeStyle < 1.5) {
    // Offset laps, dark undercuts and a catching edge on the clay roofs.
    float clay = smoothstep(.15,.35,diffuseColor.r-diffuseColor.g)*(1.-wall);
    float row = metres.y/.245;
    vec3 slope = cross(dFdx(metres),dFdy(metres));
    float ridge = abs(slope.x)>abs(slope.z) ? metres.z : metres.x;
    float tile = ridge/.49 + mod(floor(row),2.)*.5;
    float tileTone = fract(floor(tile)*.318+floor(row)*.711);
    float seam = paintedJoint(row,.036)+.65*paintedJoint(tile,.022);
    diffuseColor.rgb *= 1. + clay*nearPaint*(.20*(tileTone-.5)-.28*seam+.12*paintedJoint(row-.11,.038));
    // Soft plaster wash and low foundation courses. Dark doors/roofs and blue
    // glass retain their baked palette.
    wall *= smoothstep(0.23, 0.48, dot(diffuseColor.rgb, vec3(0.21, 0.72, 0.07))) *
      smoothstep(-0.02, 0.12, diffuseColor.r - diffuseColor.b);
    float board = metres.y/.36;
    diffuseColor.rgb *= 1.+wall*nearPaint*(.06*fract(board)-.085*paintedJoint(board,.024));
    float course = metres.y / 0.30;
    float stagger = mod(floor(course), 2.0) * 0.5;
    siding = (paintedJoint(course, 0.035) +
      paintedJoint(along / 0.85 + stagger, 0.025) * 0.65) * footing;
  } else if (facadeStyle < 2.5) {
    // The barn atlas also supplies ivory trim. Shade only the red board faces.
    float redContrast = (diffuseColor.r - max(diffuseColor.g, diffuseColor.b)) /
      max(0.01, diffuseColor.r);
    wall *= smoothstep(0.20, 0.48, redContrast) * smoothstep(0.10, 0.25, diffuseColor.r);
    siding = paintedJoint(along / 0.54, 0.032);
    float plank = floor(along/.54);
    diffuseColor.rgb *= 1.+wall*nearPaint*(.15*(fract(plank*.618)-.5)-.19*siding+
      .048*sin(along*39.+.7*sin(metres.y*1.27+plank)));
  } else {
    float course = metres.y/.64;
    float seam = paintedJoint(along/1.22+mod(floor(course),2.)*.5,.014);
    diffuseColor.rgb *= 1.-wall*nearPaint*.16*max(seam,paintedJoint(course,.023));
    // Courses on mill masonry and subtle ring seams on the silo.
    siding = paintedJoint(metres.y / 0.64, 0.024) *
      (0.32 + 0.68 * (1.0 - smoothstep(1.5, 4.0, metres.y)));
  }
  vec3 footingTint = mix(vec3(1.0), vec3(0.78, 0.74, 0.67), footing * (0.45 + 0.55 * weathering));
  diffuseColor.rgb *= mix(vec3(1.0), footingTint * (0.98 + 0.04 * weathering - 0.09 * siding), wall);
}
${DOWNTOWN_FINISH_GLSL}`).replace('#include <opaque_fragment>', `
outgoingLight += roomGlow;
#include <opaque_fragment>`);
  };
}

export function paintHoofingtonVerge(material: THREE.MeshToonMaterial, scale: number): void {
  material.onBeforeCompile = shader => {
    shader.uniforms['uVergeScale'] = { value: 1 / scale };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 hoofingtonVerge;
varying vec2 vVergeSection;
varying vec2 vVergeXZ;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vVergeSection = hoofingtonVerge;
vVergeXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float uVergeScale;
varying vec2 vVergeSection;
varying vec2 vVergeXZ;
${PAINTED_JOINT}`).replace('#include <color_fragment>', `#include <color_fragment>
if (vVergeSection.y > 0.5) {
  vec2 paving = vVergeXZ * uVergeScale;
  float slab = paving.y / 2.35;
  float slabTone = 0.5 + 0.5 * sin(floor(slab) * 2.31 + paving.x * 0.24);
  float wash = mix(0.5, slabTone, 1.0 - smoothstep(0.14, 0.45, fwidth(slab)));
  float shoulder = 1.0 - smoothstep(0.01, 0.16, min(vVergeSection.x, 1.0 - vVergeSection.x));
  float joint = paintedJoint(slab, 0.011);
  diffuseColor.rgb *= mix(0.88, 1.04, wash);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.89, 0.85, 0.76),
    shoulder * (vVergeSection.y < 1.5 ? 0.66 : 0.25));
  diffuseColor.rgb *= 1.0 - 0.15 * joint;
}`);
  };
}
