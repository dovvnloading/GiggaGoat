import { afterAll, beforeAll, vi } from 'vitest';
import * as world from '../../src/world';

// These integration suites start several fresh physics worlds on the same terrain.
// Keep one pristine generated layout per seed and give every game its own copy.
export function reuseIslandLayouts(): void {
  const generate = world.generateIsland;
  const layouts = new Map<string, world.IslandData>();
  beforeAll(() => {
    vi.spyOn(world, 'generateIsland').mockImplementation((options = {}) => {
      const key = JSON.stringify([options.seed ?? 'billy-isle', options.size ?? 600, options.resolution ?? 193]);
      let layout = layouts.get(key);
      if (!layout) {
        layout = generate(options);
        layouts.set(key, layout);
      }
      return structuredClone(layout);
    });
  });
  afterAll(() => {
    vi.mocked(world.generateIsland).mockRestore();
    layouts.clear();
  });
}
