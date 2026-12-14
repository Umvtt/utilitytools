import type { DetectedImageType } from '../../security/validation';
import type { FormatChoice, OutputFormat } from './types';

export function resolveOutputFormat(
  choice: FormatChoice,
  detectedType: DetectedImageType
): OutputFormat {
  if (choice !== 'keep') return choice;
  // HEIC cannot be encoded natively by browsers; default to JPG when keeping original
  if (detectedType === 'image/heic') return 'image/jpeg';
  return detectedType;
}

export interface EncodeAttempt {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
}

export type EncodeFn = (width: number, height: number, quality: number) => Promise<Blob>;

export interface CompressionOutcome {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
  targetReached: boolean;
}

export const COMPRESSION_CONSTANTS = {
  MIN_LOSSY_QUALITY: 0.25,
  QUALITY_SEARCH_STEPS: 6,
  MIN_DIMENSION_PX: 64,
  MAX_RESIZE_PASSES: 10,
} as const;

/**
 * Compresses an image toward an optional target byte size.
 * Strategy:
 * 1. If no targetBytes is set, encode once at full dimensions & starting quality.
 * 2. If targetBytes is set:
 *    a. Try full dimensions at starting quality. If <= targetBytes, done!
 *    b. For lossy formats (JPEG/WebP), binary-search quality down to MIN_LOSSY_QUALITY
 *       to find the highest quality that still fits under targetBytes.
 *    c. If still over targetBytes (or format is lossless PNG), iteratively scale
 *       dimensions down (preserving aspect ratio) until <= targetBytes or MIN_DIMENSION_PX.
 *    d. If targetBytes still cannot be reached, return the smallest valid result with
 *       targetReached = false so the UI can clearly inform the user.
 */
export async function compressToTarget(params: {
  originalWidth: number;
  originalHeight: number;
  format: OutputFormat;
  startQuality: number;
  targetBytes: number | null;
  encode: EncodeFn;
  onProgress?: (pct: number) => void;
}): Promise<CompressionOutcome> {
  const { originalWidth, originalHeight, format, targetBytes, encode, onProgress } = params;
  const startQuality = Math.min(1, Math.max(0.1, params.startQuality));
  const isLossy = format === 'image/jpeg' || format === 'image/webp';

  onProgress?.(25);
  const initialBlob = await encode(originalWidth, originalHeight, startQuality);
  let best: EncodeAttempt = {
    blob: initialBlob,
    width: originalWidth,
    height: originalHeight,
    quality: startQuality,
  };

  if (targetBytes === null || targetBytes <= 0) {
    onProgress?.(100);
    return { ...best, targetReached: true };
  }

  if (initialBlob.size <= targetBytes) {
    onProgress?.(100);
    return { ...best, targetReached: true };
  }

  // Step 1: Reduce quality first (for lossy formats only)
  if (isLossy && startQuality > COMPRESSION_CONSTANTS.MIN_LOSSY_QUALITY) {
    // Check if even minimum quality at full dimensions fits
    onProgress?.(40);
    const minQBlob = await encode(
      originalWidth,
      originalHeight,
      COMPRESSION_CONSTANTS.MIN_LOSSY_QUALITY
    );
    if (minQBlob.size < best.blob.size) {
      best = {
        blob: minQBlob,
        width: originalWidth,
        height: originalHeight,
        quality: COMPRESSION_CONSTANTS.MIN_LOSSY_QUALITY,
      };
    }

    if (minQBlob.size <= targetBytes) {
      // Binary search for the highest quality in [MIN_LOSSY_QUALITY, startQuality] that fits
      let low: number = COMPRESSION_CONSTANTS.MIN_LOSSY_QUALITY;
      let high: number = startQuality;
      let bestFitting: EncodeAttempt = {
        blob: minQBlob,
        width: originalWidth,
        height: originalHeight,
        quality: low,
      };

      for (let i = 0; i < COMPRESSION_CONSTANTS.QUALITY_SEARCH_STEPS; i++) {
        const mid = Number(((low + high) / 2).toFixed(3));
        const candidate = await encode(originalWidth, originalHeight, mid);
        onProgress?.(45 + Math.round(((i + 1) / COMPRESSION_CONSTANTS.QUALITY_SEARCH_STEPS) * 45));

        if (candidate.size <= targetBytes) {
          bestFitting = {
            blob: candidate,
            width: originalWidth,
            height: originalHeight,
            quality: mid,
          };
          low = mid;
        } else {
          high = mid;
        }
      }

      onProgress?.(100);
      return { ...bestFitting, targetReached: true };
    }
  }

  // Step 2: Reduce dimensions if quality alone couldn't reach the target
  const resizeQuality = isLossy
    ? Math.max(COMPRESSION_CONSTANTS.MIN_LOSSY_QUALITY, Math.min(startQuality, 0.72))
    : 1;

  let currentW = originalWidth;
  let currentH = originalHeight;

  for (let pass = 0; pass < COMPRESSION_CONSTANTS.MAX_RESIZE_PASSES; pass++) {
    // Estimate scale factor from byte ratio (bytes roughly scale with pixel area),
    // damped slightly so we don't shrink more than necessary
    const ratio = targetBytes / Math.max(best.blob.size, 1);
    const estimatedScale = Math.sqrt(ratio) * 0.94;
    const scale = Math.min(0.85, Math.max(0.45, estimatedScale));

    const nextW = Math.max(1, Math.round(currentW * scale));
    const nextH = Math.max(1, Math.round(currentH * scale));

    // Stop if we'd shrink below minimum usable size (unless original was already smaller)
    const minSideOriginal = Math.min(originalWidth, originalHeight);
    const floor = Math.min(COMPRESSION_CONSTANTS.MIN_DIMENSION_PX, minSideOriginal);
    if (Math.min(nextW, nextH) < floor || (nextW === currentW && nextH === currentH)) {
      break;
    }

    currentW = nextW;
    currentH = nextH;

    const candidate = await encode(currentW, currentH, resizeQuality);
    onProgress?.(55 + Math.round(((pass + 1) / COMPRESSION_CONSTANTS.MAX_RESIZE_PASSES) * 40));

    if (candidate.size < best.blob.size) {
      best = {
        blob: candidate,
        width: currentW,
        height: currentH,
        quality: resizeQuality,
      };
    }

    if (candidate.size <= targetBytes) {
      onProgress?.(100);
      return {
        blob: candidate,
        width: currentW,
        height: currentH,
        quality: resizeQuality,
        targetReached: true,
      };
    }
  }

  // Final check at floor dimensions with minimum quality if still over
  if (isLossy && best.quality > COMPRESSION_CONSTANTS.MIN_LOSSY_QUALITY) {
    const finalCandidate = await encode(
      best.width,
      best.height,
      COMPRESSION_CONSTANTS.MIN_LOSSY_QUALITY
    );
    if (finalCandidate.size < best.blob.size) {
      best = {
        blob: finalCandidate,
        width: best.width,
        height: best.height,
        quality: COMPRESSION_CONSTANTS.MIN_LOSSY_QUALITY,
      };
    }
  }

  onProgress?.(100);
  return {
    ...best,
    targetReached: best.blob.size <= targetBytes,
  };
}
