import * as T from 'three';

type Draw = (c: CanvasRenderingContext2D, width: number, height: number) => void;
/** A picture painted by hand: a poster, a card, chalk on the ground. Lit like everything around it. */
export class Painted {
  readonly texture: T.CanvasTexture; readonly material: T.MeshStandardMaterial; private readonly canvas: HTMLCanvasElement;
  constructor(private readonly width: number, private readonly height: number, draw: Draw, { clear = false, rough = .8, decal = false, both = false, glow = 0 }: { clear?: boolean; rough?: number; decal?: boolean; both?: boolean; glow?: number } = {}) {
    this.canvas = document.createElement('canvas'); this.canvas.width = width; this.canvas.height = height; this.texture = new T.CanvasTexture(this.canvas); this.texture.colorSpace = T.SRGBColorSpace; this.texture.anisotropy = 8;
    this.material = new T.MeshStandardMaterial({ map: this.texture, roughness: rough, transparent: clear, depthWrite: !clear, side: both ? T.DoubleSide : T.FrontSide, polygonOffset: decal, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    if (glow) { this.material.emissiveMap = this.texture; this.material.emissive.set(0xffffff); this.material.emissiveIntensity = glow; }
    this.paint(draw);
  }
  /** Wipes it and paints again. */
  paint(draw: Draw): void { const c = this.canvas.getContext('2d'); if (!c) return; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.width, this.height); c.save(); draw(c, this.width, this.height); c.restore(); this.texture.needsUpdate = true; }
  dispose(): void { this.texture.dispose(); this.material.dispose(); }
}
/** Paper, paint and wood are never one flat colour: thousands of faint flecks. */
export function flecks(c: CanvasRenderingContext2D, w: number, h: number, count: number, colour: string, size = 2, alpha = .06): void {
  c.save(); c.fillStyle = colour; for (let i = 0; i < count; i++) { c.globalAlpha = Math.random() * alpha; const s = Math.random() * size + .4; c.fillRect(Math.random() * w, Math.random() * h, s, s); } c.restore();
}
/** Rubs a painted thing away in patches, as years of feet do. */
export function wear(c: CanvasRenderingContext2D, w: number, h: number, count: number, reach: number): void {
  c.save(); c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < count; i++) { const x = Math.random() * w, y = Math.random() * h, l = (.2 + Math.random()) * reach, a = Math.random() * .6 - .3; c.globalAlpha = .08 + Math.random() * .3; c.lineWidth = .6 + Math.random() * 2.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  c.restore();
}
