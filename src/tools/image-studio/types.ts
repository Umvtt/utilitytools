import type { DetectedImageType } from '../../security/validation';

export type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';
export type FormatChoice = 'keep' | OutputFormat;
export type StudioMode = 'target-size' | 'resize';
export type RotationDegrees = 0 | 90 | 180 | 270;

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PrivacyMode = 'blackout' | 'blur';

export interface BlurRegion extends NormalizedRect {
  mode: PrivacyMode;
  strength: number;
  labelText?: boolean;
}

export interface ImageEdits {
  rotation: RotationDegrees;
  flipH: boolean;
  flipV: boolean;
  crop: NormalizedRect | null;
  blurRegions: BlurRegion[];
}

export interface ImageProcessSettings {
  mode: StudioMode;
  format: FormatChoice;
  /** Starting quality from 0.25 to 1.0 (used for JPG & WebP). */
  quality: number;
  /** Optional target file size in bytes (used in 'target-size' mode). Null = no limit. */
  targetBytes: number | null;
  /** Optional max width in pixels (used in 'resize' mode, never upscales). */
  maxWidthPx: number | null;
}

export type QueueItemStatus =
  | 'queued'
  | 'decoding-heic'
  | 'processing'
  | 'done'
  | 'target-missed'
  | 'error'
  | 'cancelled';

export interface ProcessedImageResult {
  blob: Blob;
  outputFormat: OutputFormat;
  outputName: string;
  originalBytes: number;
  outputBytes: number;
  originalWidth: number;
  originalHeight: number;
  outputWidth: number;
  outputHeight: number;
  resized: boolean;
  alreadyUnderTarget: boolean;
  edited: boolean;
  metadataStripped: true;
  fromHeic: boolean;
  targetReached: boolean;
  finalQuality: number;
}

export interface QueueItem {
  id: string;
  file: File;
  displayName: string;
  detectedType: DetectedImageType | null;
  status: QueueItemStatus;
  progress: number; // 0..100
  originalBytes: number;
  originalWidth: number | null;
  originalHeight: number | null;
  edits: ImageEdits;
  result: ProcessedImageResult | null;
  errorKey: string | null;
  previewUrl: string | null;
}

export interface WorkerProcessRequest {
  id: string;
  /** Either an ArrayBuffer of JPG/PNG/WebP bytes, or an already-decoded ImageBitmap (for HEIC). */
  sourceBuffer?: ArrayBuffer;
  sourceBitmap?: ImageBitmap;
  detectedType: DetectedImageType;
  settings: ImageProcessSettings;
  edits?: ImageEdits;
  originalBytes: number;
  rawFileName: string;
}

export interface WorkerProgressMessage {
  type: 'progress';
  id: string;
  progress: number;
}

export interface WorkerSuccessMessage {
  type: 'success';
  id: string;
  buffer: ArrayBuffer;
  outputFormat: OutputFormat;
  outputName: string;
  originalBytes: number;
  outputBytes: number;
  originalWidth: number;
  originalHeight: number;
  outputWidth: number;
  outputHeight: number;
  resized: boolean;
  alreadyUnderTarget: boolean;
  edited: boolean;
  fromHeic: boolean;
  targetReached: boolean;
  finalQuality: number;
}

export interface WorkerErrorMessage {
  type: 'error';
  id: string;
  errorCode: 'dimensions_too_large' | 'corrupt_image' | 'unknown';
}

export type WorkerResponseMessage =
  | WorkerProgressMessage
  | WorkerSuccessMessage
  | WorkerErrorMessage;
