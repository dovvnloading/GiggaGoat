import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { generateIsland } from './island';
import { buildHabitatBeds, planHabitatBeds } from './habitat-beds';
import { plantingPaving } from './planting-paving';
import * as library from './library-props';
import { plantKitBatches } from './plant-palette';
import { gridSample, terrainSurfaceHeight } from './terrain';

describe('planted island habitats', () => {
  it('keeps late-loading summer art dormant while winter soil and stones remain visible', async () => {
    const island = generateIsland();
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release=resolve; });
    const loader = vi.spyOn(library,'loadGroundedKitGeometry').mockImplementation(async () => {
      await waiting;
      const geo = new THREE.BoxGeometry(1,1,1).toNonIndexed();
      geo.setAttribute('color',new THREE.Float32BufferAttribute(new Array(geo.attributes.position!.count*3).fill(.5),3));
      geo.computeBoundingBox(); return geo;
    });
    vi.stubGlobal('document',{});
    const ground = new THREE.MeshToonMaterial();
    const beds = buildHabitatBeds(island, ground);
    try {
      beds.summer.visible=false;
      release();
      await vi.waitFor(() => expect(beds.group.getObjectByName('planted-flower_yellowA')).toBeDefined());
      const visible = new Set<string>();
      beds.group.traverseVisible(obj=>visible.add(obj.name));
      expect(visible.has('tilled-furrows')).toBe(true);
      expect((beds.group.getObjectByName('tilled-furrows') as THREE.Mesh).material).toBe(ground);
      expect(visible.has('planted-rock_smallFlatC')).toBe(true);
      expect(visible.has('planted-crops_cornStageD')).toBe(false);
      expect(visible.has('planted-flower_yellowA')).toBe(false);
      beds.summer.visible=true;
      beds.group.traverseVisible(obj=>visible.add(obj.name));
      expect(visible.has('planted-flower_yellowA')).toBe(true);
      expect(visible.has('tilled-furrows')).toBe(true);
    } finally {
      beds.dispose(); ground.dispose(); loader.mockRestore(); vi.unstubAllGlobals();
    }
  });
  it('plants continuous rows with grounded roots, and leaves ensemble footprints clear', () => {
    const island = generateIsland({ seed: 'billy-isle' });
    const beds = planHabitatBeds(island);
    const crops = ['crop_turnip', 'crops_leafsStageB', 'crops_cornStageD'] as const;
    const dirt = beds.get('crops_dirtSingle')!;
    const onPaving = plantingPaving(island);
    expect(dirt.length).toBeGreaterThanOrEqual(60);
    expect(dirt.length % 15).toBe(0);
    expect(dirt.filter(plant => onPaving(plant, .45))).toEqual([]);
    expect(crops.reduce((n, crop) => n + beds.get(crop)!.length, 0)).toBe(dirt.length);
    expect(beds.get('mushroom_tanGroup')!.length).toBeGreaterThan(0);
    expect(beds.get('grass_leafsLarge')!.length).toBeGreaterThan(0);
    expect(beds.get('tree_pineGroundA')!.length).toBeGreaterThan(20);
    for (const [model, batch] of beds) for (const p of batch) {
      const mountain = Math.hypot(p.x, p.z) < 108;
      const ground = mountain ? terrainSurfaceHeight(island, p.x, p.z) : gridSample(island, p.x, p.z);
      if (mountain && model === 'rock_smallFlatC') {
        expect(p.y).toBeLessThan(ground);
        expect(p.y + p.height * .71).toBeGreaterThan(ground);
      } else expect(Math.abs(p.y - ground)).toBeLessThan(.06);
      for (const set of island.districtSets ?? []) for (const m of set.pieces) {
        expect(Math.hypot(p.x - m.bottom.x, p.z - m.bottom.z)).toBeGreaterThan(.5 * m.length);
      }
    }
    for (const kind of ['tree-pine', 'tree-oak'] as const) {
      const trees = island.props.filter(p => p.kind === kind);
      const variants = plantKitBatches(trees);
      const slots = [...variants.values()].flat();
      expect(variants.size).toBeGreaterThanOrEqual(3);
      expect(new Set(slots).size).toBe(slots.length);
      expect(slots.length).toBeGreaterThan(trees.length / 2);
      expect(slots.length).toBeLessThan(trees.length);
    }
  });
});
