import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { craft, scrap } from './crafted';

const hull = (piece: T.Object3D): T.BufferGeometry => { let found: T.BufferGeometry | undefined; piece.traverse(node => { if (node instanceof T.Mesh) found ??= node.geometry as T.BufferGeometry; }); return found!; };

describe('crafted prizes', () => {
  it('build once per character and free everything with the last copy', () => {
    const shown = craft('clam-crown', 'goat'), worn = craft('clam-crown', 'goat'), roman = craft('clam-crown', 'roman');
    expect(hull(worn)).toBe(hull(shown));
    expect(hull(roman)).not.toBe(hull(shown));
    expect((worn.userData['box'] as T.Box3).isEmpty()).toBe(false);
    let freed = 0;
    hull(shown).addEventListener('dispose', () => { freed++; });
    scrap(shown); scrap(shown); scrap(worn);
    expect(freed).toBe(0);
    scrap(roman);
    expect(freed).toBe(1);
    const again = craft('clam-crown', 'goat');
    expect(hull(again)).not.toBe(hull(worn));
    scrap(again);
  });
});
