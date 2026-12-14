import { buildSafeOutputName } from '../../security/filenames';
import { validateDimensions } from '../../security/validation';
import { compressToTarget, resolveOutputFormat } from './engine';
import { hasActiveEdits, renderEditedCanvas } from './transforms';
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

    const rawOriginalWidth = bitmap.width;
    const rawOriginalHeight = bitmap.height;

    if (!validateDimensions(rawOriginalWidth, rawOriginalHeight)) {
      post({ type: 'error', id: req.id, errorCode: 'dimensions_too_large' });
      return;
    }

    const edited = hasActiveEdits(req.edits);
    let drawSource: CanvasImageSource = bitmap;
    let workingWidth = rawOriginalWidth;
    let workingHeight = rawOriginalHeight;

    if (edited && req.edits) {
      const editedCanvas = renderEditedCanvas(
        bitmap,
        rawOriginalWidth,
        rawOriginalHeight,
        req.edits,
        (w, h) => new OffscreenCanvas(w, h)
      );
      drawSource = editedCanvas;
      workingWidth = editedCanvas.width;
      workingHeight = editedCanvas.height;
    }

    const outputFormat = resolveOutputFormat(req.settings.format, req.detectedType);
    const outputName = buildSafeOutputName(req.rawFileName, outputFormat);

    const encodeAt = async (width: number, height: number, quality: number): Promise<Blob> => {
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
      ctx.drawImage(drawSource, 0, 0, width, height);

      // Re-encoding via OffscreenCanvas.convertToBlob produces a fresh file
      // with all EXIF, GPS, XMP, and IPTC metadata stripped.
      return await canvas.convertToBlob({
        type: outputFormat,
        quality: outputFormat === 'image/png' ? undefined : quality,
      });
    };

    let workingW = workingWidth;
    let workingH = workingHeight;

    // If a Resize step is chained alongside Target Size compression, apply maxWidthPx first
    if (req.settings.maxWidthPx && req.settings.maxWidthPx > 0 && req.settings.maxWidthPx < workingW) {
      const scaledW = Math.max(1, Math.round(req.settings.maxWidthPx));
      const scaledH = Math.max(1, Math.round((workingH * scaledW) / workingW));
      workingW = scaledW;
      workingH = scaledH;
    }

    let outcome;
    let alreadyUnderTarget = false;

    if (req.settings.mode === 'resize' && req.settings.maxWidthPx && req.settings.maxWidthPx > 0) {
      post({ type: 'progress', id: req.id, progress: 50 });
      const blob = await encodeAt(workingW, workingH, req.settings.quality);
      post({ type: 'progress', id: req.id, progress: 95 });
      outcome = {
        blob,
        width: workingW,
        height: workingH,
        quality: req.settings.quality,
        targetReached: true,
      };
    } else {
      const targetBytes = req.settings.targetBytes;
      alreadyUnderTarget =
        targetBytes !== null &&
        targetBytes > 0 &&
        req.originalBytes <= targetBytes &&
        !edited &&
        workingW === workingWidth;

      if (alreadyUnderTarget) {
        let bestBlob = await encodeAt(workingW, workingH, Math.max(req.settings.quality, 0.9));
        let bestQ = Math.max(req.settings.quality, 0.9);
        if (bestBlob.size > req.originalBytes && outputFormat !== 'image/png') {
          for (const q of [0.8, 0.65, 0.5, 0.35]) {
            const cand = await encodeAt(workingW, workingH, q);
            if (cand.size < bestBlob.size) {
              bestBlob = cand;
              bestQ = q;
            }
            if (bestBlob.size <= req.originalBytes) break;
          }
        }
        post({ type: 'progress', id: req.id, progress: 95 });
        outcome = {
          blob: bestBlob,
          width: workingW,
          height: workingH,
          quality: bestQ,
          targetReached: bestBlob.size <= targetBytes!,
        };
      } else {
        outcome = await compressToTarget({
          originalWidth: workingW,
          originalHeight: workingH,
          format: outputFormat,
          startQuality: req.settings.quality,
          targetBytes,
          onProgress: (pct) => {
            post({ type: 'progress', id: req.id, progress: Math.min(95, pct) });
          },
          encode: encodeAt,
        });
      }
    }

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
        originalWidth: rawOriginalWidth,
        originalHeight: rawOriginalHeight,
        outputWidth: outcome.width,
        outputHeight: outcome.height,
        resized: outcome.width !== workingWidth || outcome.height !== workingHeight,
        alreadyUnderTarget,
        edited,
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
