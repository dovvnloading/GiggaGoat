import { CanvasTexture, SRGBColorSpace } from 'three';

export const COSTUME_MARKS = ['splat', 'spritz', 'strand', 'gel', 'wisp', 'spirit'] as const;
export type CostumeMark = typeof COSTUME_MARKS[number];

/** Lacquered apple-green gel and cold, translucent folds from the Ghost Sheet's lining. */
export function makeCostumeAtlas(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const tile = 96, canvas = document.createElement('canvas');
  canvas.width = 4 * tile; canvas.height = 2 * tile;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  const fill = (path: string, ink: string | CanvasGradient) => {
    pen.fillStyle = ink; pen.fill(new Path2D(path));
  };
  const stroke = (path: string, ink: string, width: number) => {
    pen.strokeStyle = ink; pen.lineWidth = width; pen.stroke(new Path2D(path));
  };
  const bead = (x: number, y: number, r: number, ink: string | CanvasGradient) => {
    pen.beginPath(); pen.arc(x,y,r,0,Math.PI*2); pen.fillStyle=ink; pen.fill();
  };
  for (let i=0; i<COSTUME_MARKS.length; i++) {
    pen.save(); pen.translate(i%4*tile, Math.floor(i/4)*tile); pen.scale(tile/64,tile/64);
    pen.lineCap='round'; pen.lineJoin='round';
    const jelly=pen.createLinearGradient(16,12,45,53);
    jelly.addColorStop(0,'#f1ff96'); jelly.addColorStop(.27,'#c9f943');
    jelly.addColorStop(.65,'#87d12d'); jelly.addColorStop(1,'#36824c');
    switch(COSTUME_MARKS[i]) {
      case 'splat': {
        const shape='M28 18 C25 10 20 9 21 6 C24 2 28 6 31 15 Q32 19 36 17 C44 14 43 7 47 9 C51 11 43 17 43 21 Q42 26 47 24 C58 21 61 24 59 28 C57 32 47 28 47 32 C47 35 53 36 51 40 Q49 44 43 40 C37 37 41 48 38 55 C36 60 31 59 32 51 C34 43 29 42 26 45 C19 54 15 52 17 47 Q26 37 18 37 C11 38 5 43 4 39 C2 34 9 32 17 31 C24 29 14 25 11 20 C9 16 13 14 17 18 Q27 29 28 18Z';
        stroke(shape,'#387741e6',2.8); fill(shape,jelly);
        fill('M21 30 Q26 28 28 22 Q31 19 34 22 Q33 27 29 28 Q24 32 21 30Z','#f5ffc0');
        stroke('M35 52 Q34 54 35 56 M42 33 Q45 32 48 33','#caff7a',1.6);
        bead(53,15,2.7,'#9cde38'); bead(10,47,2.3,'#b6ed43'); break;
      }
      case 'spritz': {
        const cloud=pen.createRadialGradient(31,33,1,31,33,23);
        cloud.addColorStop(0,'#e6ff93ab'); cloud.addColorStop(.42,'#b8f36a81'); cloud.addColorStop(1,'#71bd5d00');
        bead(32,33,24,cloud); bead(19,33,10,'#b4e96645'); bead(35,22,7,'#e9ffab44');
        for(const [x,y,r] of [[13,20,2.1],[49,30,3.1],[25,42,1.7],[39,49,2.4],[52,18,1.4]] as const){
          bead(x,y,r,'#bce958dd');bead(x-.6,y-.6,r*.37,'#f6ffbd');
        }break;
      }
      case 'strand': {
        fill('M31 5 C37 4 42 11 38 19 C35 26 30 29 31 37 C32 45 38 48 36 52 C34 57 31 59 30 61 C33 52 28 49 26 43 C23 35 28 27 26 23 C20 16 23 7 31 5Z',jelly);
        stroke('M26 16 Q25 10 31 9 M29 33 Q30 28 33 24','#f6ffc2',2.3);
        bead(38,57,2,'#9ad93c');break;
      }
      case 'gel': {
        const drop='M32 7 C40 6 47 14 44 23 C43 28 37 33 37 38 C36 44 40 50 38 54 C36 57 33 57 33 52 C33 43 23 37 21 29 C17 20 22 9 32 7Z';
        stroke(drop,'#4c8c3ceb',2.5);fill(drop,jelly);
        stroke('M24 21 Q24 13 31 12','#f9ffd6',3.3);bead(36,13,1.8,'#fffddd');
        stroke('M39 27 L35 32','#baf958',1.5);bead(32,60,1.8,'#9cda39');break;
      }
      case 'wisp': {
        const silk=pen.createLinearGradient(5,55,54,10);
        silk.addColorStop(0,'#ae81ef06');silk.addColorStop(.24,'#af90f7b8');
        silk.addColorStop(.52,'#a9ece9e8');silk.addColorStop(.80,'#e5fff1e6');silk.addColorStop(1,'#b2f1ef26');
        fill('M4 55 C14 56 25 51 26 43 C26 34 11 31 16 21 C20 13 38 18 44 12 Q48 9 46 4 C55 17 43 22 32 23 C22 24 21 27 28 31 C43 41 34 53 22 55 Q12 58 4 55Z',silk);
        stroke('M9 53 C22 54 32 46 28 40 M19 24 Q21 19 32 19','#dcfff1af',1.5);
        stroke('M31 49 C40 42 38 36 35 33','#c2a0f4a0',1.2);break;
      }
      case 'spirit': {
        const glow=pen.createRadialGradient(31,36,0,31,36,22);
        glow.addColorStop(0,'#e4fff5ed');glow.addColorStop(.24,'#92f8ecbd');glow.addColorStop(.5,'#92c4fa65');glow.addColorStop(1,'#a58bfa00');
        bead(31,36,23,glow);
        fill('M40 7 C32 19 25 22 26 33 C27 40 33 46 37 38 C41 30 31 26 40 7Z','#c6fff0cc');
        bead(31,35,3,'#effff4');bead(20,47,1.5,'#b4a3fa99');break;
      }
    }
    pen.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.name='sneeze-reserve-and-ghost-sheet'; texture.colorSpace=SRGBColorSpace;
  return texture;
}
