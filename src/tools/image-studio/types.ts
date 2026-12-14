import type { DetectedImageType } from '../../security/validation';

export type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';
export type FormatChoice = 'keep' | OutputFormat;

export interface ImageProcessSettings {
  format: FormatChoice;
  /** Starting quality from 0.1 to 1.0 (used for JPG & WebP). */
  quality: number;
  /** Optional target file size in bytes. Null means no target-size limit. */
  targetBytes: number | null;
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
