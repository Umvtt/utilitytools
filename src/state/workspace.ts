import type { ToolRouteId } from '../router';
import {
  validateBatchLimits,
  validateImageFile,
  type DetectedImageType,
  type ValidationErrorCode,
} from '../security/validation';
import { createEmptyEdits, hasActiveEdits } from '../tools/image-studio/transforms';
import type {
  BlurRegion,
  FormatChoice,
  ImageEdits,
  ImageProcessSettings,
  NormalizedRect,
  ProcessedImageResult,
  QueueItemStatus,
  RotationDegrees,
} from '../tools/image-studio/types';
import { ImageWorkerPool } from '../tools/image-studio/workerPool';

export type PipelineStep =
  | { id: string; tool: 'redact' }
  | {
      id: string;
      tool: 'crop';
      rotation: RotationDegrees;
      flipH: boolean;
      flipV: boolean;
      crop: NormalizedRect | null;
    }
  | { id: string; tool: 'resize'; maxWidthPx: number }
  | { id: string; tool: 'compress'; targetBytes: number | null; quality: number }
  | { id: string; tool: 'convert'; format: FormatChoice; quality: number }
  | { id: string; tool: 'metadata' };

export type PipelineStepInput = PipelineStep extends infer U
  ? U extends PipelineStep
    ? Omit<U, 'id'>
    : never
  : never;

export interface WorkspaceFile {
  id: string;
  file: File;
  displayName: string;
  detectedType: DetectedImageType | null;
  status: QueueItemStatus;
  progress: number;
  originalBytes: number;
  originalWidth: number | null;
  originalHeight: number | null;
  /** Per-file redaction/blur areas — preserved across every later step in the chain. */
  redactRegions: BlurRegion[];
  /** Per-file crop/rotate override (if customized individually). */
  cropOverride: {
    rotation: RotationDegrees;
    flipH: boolean;
    flipV: boolean;
    crop: NormalizedRect | null;
  } | null;
  result: ProcessedImageResult | null;
  errorKey: string | null;
  previewUrl: string | null;
  isRedactedThumb: boolean;
}

const THUMBNAIL_LIMIT = 60;
const PROBE_LIMIT = 40;

async function probeDimensions(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const bm = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const dims = { width: bm.width, height: bm.height };
    bm.close();
    return dims;
  } catch {
    return null;
  }
}

/**
 * Compiles all active pipeline steps + per-file redactions into a single lossless-from-original
 * Worker job so quality isn't degraded repeatedly and redacted areas stay hidden in every step.
 */
export function compileFileJob(
  item: WorkspaceFile,
  steps: PipelineStep[]
): { settings: ImageProcessSettings; edits: ImageEdits } {
  const edits = createEmptyEdits();
  // Always carry per-file redactions/blurs forward
  edits.blurRegions = item.redactRegions.map((r) => ({ ...r }));

  let format: FormatChoice = 'keep';
  let quality = 0.85;
  let targetBytes: number | null = null;
  let maxWidthPx: number | null = null;

  for (const step of steps) {
    if (step.tool === 'crop') {
      edits.rotation = step.rotation;
      edits.flipH = step.flipH;
      edits.flipV = step.flipV;
      edits.crop = step.crop ? { ...step.crop } : null;
    } else if (step.tool === 'resize') {
      maxWidthPx = step.maxWidthPx;
    } else if (step.tool === 'compress') {
      targetBytes = step.targetBytes;
      quality = step.quality;
    } else if (step.tool === 'convert') {
      format = step.format;
      quality = step.quality;
    }
  }

  // Per-file crop/rotate override takes precedence if set for this specific image
  if (item.cropOverride) {
    edits.rotation = item.cropOverride.rotation;
    edits.flipH = item.cropOverride.flipH;
    edits.flipV = item.cropOverride.flipV;
    edits.crop = item.cropOverride.crop ? { ...item.cropOverride.crop } : null;
  }

  // If BOTH resize and compress are chained, apply resize as maxWidthPx first?
  // Note: imageWorker applies mode='resize' OR mode='target-size'. When both are chained,
  // we handle resize + target-size cleanly in imageWorker by passing BOTH maxWidthPx and targetBytes!
  const mode = targetBytes !== null ? 'target-size' : maxWidthPx !== null ? 'resize' : 'target-size';

  return {
    settings: {
      mode,
      format,
      quality,
      targetBytes,
      maxWidthPx,
    },
    edits,
  };
}

export class WorkspaceStore {
  public files: WorkspaceFile[] = [];
  public steps: PipelineStep[] = [];
  public isProcessing = false;
  public isCancelled = false;
  public completedCount = 0;
  public totalTargets = 0;

