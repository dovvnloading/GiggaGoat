import type { HappeningMessage } from './IslandHappenings';
import { TOWN_SECRETS, type TownId, type TownSite } from './TownSites';

export interface TownInput {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookZ: number;
  mouth?: { x: number; y: number; z: number };
  speed: number;
  grounded: boolean;
  sprint: boolean;
  jump: boolean;
  lick: boolean;
  ram: boolean;
  baa: boolean;
}
type Phase = 'idle' | 'playing' | 'won' | 'missed';
export interface TownPlay {
  phase: Phase;
  age: number;
  work: number;
  count: number;
  angle?: number;
  x: number;
  y: number;
  z: number;
  drift: number;
  pins: number;
  feedback: string;
}
export type TownImpulse = { x: number; y: number; z: number };
export const freshPlay = (): TownPlay => ({
  phase: 'idle',
  age: 0,
  work: 0,
  count: 0,
  x: 0,
  y: 0,
  z: 0,
  drift: 0,
  pins: 0,
  feedback: '',
});
export const bowlingPins = [
  [1.85, 0],
  [2.28, -0.36],
  [2.28, 0.36],
] as const;
export const pedalOrder = [0, 2, 1];
export const pedalX = (index: number) => (index - 1) * 1.5;
export const magnetX = (age: number) => 1.65 * Math.sin(age * 2.2);
const limit = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export class TownSecrets {
  readonly found = new Set<TownId>();
  site?: TownSite;
  play = freshPlay();
  impulse?: TownImpulse;
  private previous = { lick: false, ram: false, baa: false };
  constructor(
    readonly sites: readonly TownSite[],
    saved: unknown,
    private readonly reward: (site: TownSite) => void,
    private readonly cue: (site: TownSite, kind: 'work' | 'miss' | 'win', pitch?: number) => void,
  ) {
    if (Array.isArray(saved)) for (const [id] of TOWN_SECRETS) if (saved.includes(id)) this.found.add(id);
  }
  reset(): void {
    this.site = undefined;
    this.play = freshPlay();
    this.impulse = undefined;
    this.previous = { lick: false, ram: false, baa: false };
  }
  snapshot(): TownId[] {
    return TOWN_SECRETS.map(e => e[0]).filter(id => this.found.has(id));
  }
  get usingHandle(): boolean {
    const id = this.site?.entry[0];
    return (
      (this.play.phase === 'playing' || (this.play.phase === 'won' && this.previous.lick)) &&
      (id === 'sock' || id === 'egg' || id === 'sunflower' || id === 'hydrant' || id === 'magnet' || id === 'zip')
    );
  }
  get message(): HappeningMessage | undefined {
    if (!this.site) return;
    const [id, title, , hint, win] = this.site.entry,
      p = this.play;
    const task = p.phase === 'won' ? win : p.feedback || hint;
    const detail =
      p.phase === 'won'
        ? (p.feedback || 'TOWN SECRET') + ' · ' + this.found.size + ' / 20'
        : this.found.has(id)
          ? 'DISCOVERED · PLAY AGAIN'
          : 'TOWN RUMOUR';
    return { title, task, detail, source: 'town' };
  }
  locate(x: number, y: number, z: number): TownSite | undefined {
    const distance = (s: TownSite) => Math.hypot(x - s.at.x, z - s.at.z) / s.scale;
    const current = this.site;
    if (
      current &&
      Math.abs(y - current.at.y) < 8 * current.scale &&
      distance(current) < (this.play.phase === 'idle' ? 4.6 : 6.8)
    )
      return current;
    let best = 4.6,
      nearest: TownSite | undefined;
    for (const s of this.sites) {
      if (
        Math.abs(y - s.at.y) > 3 * s.scale ||
        Math.abs(x - s.at.x) > best * s.scale ||
        Math.abs(z - s.at.z) > best * s.scale
      )
        continue;
      const d = distance(s);
      if (d < best) {
        nearest = s;
        best = d;
      }
    }
    return nearest;
  }
  tick(site: TownSite | undefined, input: TownInput, dt: number): void {
    const lick = input.lick && !this.previous.lick,
      release = !input.lick && this.previous.lick,
      ram = !input.ram && this.previous.ram,
      baa = input.baa && !this.previous.baa;
    this.previous.lick = input.lick;
    this.previous.ram = input.ram;
    this.previous.baa = input.baa;
    this.impulse = undefined;
    if (site !== this.site) {
      this.site = site;
      this.play = freshPlay();
    }
    if (!site) return;
    const p = this.play;
    p.age += dt;
    if (p.phase === 'won' || p.phase === 'missed') {
      const id = site.entry[0],
        inPlace = Math.hypot(input.x, input.z - 1.45) < 1.7;
      const posing =
        p.phase === 'won' && (id === 'photo' || id === 'saturn' || id === 'scarecrow' || id === 'pedals') && inPlace;
      if (!posing && p.age > (p.phase === 'won' ? 4.5 : 2)) this.play = freshPlay();
      return;
    }
    const near = (x: number, z: number, r = 1.25) => Math.hypot(input.x - x, input.z - z) < r && input.y < 2.5;
    const sound = () => this.cue(site, 'work');
    const start = () => {
      p.phase = 'playing';
      p.age = 0;
      p.feedback = '';
      sound();
    };
    const miss = (reason: string) => {
      p.phase = 'missed';
      p.age = 0;
      p.feedback = reason;
      this.cue(site, 'miss');
    };
    const win = () => {
      p.phase = 'won';
      p.age = 0;
      p.feedback = 'REPLAY';
      if (!this.found.has(site.entry[0])) {
        this.found.add(site.entry[0]);
        this.reward(site);
        p.feedback = '+15 CUD COINS';
      }
      this.cue(site, 'win');
    };
    const idle = p.phase === 'idle';
    switch (site.entry[0]) {
      case 'pumpkin': {
        if (idle) {
          if (ram && near(-1.9, 0, 1.65)) {
            if (input.lookX < 0.4) {
              p.feedback = 'Face down the lane toward the milk bottles.';
              break;
            }
            start();
            p.x = -1.9;
            p.drift = limit(input.lookZ / input.lookX, -1, 1);
            p.feedback = 'Watch the back row!';
          }
          break;
        }
        p.x += 4.4 * dt;
        p.z += 4.4 * p.drift * dt;
        bowlingPins.forEach(([x, z], i) => {
          if (!(p.pins & (1 << i)) && Math.hypot(x - p.x, z - p.z) < 0.7) {
            p.pins |= 1 << i;
            sound();
          }
        });
        if (p.pins === 7) win();
        else if (p.x > 2.9 || Math.abs(p.z) > 2) miss('A split! Line up behind the pumpkin and try again.');
        break;
      }
      case 'sock':
        if (idle) {
          if (lick && near(-1.7, 0)) start();
          break;
        }
        if (p.count === 0) {
          p.work = limit(Math.hypot(input.x + 1.7, input.z), 0, 3);
          if (release) {
            if (p.work < 1.65) miss('That sock needs more stretch.');
            else {
              p.count = 1;
              p.age = 0;
              sound();
            }
          }
        } else if (p.age > 0.85) win();
        break;
      case 'tractor':
        if (ram && near(0, 0, 1.65)) {
          if (idle) start();
          else sound();
          p.count++;
          p.age = 0;
          p.feedback = 'Flywheel turning · ' + p.count + ' / 3';
          if (p.count === 3) win();
        } else if (!idle && p.age > 2.1) miss('The flywheel ran down. Try three quick knocks.');
        break;
      case 'egg':
        if (idle) {
          if (lick && near(-2, 0)) {
            start();
            p.feedback = 'Walk the egg to the striped cup.';
          }
          break;
        }
        p.x = input.mouth?.x ?? input.x;
        p.y = input.mouth?.y ?? input.y + 0.9;
        p.z = input.mouth?.z ?? input.z + 0.32;
        if (input.jump || (input.sprint && input.speed > 2.3)) miss('Cracked! A fresh egg is on its way.');
        else if (near(2, 0, 1.05) && input.grounded) win();
        break;
      case 'sunflower':
        if (idle) {
          if (lick && near(-2, 0)) start();
          break;
        }
        p.x = limit(input.x, -2, 2);
        if (!input.lick) {
          miss('The can sprang back. Hold Lick while walking.');
          break;
        }
        if (near(-1.5 + p.count * 1.5, 0, 1.05)) {
          p.work += dt;
          if (p.work > 0.32) {
            p.work = 0;
            p.count++;
            sound();
            if (p.count === 3) win();
          }
        }
        break;
      case 'scarecrow': {
        if (!near(0, 1.4, 1.65)) break;
        if (idle) {
          start();
          p.z = -2.2;
        }
        const dx = -input.x,
          dz = p.z - input.z;
        const facing = (dx * input.lookX + dz * input.lookZ) / Math.max(0.01, Math.hypot(dx, dz));
        if (facing < 0.1) {
          p.z = Math.min(0.22, p.z + dt * 1.05);
          p.feedback = 'Something is rustling behind you…';
        } else if (facing > 0.72 && p.z > 0.1) win();
        break;
      }
      case 'striker':
        if (!idle && input.grounded && near(0, 0.65, 1.3)) {
          if (p.work > 0.55) win();
          else this.play = freshPlay();
        } else if (!input.grounded && near(0, 0.65, 1.6)) {
          if (idle) start();
          p.work = Math.max(p.work, input.y);
        } else if (!idle && p.age > 3) this.play = freshPlay();
        break;
      case 'churn': {
        const radius = Math.hypot(input.x, input.z),
          angle = Math.atan2(input.z, input.x);
        if (radius < 0.85 || radius > 2.7) {
          p.angle = undefined;
          break;
        }
        if (p.angle !== undefined) {
          const delta = angle - p.angle;
          const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
          if (Math.abs(turn) < 0.45) {
            p.work += turn;
            p.x = Math.min(p.x, p.work);
            p.z = Math.max(p.z, p.work);
            if (idle && Math.abs(p.work) > 0.12) start();
          }
        }
        p.angle = angle;
        const lap = Math.max(p.work - p.x, p.z - p.work);
        if (lap >= Math.PI * 1.93) win();
        else if (!idle) p.feedback = 'Keep circling · ' + Math.min(99, Math.round((lap * 100) / (Math.PI * 2))) + '%';
        break;
      }
      case 'apple':
        if (idle) {
          if (ram && near(-1.8, 0, 1.7)) start();
          break;
        }
        p.x = -1.8 + 2.9 * limit(p.age / 1.65, 0, 1);
        p.y = 1.85 + 2.8 * p.age - 2.1 * p.age * p.age;
        if (p.age > 1.16 && p.y < input.y + 1.7 && near(p.x, 0, 0.96)) win();
        else if (p.y < 0.15) miss('The apple hit the grass. Get underneath it sooner.');
        break;
      case 'regatta':
        if (input.grounded && near(pedalX(p.count), 0.68, 0.72)) {
          if (idle) start();
          else sound();
          p.age = 0;
          p.count++;
          p.feedback = 'Foot pumps · ' + p.count + ' / 3';
          if (p.count === 3) win();
        }
        break;
      case 'echo':
        if (idle) {
          if (baa && near(-2, 0)) start();
          break;
        }
        if (p.age >= 0.85 && near(2, 0)) win();
        else if (p.age > 3.25) miss('The blue horn has gone quiet. Call again.');
        break;
      case 'pedals': {
        if (idle) {
          if (near(0, 0.8, 2.35)) {
            start();
            p.drift = -1;
            p.feedback = 'Watch the three amp lamps.';
          }
          break;
        }
        if (p.age < 2.4) {
          const beat = Math.min(2, Math.floor(p.age / 0.8));
          if (p.work !== beat + 1) {
            p.work = beat + 1;
            this.cue(site, 'work', [0.84, 1.06, 1.26][pedalOrder[beat]!]!);
          }
          break;
        }
        const pad = [0, 1, 2].find(i => near(pedalX(i), 0.7, 0.56) && input.grounded) ?? -1;
        if (pad >= 0 && p.drift !== pad) {
          if (pad !== pedalOrder[p.count]) {
            miss('Wrong pedal. Watch the lamps once more.');
            break;
          }
          p.count++;
          this.cue(site, 'work', [0.84, 1.06, 1.26][pad]!);
          p.feedback = 'Riff · ' + p.count + ' / 3';
          if (p.count === 3) win();
        }
        p.drift = pad;
        break;
      }
      case 'biscuit':
        if (idle) {
          if (ram && near(-1.5, 0)) {
            start();
            p.feedback = 'Quick! Stand on the flour prints by the press.';
          }
          break;
        }
        if (p.age > 1.85) {
          if (near(0.9, 0.75, 1.05)) win();
          else miss('Blank biscuit. Beat the stamp to the flour prints.');
        }
        break;
      case 'photo':
        if (!near(0, 1.45, 0.85) || input.speed > 0.65 || !input.grounded) {
          this.play = freshPlay();
          break;
        }
        if (idle) start();
        if (p.age > 1.8) win();
        else p.feedback = 'Hold that face… ' + Math.ceil(1.8 - p.age);
        break;
      case 'hydrant':
        if (idle) {
          if (lick && near(-1.6, 0)) start();
          break;
        }
        if (p.age > 1.6) {
          if (near(1.3, 0, 1.2)) {
            this.impulse = { x: 0, y: 10, z: 0 };
            win();
          } else miss('That was your jet! Get to the grate a little sooner.');
        }
        break;
      case 'magnet':
        if (idle) {
          if (lick && near(0, 0.7, 1.65)) start();
          break;
        }
        p.x = magnetX(p.age);
        if (release) {
          if (Math.abs(p.x - 1.05) < 0.42) win();
          else miss('Just bottle caps. Let go over the brass key.');
        }
        break;
      case 'saturn': {
        const aligned = near(0, 2.15, 0.57) && input.lookZ < -0.955;
        if (!aligned) {
          if (!idle) this.play = freshPlay();
          break;
        }
        if (idle) start();
        if (p.age > 0.75) win();
        break;
      }
      case 'foley':
        if (idle) {
          if (ram && near(-1.65, 0)) {
            start();
            p.feedback = 'The thunder is rolling. Give the horn a monster roar.';
          }
          break;
        }
        if (baa && near(1.6, 0)) win();
        else if (p.age > 4) miss('Missed the cue! Start again at the thunder sheet.');
        break;
      case 'zip':
        if (idle) {
          if (lick && near(-2.2, 0, 1.4)) start();
          break;
        }
        if (!input.lick) {
          miss('Hold on to the strap for the whole ride.');
          break;
        }
        p.x = limit(-2.2 + p.age * 3.4, -2.2, 2.2);
        this.impulse = {
          x: limit((p.x - input.x) * 6, -4.5, 4.5),
          y: limit((0.95 - input.y) * 5, -2, 4),
          z: limit(-input.z * 5, -3, 3),
        };
        if (p.x > 2.15 && near(2.2, 0, 0.9)) win();
        else if (p.age > 4) miss('The trolley is coming back for you.');
        break;
      case 'ducks': {
        if (idle) {
          if (baa && near(-2, 0)) {
            start();
            p.x = -2;
          }
          break;
        }
        const dx = input.x - p.x,
          dz = input.z - p.z,
          d = Math.hypot(dx, dz);
        if (d > 3.15) {
          miss('You lost your duck. Wait for the little wheels!');
          break;
        }
        if (d > 0.4) {
          const move = Math.min(d - 0.4, dt * 2.25);
          p.x += (dx / d) * move;
          p.z += (dz / d) * move;
        }
        if (Math.hypot(p.x - 2, p.z) < 1.05) win();
        break;
      }
    }
  }
}
