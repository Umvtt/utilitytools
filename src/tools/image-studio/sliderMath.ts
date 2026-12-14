import type { OutputFormat } from './types';

export const SLIDER_STEPS = 1000;

/**
 * Computes a realistic minimum target size in bytes for a given max original byte size.
 * Handles tiny images (e.g., 2 KB) and huge images (e.g., 30 MB) gracefully.
 */
export function computeRealisticMinBytes(maxBytes: number): number {
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return 1024;
  if (maxBytes <= 4096) {
    return Math.max(512, Math.round(maxBytes * 0.4));
  }
  // Roughly 3% of original size, bounded between 4 KB and 250 KB, and never > 50% of maxBytes
  const scaled = Math.round(maxBytes * 0.03);
  const clamped = Math.max(4 * 1024, Math.min(250 * 1024, scaled));
  return Math.min(clamped, Math.round(maxBytes * 0.5));
}

/**
 * Maps a linear slider position [0..SLIDER_STEPS] to a byte value [minBytes..maxBytes]
 * using a logarithmic curve so small target sizes are easy to pick even on huge files.
 */
export function sliderPosToBytes(
  pos: number,
  minBytes: number,
  maxBytes: number
): number {
  const safeMin = Math.max(1, minBytes);
  const safeMax = Math.max(safeMin, maxBytes);
  if (safeMax === safeMin) return safeMax;

  const t = Math.min(1, Math.max(0, pos / SLIDER_STEPS));
  const raw = safeMin * Math.pow(safeMax / safeMin, t);
  return Math.round(Math.min(safeMax, Math.max(safeMin, raw)));
}

/**
 * Inverse of sliderPosToBytes: maps a byte value back to [0..SLIDER_STEPS].
 */
export function bytesToSliderPos(
  bytes: number,
  minBytes: number,
  maxBytes: number
): number {
  const safeMin = Math.max(1, minBytes);
  const safeMax = Math.max(safeMin, maxBytes);
  if (safeMax === safeMin) return SLIDER_STEPS;

  const clamped = Math.min(safeMax, Math.max(safeMin, bytes));
  const t = Math.log(clamped / safeMin) / Math.log(safeMax / safeMin);
  return Math.round(Math.min(SLIDER_STEPS, Math.max(0, t * SLIDER_STEPS)));
}

/**
 * Computes proportional height for a target width, never upscaling beyond original width.
 */
export function computeProportionalDimensions(
  originalWidth: number,
  originalHeight: number,
  maxWidth: number
): { width: number; height: number; resized: boolean } {
  if (originalWidth <= 0 || originalHeight <= 0 || maxWidth <= 0) {
    return { width: Math.max(1, originalWidth), height: Math.max(1, originalHeight), resized: false };
  }
  if (maxWidth >= originalWidth) {
    return { width: originalWidth, height: originalHeight, resized: false };
  }
  const width = Math.max(1, Math.round(maxWidth));
  const height = Math.max(1, Math.round((originalHeight * width) / originalWidth));
  return { width, height, resized: true };
}

export interface LiveEstimate {
  estimatedBytes: number;
  estimatedSavingsPct: number;
  estimatedWidth: number | null;
  estimatedHeight: number | null;
  willResize: boolean;
}

/**
 * Fast, pure O(1) estimate for live slider feedback while dragging (no canvas work).
 */
export function estimateTargetSizeOutcome(params: {
  originalBytes: number;
  originalWidth: number | null;
  originalHeight: number | null;
  targetBytes: number | null;
  format: OutputFormat | 'keep';
  quality: number;
}): LiveEstimate {
  const { originalBytes, originalWidth, originalHeight, targetBytes, format, quality } = params;
  const formatFactor =
    format === 'image/webp' ? 0.72 : format === 'image/png' ? 1.15 : 0.88;

  if (targetBytes === null || targetBytes <= 0) {
    const estBytes = Math.max(
      512,
      Math.min(originalBytes, Math.round(originalBytes * formatFactor * (0.35 + 0.65 * quality)))
    );
    const savedPct =
      originalBytes > 0 ? Math.max(0, Math.round(((originalBytes - estBytes) / originalBytes) * 100)) : 0;
    return {
      estimatedBytes: estBytes,
      estimatedSavingsPct: savedPct,
      estimatedWidth: originalWidth,
      estimatedHeight: originalHeight,
      willResize: false,
    };
  }

  // Never enlarge files already under target
  if (originalBytes <= targetBytes) {
    return {
      estimatedBytes: originalBytes,
      estimatedSavingsPct: 0,
      estimatedWidth: originalWidth,
      estimatedHeight: originalHeight,
      willResize: false,
    };
  }

  const ratio = targetBytes / Math.max(1, originalBytes);
  const estBytes = Math.round(targetBytes * 0.96);
  const savedPct = Math.max(0, Math.round(((originalBytes - estBytes) / originalBytes) * 100));

  // Quality reduction alone typically achieves down to ~35% of original size for lossy formats
  const qualityFloorRatio = format === 'image/png' ? 0.95 : 0.35;
  let estW = originalWidth;
  let estH = originalHeight;
  let willResize = false;

  if (ratio < qualityFloorRatio && originalWidth && originalHeight) {
    const scale = Math.min(0.95, Math.max(0.15, Math.sqrt(ratio / qualityFloorRatio)));
    estW = Math.max(64, Math.round(originalWidth * scale));
    estH = Math.max(64, Math.round(originalHeight * scale));
    willResize = estW < originalWidth;
  }

  return {
    estimatedBytes: estBytes,
    estimatedSavingsPct: savedPct,
    estimatedWidth: estW,
    estimatedHeight: estH,
    willResize,
  };
}

/**
 * Fast, pure O(1) estimate for Resize (width in px) mode while dragging.
 */
export function estimateResizeOutcome(params: {
  originalBytes: number;
  originalWidth: number;
  originalHeight: number;
  maxWidth: number;
  format: OutputFormat | 'keep';
  quality: number;
}): LiveEstimate {
  const { originalBytes, originalWidth, originalHeight, maxWidth, format, quality } = params;
  const dims = computeProportionalDimensions(originalWidth, originalHeight, maxWidth);
  const areaRatio = (dims.width * dims.height) / Math.max(1, originalWidth * originalHeight);
  const formatFactor =
    format === 'image/webp' ? 0.72 : format === 'image/png' ? 1.05 : 0.9;
  const qualityFactor = format === 'image/png' ? 1 : 0.35 + 0.65 * quality;

  const estBytes = Math.max(
    512,
    Math.min(originalBytes, Math.round(originalBytes * Math.pow(areaRatio, 0.85) * formatFactor * qualityFactor))
  );
  const savedPct =
    originalBytes > 0 ? Math.max(0, Math.round(((originalBytes - estBytes) / originalBytes) * 100)) : 0;

  return {
    estimatedBytes: estBytes,
    estimatedSavingsPct: savedPct,
    estimatedWidth: dims.width,
    estimatedHeight: dims.height,
    willResize: dims.resized,
  };
}
