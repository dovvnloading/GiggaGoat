import * as THREE from 'three';

/**
 * The follow camera never moves for scenery. Instead, anything standing in the
 * sight line between the lens and the goat (walls, roofs, trees, props, people)
 * dissolves with a screen-door dither so the goat stays in view. Floors, roads
 * and decks below the goat stay solid, as does anything marked `GG_KEEP_SOLID`
 * (the terrain and the player's own goat). Shadow passes are untouched, so hidden scenery still casts shade.
 *
 * Three's built-in lit/basic materials all include the clipping chunk at the
 * start of their fragment shader, so one chunk edit covers every world mesh,
 * every instanced batch and every streamed GLB without patching materials.
 * The uniforms are typed arrays: `UniformsUtils.clone` shares them by reference,
 * so one per-frame write reaches every program.
 */
const inverseProjection = new Float32Array(16);
/** Target in view space (xyz) and strength (w). */
const sight = new Float32Array(4);
/** Drawing-buffer width, height, sight-line radius, stop distance before the target. */
const shape = new Float32Array(4);
/** World up in view space (xyz) and the lens clearance (w). */
const lens = new Float32Array(4);

const SHADERS = ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'matcap'] as const;

const PARS = `
#if !defined( DEPTH_PACKING ) && !defined( DISTANCE ) && !defined( GG_KEEP_SOLID )
#define GG_SIGHT_CUTOUT
uniform mat4 ggSightProjection;
uniform vec4 ggSight;
uniform vec4 ggSightShape;
uniform vec4 ggSightLens;
#endif
`;

const CUT = `
#ifdef GG_SIGHT_CUTOUT
if ( ggSight.w > 0.0 ) {
  vec4 ggClip = ggSightProjection * vec4( gl_FragCoord.xy / ggSightShape.xy * 2.0 - 1.0, gl_FragCoord.z * 2.0 - 1.0, 1.0 );
  vec3 ggPoint = ggClip.xyz / ggClip.w;
  float ggLength = max( length( ggSight.xyz ), 1e-3 );
  vec3 ggAxis = ggSight.xyz / ggLength;
  float ggAlong = dot( ggPoint, ggAxis );
  float ggReach = ggLength - ggSightShape.w;
  float ggOff = length( ggPoint - ggAxis * ggAlong );
  float ggCover = ( 1.0 - smoothstep( ggSightShape.z * 0.7, ggSightShape.z, ggOff ) ) * step( 0.0, ggAlong ) *
    ( 1.0 - smoothstep( ggReach - ggSightShape.z * 0.25, ggReach, ggAlong ) );
  vec3 ggFacing = normalize( cross( dFdx( ggPoint ), dFdy( ggPoint ) ) );
  if ( abs( dot( ggFacing, ggSightLens.xyz ) ) > 0.72 && dot( ggPoint - ggSight.xyz, ggSightLens.xyz ) < 0.0 ) ggCover = 0.0;
  ggCover = max( ggCover, 1.0 - smoothstep( ggSightLens.w * 0.5, ggSightLens.w, -ggPoint.z ) );
  if ( ggCover * ggSight.w > fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard;
}
#endif
`;

let installed = false;

/** Install once, before the first material compiles. */
export function installSightCutout(): void {
  if (installed) return;
  installed = true;
  THREE.ShaderChunk.clipping_planes_pars_fragment += PARS;
  THREE.ShaderChunk.clipping_planes_fragment = CUT + THREE.ShaderChunk.clipping_planes_fragment;
  for (const id of SHADERS) {
    Object.assign(THREE.ShaderLib[id]!.uniforms, {
      ggSightProjection: { value: inverseProjection },
      ggSight: { value: sight },
      ggSightShape: { value: shape },
      ggSightLens: { value: lens },
    });
  }
}

/** Keep a material fully drawn even in the sight line. */
export function keepSolid(material: THREE.Material): void {
  material.defines = { ...material.defines, GG_KEEP_SOLID: '' };
  material.needsUpdate = true;
}

export interface SightLine {
  /** World-space point the camera frames. */
  target: THREE.Vector3;
  /** Sight-line radius in metres. */
  radius: number;
  /** Distance before the target where the cut ends, so the subject itself stays solid. */
  margin: number;
  /** Anything nearer than this to the lens dissolves. */
  lens: number;
}

const point = new THREE.Vector3();
const up = new THREE.Vector3();

/** Aim the cut for the next render. Pass null to draw everything solid. */
export function aimSightCutout(camera: THREE.PerspectiveCamera, width: number, height: number,
  line: SightLine | null): void {
  if (!line || !(width > 0) || !(height > 0)) {
    sight[3] = 0;
    return;
  }
  camera.updateMatrixWorld();
  inverseProjection.set(camera.projectionMatrixInverse.elements);
  point.copy(line.target).applyMatrix4(camera.matrixWorldInverse);
  up.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
  sight[0] = point.x; sight[1] = point.y; sight[2] = point.z; sight[3] = 1;
  shape[0] = width; shape[1] = height; shape[2] = line.radius; shape[3] = line.margin;
  lens[0] = up.x; lens[1] = up.y; lens[2] = up.z; lens[3] = line.lens;
}

/** Test hook: the current shared uniform values. */
export const sightCutoutState = { inverseProjection, sight, shape, lens } as const;
