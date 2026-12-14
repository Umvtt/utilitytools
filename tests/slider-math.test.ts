import { describe, expect, it } from 'vitest';
import {
  SLIDER_STEPS,
  bytesToSliderPos,
  computeProportionalDimensions,
  computeRealisticMinBytes,
  estimateResizeOutcome,
  estimateTargetSizeOutcome,
  sliderPosToBytes,
} from '../src/tools/image-studio/sliderMath';

describe('custom logarithmic size slider & estimator', () => {
  it('computes realistic minimum bytes for tiny and huge images', () => {
    const tinyMin = computeRealisticMinBytes(2500);
    expect(tinyMin).toBeGreaterThanOrEqual(512);
    expect(tinyMin).toBeLessThan(2500);

    const hugeMin = computeRealisticMinBytes(20 * 1024 * 1024); // 20 MB
    expect(hugeMin).toBeGreaterThanOrEqual(4096);
    expect(hugeMin).toBeLessThanOrEqual(250 * 1024);
  });

  it('gives fine-grained control over small values on huge files (logarithmic curve)', () => {
    const min = 50 * 1024; // 50 KB
    const max = 20 * 1024 * 1024; // 20 MB

    expect(sliderPosToBytes(0, min, max)).toBe(min);
    expect(sliderPosToBytes(SLIDER_STEPS, min, max)).toBe(max);

    // At the midpoint of the slider, logarithmic value is geometric mean (~1 MB), not linear 10 MB
    const midBytes = sliderPosToBytes(SLIDER_STEPS / 2, min, max);
    expect(midBytes).toBeLessThan(2 * 1024 * 1024);
    expect(midBytes).toBeGreaterThan(500 * 1024);

    // Round-trip accuracy
    const target = 300 * 1024;
    const pos = bytesToSliderPos(target, min, max);
    const back = sliderPosToBytes(pos, min, max);
    expect(Math.abs(back - target)).toBeLessThan(5 * 1024);
  });

  it('preserves proportions and never upscales in resize mode', () => {
    expect(computeProportionalDimensions(2000, 1000, 1000)).toEqual({
      width: 1000,
      height: 500,
      resized: true,
    });

    // Never upscales smaller image
    expect(computeProportionalDimensions(400, 300, 1200)).toEqual({
      width: 400,
      height: 300,
      resized: false,
    });
  });

  it('estimates target size without enlarging files already under target', () => {
    const under = estimateTargetSizeOutcome({
      originalBytes: 50_000,
      originalWidth: 800,
      originalHeight: 600,
      targetBytes: 200_000,
      format: 'image/jpeg',
      quality: 0.85,
    });
    expect(under.estimatedBytes).toBe(50_000);
    expect(under.estimatedSavingsPct).toBe(0);
    expect(under.willResize).toBe(false);

    const shrink = estimateTargetSizeOutcome({
      originalBytes: 2_000_000,
      originalWidth: 3000,
      originalHeight: 2000,
      targetBytes: 150_000,
      format: 'image/jpeg',
      quality: 0.85,
    });
    expect(shrink.estimatedBytes).toBeLessThanOrEqual(150_000);
    expect(shrink.estimatedSavingsPct).toBeGreaterThan(80);
    expect(shrink.willResize).toBe(true);
    expect(shrink.estimatedWidth!).toBeLessThan(3000);
  });

  it('estimates resize outcome proportionally', () => {
    const est = estimateResizeOutcome({
      originalBytes: 1_000_000,
      originalWidth: 2000,
      originalHeight: 1000,
      maxWidth: 1000,
      format: 'image/webp',
      quality: 0.85,
    });
    expect(est.estimatedWidth).toBe(1000);
    expect(est.estimatedHeight).toBe(500);
    expect(est.willResize).toBe(true);
    expect(est.estimatedBytes).toBeLessThan(1_000_000);
  });
});
