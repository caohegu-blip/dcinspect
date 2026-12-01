import { describe, expect, it } from 'vitest';
import { getMotionPreset } from './motion';

describe('motion presets', () => {
  it('removes movement and looping animation when reduced motion is preferred', () => {
    const preset = getMotionPreset(true);

    expect(preset.page.initial).toEqual({ opacity: 1, y: 0 });
    expect(preset.page.transition.duration).toBe(0);
    expect(preset.signalPulse.animate).toEqual({ opacity: 1, scale: 1 });
    expect(preset.signalPulse.transition.repeat).toBe(0);
  });

  it('provides short, deliberate transitions for the control console', () => {
    const preset = getMotionPreset(false);

    expect(preset.page.initial).toEqual({ opacity: 0, y: 14 });
    expect(preset.page.transition.duration).toBeGreaterThan(0);
    expect(preset.card.transition.delay).toBeGreaterThanOrEqual(0);
    expect(preset.signalPulse.transition.repeat).toBe(Infinity);
  });
});