  private undoStack: PipelineStep[][] = [];
  private redoStack: PipelineStep[][] = [];
  private pool = new ImageWorkerPool();
  private idSeq = 0;
  private stepSeq = 0;
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', (e) => {
        if (this.files.length > 0 && (this.steps.length > 0 || this.hasAnyRedactions())) {
          e.preventDefault();
          e.returnValue = '';
        }
      });
    }
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public notify(): void {
    for (const fn of this.listeners) fn();
  }

  public getValidFiles(): WorkspaceFile[] {
    return this.files.filter((f) => f.detectedType !== null);
  }

  public getReadyFiles(): WorkspaceFile[] {
    return this.files.filter((f) => f.result !== null);
  }

  public hasAnyRedactions(): boolean {
    return this.files.some((f) => f.redactRegions.length > 0);
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  private pushHistory(): void {
    this.undoStack.push(this.steps.map((s) => ({ ...s })));
    if (this.undoStack.length > 30) this.undoStack.shift();
    this.redoStack = [];
  }

  public upsertStep(stepInput: PipelineStepInput): void {
    this.pushHistory();
    const existingIdx = this.steps.findIndex((s) => s.tool === stepInput.tool);
    const full = { ...stepInput, id: `step-${++this.stepSeq}` } as PipelineStep;
    if (existingIdx >= 0) {
      this.steps[existingIdx] = full;
    } else {
      this.steps.push(full);
    }
    this.markFilesDirty();
    this.notify();
  }

  public removeStep(stepId: string): void {
    const idx = this.steps.findIndex((s) => s.id === stepId);
    if (idx === -1) return;
    this.pushHistory();
    const removed = this.steps.splice(idx, 1)[0]!;
    if (removed.tool === 'redact') {
      for (const f of this.files) f.redactRegions = [];
    } else if (removed.tool === 'crop') {
      for (const f of this.files) f.cropOverride = null;
    }
    this.markFilesDirty();
    this.notify();
  }

  public undoStep(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(this.steps.map((s) => ({ ...s })));
    this.steps = prev;
    this.markFilesDirty();
    this.notify();
  }

  public redoStep(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.steps.map((s) => ({ ...s })));
    this.steps = next;
    this.markFilesDirty();
    this.notify();
  }

  public markFilesDirty(): void {
    for (const f of this.files) {
      if (f.detectedType && f.status !== 'error') {
        f.status = 'queued';
        f.progress = 0;
        f.result = null;
      }
    }
  }

  public async addFiles(
    incoming: File[]
  ): Promise<{ added: number; batchError: ValidationErrorCode | null }> {
    let currentBytes = this.files.reduce((s, f) => s + f.originalBytes, 0);
    let added = 0;
    let batchError: ValidationErrorCode | null = null;

    for (const file of incoming) {
      const bErr = validateBatchLimits(this.files.length, currentBytes, file.size);
      if (bErr) {
        batchError = bErr;
        break;
      }

      const validation = await validateImageFile(file);
      const id = `wf-${++this.idSeq}`;
      const canThumb =
        validation.ok &&
        validation.detectedType !== 'image/heic' &&
        this.files.length < THUMBNAIL_LIMIT;

      let w: number | null = null;
      let h: number | null = null;
      if (
        validation.ok &&
        validation.detectedType !== 'image/heic' &&
        this.files.length < PROBE_LIMIT
      ) {
        const dims = await probeDimensions(file);
        if (dims) {
          w = dims.width;
          h = dims.height;
        }
      }

      this.files.push({
        id,
        file,
        displayName: file.name || 'image',
        detectedType: validation.ok ? validation.detectedType : null,
        status: validation.ok ? 'queued' : 'error',
        progress: 0,
        originalBytes: file.size,
        originalWidth: w,
        originalHeight: h,
        redactRegions: [],
        cropOverride: null,
        result: null,
        errorKey: validation.ok ? null : validation.error,
        previewUrl: canThumb ? URL.createObjectURL(file) : null,
        isRedactedThumb: false,
      });

      currentBytes += file.size;
      added++;
    }

    document.body.classList.toggle('is-large-batch', this.files.length >= 40);
    if (added > 0) this.notify();
    return { added, batchError };
  }

  public removeFile(id: string): { removed: WorkspaceFile; index: number } | null {
    if (this.isProcessing) return null;
    const idx = this.files.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    const removed = this.files.splice(idx, 1)[0]!;
    document.body.classList.toggle('is-large-batch', this.files.length >= 40);
    this.notify();
    return { removed, index: idx };
  }

  public restoreFiles(entries: Array<{ file: WorkspaceFile; index: number }>): void {
    if (this.isProcessing) return;
    const sorted = [...entries].sort((a, b) => a.index - b.index);
    for (const { file, index } of sorted) {
      if (this.files.some((f) => f.id === file.id)) continue;
      this.files.splice(Math.min(index, this.files.length), 0, file);
    }
    document.body.classList.toggle('is-large-batch', this.files.length >= 40);
    this.notify();
  }

  public clearAllFiles(): Array<{ file: WorkspaceFile; index: number }> {
    if (this.isProcessing) return [];
    const snapshot = this.files.map((file, index) => ({ file, index }));
    this.files = [];
    this.steps = [];
    this.undoStack = [];
    this.redoStack = [];
    document.body.classList.remove('is-large-batch');
    this.notify();
    return snapshot;
  }

  public revokeFileUrls(files: WorkspaceFile[]): void {
    for (const f of files) {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    }
  }

  /**
   * Suggests the most relevant tools for the currently dropped files on the Home screen.
   */
  public getSuggestedTools(): Set<ToolRouteId> {
    const valid = this.getValidFiles();
    const suggested = new Set<ToolRouteId>();
    if (valid.length === 0) return suggested;

    const hasHeic = valid.some((f) => f.detectedType === 'image/heic');
    const hasLarge = valid.some((f) => f.originalBytes > 500 * 1024);
    const hasWide = valid.some((f) => (f.originalWidth ?? 0) > 1920);

    if (hasHeic) suggested.add('convert');
    if (hasLarge) suggested.add('compress');
    if (hasWide) suggested.add('resize');
    suggested.add('redact');
    suggested.add('metadata');
    return suggested;
  }

  public async runPipeline(onComplete?: (succeeded: number, failed: number) => void): Promise<void> {
    if (this.isProcessing) return;
    const targets = this.getValidFiles();
    if (targets.length === 0) return;

    this.isProcessing = true;
    this.isCancelled = false;
    this.completedCount = 0;
    this.totalTargets = targets.length;
    this.pool.reset();
    this.notify();

    let nextIdx = 0;

    const runWorker = async () => {
      while (!this.isCancelled) {
        const myIdx = nextIdx++;
        if (myIdx >= targets.length) return;
        const item = targets[myIdx]!;
        if (!item.detectedType) continue;

        item.status = 'processing';
        item.progress = 8;
        item.errorKey = null;
        this.notify();

        const { settings, edits } = compileFileJob(item, this.steps);

        try {
          const result = await this.pool.processFile({
            id: item.id,
            file: item.file,
            detectedType: item.detectedType,
            settings,
            edits: hasActiveEdits(edits) ? edits : undefined,
            callbacks: {
              onStatus: (st) => {
                if (this.isCancelled) return;
                item.status = st;
                this.notify();
              },
              onProgress: (pct) => {
                if (this.isCancelled) return;
                item.progress = pct;
                this.notify();
              },
            },
          });

          if (this.isCancelled) {
            item.status = 'cancelled';
            item.progress = 0;
            this.notify();
            return;
          }

          item.originalWidth = result.originalWidth;
          item.originalHeight = result.originalHeight;
          item.result = result;
          item.progress = 100;
          item.status = result.targetReached ? 'done' : 'target-missed';

          // Always update card thumbnail to the redacted/processed output
          if (this.files.length < THUMBNAIL_LIMIT) {
            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            item.previewUrl = URL.createObjectURL(result.blob);
            item.isRedactedThumb = true;
          }
        } catch (err) {
          const code = err instanceof Error ? err.message : 'unknown';
          if (code === 'cancelled' || this.isCancelled) {
            item.status = 'cancelled';
            item.progress = 0;
          } else {
            item.status = 'error';
            item.progress = 100;
            item.errorKey = code;
          }
        } finally {
          this.completedCount++;
          this.notify();
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(this.pool.concurrency, targets.length) },
      () => runWorker()
    );
    await Promise.all(workers);

    this.isProcessing = false;
    const succeeded = this.files.filter((f) => f.result !== null).length;
    const failed = this.files.filter((f) => f.status === 'error').length;
    this.notify();
    onComplete?.(succeeded, failed);
  }

  public cancel(): void {
    if (!this.isProcessing) return;
    this.isCancelled = true;
    this.pool.cancelAll();
    for (const f of this.files) {
      if (f.status === 'queued' || f.status === 'processing' || f.status === 'decoding-heic') {
        f.status = 'cancelled';
        f.progress = 0;
      }
    }
    this.notify();
  }
}

export const store = new WorkspaceStore();
