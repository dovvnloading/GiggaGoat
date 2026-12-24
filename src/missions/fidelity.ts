/** Roundness of the modelling kit: how many sides a curve gets. Higher is smoother and costs more triangles. */
let factor = 1;
export const setFidelity = (value: number): void => { factor = value; };
export const seg = (sides: number): number => Math.round(sides * factor);
