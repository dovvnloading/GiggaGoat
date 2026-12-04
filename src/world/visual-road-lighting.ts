import * as THREE from 'three';
import { WORLD_LOD } from './lod';
import { copperClaw } from './copper-claw';
import { BOOK_SWAP_OFFSET, fixtureGeometry } from './verge-lamp-art';
import { FIXTURES, type LampStyle, type VergeLamp } from './verge-lamps';
import type { IslandData, Vec3 } from './types';

/** The CPU rasterizer samples the same field at surface vertices. */
export const roadLampFields = new WeakMap<
  THREE.Material,
  {
    data: Uint8Array;
    samples: number;
    size: number;
    night: { value: number };
  }
>();

interface Emitter extends Vec3 {
  base: number;
  radius: number;
  color: THREE.Color;
  intensity?: number;
}
const CCT: Record<LampStyle, number> = {
  village: 0xffc17c,
  market: 0xffddaa,
  harbor: 0xffc996,
  works: 0xffe8c4,
  trail: 0xffb86e,
};

function lightField(island: IslandData, emitters: Emitter[]) {
  const n = 512,
    texels = new Uint8Array(n * n * 4),
    scale = island.size / 600;
  for (const lamp of emitters) {
    const tx = (lamp.x / island.size + 0.5) * n - 0.5,
      tz = (lamp.z / island.size + 0.5) * n - 0.5;
    const rad = (lamp.radius * n) / island.size;
    for (let z = Math.max(0, Math.floor(tz - rad)); z <= Math.min(n - 1, tz + rad); z++) {
      for (let x = Math.max(0, Math.floor(tx - rad)); x <= Math.min(n - 1, tx + rad); x++) {
        const r2 = ((x - tx) ** 2 + (z - tz) ** 2) / (rad * rad);
        if (r2 >= 1) continue;
        const energy = (1 - r2) ** 2 / (1 + 3 * r2);
        const i = (z * n + x) * 4,
          strength = Math.min(255, Math.round(255 * energy * (lamp.intensity ?? 1)));
        if (strength <= texels[i]!) continue;
        texels[i] = strength;
        texels[i + 1] = Math.round(strength * lamp.color.g);
        texels[i + 2] = Math.round(strength * lamp.color.b);
        texels[i + 3] = THREE.MathUtils.clamp(Math.round((lamp.base / scale + 8) * 1.6), 0, 255);
      }
    }
  }
  const map = new THREE.DataTexture(texels, n, n);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Small enamel signs share an atlas. The book cupboard and shift board face the pavement. */
function makeNotices(lamps: VergeLamp[], scale: number): THREE.Mesh | undefined {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#f5e4bd';
  ctx.fillRect(0, 0, 512, 512);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3b5549';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#fff2d3';
  ctx.font = 'bold 65px Georgia';
  ctx.fillText('BOOK SWAP', 256, 50);
  ctx.fillStyle = '#294c53';
  ctx.fillRect(0, 112, 512, 94);
  ctx.fillStyle = '#fff1cc';
  ctx.font = 'bold 53px sans-serif';
  ctx.fillText('SHIFT ROTA', 256, 160);
  ctx.fillStyle = '#a15a39';
  ctx.fillRect(26, 234, 460, 5);
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('WORKS  /  QUAY', 256, 274);
  ctx.strokeStyle = '#467675';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(80, 325);
  ctx.lineTo(214, 325);
  ctx.lineTo(285, 374);
  ctx.lineTo(432, 374);
  ctx.stroke();
  for (const [x, y] of [
    [80, 325],
    [214, 325],
    [285, 374],
    [432, 374],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, 2 * Math.PI);
    ctx.fillStyle = '#467675';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, 2 * Math.PI);
    ctx.fillStyle = '#ffebbe';
    ctx.fill();
  }
  ctx.fillStyle = '#344f52';
  ctx.font = 'bold 31px sans-serif';
  ctx.fillText('DAYS  /  NELL', 256, 435);
  ctx.font = '26px sans-serif';
  ctx.fillText('NIGHTS  /  FINN', 256, 479);
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (const l of lamps) {
    if (!l.ornament || (l.style !== 'village' && l.style !== 'works')) continue;
    const book = l.style === 'village';
    const x = book ? 0.432 + BOOK_SWAP_OFFSET : 0.24,
      y = book ? 1.785 : 1.62,
      w = book ? 0.68 : 0.45,
      h = book ? 0.14 : 0.67;
    const base = xyz.length / 3,
      c = Math.cos(l.yaw),
      s = Math.sin(l.yaw);
    for (const [side, up] of [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      const z = (side * w) / 2;
      xyz.push(
        l.foot.x + (c * x + s * z) * scale,
        l.foot.y + (y + (up * h) / 2) * scale,
        l.foot.z + (-s * x + c * z) * scale,
      );
    }
    const top = book ? 1 : 1 - 112 / 512,
      bottom = book ? 1 - 96 / 512 : 0;
    uv.push(0, bottom, 1, bottom, 1, top, 0, top);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshLambertMaterial({ map });
  material.addEventListener('dispose', () => map.dispose());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'community-lamp-notices';
  return mesh;
}

export function buildRoadLighting(island: IslandData, playable: boolean) {
  const group = new THREE.Group();
  group.name = 'island-road-lighting';
  const scale = island.size / 600,
    lamps = island.vergeLamps ?? [];
  const night = { value: 0 },
    emitters: Emitter[] = [];
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLamplight = night;
    shader.vertexShader =
      'attribute float litGlass; varying float vGlass;\n' +
      shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvGlass=litGlass;');
    shader.fragmentShader =
      'varying float vGlass; uniform float uLamplight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight += vec3(1.8,1.12,.51)*uLamplight*vGlass;\n#include <opaque_fragment>',
      );
  };
  const batches: Array<{
    mesh: THREE.InstancedMesh;
    distant: THREE.InstancedMesh;
    instances: { matrix: THREE.Matrix4; bounds: THREE.Sphere; tier: number }[];
  }> = [];
  const dummy = new THREE.Object3D();
  for (const style of Object.keys(FIXTURES) as LampStyle[])
    for (const ornament of [false, true]) {
      if (style === 'trail' && ornament) continue;
      const sites = lamps.filter((l) => l.style === style && (style === 'trail' || l.ornament === ornament));
      if (!sites.length) continue;
      const mesh = new THREE.InstancedMesh(fixtureGeometry(style, ornament), material, sites.length);
      mesh.name = 'verge-lantern-' + style + (ornament ? '-furnished' : '');
      const distant = new THREE.InstancedMesh(fixtureGeometry(style, ornament, true), material, sites.length);
      distant.name = mesh.name + '-distant';
      distant.count = 0;
      distant.visible = false;
      distant.frustumCulled = false;
      distant.receiveShadow = true;
      mesh.geometry.computeBoundingSphere();
      const instances = sites.map((l, i) => {
        dummy.position.set(l.foot.x, l.foot.y, l.foot.z);
        dummy.scale.setScalar(scale);
        dummy.rotation.y = l.yaw;
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const spec = FIXTURES[style],
          v = new THREE.Vector3(spec.lensX, spec.lensY, 0).applyMatrix4(dummy.matrix);
        emitters.push({
          x: l.groundAim?.x ?? v.x,
          y: v.y,
          z: l.groundAim?.z ?? v.z,
          base: l.groundAim?.y ?? l.foot.y,
          color: new THREE.Color(CCT[style]),
          radius: (style === 'trail' ? 3.65 : style === 'works' ? 14 : 12) * scale,
        });
        return {
          matrix: dummy.matrix.clone(),
          bounds: mesh.geometry.boundingSphere!.clone().applyMatrix4(dummy.matrix),
          tier: 1,
        };
      });
      batches.push({ mesh, distant, instances });
      mesh.frustumCulled = false;
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      group.add(mesh, distant);
    }
  const bridgePosts = island.props.filter((p) => p.kind === 'rope-rail' && p.poiId === 'old-lighthouse');
  const mounts = bridgePosts.filter((_, i) => i < 2 || i >= bridgePosts.length - 2 || i % 6 === 2);
  let caps: THREE.InstancedMesh | undefined;
  if (mounts.length) {
    caps = new THREE.InstancedMesh(fixtureGeometry('rail', false), material, mounts.length);
    caps.name = 'cape-bridge-lantern-caps';
    mounts.forEach((p, i) => {
      const post = p.transform.position,
        top = post.y + p.size.y / 2;
      dummy.position.set(post.x, top - 1.12 * scale, post.z);
      dummy.scale.setScalar(scale);
      dummy.rotation.y = p.transform.rotationY;
      dummy.updateMatrix();
      caps!.setMatrixAt(i, dummy.matrix);
      emitters.push({
        x: post.x,
        y: top + 0.19 * scale,
        z: post.z,
        base: top - p.size.y,
        radius: 6.4 * scale,
        color: new THREE.Color(CCT.harbor),
      });
    });
    caps.computeBoundingSphere();
    group.add(caps);
  }
  for (const p of island.props) {
    // The playable world's breakable poles can move. Keep fixed light only on fixed scenery.
    if (p.kind !== 'lamp' || (playable && (p.breakable || p.body.type === 'dynamic'))) continue;
    const { x, y, z } = p.transform.position,
      base = y - p.size.y / 2;
    emitters.push({ x, y: base + 3.55, z, base, radius: 11 * scale, color: new THREE.Color(CCT.village) });
  }
  const gate = island.roads.find(road => road.id === 'crane-yard-gate-spur');
  if (gate) {
    const lane = gate.points.at(-1)!;
    const preceding = gate.points.at(-2)!;
    for (const [point, intensity] of [[lane, 1.28], [preceding, 1.04]] as const) {
      emitters.push({ x: point.x, z: point.z, y: point.y + 4.1 * scale, base: point.y,
        radius: 10.1 * scale, intensity, color: new THREE.Color(0xffdea9) });
    }
  }
  const notices = makeNotices(lamps, scale);
  if (notices) group.add(notices);
  const dining = copperClaw(island);
  const diningLight = (x: number, y: number, z: number, floor: number, radius: number, intensity = 1) => {
    emitters.push({ x: dining.origin.x+x*scale, y: dining.origin.y+y*scale, z: dining.origin.z+z*scale,
      base: dining.origin.y+floor*scale, radius: radius*scale, color: new THREE.Color(0xffce91), intensity });
  };
  const stations = dining.walk.filter((_,i,a)=>i>0 && (i%2===1 || i===a.length-1));
  stations.forEach((p,i) => {
    if (i%3===0 || i===stations.length-1)
      for(const side of [-1,1]) diningLight(side*1.94,p.y+1.39,p.z,p.y,5);
  });
  for(const z of [6.2,11]) diningLight(0,3.36,z,0,7.2);
  for(const side of [-1,1]) diningLight(side*1.68,2.13,2.73,0,5.1);
  diningLight(-4.44,2.79,6.45,1.25,5.2,.41);
  for(const side of [-1,1]) diningLight(side*3.53,3.51,14.03,0,5,.54);
  for(const i of [3,11]) diningLight(11.79,3.065-.34*Math.abs(Math.sin(i*Math.PI/7)),2.35+i*11.15/14,0,5.9);
  const atlas = lightField(island, emitters);
  const patched = new Set<THREE.Material>();
  function illuminate(root: THREE.Object3D) {
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) {
        if (patched.has(m) || m instanceof THREE.ShaderMaterial) continue;
        patched.add(m);
        if (!(o instanceof THREE.InstancedMesh))
          roadLampFields.set(m, {
            data: atlas.image.data as Uint8Array,
            samples: atlas.image.width,
            size: island.size,
            night,
          });
        const previous = m.onBeforeCompile,
          key = m.customProgramCacheKey();
        m.customProgramCacheKey = () => key + '-road-lanterns';
        m.onBeforeCompile = function (shader, renderer) {
          previous.call(this, shader, renderer);
          Object.assign(shader.uniforms, {
            uLampField: { value: atlas },
            uLampSize: { value: island.size },
            uLampNight: night,
          });
          shader.vertexShader =
            'varying vec3 vLampWorld;\n' +
            shader.vertexShader.replace(
              '#include <project_vertex>',
              `
            #include <project_vertex>
            vec4 lampVertex=vec4(transformed,1.);
            #ifdef USE_INSTANCING
            lampVertex=instanceMatrix*lampVertex;
            #endif
            vLampWorld=(modelMatrix*lampVertex).xyz;`,
            );
          shader.fragmentShader =
            'varying vec3 vLampWorld; uniform sampler2D uLampField; uniform float uLampSize, uLampNight;\n' +
            shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
              if(uLampNight>.001){
                vec4 lamp=texture2D(uLampField,vLampWorld.xz/uLampSize+.5);
                float rise=abs(vLampWorld.y*600./uLampSize-(lamp.a*159.375-8.));
                outgoingLight+=uLampNight*(1.-smoothstep(1.5,4.,rise))*lamp.rgb*(diffuseColor.rgb*1.35+vec3(.105));
              }
              #include <opaque_fragment>`,
            );
          if (m instanceof THREE.MeshToonMaterial) {
            // A toon ramp turns a bulb's angle falloff into a hard-edged disc on the
            // lawn. Lamp bulbs shade with a continuous wrap; the sun keeps its ramp.
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <lights_toon_pars_fragment>', `#include <lights_toon_pars_fragment>
              void RE_Direct_LampBulb(const in IncidentLight directLight, const in vec3 geometryPosition,
                const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
                const in ToonMaterial material, inout ReflectedLight reflectedLight) {
                float facing = mix(.6, 1., saturate(dot(geometryNormal, directLight.direction)));
                reflectedLight.directDiffuse += facing * directLight.color * BRDF_Lambert(material.diffuseColor);
              }`)
              .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
                .replace(/(getPointLightInfo\([\s\S]*?)RE_Direct\(/, '$1RE_Direct_LampBulb('));
          }
        };
      }
    });
  }
  // One depth-tested aureole batch. Quads have a world-space radius so their
  // apparent size follows perspective and the active render resolution.
  const haloGeometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  haloGeometry.setIndex(quad.index);
  haloGeometry.setAttribute('position', quad.getAttribute('position'));
  const centers: number[] = [],
    colors: number[] = [],
    sizes: number[] = [];
  for (const e of emitters) {
    centers.push(e.x, e.y, e.z);
    colors.push(e.color.r, e.color.g, e.color.b);
    sizes.push(Math.min(2.1 * scale, e.radius * 0.175));
  }
  haloGeometry.setAttribute('lampCenter', new THREE.InstancedBufferAttribute(new Float32Array(centers), 3));
  haloGeometry.setAttribute('lampColor', new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
  haloGeometry.setAttribute('diameter', new THREE.InstancedBufferAttribute(new Float32Array(sizes), 1));
  haloGeometry.instanceCount = emitters.length;
  const haloMaterial = new THREE.ShaderMaterial({
    uniforms: { uNight: night },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 lampCenter,lampColor;attribute float diameter;varying vec2 quad;varying vec3 hue;
    void main(){vec4 p=modelViewMatrix*vec4(lampCenter,1.);p.xy+=position.xy*diameter;
    quad=position.xy*2.;hue=lampColor;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec2 quad;varying vec3 hue;uniform float uNight;
    void main(){float r=dot(quad,quad);float fall=max(0.,1.-r);gl_FragColor=vec4(hue, uNight*.48*fall*fall/(1.+8.*r));}`,
  });
  const halos = new THREE.Mesh(haloGeometry, haloMaterial);
  halos.frustumCulled = false;
  halos.name = 'road-lantern-halos';
  group.add(halos);
  illuminate(group);
  // The baked pool covers the whole network. Two nearby bulbs also light moving
  // characters and props. Fade through ties before reassigning a bulb on a bend.
  const localLights = Array.from({ length: 2 }, () => {
    const light = new THREE.PointLight(0xffddac, 0, 13 * scale, 2);
    group.add(light);
    return light;
  });
  const closest: { source: Emitter; distance: number }[] = [];
  function lightNearby(eye: THREE.Vector3) {
    closest.length = 0;
    if (night.value > 0.001)
      for (const source of emitters) {
        const distance = Math.hypot(source.x - eye.x, source.y - eye.y, source.z - eye.z);
        if (distance > 22 * scale) continue;
        closest.push({ source, distance });
      }
    closest.sort((a, b) => a.distance - b.distance);
    localLights.forEach((light, i) => {
      const pick = closest[i];
      if (!pick) {
        light.intensity = 0;
        return;
      }
      const { source, distance } = pick;
      light.position.set(source.x, source.y, source.z);
      light.color.copy(source.color);
      light.distance = Math.min(13 * scale, source.radius);
      const cutoff = Math.min(22 * scale, closest[2]?.distance ?? Infinity);
      light.intensity =
        night.value * (source.intensity ?? 1) *
        Math.min(12 * scale * scale, source.radius ** 2 * 0.11) *
        THREE.MathUtils.smoothstep(cutoff - distance, 0, 4 * scale);
    });
  }
  return {
    group,
    night,
    illuminate,
    updateCulling(eye: THREE.Vector3, frustum: THREE.Frustum) {
      lightNearby(eye);
      if (caps?.boundingSphere) caps.visible = caps.boundingSphere.distanceToPoint(eye) < WORLD_LOD.smallPropDistance * scale &&
        frustum.intersectsSphere(caps.boundingSphere);
      const fullRange = (32 * scale) ** 2;
      const maxRange = (WORLD_LOD.smallPropDistance * scale) ** 2;
      for (const { mesh, distant, instances } of batches) {
        let changed = false;
        for (const item of instances) {
          const d2 = item.bounds.center.distanceToSquared(eye);
          const tier = d2 >= maxRange || !frustum.intersectsSphere(item.bounds) ? 0 : d2 <= fullRange ? 1 : 2;
          if (tier !== item.tier) {
            item.tier = tier;
            changed = true;
          }
        }
        if (changed) {
          mesh.count = distant.count = 0;
          for (const item of instances) {
            if (item.tier === 1) mesh.setMatrixAt(mesh.count++, item.matrix);
            if (item.tier === 2) distant.setMatrixAt(distant.count++, item.matrix);
          }
          mesh.visible = mesh.count > 0;
          distant.visible = distant.count > 0;
          mesh.instanceMatrix.needsUpdate = true;
          distant.instanceMatrix.needsUpdate = true;
        }
      }
    },
    setLighting(daylight: number) {
      night.value = 1 - THREE.MathUtils.smoothstep(daylight, 0.05, 0.68);
      halos.visible = night.value > 0.001;
      for (const light of localLights) light.visible = halos.visible;
    },
    dispose() {
      atlas.dispose();
      for (const child of group.children) if (child instanceof THREE.InstancedMesh) child.dispose();
    },
  };
}
