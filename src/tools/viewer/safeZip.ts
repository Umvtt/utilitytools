/**
 * Safe in-memory ZIP reader using existing `fflate` with strict ZIP-bomb protection.
 * Inspects entry count, per-entry uncompressed size, total uncompressed size,
 * and compression ratio before allowing inflation.
 */

import { unzipSync } from 'fflate';

export const ZIP_LIMITS = {
  maxArchiveBytes: 100 * 1024 * 1024, // 100 MB compressed input
  maxEntries: 1000,
  maxSingleEntryBytes: 25 * 1024 * 1024, // 25 MB per file
  maxTotalUncompressedBytes: 100 * 1024 * 1024, // 100 MB total unpacked
  maxCompressionRatio: 100, // abort if >100:1 and unpacked > 5 MB
  ratioCheckMinBytes: 5 * 1024 * 1024,
} as const;

export type SafeZipErrorCode =
  | 'ZIP_TOO_LARGE'
  | 'ZIP_TOO_MANY_ENTRIES'
  | 'ZIP_BOMB_DETECTED'
  | 'ZIP_INVALID';

export interface SafeZipEntry {
  path: string;
  size: number;
  isDir: boolean;
  data: Uint8Array;
}

export interface SafeZipResult {
  entries: SafeZipEntry[];
  totalUncompressed: number;
}

/**
 * Sanitizes a ZIP entry path for display only (strips control chars and leading traversal).
 */
export function sanitizeZipDisplayPath(raw: string): string {
  return raw
    .replace(/\\/g, '/')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .split('/')
    .filter((seg) => seg !== '' && seg !== '.' && seg !== '..')
    .join('/');
}

export function safeUnzip(bytes: Uint8Array): SafeZipResult {
  if (bytes.byteLength > ZIP_LIMITS.maxArchiveBytes) {
    throw new Error('ZIP_TOO_LARGE' satisfies SafeZipErrorCode);
  }

  let entryCount = 0;
  let projectedTotal = 0;
  let abortedReason: SafeZipErrorCode | null = null;

  let rawMap: Record<string, Uint8Array>;
  try {
    rawMap = unzipSync(bytes, {
      filter(file) {
        entryCount++;
        if (entryCount > ZIP_LIMITS.maxEntries) {
          abortedReason = 'ZIP_TOO_MANY_ENTRIES';
          return false;
        }
        const orig = file.originalSize || 0;
        const comp = Math.max(1, file.size || 1);
        if (orig > ZIP_LIMITS.maxSingleEntryBytes) {
          abortedReason = 'ZIP_BOMB_DETECTED';
          return false;
        }
        if (
          orig > ZIP_LIMITS.ratioCheckMinBytes &&
          orig / comp > ZIP_LIMITS.maxCompressionRatio
        ) {
          abortedReason = 'ZIP_BOMB_DETECTED';
          return false;
        }
        projectedTotal += orig;
        if (projectedTotal > ZIP_LIMITS.maxTotalUncompressedBytes) {
          abortedReason = 'ZIP_BOMB_DETECTED';
          return false;
        }
        return true;
      },
    });
  } catch {
    throw new Error((abortedReason ?? 'ZIP_INVALID') satisfies SafeZipErrorCode);
  }

  if (abortedReason) {
    throw new Error(abortedReason);
  }

  const entries: SafeZipEntry[] = [];
  let totalUncompressed = 0;

  for (const [rawPath, data] of Object.entries(rawMap)) {
    const isDir = rawPath.endsWith('/') && data.byteLength === 0;
    const cleanPath = sanitizeZipDisplayPath(rawPath);
    if (!cleanPath) continue;

    if (data.byteLength > ZIP_LIMITS.maxSingleEntryBytes) {
      throw new Error('ZIP_BOMB_DETECTED' satisfies SafeZipErrorCode);
    }
    totalUncompressed += data.byteLength;
    if (totalUncompressed > ZIP_LIMITS.maxTotalUncompressedBytes) {
      throw new Error('ZIP_BOMB_DETECTED' satisfies SafeZipErrorCode);
    }
    if (
      totalUncompressed > ZIP_LIMITS.ratioCheckMinBytes &&
      totalUncompressed / Math.max(1, bytes.byteLength) > ZIP_LIMITS.maxCompressionRatio
    ) {
      throw new Error('ZIP_BOMB_DETECTED' satisfies SafeZipErrorCode);
    }

    entries.push({
      path: cleanPath,
      size: data.byteLength,
      isDir,
      data,
    });
  }

  return { entries, totalUncompressed };
}
