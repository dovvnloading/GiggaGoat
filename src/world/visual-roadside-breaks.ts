import * as THREE from 'three';
import type { RoadsideBreaks } from '../core/RoadsideBreaks';
import { mergePaintedParts } from './visual-access-path';
import { kitShape } from './kit-preview';
import { terrainFaceHeight } from './terrain';
import type { IslandData, Vec3 } from './types';

type Part = Parameters<typeof mergePaintedParts>[0][number];
const box = (color: number, x: number, y: number, z: number, w: number, h: number, d: number): Part =>
  ({ color, geometry: new THREE.BoxGeometry(w,h,d).translate(x,y,z) });
const cylinder = (color: number, x: number, y: number, z: number, top: number, bottom: number, height: number): Part =>
  ({ color, geometry: new THREE.CylinderGeometry(top,bottom,height,16).translate(x,y,z) });

/** A lunch hamper or an enamel tackle tin, open at the top even when the lid is raised. */
function caseParts(meadow: boolean): Part[] {
  const shell = meadow ? 0xa56234 : 0x356769, rim = meadow ? 0x6c412b : 0xcad9ce;
  const parts = [box(shell,0,.04,0,.8,.08,.54)];
  for (const side of [-1,1]) {
    parts.push(box(shell,side*.379,.205,0,.042,.35,.54), box(shell,0,.205,side*.25,.72,.35,.04));
    parts.push(box(rim,0,.39,side*.255,.8,.035,.036), box(rim,side*.385,.39,0,.031,.035,.5));
    if (meadow) {
      for (let i = 0; i < 4; i++) parts.push(box(0xc28b52,0,.105+i*.072,side*.274,.79,.022,.012));
      for (const x of [-.29,-.1,.1,.29]) parts.push(box(0xd2a56b,x,.22,side*.278,.023,.30,.015));
    } else {
      parts.push(box(0xc4aa6f,side*.26,.23,.282,.075,.12,.035));
    }
  }
  return parts;
}

function flask(): Part[] {
  return [cylinder(0x984537,0,.25,0,.093,.10,.46), cylinder(0xc9be9b,0,.48,0,.075,.093,.06),
    cylinder(0x544f48,0,.535,0,.078,.078,.055), cylinder(0xc9be9b,0,.045,0,.10,.10,.045)];
}

/** Paint every check on the cloth surface itself. Both renderers see the same weave. */
function picnicCloth(): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [];
  const palette = [0xf1dcb3,0xd78b72,0xac4944].map(tint => new THREE.Color(tint));
  for (let j=0;j<8;j++) for (let i=0;i<12;i++) {
    const color = palette[i%2+j%2]!;
    for (const [du,dv] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]] as const) {
      const u = (i+du)/12, v = (j+dv)/8;
      positions.push((u-.5)*1.92, .014+.009*Math.sin(u*13+v*9)**2, v*1.24);
      colors.push(color.r,color.g,color.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

function fishingRod(): Part[] {
  const pole = new THREE.Vector3(.43,1.32,-.39), length = pole.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),pole.clone().normalize());
  const segment = (from: number, to: number, top: number, bottom: number, color: number): Part =>
    ({color, geometry:new THREE.CylinderGeometry(top,bottom,length*(to-from),8)
      .translate(0,length*(from+to)/2,0).applyQuaternion(turn)});
  return [segment(0,.28,.032,.04,0xb18353),segment(.28,1,.009,.021,0x3a4543),
    { color:0x849393,geometry:new THREE.CylinderGeometry(.071,.071,.061,14).rotateZ(Math.PI/2).translate(.10,.26,-.068) },
    cylinder(0xa74230,.43,1.07,-.39,.027,.016,.075),
    cylinder(0xede2b9,.43,1.12,-.39,.014,.027,.034),
    cylinder(0x7b8d87,.43,1.22,-.39,.003,.003,.167)];
}

export function buildRoadsideBreakVisuals(island: IslandData, breaks: RoadsideBreaks, makeRoll: () => THREE.Group) {
  const group = new THREE.Group();
  group.name = 'roadside-breaks';
  const material = new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide });
  const geometries: THREE.BufferGeometry[] = [];
  const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry) => {
    const obj = new THREE.Mesh(geo,material);
    geometries.push(geo); obj.receiveShadow = true; parent.add(obj);
    return obj;
  };
  const entries = breaks.stops.map(stop => {
    const meadow = stop.id === 'meadow-picnic', root = new THREE.Group();
    root.name = stop.id + '-break';
    root.position.copy(stop.position); root.rotation.y = stop.yaw; root.scale.setScalar(stop.scale); group.add(root);
    const cos = Math.cos(stop.yaw), sin = Math.sin(stop.yaw);
    const floor = (x: number, z: number) => (terrainFaceHeight(island,
      stop.position.x+(cos*x+sin*z)*stop.scale, stop.position.z+(-sin*x+cos*z)*stop.scale)-stop.position.y)/stop.scale;
    // Tilt the blanket to the rise under it. Keep bottles and the lunch case upright.
    const cloth = meadow ? mesh(root,picnicCloth()) : null;
    if (cloth) {
      cloth.position.set(0,floor(0,-.63)+.025,-.63);
      cloth.rotation.set(-Math.atan2(floor(0,.61)-floor(0,-.63),1.24),0,
        Math.atan2(floor(.96,0)-floor(-.96,0),1.92),'ZXY');
    }
    const caseRoot = new THREE.Group();
    caseRoot.position.set(-.23,floor(-.23,-.27)+(meadow ? .05 : .025),-.27); root.add(caseRoot);
    mesh(caseRoot,mergePaintedParts(caseParts(meadow)));
    const lid = mesh(caseRoot,mergePaintedParts([
      box(meadow?0xba8653:0x408183,0,.018,.263,.81,.065,.55),
      box(meadow?0x835932:0xe4cf99,-.105,.08,.263,.035,.08,.043),
      box(meadow?0x835932:0xe4cf99,.105,.08,.263,.035,.08,.043),
      box(meadow?0x835932:0xe4cf99,0,.125,.263,.24,.035,.043),
    ]));
    lid.position.set(0,.4,-.267);
    const roll = makeRoll(); roll.position.y=.22; roll.scale.setScalar(.88); caseRoot.add(roll);
    const bottle = mesh(root,mergePaintedParts(flask()));
    bottle.position.set(.42,floor(.42,-.30)+.035,-.30);
    if (!meadow) {
      const pail = mesh(root,kitShape('district-bucket'));
      pail.scale.setScalar(.55); pail.position.set(.61,floor(.61,.31),.31);
      const rod = mesh(root,mergePaintedParts(fishingRod()));
      rod.position.set(.48,floor(.48,.27),.27);
    }
    return {stop,root,lid,roll,cloth};
  });
  return {group,
    update(camera: Vec3, enabled: boolean) {
      for (const {stop,root,lid,roll,cloth} of entries) {
        root.visible = enabled && root.position.distanceToSquared(camera) < (58*stop.scale)**2;
        if (!root.visible) continue;
        lid.rotation.x = -stop.open*1.85;
        roll.visible = stop.served;
        if (cloth) cloth.scale.z = .26 + .74*stop.open;
      }
    },
    dispose() { for (const g of geometries) g.dispose(); material.dispose(); group.removeFromParent(); },
  };
}
