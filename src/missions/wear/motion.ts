import * as T from 'three';

/** What the air and the ground are doing to whoever is wearing the piece. */
export interface Weather { time: number; /** 0 still, 1 flat out. */ speed: number; airborne: boolean; seated: boolean }
interface Sway {
  time: number; at: T.Vector3; pace: T.Vector3;
  /** Swing to the side and fore-and-aft, with their speeds. */
  x: number; z: number; vx: number; vz: number;
  wind: number; lift: number; sit: number; breath: number; airborne: boolean; landed: number; fell: number; blown: number;
  /** Seconds spent standing still, and how far the stowaway has climbed out. */
  still: number; out: number;
}
const { sin, max, min, abs, exp, PI } = Math;
const { clamp, damp, smoothstep } = T.MathUtils;
/** One per copy, so the wardrobe's turntable and the piece being worn never share a swing. */
const states = new WeakMap<T.Object3D, Sway>();
const at = new T.Vector3(), pace = new T.Vector3(), push = new T.Vector3(), turn = new T.Quaternion();

const blend = (node: T.Object3D | undefined, name: string, amount: number): void => {
  const mesh = node as T.Mesh | undefined, i = mesh?.morphTargetDictionary?.[name];
  if (i !== undefined) mesh!.morphTargetInfluences![i] = amount;
};
/** How stiffly each piece springs back, how fast it settles, and how far a shove moves it. */
const SPRING: Record<string, readonly [stiff: number, damping: number, give: number]> = {
  'chef-tower': [70, 5.2, .5], 'captain-bicorne': [90, 4.5, 1.1], 'astro-bubble': [46, 2.6, .55], 'goat-chain': [58, 3.4, .8], 'flower-lei': [64, 5, .7], 'hero-cape': [30, 4.5, .5], 'stowaway-box': [80, 6, .35],
};

