import { Shape, ShapeGeometry } from 'three';

// The forefoot points down local -Z. Leave open snow between the heel,
// arch and chevrons so the sole reads at the chase camera's distance.
export function shoeTread(): ShapeGeometry {
  const toe = new Shape();
  toe.moveTo(-.095,.115);
  toe.bezierCurveTo(-.092,.224,.092,.224,.095,.115);
  toe.lineTo(0,.142);
  toe.closePath();
  const heel = new Shape();
  heel.moveTo(-.071,-.114);
  heel.lineTo(.071,-.114);
  heel.bezierCurveTo(.083,-.23,-.083,-.23,-.071,-.114);
  heel.closePath();
  const blocks=[toe,heel];
  for(const [y,w] of [[.1,.096],[.052,.094],[.004,.082],[-.065,.067]] as const){
    const rib=new Shape();
    rib.moveTo(-w,y);rib.lineTo(0,y+.025);rib.lineTo(w,y);
    rib.lineTo(w,y-.031);rib.lineTo(0,y-.007);rib.lineTo(-w,y-.031);rib.closePath();
    blocks.push(rib);
  }
  return new ShapeGeometry(blocks,8).rotateX(-Math.PI/2);
}
