import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Game } from './Game';
import { V } from '../physics';

describe('Downtown market cart in Free Roam', () => {
  let game: Game;
  beforeAll(async () => {
    game = await Game.create();
  });
  afterAll(() => game.dispose());
  it('stays parked beside its stock until a player boards', () => {
    const cart = game.cart;
    cart.recall();
    for (let i = 0; i < 300; i++) game.step();
    expect(Math.hypot(cart.position.x - cart.home.x, cart.position.z - cart.home.z)).toBeLessThan(.1);
    expect(cart.position.y - cart.home.y).toBeCloseTo(.25, 1);
  });
  function board() {
    game.cart.recall();
    game.teleport({ ...game.cart.home, z: game.cart.home.z + 2.4 });
    expect(game.cartPrompt).toBe('RIDE SHOPPING CART');
    expect(game.interactCart()).toBe(true);
    game.step();
  }
  it('extends its rear deck to fit each goat and rights the duck on retry', () => {
    const cart = game.cart;
    for (const size of [0.6, 1, 1.6, 3]) {
      cart.mount({}, size);
      const deck = cart.body.collider(cart.body.numColliders() - 1);
      expect(deck.halfExtents()!.z * 2).toBeCloseTo(cart.deckLength);
      const feetZ = 0.8 + 1.03 * size;
      expect(feetZ - 0.3 * size).toBeGreaterThan(0.7);
      expect(feetZ + 0.53 * size).toBeLessThan(0.7 + cart.deckLength);
    }
    const duck = cart.goods.find((g) => g.name === 'rubber duck')!.body;
    duck.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true);
    cart.ridden = false;
    cart.recall();
    expect(duck.rotation().w).toBeCloseTo(1);
  });
  it('loads three loose bodies, launches from the delivery ramp and measures a landing', () => {
    board();
    for (let i = 0; i < 3; i++) {
      game.step({ tongue: true });
      game.step();
    }
    expect(game.cart.load.map((i) => i.name).sort()).toEqual(['bowling ball', 'melon', 'rubber duck']);
    let peak = 0,
      launch = false;
    for (let i = 0; i < 325; i++) {
      game.step({ moveZ: i < 151 ? 1 : 0 });
      peak = Math.max(peak, game.cart.position.y - game.cart.ramp.y);
      launch ||= game.cart.result.startsWith('Keep');
    }
    expect(peak).toBeGreaterThan(2.6);
    expect(launch).toBe(true);
    expect(game.cart.result).toMatch(/Clean landing! 3 aboard/);
    expect(game.cart.bestFullLanding).toBeGreaterThan(4);
    game.step({ flop: true });
    expect(Math.abs(game.cart.position.x - game.cart.home.x)).toBeLessThan(0.15);
    expect(game.cart.ridden).toBe(true);
    expect(game.interactCart()).toBe(true);
  });
  it('can scoop a loose market crate and takes longer to accelerate under load', () => {
    board();
    for (let i = 0; i < 45; i++) game.step({ moveZ: 1 });
    const emptySpeed = game.cart.speed;
    game.step({ flop: true });
    game.step();
    for (let i = 0; i < 3; i++) {
      game.step({ reelTongue: true });
      game.step();
    }
    for (let i = 0; i < 45; i++) game.step({ moveZ: 1 });
    expect(game.cart.speed).toBeLessThan(emptySpeed);
    game.step({ flop: true });
    game.step();
    const body = game.colliders.bodies.get('downtown-market-flower-crate')!;
    const previous = body.translation();
    body.setTranslation(
      { ...game.cart.position, z: game.cart.position.z - 0.9, y: game.cart.position.y + 0.7 },
      true,
    );
    game.step({ reelTongue: true });
    expect(game.cart.load.some((item) => item.body.handle === body.handle)).toBe(true);
    game.step({ flingTongue: true });
    expect(body.linvel().y).toBeGreaterThan(3);
    body.setTranslation(previous, true);
    body.setLinvel(V(), true);
    game.interactCart();
  });
  it('can shake groceries loose by turning broadside before touchdown', () => {
    board();
    for (let i = 0; i < 3; i++) {
      game.step({ reelTongue: true });
      game.step();
    }
    let airTicks = 0;
    for (let i = 0; i < 350; i++) {
      if (game.cart.result.startsWith('Keep')) airTicks++;
      game.step({ moveZ: 1, moveX: airTicks > 3 && airTicks < 49 ? 1 : 0, sprint: true });
    }
    expect(airTicks).toBeGreaterThan(40);
    expect(game.cart.result).toMatch(/Lost the|Total spill/);
    expect(game.cart.load.length).toBeLessThan(3);
    game.interactCart();
  });
  it('counts cargo thrown during flight as lost and lets the player try again', () => {
    board();
    for (let i = 0; i < 3; i++) {
      game.step({ tongue: true });
      game.step();
    }
    for (let i = 0; i < 230 && !game.cart.result; i++) game.step({ moveZ: 1 });
    expect(game.cart.result).toMatch(/^Keep/);
    game.step({ flingTongue: true });
    for (let i = 0; i < 180; i++) game.step();
    expect(game.cart.result).toBe('Total spill! Empty basket');
    expect(game.cart.load).toHaveLength(0);
    game.step({ flop: true });
    game.step();
    expect(game.cart.result).toBe('');
    game.interactCart();
  });
  it('throws loose cargo independently and preserves forward momentum when the goat bails', () => {
    board();
    game.step({ tongue: true });
    game.step();
    const item = game.cart.load[0]!;
    game.step({ flingTongue: true });
    expect(item.body.linvel().y).toBeGreaterThan(3);
    expect(game.cart.load.length).toBe(0);
    for (let i = 0; i < 45; i++) game.step({ moveZ: 1 });
    const before = game.cart.position,
      speed = game.cart.speed;
    game.step({ jump: true });
    expect(game.cart.ridden).toBe(false);
    expect(game.goat.bodies.every((b) => b.isEnabled())).toBe(true);
    expect(game.goat.torso.linvel().y).toBeGreaterThan(2);
    for (let i = 0; i < 12; i++) game.step();
    expect(before.x - game.cart.position.x).toBeGreaterThan(0.4);
    expect(speed).toBeGreaterThan(3);
    game.teleport(V(game.cart.home.x, game.cart.home.y, game.cart.home.z));
  });
});
