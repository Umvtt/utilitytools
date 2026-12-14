import type { ImageEdits, NormalizedRect, RotationDegrees } from './types';

export const MIN_BLUR_STRENGTH = 50;
export const REDACT_LABEL_TEXT = 'REDACTED FOR PRIVACY';

export function createEmptyEdits(): ImageEdits {
  return {
    rotation: 0,
    flipH: false,
    flipV: false,
    crop: null,
    blurRegions: [],
  };
}

export function cloneEdits(edits: ImageEdits): ImageEdits {
  return {
    rotation: edits.rotation,
    flipH: edits.flipH,
    flipV: edits.flipV,
    crop: edits.crop ? { ...edits.crop } : null,
    blurRegions: edits.blurRegions.map((r) => ({ ...r })),
  };
}

export function hasActiveEdits(edits: ImageEdits | null | undefined): boolean {
  if (!edits) return false;
  return (
    edits.rotation !== 0 ||
    edits.flipH ||
    edits.flipV ||
    edits.crop !== null ||
    edits.blurRegions.length > 0
  );
}

export function rotateDegrees(current: RotationDegrees, delta: 90 | -90): RotationDegrees {
  const next = (current + delta + 360) % 360;
  return next as RotationDegrees;
}

export function getOrientedDimensions(
  srcWidth: number,
  srcHeight: number,
  rotation: RotationDegrees
): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: srcHeight, height: srcWidth };
  }
  return { width: srcWidth, height: srcHeight };
}

export function clampNormalizedRect(
  rect: NormalizedRect,
  minSize = 0.02
): NormalizedRect {
  const w = Math.min(1, Math.max(minSize, Number.isFinite(rect.w) ? rect.w : minSize));
  const h = Math.min(1, Math.max(minSize, Number.isFinite(rect.h) ? rect.h : minSize));
  const x = Math.min(1 - w, Math.max(0, Number.isFinite(rect.x) ? rect.x : 0));
  const y = Math.min(1 - h, Math.max(0, Number.isFinite(rect.y) ? rect.y : 0));
  return { x, y, w, h };
}

export function computeAspectCrop(
  imgW: number,
  imgH: number,
  targetRatio: number
): NormalizedRect {
  const imgRatio = imgW / Math.max(1, imgH);
  let w = 1;
  let h = 1;
  if (targetRatio > imgRatio) {
    h = imgRatio / targetRatio;
  } else {
    w = targetRatio / imgRatio;
  }
  return clampNormalizedRect({
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    w,
    h,
  });
}

export function getFinalEditedDimensions(
  srcWidth: number,
  srcHeight: number,
  edits: ImageEdits
): { width: number; height: number } {
  const oriented = getOrientedDimensions(srcWidth, srcHeight, edits.rotation);
  if (!edits.crop) return oriented;
  const c = clampNormalizedRect(edits.crop, 0.01);
  return {
    width: Math.max(4, Math.round(oriented.width * c.w)),
    height: Math.max(4, Math.round(oriented.height * c.h)),
  };
}

/**
 * Computes clean wrapped lines and font size for "REDACTED FOR PRIVACY" inside a black box.
 * Returns null if the box is too small to display legible text.
 */
export function layoutRedactLabel(
  boxWidth: number,
  boxHeight: number
): { fontSize: number; lines: string[]; lineHeight: number } | null {
  if (boxWidth < 68 || boxHeight < 22) return null;

  const candidates: string[][] = [
    ['REDACTED FOR PRIVACY'],
    ['REDACTED', 'FOR PRIVACY'],
    ['REDACTED', 'FOR', 'PRIVACY'],
  ];

  const maxW = boxWidth * 0.84;
  const maxH = boxHeight * 0.78;
  // Approximate uppercase sans character width factor (~0.66 of font size)
  const charWidthFactor = 0.66;

  let best: { fontSize: number; lines: string[]; lineHeight: number } | null = null;

  for (const lines of candidates) {
    const longest = Math.max(...lines.map((l) => l.length));
    const maxByW = maxW / (longest * charWidthFactor);
    const maxByH = maxH / (lines.length * 1.24);
    const fontSize = Math.floor(Math.min(maxByW, maxByH, 42));
    if (fontSize >= 9 && (!best || fontSize > best.fontSize)) {
      best = {
        fontSize,
        lines,
        lineHeight: Math.round(fontSize * 1.24),
      };
    }
  }

  return best;
}

