import type { DetectedImageType } from '../../security/validation';
import { decodeHeicToBitmap } from './heic';
import type {
  ImageEdits,
  ImageProcessSettings,
  ProcessedImageResult,
  WorkerProcessRequest,
  WorkerResponseMessage,
} from './types';

export interface ProcessCallbacks {
  onStatus?: (status: 'decoding-heic' | 'processing') => void;
  onProgress?: (pct: number) => void;
}

export class ImageWorkerPool {
  private workers: Worker[] = [];
  private busy = new Set<Worker>();
  private aborted = false;
  private maxWorkers: number;

  constructor(maxWorkers?: number) {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
    this.maxWorkers = maxWorkers ?? Math.max(1, Math.min(4, cores - 1 || 2));
  }

  public reset(): void {
    this.aborted = false;
  }

  public cancelAll(): void {
    this.aborted = true;
    for (const w of this.workers) {
      w.terminate();
    }
    this.workers = [];
    this.busy.clear();
  }

  public dispose(): void {
    this.cancelAll();
  }

  private acquireWorker(): Worker {
    for (const w of this.workers) {
      if (!this.busy.has(w)) {
        this.busy.add(w);
        return w;
      }
    }
    const w = new Worker(new URL('./imageWorker.ts', import.meta.url), { type: 'module' });
    this.workers.push(w);
    this.busy.add(w);
    return w;
  }

  private releaseWorker(w: Worker): void {
    this.busy.delete(w);
  }

  public get concurrency(): number {
    return this.maxWorkers;
  }

  public async processFile(params: {
    id: string;
    file: File;
    detectedType: DetectedImageType;
    settings: ImageProcessSettings;
    edits?: ImageEdits;
    callbacks?: ProcessCallbacks;
  }): Promise<ProcessedImageResult> {
    const { id, file, detectedType, settings, edits, callbacks } = params;

    if (this.aborted) {
      throw new Error('cancelled');
    }

    let sourceBuffer: ArrayBuffer | undefined;
    let sourceBitmap: ImageBitmap | undefined;
    const transfer: Transferable[] = [];

    if (detectedType === 'image/heic') {
      callbacks?.onStatus?.('decoding-heic');
      callbacks?.onProgress?.(12);
      try {
        sourceBitmap = await decodeHeicToBitmap(file);
        transfer.push(sourceBitmap);
      } catch (err) {
        if (err instanceof Error && err.message === 'dimensions_too_large') {
          throw err;
        }
        throw new Error('heic_failed');
      }
      if (this.aborted) {
        sourceBitmap.close();
        throw new Error('cancelled');
      }
    } else {
      sourceBuffer = await file.arrayBuffer();
      transfer.push(sourceBuffer);
      if (this.aborted) {
        throw new Error('cancelled');
      }
    }

    callbacks?.onStatus?.('processing');

    const worker = this.acquireWorker();

    return await new Promise<ProcessedImageResult>((resolve, reject) => {
      const cleanup = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        this.releaseWorker(worker);
      };

      const onMessage = (ev: MessageEvent<WorkerResponseMessage>) => {
        const msg = ev.data;
        if (msg.id !== id) return;

        if (msg.type === 'progress') {
          callbacks?.onProgress?.(msg.progress);
          return;
        }

        cleanup();

        if (this.aborted) {
          reject(new Error('cancelled'));
          return;
        }

        if (msg.type === 'error') {
          reject(new Error(msg.errorCode));
          return;
        }

        const blob = new Blob([msg.buffer], { type: msg.outputFormat });
        resolve({
          blob,
          outputFormat: msg.outputFormat,
          outputName: msg.outputName,
          originalBytes: msg.originalBytes,
          outputBytes: msg.outputBytes,
          originalWidth: msg.originalWidth,
          originalHeight: msg.originalHeight,
          outputWidth: msg.outputWidth,
          outputHeight: msg.outputHeight,
          resized: msg.resized,
          alreadyUnderTarget: msg.alreadyUnderTarget,
          edited: msg.edited,
          metadataStripped: true,
          fromHeic: msg.fromHeic,
          targetReached: msg.targetReached,
          finalQuality: msg.finalQuality,
        });
      };

      const onError = () => {
        cleanup();
        reject(new Error(this.aborted ? 'cancelled' : 'corrupt_image'));
      };

      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);

      const request: WorkerProcessRequest = {
        id,
        sourceBuffer,
        sourceBitmap,
        detectedType,
        settings,
        edits,
        originalBytes: file.size,
        rawFileName: file.name,
      };

      worker.postMessage(request, transfer);
    });
  }
}
