import { validateDimensions } from '../../security/validation';

let heicModulePromise: Promise<typeof import('heic-to/csp')> | null = null;

function loadHeicModule(): Promise<typeof import('heic-to/csp')> {
  if (!heicModulePromise) {
    // Uses the CSP-safe build (libheif-without-unsafe-eval), which runs in its own
    // background Web Worker and never requires 'unsafe-eval'.
    heicModulePromise = import('heic-to/csp');
  }
  return heicModulePromise;
}

/**
 * Decodes a HEIC/HEIF file off the main thread using heic-to/csp's background worker
 * and returns a transferable ImageBitmap with validated dimensions.
 */
export async function decodeHeicToBitmap(file: Blob): Promise<ImageBitmap> {
  const { heicTo } = await loadHeicModule();
  const bitmap = await heicTo({
    blob: file,
    type: 'bitmap',
  });

  if (!validateDimensions(bitmap.width, bitmap.height)) {
    bitmap.close();
    throw new Error('dimensions_too_large');
  }

  return bitmap;
}
