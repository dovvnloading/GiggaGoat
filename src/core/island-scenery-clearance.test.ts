import { expect, it } from 'vitest';
import { Game } from './Game';

it('keeps freestanding scenery, district furniture and rooftop machinery clear in the playable island', async () => {
  const game = await Game.create({ seed: 'billy-isle' });
  try {
    game.step();
    const props = new Map(game.island.props.map(p => [p.id, p]));
    const solids = game.colliders.props;
    const byHandle = new Map([...solids].map(([id, collider]) => [collider.handle, id]));
    const loose = new Set(['bush', 'tree-pine', 'tree-oak', 'fern', 'flower', 'mushroom', 'grass-tuft',
      'stump', 'rock', 'stepping-stone', 'site-barrier', 'floodlight', 'hay-bale', 'gnome']);
    const contacts = new Set<string>();
    for (const [id, collider] of solids) {
      const kind = props.get(id)?.kind ?? '';
      const equipment = kind === 'water-tower' || kind === 'ac-unit';
      if (!(equipment || loose.has(kind) || id.startsWith('kit-') || id.startsWith('hoofington-field-stack-'))) continue;
      if (!collider.isEnabled() || collider.isSensor()) continue;
      game.physics.raw.intersectionsWithShape(collider.translation(), collider.rotation(), collider.shape, other => {
        const neighbour = byHandle.get(other.handle);
        if (!neighbour || neighbour === id || !other.isEnabled() || other.isSensor()) return true;
        const support = props.get(neighbour)?.kind;
        if (equipment && (support === 'shop' || support === 'house')) return true;
        const touch = collider.contactCollider(other, 0);
        if (touch && touch.distance < -.015) contacts.add([id, neighbour].sort().join(' / '));
        return true;
      });
    }
    expect([...contacts].sort()).toEqual([]);
  } finally {
    game.dispose();
  }
});