/** Moves the loose parts of a worn prize: swinging, sloshing, flapping and drifting. */
export function stir(piece: T.Object3D, air: Weather): void {
  const { time } = air; piece.getWorldPosition(at);
  let s = states.get(piece);
  if (!s || time < s.time || time - s.time > .5) states.set(piece, s = { time, at: at.clone(), pace: new T.Vector3(), x: 0, z: 0, vx: 0, vz: 0, wind: s?.wind ?? 0, lift: 0, sit: air.seated ? 1 : 0, breath: s?.breath ?? 0, airborne: air.airborne, landed: -9, fell: time + 3, blown: 0, still: s?.still ?? 0, out: s?.out ?? 0 });
  const dt = min(.05, time - s.time);
  if (dt > 0) {
    pace.copy(at).sub(s.at).divideScalar(time - s.time); if (pace.length() > 60) pace.copy(s.pace);
    push.copy(pace).sub(s.pace).divideScalar(dt).clampLength(0, 60); s.pace.copy(pace); s.at.copy(at); s.time = time;
    push.applyQuaternion(piece.getWorldQuaternion(turn).invert());
    const [stiff, damping, give] = SPRING[piece.name] ?? [60, 5, .6];
    // Two small steps keep the spring steady at low frame rates.
    for (let i = 0; i < 2; i++) { const h = dt / 2; s.vx += (-push.x * give - stiff * s.x - damping * s.vx) * h; s.vz += (-push.z * give - stiff * s.z - damping * s.vz) * h; s.x = clamp(s.x + s.vx * h, -.55, .55); s.z = clamp(s.z + s.vz * h, -.55, .55); }
    s.wind = damp(s.wind, air.airborne ? max(.75, air.speed) : air.speed, 6, dt); s.lift = damp(s.lift, air.airborne ? 1 : 0, 9, dt); s.sit = damp(s.sit, air.seated ? 1 : 0, 8, dt);
    s.breath = clamp(s.breath + (air.speed > .7 ? dt / 4 : -dt / 6), 0, 1); s.blown += dt * (2.2 + 9 * s.wind);
    if (s.airborne && !air.airborne) { s.landed = time; s.vz -= 1.6; }
    s.airborne = air.airborne;
  }
  const find = (name: string): T.Object3D | undefined => piece.getObjectByName(name), age = time - s.landed, w = s.wind;
  switch (piece.name) {
    case 'chef-tower': {
      const tower = find('tower'), idle = .035 * sin(time * 1.3); blend(tower, 'left', clamp(s.x * 1.5 + idle, -.75, .75)); blend(tower, 'ahead', clamp(s.z * 1.5 + .16 * w + .02 * sin(time * 1.7), -.7, .8));
      const flour = find('flour'); if (flour) { flour.visible = age < .8; const t = clamp(age / .8, 0, 1), grow = .9 + 1.1 * (1 - (1 - t) ** 3); flour.scale.set(grow, max(.02, grow * (1 - t)), grow); flour.position.y = flour.userData['y'] ??= flour.position.y; flour.position.y += .1 * t - .22 * t * t; }
      break;
    }
    case 'captain-bicorne': {
      for (const [name, side] of [['tassel-left', -1], ['tassel-right', 1]] as const) find(name)?.rotation.set(-s.z * 1.5 + .5 * w + .1 * w * sin(time * 11 + side), 0, s.x * 1.6 + .04 * sin(time * 1.9 + side));
      find('feather')?.rotation.set(.1 * sin(time * 2.3) + .3 * w + .16 * w * sin(time * 23) - s.z * .5, 0, .06 * sin(time * 1.7) + s.x * .6 + .07 * w * sin(time * 31));
      break;
    }
    case 'astro-bubble': {
      find('water')?.rotation.set(-s.z * .7 + .02 * sin(time * 2.1), 0, s.x * .7 + .025 * sin(time * 1.6));
      find('aerial')?.rotation.set(s.z * .8, 0, -s.x * .8);
      const on = time % 1.3 < .22, lamp = find('lamp-on'), off = find('lamp-off'); if (lamp && off) { lamp.visible = on; off.visible = !on; }
      const fog = find('fog') as T.Mesh | undefined, thick = smoothstep(s.breath, .3, 1) * (.8 + .2 * sin(time * 7));
      if (fog) { fog.visible = thick > .02; const material = fog.material as T.Material; fog.onBeforeRender = () => { if (material.opacity !== thick) { material.opacity = thick; } }; }
      break;
    }
    case 'goat-chain': {
      find('pendant')?.rotation.set(clamp(-s.z * .9, -.1, .5) + .03 * sin(time * 1.4), 0, s.x * 1.4 + .02 * sin(time * 1.1));
      blend(find('links'), 'swing', s.x * .8); blend(find('links'), 'jump', clamp(s.lift * .35 + exp(-age * 7) * abs(sin(age * 24)) * .4 * (age < 2 ? 1 : 0), 0, .6));
      break;
    }
    case 'flower-lei': {
      const loop = find('loop'); blend(loop, 'swing', s.x * 1.6 + .05 * sin(time * 1.6)); blend(loop, 'lift', clamp(.45 * w * (.75 + .25 * sin(time * 12)) + .5 * s.lift - s.z * .6, 0, 1));
      const petal = find('petal');
      if (petal) {
        if (time > s.fell + 1.7) s.fell = time + (w > .3 ? 2.5 : 7);
        const t = (time - s.fell) / 1.7, home = petal.userData['home'] as readonly number[] | undefined ?? (petal.userData['home'] = petal.position.toArray()); petal.visible = t > 0 && t < 1;
        petal.position.set(home[0]! + .09 * sin(t * 8), home[1]! - .75 * t, home[2]! + t * .5 * w - .05 * t); petal.rotation.set(t * 5, t * 3, sin(t * 8)); petal.scale.setScalar(max(.01, min(1, t * 8, (1 - t) * 6)));
      }
      break;
    }
    case 'hero-cape': {
      const cloth = find('cloth'), loose = 1 - s.sit, run = min(1, w), jump = s.lift * loose;
      blend(cloth, 'run', run * (1 - .35 * s.lift) * loose + .02 + clamp(s.z * .5, -.05, .3) * loose); blend(cloth, 'billow', jump * (.75 + .12 * sin(time * 9)) + .08 * run * loose * sin(time * 5)); blend(cloth, 'sit', s.sit);
      const ripple = (.03 + .55 * run + .3 * s.lift) * (loose + s.sit * .12); blend(cloth, 'ripple-a', ripple * sin(s.blown)); blend(cloth, 'ripple-b', ripple * sin(s.blown + PI / 2)); blend(cloth, 'swing', clamp(s.x * 1.6 + .03 * sin(time * 1.1), -.8, .8) * loose);
      break;
    }
    case 'stowaway-box': {
      // A paw first, then the face. A sprint sends him back in; a jump throws him up; in a car he enjoys the view.
      s.still = air.speed < .12 && !air.airborne ? s.still + dt : 0; const up = s.airborne ? 1 : s.sit > .5 ? .85 : air.speed > .5 ? 0 : s.still > 1.1 ? 1 : s.still > .5 ? .34 : min(s.out, .34);
      s.out = damp(s.out, up, up > s.out ? (s.airborne ? 16 : 4.5) : 11, dt); const o = s.out, open = smoothstep(o, .02, .5), face = smoothstep(o, .36, 1), box = find('box'), cat = find('cat'), peek = find('peek');
      const lid = 2.15 * open + .1 * w * abs(sin(time * 19)) + .35 * s.lift; find('flap-left')?.rotation.set(0, 0, lid); find('flap-right')?.rotation.set(0, 0, -lid * .96 - .03);
      if (box) { const [bx, by, bz] = box.userData['home'] as readonly number[] | undefined ?? (box.userData['home'] = box.position.toArray()) as number[], rattle = age < .4 ? exp(-age * 9) * .05 * sin(age * 50) : 0; box.rotation.set(-s.z * .16, 0, s.x * .22 + rattle); box.position.set(bx!, by! + .02 * s.lift + s.sit * (box.userData['lift'] as number), bz!); }
      if (cat) { const [cx, cy, cz] = cat.userData['home'] as readonly number[] | undefined ?? (cat.userData['home'] = cat.position.toArray()) as number[], nosy = sin(time * .7) * .75 + .25 * sin(time * 1.9); cat.visible = o > .2; cat.position.set(cx!, cy! + .255 * face + .05 * s.lift * face + .004 * sin(time * 5) * face, cz! + .02 * face); cat.rotation.set(.1 * sin(time * 1.3) - .22 * s.lift, nosy * face, .16 * sin(time * .9 + 1) + s.x * .5); }
      for (const [name, side] of [['paw-left', -1], ['paw-right', 1]] as const) { const p = find(name); if (!p) continue; const at = p.userData['home'] as readonly number[] | undefined ?? (p.userData['home'] = p.position.toArray()), late = smoothstep(o, side < 0 ? .06 : .3, side < 0 ? .3 : .55); p.visible = late > .02; p.position.set(at[0]!, at[1]! - .09 * (1 - late) + .006 * late, at[2]! + .002 * late); p.rotation.x = .35 * late + (side < 0 && face < .3 ? .25 * sin(time * 7) * late : 0); }
      if (peek) { peek.visible = face < .4; const blink = time % 3.4 < .13 || (time + .28) % 6.8 < .1; peek.scale.set(1, blink ? .06 : 1, 1); peek.position.x = .01 * sin(time * 1.1) + .006 * sin(time * 2.7); }
      break;
    }
    case 'butterfly-wings': {
      const beat = sin(s.blown * 1.35), open = .5 - .1 * w - .2 * s.lift, reach = (.14 + .46 * w) * (1 - .35 * s.lift);
      for (const [name, side] of [['left', -1], ['right', 1]] as const) for (const which of ['upper', 'lower'] as const) {
        const wing = find(which + '-' + name), late = which === 'lower' ? sin(s.blown * 1.35 - .5) : beat;
        wing?.rotation.set(0, 0, side * (open + late * reach)); blend(wing, 'bow', -Math.cos(s.blown * 1.35 - (which === 'lower' ? .5 : 0)) * (.12 + .75 * w));
      }
      // Folded flat down the back in a car, so nothing pushes through the seat.
      if (s.sit > .01) for (const [name, side] of [['left', -1], ['right', 1]] as const) for (const which of ['upper', 'lower'] as const) find(which + '-' + name)?.rotation.set(0, -side * s.sit * (which === 'upper' ? 1.95 : .75), side * (open + beat * reach) * (1 - .85 * s.sit));
      const dust = find('dust');
      if (dust) { const t = (s.blown * 1.35 / (PI * 2)) % 1; dust.visible = w > .45 && s.sit < .1 && t > .25; dust.position.y = -.55 * (t - .25) ** 1.4; dust.scale.setScalar(1 + .18 * t); }
      break;
    }
  }
}
