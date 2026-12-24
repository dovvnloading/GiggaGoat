import * as T from 'three';
import type { MissionWearId } from './catalogue';
import { makeCrown } from './TideCrown';
import { makeWig } from './Wig';
import { makeBicorne } from './wear/Bicorne';
import { makeChefTower } from './wear/ChefTower';
import { makeFlowerLei } from './wear/FlowerLei';
import { makeGoatChain } from './wear/GoatChain';
import { makeHeroCape } from './wear/HeroCape';
import { makeMonarchWings } from './wear/MonarchWings';
import { makeSpaceBowl } from './wear/SpaceBowl';
import { makeStowawayBox } from './wear/StowawayBox';

export type Wearer = 'goat' | 'roman';

/** Prizes built from real materials, with a separate fit for the goat and for Roman. */
const MAKERS = {
  'party-afro': makeWig,
  'clam-crown': makeCrown,
  'chef-tower': makeChefTower,
  'captain-bicorne': makeBicorne,
  'astro-bubble': makeSpaceBowl,
  'goat-chain': makeGoatChain,
  'flower-lei': makeFlowerLei,
  'hero-cape': makeHeroCape,
  'butterfly-wings': makeMonarchWings,
  'stowaway-box': makeStowawayBox,
} satisfies Partial<Record<MissionWearId, (wearer: Wearer) => T.Group>>;
export type CraftId = keyof typeof MAKERS;
export const isCrafted = (id: string): id is CraftId => Object.hasOwn(MAKERS, id);

interface Master { readonly fits: Partial<Record<Wearer, { readonly piece: T.Group; readonly box: T.Box3 }>>; users: number }
/** Everything being worn or shown right now. The goat, Roman and the wardrobe share one build of each fit. */
const masters = new Map<CraftId, Master>();

function fitted(id: CraftId, wearer: Wearer, master: Master): { piece: T.Group; box: T.Box3 } {
  const ready = master.fits[wearer];
  if (ready) return ready;
  const piece = MAKERS[id](wearer);
  return master.fits[wearer] = { piece, box: new T.Box3().setFromObject(piece) };
}

/** One finished piece. The first takes a moment to build; the other character's fit is then made ready in spare time. */
export function craft(id: CraftId, wearer: Wearer): T.Group {
  let master = masters.get(id);
  if (!master) masters.set(id, master = { fits: {}, users: 0 });
  master.users++;
  const { piece, box } = fitted(id, wearer, master), copy = piece.clone(), other = wearer === 'goat' ? 'roman' : 'goat', from = master;
  copy.userData = { craft: id, box };
  if (!master.fits[other]) globalThis.requestIdleCallback?.(() => { if (masters.get(id) === from) fitted(id, other, from); });
  return copy;
}

/** Hand a piece back. Whoever is last frees everything it was using. */
export function scrap(copy: T.Object3D): void {
  copy.removeFromParent();
  const id = copy.userData['craft'] as CraftId | undefined, master = id && masters.get(id);
  delete copy.userData['craft'];
  if (!id || !master || --master.users > 0) return;
  masters.delete(id);
  for (const fit of Object.values(master.fits)) fit.piece.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    node.geometry.dispose();
    for (const material of (Array.isArray(node.material) ? node.material : [node.material]) as T.Material[]) {
      for (const value of Object.values(material)) if (value instanceof T.Texture) value.dispose();
      material.dispose();
    }
  });
}

/** The wardrobe's turntable: lights one piece and draws it into the menu's canvas. */
export class CraftStand {
  private renderer?: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly turntable = new T.Group();
  private readonly camera = new T.PerspectiveCamera(22, 1, .1, 20);
  private readonly pieces = new Map<CraftId, T.Group>();

  constructor() {
    const key = new T.DirectionalLight(0xfff2dd, 3), rim = new T.DirectionalLight(0xc9a8ff, 3);
    key.position.set(-1.6, 2.2, 2.4); rim.position.set(2.2, 1.2, -1.8);
    this.scene.add(new T.HemisphereLight(0xffffff, 0x8a6cc0, 1.8), key, rim, this.turntable);
  }
  draw(canvas: HTMLCanvasElement, id: CraftId, angle: number, elevation: number): void {
    const pen = canvas.getContext('2d');
    if (!pen) return;
    let piece = this.pieces.get(id);
    if (!piece) this.pieces.set(id, piece = craft(id, 'goat'));
    const box = piece.userData['box'] as T.Box3, size = box.getSize(new T.Vector3()).length() / 2;
    piece.position.copy(box.getCenter(new T.Vector3())).negate();
    this.turntable.clear();
    this.turntable.add(piece);
    this.turntable.rotation.set(elevation, angle, 0);
    this.camera.aspect = canvas.width / canvas.height;
    this.camera.position.z = size / Math.sin(T.MathUtils.degToRad(11)) / Math.min(1, this.camera.aspect) * .92;
    this.camera.updateProjectionMatrix();
    this.renderer ??= new T.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setSize(canvas.width, canvas.height, false);
    this.renderer.render(this.scene, this.camera);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(this.renderer.domElement, 0, 0, canvas.width, canvas.height);
  }
  dispose(): void {
    this.pieces.forEach(scrap);
    this.pieces.clear();
    this.renderer?.dispose();
    this.renderer = undefined;
  }
}