/**
 * Fast O(W*H) separable 3-pass box blur (converges to a smooth natural Gaussian blur).
 * Runs identically in main-thread Canvas and OffscreenCanvas Web Workers across all browsers
 * so the live preview matches the saved file pixel-for-pixel without harsh mosaic blocks.
 */
export function applySmoothGaussianBlur(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.max(1, Math.min(80, Math.round(radius)));
  const len = width * height * 4;
  const tmp = new Uint8ClampedArray(len);

  const boxPassH = (src: Uint8ClampedArray, dst: Uint8ClampedArray) => {
    const windowSize = r * 2 + 1;
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width * 4;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;

      // Initialize sliding window centered at x = 0
      for (let i = -r; i <= r; i++) {
        const cx = Math.min(width - 1, Math.max(0, i));
        const idx = rowOffset + cx * 4;
        sumR += src[idx]!;
        sumG += src[idx + 1]!;
        sumB += src[idx + 2]!;
        sumA += src[idx + 3]!;
      }

      for (let x = 0; x < width; x++) {
        const outIdx = rowOffset + x * 4;
        dst[outIdx] = Math.round(sumR / windowSize);
        dst[outIdx + 1] = Math.round(sumG / windowSize);
        dst[outIdx + 2] = Math.round(sumB / windowSize);
        dst[outIdx + 3] = Math.round(sumA / windowSize);

        const removeX = Math.max(0, x - r);
        const addX = Math.min(width - 1, x + r + 1);
        const remIdx = rowOffset + removeX * 4;
        const addIdx = rowOffset + addX * 4;
        sumR += src[addIdx]! - src[remIdx]!;
        sumG += src[addIdx + 1]! - src[remIdx + 1]!;
        sumB += src[addIdx + 2]! - src[remIdx + 2]!;
        sumA += src[addIdx + 3]! - src[remIdx + 3]!;
      }
    }
  };

  const boxPassV = (src: Uint8ClampedArray, dst: Uint8ClampedArray) => {
    const windowSize = r * 2 + 1;
    const stride = width * 4;
    for (let x = 0; x < width; x++) {
      const colOffset = x * 4;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;

      for (let i = -r; i <= r; i++) {
        const cy = Math.min(height - 1, Math.max(0, i));
        const idx = cy * stride + colOffset;
        sumR += src[idx]!;
        sumG += src[idx + 1]!;
        sumB += src[idx + 2]!;
        sumA += src[idx + 3]!;
      }

      for (let y = 0; y < height; y++) {
        const outIdx = y * stride + colOffset;
        dst[outIdx] = Math.round(sumR / windowSize);
        dst[outIdx + 1] = Math.round(sumG / windowSize);
        dst[outIdx + 2] = Math.round(sumB / windowSize);
        dst[outIdx + 3] = Math.round(sumA / windowSize);

        const removeY = Math.max(0, y - r);
        const addY = Math.min(height - 1, y + r + 1);
        const remIdx = removeY * stride + colOffset;
        const addIdx = addY * stride + colOffset;
        sumR += src[addIdx]! - src[remIdx]!;
        sumG += src[addIdx + 1]! - src[remIdx + 1]!;
        sumB += src[addIdx + 2]! - src[remIdx + 2]!;
        sumA += src[addIdx + 3]! - src[remIdx + 3]!;
      }
    }
  };

  // 3 separable passes produce a true smooth Gaussian kernel
  for (let pass = 0; pass < 3; pass++) {
    boxPassH(data, tmp);
    boxPassV(tmp, data);
  }
}

export interface CanvasFactory {
  (width: number, height: number): OffscreenCanvas | HTMLCanvasElement;
}

/**
 * Applies Rotate -> Flip -> Permanent Privacy Redaction (Solid Black / Smooth Blur) -> Crop.
 * Works identically in OffscreenCanvas (Web Worker) and HTMLCanvasElement (main thread).
 */
