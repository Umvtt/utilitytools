import type { ImageEdits, NormalizedRect, RotationDegrees } from './types';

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

/**
 * Clamps a normalized rectangle safely into [0..1] with a minimum size.
 */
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

/**
 * Computes a centered crop rectangle with a specific aspect ratio (width / height)
 * inside an image of dimensions (imgW, imgH).
 */
export function computeAspectCrop(
  imgW: number,
  imgH: number,
  targetRatio: number
): NormalizedRect {
  const imgRatio = imgW / Math.max(1, imgH);
  let w = 1;
  let h = 1;
  if (targetRatio > imgRatio) {
    // Wider than image: full width, reduced height
    h = imgRatio / targetRatio;
  } else {
    // Taller than image: full height, reduced width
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

export interface CanvasFactory {
  (width: number, height: number): OffscreenCanvas | HTMLCanvasElement;
}

export const MIN_BLUR_STRENGTH = 50;

/**
 * Applies Rotate -> Flip -> Permanent Privacy Redaction (Black out / Blur) -> Crop onto a canvas.
 * Works identically in OffscreenCanvas (Web Worker) and HTMLCanvasElement (main thread).
 * - 'blackout' completely replaces every pixel in the box with solid #000000.
 * - 'blur' uses strong multi-pass downsampling + upsampling (minimum strength 50%).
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
      // Completely overwrite underlying pixels with solid black (zero residual data)
      octx.save();
      octx.fillStyle = '#000000';
      octx.fillRect(rx, ry, rw, rh);
      octx.restore();
      continue;
    }

    // Visual blur option with strong minimum strength
    const strength = Math.min(100, Math.max(MIN_BLUR_STRENGTH, region.strength || 75));
    const baseSide = Math.min(orientedW, orientedH);
    const blockPx = Math.max(
      10,
      Math.round(baseSide * (0.022 + (strength / 100) * 0.048))
    );
    const tinyW = Math.max(1, Math.min(rw, Math.round(rw / blockPx)));
    const tinyH = Math.max(1, Math.min(rh, Math.round(rh / blockPx)));

    const tiny = createCanvas(tinyW, tinyH);
    const tctx = tiny.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!tctx) continue;

    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'medium';
    tctx.drawImage(orientedCanvas, rx, ry, rw, rh, 0, 0, tinyW, tinyH);

    octx.save();
    octx.beginPath();
    octx.rect(rx, ry, rw, rh);
    octx.clip();
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(tiny, 0, 0, tinyW, tinyH, rx, ry, rw, rh);
    const midW = Math.max(2, Math.min(rw, tinyW * 2));
    const midH = Math.max(2, Math.min(rh, tinyH * 2));
    const mid = createCanvas(midW, midH);
    const mctx = mid.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (mctx) {
      mctx.imageSmoothingEnabled = true;
      mctx.drawImage(orientedCanvas, rx, ry, rw, rh, 0, 0, midW, midH);
      octx.drawImage(mid, 0, 0, midW, midH, rx, ry, rw, rh);
    }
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
