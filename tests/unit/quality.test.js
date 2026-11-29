import { describe, expect, it } from 'vitest';
import { pickQuality, QUALITY_PRESETS } from '../../src/core/quality.js';

describe('quality presets', () => {
  it('phones default to low, desktops to high', () => {
    expect(pickQuality({ isPhone: true }).name).toBe('low');
    expect(pickQuality({ isPhone: false }).name).toBe('high');
  });

  it('a requested preset overrides the guess, unknown names are ignored', () => {
    expect(pickQuality({ requested: 'medium', isPhone: true }).name).toBe('medium');
    expect(pickQuality({ requested: 'ultra', isPhone: true }).name).toBe('low');
  });

  it('matches the budget table in docs/SPEC.md', () => {
    expect(QUALITY_PRESETS.high.particles).toBe(20000);
    expect(QUALITY_PRESETS.low.particles).toBe(5000);
    expect(QUALITY_PRESETS.high.deformationSize).toBe(1024);
    expect(QUALITY_PRESETS.low.deformationSize).toBe(512);
    expect(QUALITY_PRESETS.high.shadowCascades).toBe(3);
    expect(QUALITY_PRESETS.low.shadowCascades).toBe(1);
  });
});
