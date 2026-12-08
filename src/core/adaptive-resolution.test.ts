import { describe, expect, it } from 'vitest';
import { AdaptiveResolution } from './AdaptiveResolution';

describe('adaptive resolution', () => {
  it('keeps a healthy software frame at native resolution and adapts sustained overload at 30 Hz', () => {
    const controller = new AdaptiveResolution('high', 1);
    controller.configure('high', 1, 30);
    for (let i = 0; i < 180; i++) controller.sample(1000 / 30, 23, 1 / 30);
    expect(controller.ratio).toBe(1);
    for (let i = 0; i < 180; i++) controller.sample(60, 42, .06);
    expect(controller.ratio).toBe(.6);
    for (let i = 0; i < 720; i++) controller.sample(1000 / 30, 13, 1 / 30);
    expect(controller.ratio).toBe(1);
  });
  it('drops gradually during sustained slow frames and respects the lower bound', () => {
    const controller = new AdaptiveResolution('high', 1);
    const changes: number[] = [];
    for (let i = 0; i < 450; i++) {
      const next = controller.sample(31, 19, 1 / 30);
      if (next !== null) changes.push(next);
    }
    expect(changes.length).toBeGreaterThan(0);
    expect(changes[0]).toBeLessThan(1);
    expect(controller.ratio).toBe(controller.minimum);
    expect(controller.ratio).toBeGreaterThan(0);
  });

  it('uses sustained slow wall-clock frames without reacting to one isolated stall', () => {
    const controller = new AdaptiveResolution('high', 1);
    for (let i = 0; i < 60; i++) controller.sample(16.7, 4, 1 / 60);
    expect(controller.sample(160, 20, .16)).toBeNull();
    for (let i = 0; i < 20; i++) controller.sample(16.7, 4, 1 / 60);
    expect(controller.ratio).toBe(1);
    for (let i = 0; i < 14; i++) controller.sample(160, 20, .16);
    expect(controller.ratio).toBeLessThan(1);
  });

  it('recovers slowly with headroom but never exceeds the configured cap', () => {
    const controller = new AdaptiveResolution('medium', 2);
    for (let i = 0; i < 300; i++) controller.sample(30, 16, 1 / 30);
    const reduced = controller.ratio;
    expect(reduced).toBeLessThan(1);
    for (let i = 0; i < 1500; i++) controller.sample(12, 7, 1 / 60);
    expect(controller.ratio).toBeGreaterThan(reduced);
    expect(controller.ratio).toBe(1);
  });

  it('restores native resolution at a steady 60 Hz with room in the render budget', () => {
    const controller = new AdaptiveResolution('high', 1);
    for (let i = 0; i < 90; i++) controller.sample(26, 16, .026);
    const reduced = controller.ratio;
    expect(reduced).toBeLessThan(1);
    for (let i = 0; i < 480; i++) controller.sample(1000 / 60, 10.5, 1 / 60);
    expect(controller.ratio).toBe(reduced);
    for (let i = 0; i < 480; i++) controller.sample(1000 / 60, 4, 1 / 60);
    expect(controller.ratio).toBe(1);
  });

  it('ignores pauses, resume spikes and alternating noisy frames', () => {
    const controller = new AdaptiveResolution('high', 1);
    for (let i = 0; i < 180; i++) {
      controller.sample(i % 2 ? 13 : 20, 9, 1 / 60);
    }
    expect(controller.ratio).toBe(1);
    controller.sample(80, 60, 2);
    for (let i = 0; i < 200; i++) controller.sample(33, 21, 1 / 30, false);
    expect(controller.ratio).toBe(1);
  });

  it('updates the High cap on a same-preset display change and preserves adaptation', () => {
    const controller = new AdaptiveResolution('high', 1);
    expect(controller.updateDpr(2)).toBeNull();
    expect(controller.maximum).toBe(1.25);
    expect(controller.ratio).toBe(1);
    for (let i = 0; i < 1500; i++) controller.sample(12, 4, 1 / 60);
    expect(controller.ratio).toBe(1.25);
    expect(controller.updateDpr(1)).toBe(1);
    expect(controller.maximum).toBe(1);
    for (let i = 0; i < 200; i++) controller.sample(32, 20, 1 / 30);
    const reduced = controller.ratio;
    expect(reduced).toBeLessThan(1);
    expect(controller.updateDpr(2)).toBeNull();
    expect(controller.ratio).toBe(reduced);
    expect(controller.updateDpr(2)).toBeNull();
    expect(controller.maximum).toBe(1.25);
  });

  it('clamps display changes to the correct software floor and retains its 30 Hz budget', () => {
    const controller = new AdaptiveResolution('high', 1);
    controller.configure('high', 1, 30);
    expect(controller.updateDpr(.5)).toBe(.5);
    expect(controller.maximum).toBe(.5);
    expect(controller.minimum).toBe(.5);
    expect(controller.updateDpr(2)).toBe(.6);
    expect(controller.minimum).toBe(.6);
    expect(controller.maximum).toBe(1.25);
    for (let i = 0; i < 180; i++) controller.sample(1000 / 30, 23, 1 / 30);
    expect(controller.ratio).toBe(.6);
    for (let i = 0; i < 1500; i++) controller.sample(1000 / 30, 8, 1 / 30);
    expect(controller.ratio).toBe(1.25);
  });

  it('resets budgets when the preset changes', () => {
    const controller = new AdaptiveResolution('high', 2);
    for (let i = 0; i < 200; i++) controller.sample(32, 20, 1 / 30);
    expect(controller.configure('low', 2)).toBe(0.8);
    expect(controller.maximum).toBe(0.8);
    expect(controller.minimum).toBe(0.6);
    expect(controller.sample(10, 5, 1 / 60)).toBeNull();
    expect(controller.configure('high', 1)).toBe(1);
  });
});
