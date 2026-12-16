import { describe, expect, it } from 'vitest';
import { wonderDefinition } from '../gameplay/winterlight-wonders';
import type { IslandData } from '../world/types';
import { WinterlightWonders } from './WinterlightWonders';

describe('Wonder Pouch guidance', () => {
  it('pins the playable start on a rotated site and releases the map on arrival', () => {
    // Supply only local station data. No terrain, game or save is needed.
    class BellFixture extends WinterlightWonders {
      override get layout() {
        return { sites: [{ ...wonderDefinition('carol-bells'), position: { x: 10, y: 0, z: 20 },
          yaw: Math.PI / 2, radius: 8, arena: 0, scale: 2 }] };
      }
    }
    const wonders = new BellFixture({} as IslandData, undefined, () => undefined);
    wonders.active = true;
    wonders.guideTo('carol-bells');
    const pin = wonders.guide!;
    expect(pin.position.x).toBeCloseTo(15.8);
    expect(pin.position.z).toBeCloseTo(20);
    wonders.tick({ x: 0, y: 0, z: 0 }, true, 1, 1, { x: 0, z: 0 }, true);
    expect(wonders.guide).toBe(pin);
    wonders.tick(pin.position, true, 1, 2, { x: 0, z: 0 }, true);
    expect(wonders.guide).toBeUndefined();
    expect(wonders.ledger.snapshot().solved).toBe(0);
    wonders.ledger.solve('carol-bells');
    wonders.guideTo('carol-bells');
    expect(wonders.guide).toBeUndefined();
  });
});