export function renderEditedCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  edits: ImageEdits,
  createCanvas: CanvasFactory
): OffscreenCanvas | HTMLCanvasElement {
  const { width: orientedW, height: orientedH } = getOrientedDimensions(
    srcWidth,
    srcHeight,
    edits.rotation
  );

  // 1. Rotate & Flip
  const orientedCanvas = createCanvas(orientedW, orientedH);
  const octx = orientedCanvas.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!octx) {
    throw new Error('unknown');
  }

  octx.save();
  octx.translate(orientedW / 2, orientedH / 2);
  if (edits.rotation !== 0) {
    octx.rotate((edits.rotation * Math.PI) / 180);
  }
  octx.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1);
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(source, -srcWidth / 2, -srcHeight / 2, srcWidth, srcHeight);
  octx.restore();

  // 2. Permanent Privacy Redaction regions (in oriented image coordinates)
  for (const region of edits.blurRegions) {
    const r = clampNormalizedRect(region, 0.005);
    const rx = Math.floor(r.x * orientedW);
    const ry = Math.floor(r.y * orientedH);
    const rw = Math.max(2, Math.min(orientedW - rx, Math.ceil(r.w * orientedW)));
    const rh = Math.max(2, Math.min(orientedH - ry, Math.ceil(r.h * orientedH)));
    if (rw < 2 || rh < 2) continue;

    if (region.mode === 'blackout') {
      // Solid opaque #000000 fill with sharp integer boundaries (zero transparency/soft edges)
      octx.save();
      octx.globalAlpha = 1;
      octx.fillStyle = '#000000';
      octx.fillRect(rx, ry, rw, rh);

      if (region.labelText) {
        const layout = layoutRedactLabel(rw, rh);
        if (layout) {
          octx.fillStyle = '#ffffff';
          octx.font = `600 ${layout.fontSize}px "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif`;
          octx.textAlign = 'center';
          octx.textBaseline = 'middle';
          const totalH = layout.lines.length * layout.lineHeight;
          const startY = ry + rh / 2 - totalH / 2 + layout.lineHeight / 2;
          for (let i = 0; i < layout.lines.length; i++) {
            octx.fillText(layout.lines[i]!, rx + rw / 2, startY + i * layout.lineHeight, rw * 0.9);
          }
        }
      }
      octx.restore();
      continue;
    }

    // Smooth, natural Gaussian blur (3-pass separable box blur, min strength 50%)
    const strength = Math.min(100, Math.max(MIN_BLUR_STRENGTH, region.strength || 75));
    const baseSide = Math.min(orientedW, orientedH);
    const radius = Math.max(
      8,
      Math.min(48, Math.round(baseSide * (0.016 + ((strength - MIN_BLUR_STRENGTH) / 50) * 0.028)))
    );

    // Work at a clean bounded resolution for speed on huge 4K photos while staying super smooth
    const maxBlurSide = 600;
    const scale = Math.min(1, maxBlurSide / Math.max(rw, rh));
    const bw = Math.max(2, Math.round(rw * scale));
    const bh = Math.max(2, Math.round(rh * scale));
    const scaledRadius = Math.max(4, Math.round(radius * scale));

    const work = createCanvas(bw, bh);
    const wctx = work.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!wctx) continue;

    wctx.imageSmoothingEnabled = true;
    wctx.imageSmoothingQuality = 'high';
    wctx.drawImage(orientedCanvas, rx, ry, rw, rh, 0, 0, bw, bh);
    const imgData = wctx.getImageData(0, 0, bw, bh);
    applySmoothGaussianBlur(imgData.data, bw, bh, scaledRadius);
    wctx.putImageData(imgData, 0, 0);

    octx.save();
    octx.beginPath();
    octx.rect(rx, ry, rw, rh);
    octx.clip();
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(work, 0, 0, bw, bh, rx, ry, rw, rh);
    octx.restore();
  }

  // 3. Crop
  if (!edits.crop) {
    return orientedCanvas;
  }

  const c = clampNormalizedRect(edits.crop, 0.01);
  const cx = Math.floor(c.x * orientedW);
  const cy = Math.floor(c.y * orientedH);
  const cw = Math.max(4, Math.min(orientedW - cx, Math.round(c.w * orientedW)));
  const ch = Math.max(4, Math.min(orientedH - cy, Math.round(c.h * orientedH)));

  const cropped = createCanvas(cw, ch);
  const cctx = cropped.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!cctx) {
    throw new Error('unknown');
  }
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';
  cctx.drawImage(orientedCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
  return cropped;
}
