import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Axle along X. Unit diameter in the axial direction and unit tyre radius.
 * Positive X faces the street. Shared across vehicles, including both axles. */
export function turnedWheel(sport: boolean, hubOnly=false) {
  const pieces: T.BufferGeometry[] = [];
  const rubber=0x242731, sidewall=0x333844, steel=0x8097a2, lip=0xd3dfde, graphite=0x233140;
  function part(g:T.BufferGeometry, hex:number) {
    const flat=g.index ? g.toNonIndexed() : g;
    if (flat!==g) g.dispose();
    flat.deleteAttribute('uv');
    const c=new T.Color(hex);
    const rgb=new Float32Array(flat.getAttribute('position').count*3);
    for (let j=0;j<rgb.length;j+=3) c.toArray(rgb,j);
    flat.setAttribute('color',new T.BufferAttribute(rgb,3));
    pieces.push(flat);
  }
  function turn(color:number, points:number[][]) {
    part(new T.LatheGeometry(points.map(([r,x])=>new T.Vector2(r,x)),32).rotateZ(-Math.PI/2),color);
  }
  if (!hubOnly) {
    turn(rubber,[[.001,-.44],[.71,-.44],[.88,-.43],[.964,-.36],[1,-.29],
      [1,-.136],[.982,-.12],[1,-.104],[1,.104],[.982,.12],[1,.136],[1,.29],[.965,.37],[.9,.419]]);
    turn(sidewall,[[.9,.419],[.82,.447],[.755,.455],[.74,.44],[.72,.455],[.66,.45],[.63,.417]]);
    // Shoulder blocks stay inside the rolling radius even while steering.
    for (let i=0;i<32;i++) for (const s of [-1,1]) {
      const angle=i*Math.PI/16+s*.03;
      part(new T.BoxGeometry(.087,.015,.083).rotateY(s*.37)
        .translate(s*.345,.963,0).rotateX(angle),sidewall);
    }
  }
  turn(lip,[[.647,.408],[.633,.471],[.583,.476],[.56,.442]]);
  turn(graphite,[[.56,.442],[.55,.278],[.001,.278]]);
  turn(steel,[[.49,.286],[.48,.305],[.277,.305],[.27,.286]]);
  turn(graphite,[[.22,.29],[.201,.474],[.14,.49],[.001,.49]]);
  const spokes=sport ? 5 : 6;
  for (let i=0;i<spokes;i++) {
    const angle=2*Math.PI*i/spokes;
    const bar=new T.CylinderGeometry(.072,sport?.043:.068,.437,6)
      .scale(.83,1,1.25).rotateZ(.057).rotateX(sport?.21:.06)
      .translate(.414,.385,0).rotateX(angle);
    part(bar,lip);
    part(new T.CylinderGeometry(.027,.031,.024,6).rotateZ(-Math.PI/2)
      .translate(.485,.147,0).rotateX(angle),lip);
  }
  turn(0xeab457,[[.108,.489],[.096,.499],[.001,.499]]);
  const geometry=mergeGeometries(pieces)!;
  pieces.forEach(g=>g.dispose());
  return geometry;
}
