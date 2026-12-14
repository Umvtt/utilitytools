import { describe, expect, it } from 'vitest';
import {
  MIN_BLUR_STRENGTH,
  clampNormalizedRect,
  computeAspectCrop,
  createEmptyEdits,
  getFinalEditedDimensions,
  getOrientedDimensions,
  hasActiveEdits,
  rotateDegrees,
} from '../src/tools/image-studio/transforms';

describe('image editor transform geometry', () => {
  it('rotates in 90-degree increments and swaps oriented dimensions at 90/270', () => {
    expect(rotateDegrees(0, 90)).toBe(90);
    expect(rotateDegrees(90, 90)).toBe(180);
    expect(rotateDegrees(270, 90)).toBe(0);
    expect(rotateDegrees(0, -90)).toBe(270);

    expect(getOrientedDimensions(1600, 1200, 0)).toEqual({ width: 1600, height: 1200 });
    expect(getOrientedDimensions(1600, 1200, 90)).toEqual({ width: 1200, height: 1600 });
    expect(getOrientedDimensions(1600, 1200, 180)).toEqual({ width: 1600, height: 1200 });
    expect(getOrientedDimensions(1600, 1200, 270)).toEqual({ width: 1200, height: 1600 });
  });

  it('clamps normalized rectangles safely inside [0..1]', () => {
    const outOfBounds = clampNormalizedRect({ x: -0.5, y: 0.9, w: 0.5, h: 0.5 });
    expect(outOfBounds.x).toBe(0);
    expect(outOfBounds.y).toBeCloseTo(0.5, 5);
    expect(outOfBounds.w).toBe(0.5);
    expect(outOfBounds.h).toBe(0.5);

    const tiny = clampNormalizedRect({ x: 0.2, y: 0.2, w: 0.0001, h: 0.0001 }, 0.02);
    expect(tiny.w).toBe(0.02);
    expect(tiny.h).toBe(0.02);
  });

  it('computes centered aspect-ratio crop rectangles accurately', () => {
    // 1:1 square inside 1600x800 landscape -> full height (1.0), half width (0.5), centered at x=0.25
    const sq = computeAspectCrop(1600, 800, 1);
    expect(sq.x).toBeCloseTo(0.25, 4);
    expect(sq.y).toBeCloseTo(0, 4);
    expect(sq.w).toBeCloseTo(0.5, 4);
    expect(sq.h).toBeCloseTo(1, 4);

    // 16:9 inside 1000x1000 square -> full width (1.0), height 9/16
    const wide = computeAspectCrop(1000, 1000, 16 / 9);
    expect(wide.w).toBeCloseTo(1, 4);
    expect(wide.h).toBeCloseTo(9 / 16, 4);
    expect(wide.y).toBeCloseTo((1 - 9 / 16) / 2, 4);
  });

  it('computes final dimensions combining rotation and crop, and detects active edits', () => {
    const empty = createEmptyEdits();
    expect(hasActiveEdits(empty)).toBe(false);

    const edited = {
      ...empty,
      rotation: 90 as const,
      crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
    };
    expect(hasActiveEdits(edited)).toBe(true);
    // 1600x1200 rotated 90 -> 1200x1600, cropped 50%x50% -> 600x800
    expect(getFinalEditedDimensions(1600, 1200, edited)).toEqual({ width: 600, height: 800 });

    expect(hasActiveEdits({ ...empty, flipH: true })).toBe(true);
    expect(
      hasActiveEdits({
        ...empty,
        blurRegions: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2, mode: 'blackout', strength: 75 }],
      })
    ).toBe(true);
    expect(MIN_BLUR_STRENGTH).toBeGreaterThanOrEqual(50);
  });
});
