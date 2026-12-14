import { buildSafeOutputName } from '../../security/filenames';
import { validateDimensions } from '../../security/validation';
import { compressToTarget, resolveOutputFormat } from './engine';
import type { WorkerProcessRequest, WorkerResponseMessage } from './types';

function post(msg: WorkerResponseMessage, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    self.postMessage(msg, transfer);
  } else {
    self.postMessage(msg);
  }
}

async function decodeToBitmap(req: WorkerProcessRequest): Promise<ImageBitmap> {
  if (req.sourceBitmap) {
    return req.sourceBitmap;
  }
  if (!req.sourceBuffer) {
    throw new Error('corrupt_image');
  }
  const blob = new Blob([req.sourceBuffer], { type: req.detectedType });
  // 'from-image' ensures EXIF orientation is baked into pixel data before metadata is stripped.
  return await createImageBitmap(blob, { imageOrientation: 'from-image' });
}

self.onmessage = async (event: MessageEvent<WorkerProcessRequest>) => {
  const req = event.data;
  let bitmap: ImageBitmap | null = null;

  try {
    post({ type: 'progress', id: req.id, progress: 10 });

    try {
      bitmap = await decodeToBitmap(req);
    } catch {
      post({ type: 'error', id: req.id, errorCode: 'corrupt_image' });
      return;
    }

    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;

    if (!validateDimensions(originalWidth, originalHeight)) {
      post({ type: 'error', id: req.id, errorCode: 'dimensions_too_large' });
      return;
    }

    const outputFormat = resolveOutputFormat(req.settings.format, req.detectedType);
    const outputName = buildSafeOutputName(req.rawFileName, outputFormat);

    const outcome = await compressToTarget({
      originalWidth,
      originalHeight,
      format: outputFormat,
      startQuality: req.settings.quality,
      targetBytes: req.settings.targetBytes,
      onProgress: (pct) => {
        post({ type: 'progress', id: req.id, progress: Math.min(95, pct) });
      },
      encode: async (width, height, quality) => {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('unknown');
        }
        // Fill white behind transparent regions when exporting to JPEG
        if (outputFormat === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap!, 0, 0, width, height);

        // Re-encoding via OffscreenCanvas.convertToBlob produces a fresh file
        // with all EXIF, GPS, XMP, and IPTC metadata stripped.
        return await canvas.convertToBlob({
          type: outputFormat,
          quality: outputFormat === 'image/png' ? undefined : quality,
        });
      },
    });

    const outBuffer = await outcome.blob.arrayBuffer();
    post(
      {
        type: 'success',
        id: req.id,
        buffer: outBuffer,
        outputFormat,
        outputName,
        originalBytes: req.originalBytes,
        outputBytes: outBuffer.byteLength,
        originalWidth,
        originalHeight,
        outputWidth: outcome.width,
        outputHeight: outcome.height,
        resized: outcome.width !== originalWidth || outcome.height !== originalHeight,
        fromHeic: req.detectedType === 'image/heic',
        targetReached: outcome.targetReached,
        finalQuality: outcome.quality,
      },
      [outBuffer]
    );
  } catch (err) {
    const code =
      err instanceof Error &&
      (err.message === 'dimensions_too_large' || err.message === 'corrupt_image')
        ? err.message
        : 'unknown';
    post({ type: 'error', id: req.id, errorCode: code });
  } finally {
    if (bitmap) {
      bitmap.close();
    }
  }
};
