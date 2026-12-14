import { describe, expect, it } from 'vitest';
import { parseHashRoute, routeToHash } from '../src/router';
import { compileFileJob, type PipelineStep, type WorkspaceFile } from '../src/state/workspace';
import { applySmoothGaussianBlur, layoutRedactLabel } from '../src/tools/image-studio/transforms';

describe('hash router for GitHub Pages', () => {
  it('parses valid tool hashes and falls back to home for unknown routes', () => {
    expect(parseHashRoute('')).toBe('home');
    expect(parseHashRoute('#/')).toBe('home');
    expect(parseHashRoute('#/redact')).toBe('redact');
    expect(parseHashRoute('#/compress')).toBe('compress');
    expect(parseHashRoute('#/unknown-tool')).toBe('home');
    expect(routeToHash('home')).toBe('#/');
    expect(routeToHash('redact')).toBe('#/redact');
  });
});

describe('redact label layout & smooth Gaussian blur', () => {
  it('fits REDACTED FOR PRIVACY in readable boxes and omits it in tiny boxes', () => {
    expect(layoutRedactLabel(40, 20)).toBeNull();
    expect(layoutRedactLabel(120, 16)).toBeNull();

    const wide = layoutRedactLabel(320, 80);
    expect(wide).not.toBeNull();
    expect(wide!.fontSize).toBeGreaterThanOrEqual(9);
    expect(wide!.lines.join(' ')).toBe('REDACTED FOR PRIVACY');

    const square = layoutRedactLabel(110, 90);
    expect(square).not.toBeNull();
    expect(square!.lines.length).toBeGreaterThanOrEqual(2);
  });

  it('smoothly blurs a sharp black/white edge without harsh artifacts', () => {
    const w = 40;
    const h = 40;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const v = x < 20 ? 0 : 255;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    applySmoothGaussianBlur(data, w, h, 8);
    // Center seam should now be smooth mid-gray (~127), not harsh 0/255
    const seamIdx = (20 * w + 20) * 4;
    expect(data[seamIdx]!).toBeGreaterThan(90);
    expect(data[seamIdx]!).toBeLessThan(175);
  });
});

describe('connected pipeline compilation from original', () => {
  it('preserves redact areas across crop, resize, and compress in a single job', () => {
    const fakeFile = {
      id: 'wf-1',
      file: new File([new Uint8Array([0xff, 0xd8, 0xff])], 'test.jpg', { type: 'image/jpeg' }),
      displayName: 'test.jpg',
      detectedType: 'image/jpeg',
      status: 'queued',
      progress: 0,
      originalBytes: 2_000_000,
      originalWidth: 1600,
      originalHeight: 1200,
      redactRegions: [
        { x: 0.2, y: 0.2, w: 0.4, h: 0.3, mode: 'blackout', strength: 75, labelText: true },
      ],
      cropOverride: null,
      result: null,
      errorKey: null,
      previewUrl: null,
      isRedactedThumb: false,
    } satisfies WorkspaceFile;

    const steps: PipelineStep[] = [
      { id: 's1', tool: 'redact' },
      { id: 's2', tool: 'crop', rotation: 90, flipH: false, flipV: false, crop: { x: 0, y: 0, w: 0.8, h: 0.8 } },
      { id: 's3', tool: 'resize', maxWidthPx: 800 },
      { id: 's4', tool: 'compress', targetBytes: 250_000, quality: 0.85 },
    ];

    const compiled = compileFileJob(fakeFile, steps);
    expect(compiled.edits.blurRegions).toHaveLength(1);
    expect(compiled.edits.blurRegions[0]!.mode).toBe('blackout');
    expect(compiled.edits.blurRegions[0]!.labelText).toBe(true);
    expect(compiled.edits.rotation).toBe(90);
    expect(compiled.edits.crop).toEqual({ x: 0, y: 0, w: 0.8, h: 0.8 });
    expect(compiled.settings.maxWidthPx).toBe(800);
    expect(compiled.settings.targetBytes).toBe(250_000);
  });
});
