import { CanvasTexture, SRGBColorSpace } from 'three';

// Two rows of illustrated marks. Each cell has a clear gutter for filtered edges.
export const WEARABLE_MARKS = [
  'steam', 'wind', 'cinder', 'fizz', 'soap', 'post', 'glint', 'pop',
] as const;
export type WearableMark = typeof WEARABLE_MARKS[number];

export function makeWearableAtlas(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const tile = 80, canvas = document.createElement('canvas');
  canvas.width = tile * 4; canvas.height = tile * 2;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const fill = (path: string, ink: string | CanvasGradient) => {
    c.fillStyle = ink; c.fill(new Path2D(path));
  };
  const stroke = (path: string, ink: string, width: number) => {
    c.strokeStyle = ink; c.lineWidth = width; c.stroke(new Path2D(path));
  };
  const dot = (x: number, y: number, r: number, ink: string | CanvasGradient) => {
    c.fillStyle = ink; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
  };
  for (let i = 0; i < WEARABLE_MARKS.length; i++) {
    c.save(); c.translate(i % 4 * tile, Math.floor(i / 4) * tile); c.scale(tile / 64, tile / 64);
    c.lineCap = 'round'; c.lineJoin = 'round';
    switch (WEARABLE_MARKS[i]) {
      case 'steam': {
        const haze = c.createLinearGradient(0, 5, 0, 59);
        haze.addColorStop(0, '#ffedbc28'); haze.addColorStop(.45, '#fff6dbcf'); haze.addColorStop(1, '#ffdda763');
        fill('M29 60 C43 44 14 42 23 28 C28 19 48 20 39 5 C56 22 35 27 32 33 C27 41 48 49 29 60Z', haze);
        stroke('M25 42 Q15 34 23 26 M43 19 Q46 14 42 10', '#fffbea96', 1.7);
        break;
      }
      case 'wind':
        fill('M4 40 C4 19 25 9 44 14 C53 16 58 21 60 27 C47 12 22 16 13 27 C8 32 7 36 4 40Z', '#d6ffffe6');
        fill('M10 42 C19 30 24 30 34 27 C23 28 14 31 10 42Z', '#71d9eec9');
        stroke('M38 13 Q48 14 53 18', '#fffbe5', 1.5);
        break;
      case 'cinder': {
        const heat = c.createLinearGradient(0, 4, 0, 60);
        heat.addColorStop(0, '#ffe09115'); heat.addColorStop(.54, '#ffaa46f2'); heat.addColorStop(1, '#ef5838');
        fill('M33 3 C31 21 44 34 45 45 C46 57 35 62 27 56 C18 49 24 39 26 33 C25 40 29 42 30 42 C32 31 24 22 33 3Z', heat);
        fill('M34 32 C35 42 43 47 37 54 C33 59 26 53 29 48 C32 44 34 41 34 32Z', '#fff5ad');
        break;
      }
      case 'fizz': {
        const syrup = c.createRadialGradient(26, 24, 1, 33, 33, 23);
        syrup.addColorStop(0, '#fff8c3'); syrup.addColorStop(.4, '#ffd580'); syrup.addColorStop(.83, '#f69757'); syrup.addColorStop(1, '#c55b40');
        dot(32, 34, 20, syrup);
        stroke('M18 28 Q21 19 30 19', '#fffde3', 3.7);
        stroke('M36 49 Q41 48 44 43', '#ffce86', 1.9);
        dot(51, 13, 5, '#ffd990'); dot(50, 12, 2, '#fffde1'); dot(10, 45, 2.4, '#fff2bc');
        break;
      }
      case 'soap': {
        const film = c.createRadialGradient(32, 32, 1, 32, 32, 25);
        film.addColorStop(0, '#b4f5ff12'); film.addColorStop(.68, '#ace8fa20'); film.addColorStop(.91, '#9adcefa5'); film.addColorStop(1, '#75b5d5df');
        dot(32, 32, 25, film);
        stroke('M10 29 C10 18 19 10 29 9', '#f2ffff', 3.4);
        stroke('M34 8 Q48 9 54 22', '#a3faec', 2.1);
        stroke('M55 37 C53 48 43 55 35 55', '#f6aad8', 3.6);
        stroke('M14 44 Q19 52 27 53', '#c0a8ff', 2.8);
        fill('M16 23 Q16 16 22 15 Q25 17 22 20 Q20 23 16 23Z', '#ffffee'); dot(25, 16, 1.6, '#fffef6');
        break;
      }
      case 'post':
        fill('M5 18 L56 13 L60 47 L10 53Z', '#8c4542');
        fill('M7 19 L55 15 L58 45 L12 50Z', '#ffde9e');
        fill('M9 20 L54 16 L35 35 Q33 37 30 35Z', '#fff5ce');
        stroke('M9 21 L31 35 Q34 37 37 33 L53 18 M12 47 L26 32 M55 43 L40 31', '#bd825b', 1.6);
        fill('M44 19 L51 18 L52 25 L45 26Z', '#e75a48');
        stroke('M14 47 L18 46 M22 46 L26 45', '#d75b4e', 2);
        break;
      case 'glint': {
        const glow = c.createRadialGradient(32, 32, 0, 32, 32, 26);
        glow.addColorStop(0, '#fff196d9'); glow.addColorStop(.35, '#ffd26584'); glow.addColorStop(1, '#ff9c2b00'); dot(32, 32, 26, glow);
        fill('M32 5 Q35 27 52 32 Q36 35 32 59 Q29 37 10 32 Q28 28 32 5Z', '#ffd471');
        fill('M32 16 Q33 29 42 32 Q34 35 32 47 Q30 35 22 32 Q30 30 32 16Z', '#fffde1');
        break;
      }
      case 'pop':
        stroke('M11 26 Q14 16 23 12 M38 10 Q47 13 52 20', '#c9ffff', 2.9);
        stroke('M55 32 Q55 39 52 43 M24 54 Q14 51 11 44', '#f9bfe5', 2.8);
        stroke('M32 5 L33 2 M58 24 L61 22 M7 37 L3 38', '#fff9ea', 2.1);
        dot(45, 51, 2.2, '#fff8d8'); dot(14, 12, 1.7, '#e6fafe');
        break;
    }
    c.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.name = 'wearable-particle-illustrations';
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
