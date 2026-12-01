import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { KeepsakeVisuals } from './KeepsakeVisuals';
import type { shopSite } from './SnotShop';

export function buildSnotCounter(site: NonNullable<ReturnType<typeof shopSite>>, collection: KeepsakeVisuals) {
  const root = new T.Group();
  root.name = 'Snot Shop at Kid Arcade';
  root.position.set(site.x,site.y,site.z);
  root.rotation.y = Math.PI/2;
  root.scale.setScalar(site.scale);
  const parts:T.BufferGeometry[] = [];
  const paint = (geo:T.BufferGeometry,color:number,x:number,y:number,z:number) => {
    const flat = geo.toNonIndexed();
    geo.dispose();
    flat.translate(x,y,z);
    const tint = new T.Color(color);
    const rgb = new Float32Array(flat.getAttribute('position').count*3);
    for(let i=0;i<rgb.length;i+=3) tint.toArray(rgb,i);
    flat.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(flat);
  };
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>
    paint(new T.BoxGeometry(w,h,d),c,x,y,z);
  const grape=0x554068, lime=0xafe35e, cream=0xffe9bd;
  box(0,.49,0,3.08,.98,.8,grape);
  for(let i=-3;i<=3;i++) box(i*.42,.5,.405,.35,.74,.028,i%2?0x7b648f:0x90779e);
  box(0,1.01,0,3.16,.1,.88,cream);
  for(const x of [-1.49,1.49]) box(x,1.81,-.34,.10,1.52,.10,grape);
  for(let i=0;i<9;i++){
    const x=(i-4)*.36,c=i%2?cream:lime;
    paint(new T.BoxGeometry(.36,.09,1.05).rotateX(.14),c,x,2.59,.03);
    box(x,2.43,.54,.36,.18,.06,c);
  }
  // Bake two versions of the same shelf. Each distance uses one draw for the stall and stock.
  const shellParts=parts.length;
  for(let i=0;i<3;i++){
    const id=(['plunger-crown','egg-beret','laundry-monster'] as const)[i]!;
    const g=collection.geometry(id).clone();
    g.scale(1.35,1.35,1.35);
    g.computeBoundingBox();g.translate((i-1)*.90,1.065-g.boundingBox!.min.y,.02);
    parts.push(g);
  }
  const geometry=mergeGeometries(parts)!;
  for(const part of parts.splice(shellParts)) part.dispose();
  const oval=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>
    paint(new T.SphereGeometry(1,10,5).scale(w,h,d),color,x,y,z);
  paint(new T.CylinderGeometry(.083,.329,.20,12),0xb6374b,-.90,1.165,.02);
  paint(new T.CylinderGeometry(.058,.043,.54,8),0xc58749,-.90,1.53,.02);
  oval(0,1.16,.02,.38,.095,.34,0xffedc6);
  oval(-.056,1.24,.013,.167,.111,.16,0xffad19);
  box(.90,1.17,.1,.61,.18,.54,0x965f3c);
  paint(new T.CylinderGeometry(.297,.232,.43,12).scale(1.17,1,1),0x926998,.90,1.46,.095);
  oval(.90,1.76,.095,.35,.069,.30,0x8ac2b0);
  for(const x of [.76,1.04])oval(x,1.86,.246,.09,.10,.09,cream);
  const distantGeometry=mergeGeometries(parts)!;
  for(const part of parts) part.dispose();
  const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.8});
  const stall=new T.Mesh(geometry,finish);stall.castShadow=true;stall.receiveShadow=true;root.add(stall);
  const label=document.createElement('canvas');label.width=768;label.height=180;
  const pen=label.getContext('2d')!;
  pen.fillStyle='#36213e';pen.fillRect(0,0,768,180);
  pen.fillStyle='#b9e55b';pen.fillRect(6,6,756,168);
  pen.fillStyle='#3c2949';pen.font='900 102px system-ui';pen.textAlign='center';pen.textBaseline='middle';
  pen.fillText('SNOT SHOP',384,95);
  for(const [x,h] of [[20,39],[39,20],[706,29],[732,44]] as const){
    pen.fillStyle='#739b36';pen.beginPath();pen.roundRect(x,5,12,h,6);pen.fill();
  }
  const ink=new T.CanvasTexture(label);ink.colorSpace=T.SRGBColorSpace;
  const plate=new T.PlaneGeometry(2.05,.48);
  const enamel=new T.MeshBasicMaterial({map:ink});
  const sign=new T.Mesh(plate,enamel);sign.position.set(0,2.5,.59);root.add(sign);
  return {
    root,
    update(camera:T.PerspectiveCamera){
      const distance=camera.position.distanceToSquared(root.position)/(site.scale*site.scale);
      root.visible=distance < 110**2;
      const cutoff=stall.geometry===geometry ? 14 : 12;
      stall.geometry=distance < cutoff*cutoff ? geometry : distantGeometry;
    },
    dispose(){
      root.removeFromParent();geometry.dispose();distantGeometry.dispose();finish.dispose();plate.dispose();ink.dispose();enamel.dispose();
    }
  };
}
