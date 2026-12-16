import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Original enamel trade signs. Draw both sides from one atlas, in the local
// frame of the shop's own marquee so the mounting follows a resized building.
const emblems: Record<string, [number, string, string]> = {
  CAFE: [0x21645f, '#ffe6ac', 'M-23 -10H14V3Q14 20 -5 20Q-23 20 -23 3Z M14 -6Q33 -6 17 8 M-26 24H22 M-12 -17Q-17 -21 -10 -26 M0 -17Q-5 -21 2 -26'],
  GOATFLIX: [0xaa384c, '#ffcf65', 'M-24 -18H24V18H-24Z M-22 -11H22 M-22 11H22 M-6 -6L6 0L-6 6Z'],
  BOUTIQUE: [0x6a426a, '#ffe4b9', 'M-8 -20Q0 -32 7 -21Q12 -14 0 -9V-5L26 12V16H-26V12L0 -5'],
  'KID ARCADE': [0x533583, '#66ffe6', 'M-14 -14H14L24 -3V17L16 18L7 8H-7L-16 18L-24 17V-3Z M-16 -2H-6 M-11 -7V3 M9 1H10 M15 -5H16'],
  FLOWERS: [0x32735b, '#ffd9aa', 'M0 2C-28 17 -33 -12 -12 -10C-23 -32 0 -31 0 -17C10 -36 29 -18 14 -9C35 -5 21 15 7 4L0 2V26Q-5 12 -19 13Q-14 23 0 23 M0 24Q4 12 19 12Q15 23 0 24'],
  BOOKS: [0x295977, '#ffda85', 'M0 -12Q-11 -20 -25 -17V14Q-12 12 0 20Q12 12 25 14V-17Q11 -20 0 -12V20 M-18 -6L-8 -4 M8 -4L18 -6'],
  'ICE CREAM': [0xb94f73, '#fff0cd', 'M-16 -6C-21 -33 21 -33 16 -6Q26 -2 16 3H-16Q-26 -2 -16 -6Z M-12 3L0 26L12 3 M-7 3L4 16 M7 3L-4 16'],
  'HAY MART': [0x526336, '#ffe183', 'M0 26V-12Q-11 -20 0 -29Q11 -20 0 -12 M0 1Q-16 0 -17 -15Q-2 -12 0 1Q16 0 17 -15Q2 -12 0 1 M0 17Q-16 16 -17 1Q-2 4 0 17Q16 16 17 1Q2 4 0 17'],
  'HOOF & CO': [0x31516b, '#ffcc7c', 'M-20 -19L-13 -21Q-20 14 0 14Q20 14 13 -21L20 -19Q31 23 0 23Q-31 23 -20 -19Z'],
};
type Mount = { title: string; bounds: THREE.Box3; world: (p: THREE.Vector3) => THREE.Vector3 };

export function shopEmblems(panels: Mount[]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const parts: THREE.BufferGeometry[] = [];
  let index = 0;
  for (const {title,bounds,world} of panels) {
    const art = emblems[title];
    if (!art) continue;
    const [paint,ink,line] = art;
    const col = index % 3, row = Math.floor(index++ / 3);
    ctx.save();
    ctx.translate(128+col*256,128+row*256);
    ctx.scale(2.4,2.4);
    ctx.fillStyle = '#' + paint.toString(16).padStart(6,'0');
    ctx.fillRect(-54,-54,108,108);
    ctx.strokeStyle = ink;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0,0,37,0,2*Math.PI); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.stroke(new Path2D(line));
    ctx.restore();
    const mount = world(new THREE.Vector3(bounds.min.x,bounds.max.y,bounds.max.z));
    const outward = world(new THREE.Vector3(bounds.min.x,bounds.max.y,bounds.max.z+1)).sub(mount).normalize();
    const height = mount.distanceTo(world(new THREE.Vector3(bounds.min.x,bounds.min.y,bounds.max.z)));
    const yaw = Math.atan2(outward.x,outward.z);
    function add(g: THREE.BufferGeometry, x: number, y: number, z: number, tint?: number) {
      const uv = g.getAttribute('uv'), color = new THREE.Color(tint ?? 0xffffff);
      const rgb = new Float32Array(uv.count*3);
      for (let i = 0; i < uv.count; i++) {
        // Metal samples the unprinted corner of a tile, reserved below.
        if (tint) uv.setXY(i,.005,.995);
        else uv.setXY(i,(col+.5+(uv.getX(i)-.5)*.81)/3,1-(row+.5-(uv.getY(i)-.5)*.81)/3);
        color.toArray(rgb,i*3);
      }
      g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
      g.translate(x,y+.85,z).scale(height,height,height).rotateY(yaw).translate(mount.x,mount.y,mount.z);
      if (!g.index) g.setIndex(Array.from({length:uv.count},(_,i)=>i));
      parts.push(g);
    }
    const iron = 0x393749, gold = 0xe8ad56;
    add(new THREE.BoxGeometry(.21,1.48,.15),0,-.66,0,iron);
    add(new THREE.BoxGeometry(.12,.12,2.05),0,.04,1,iron);
    add(new THREE.BoxGeometry(.10,.10,.82).rotateX(-.66),0,-.22,.38,iron);
    add(new THREE.OctahedronGeometry(.16),0,.04,2.07,gold);
    for (const z of [.96,1.58]) add(new THREE.BoxGeometry(.065,.38,.065),0,-.18,z,gold);
    add(new THREE.CylinderGeometry(.76,.76,.17,24).rotateZ(Math.PI/2),0,-.97,1.27,gold);
    for (const side of [-1,1])
      add(new THREE.CircleGeometry(.705,24).rotateY(side*Math.PI/2),side*.09,-.97,1.27);
  }
  if (!parts.length) return;
  ctx.fillStyle = 'white'; ctx.fillRect(0,0,20,20);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshBasicMaterial({map, vertexColors:true}));
  parts.forEach(g=>g.dispose());
  mesh.name = 'painted-trade-signs';
  return mesh;
}
