/** The house on paper, in metres from the middle of the plot. Local −Z is the front, where the drive runs out to the road.
 * The walls you bump into and the walls you see are both built from these numbers. */

/** Half extents of the whole plot. */
export const PLOT = { half: 15, depth: 13 } as const;
/** The house body behind the porch: centre, half size and wall height. */
export const HOUSE = { z: 6.3, hx: 5, hz: 3.7, wall: 5.2, ridge: 8.4 } as const;
export const DOOR_Z = 1;
export const BAY_X = [4.4, -4.4, 8.6, -8.6, 12.8, -12.8] as const;
export const BAY_Z = -6.6;
export const CHIMNEY = { x: 2.9, z: 8.2, top: 9.35 } as const;
/** The porch floor, and stairs from its front edge down to however far below the grass is. */
export const PORCH = { half: 1.36, front: .42, top: .03, rise: .2, run: .36 } as const;
export function stairs(ground: (x: number, z: number) => number): number {
  const { front, top, rise, run } = PORCH; let n = 0;
  while (n < 9 && top - rise * n - .1 > ground(0, front - run * (n + .5))) n++;
  return n;
}
/** Each car port covers three bays: from just beside the path out to the edge of the plot. */
export const PORT = { from: 2.45, to: 14.75, front: BAY_Z - 2.75, back: BAY_Z + 2.65, low: 3.25, high: 3.8 } as const;
/** Posts stand between the bays, out of the way of the doors. */
export const POSTS: readonly (readonly [x: number, z: number])[] = [-1, 1].flatMap(s => [PORT.from + .1, 6.5, 10.7, PORT.to - .1]
  .flatMap(x => [[s * x, PORT.front + .15] as const, [s * x, PORT.back - .15] as const]));
/** The lookout stands through the back of the roof, from the third stage on. */
export const TOWER = { x: -2.9, z: 8.1, r: 1.12, from: 5.4, floor: 10.3, top: 12.1, tip: 14.6 } as const;
/** The letterbox by the drive. */
export const LETTERBOX = { x: 2.3, z: -11.2 } as const;
/** Pinchy's rock pool, once he has moved in. */
export const POOL = { x: 6.5, z: 4.1 } as const;
/** Searchlights, from the fourth stage on. */
export const LAMPS: readonly (readonly [x: number, z: number])[] = [[-5.75, 1.5], [5.75, 1.5]];
