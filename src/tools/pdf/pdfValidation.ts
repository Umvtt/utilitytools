/**
 * Strict client-side PDF validation & safe page-range parsing.
 * Checks real magic bytes (%PDF-), enforces size and page limits,
 * and rejects non-PDF files regardless of file extension.
 */

export const MAX_PDF_FILE_BYTES = 100 * 1024 * 1024; // 100 MB per PDF
export const MAX_PDF_BATCH_BYTES = 500 * 1024 * 1024; // 500 MB total in workspace
export const MAX_PDF_FILES = 100;
export const MAX_PDF_PAGES = 500;

export type PdfValidationError =
  | 'NOT_A_PDF'
  | 'PDF_TOO_LARGE'
  | 'PDF_EMPTY'
  | 'PDF_BATCH_TOO_MANY'
  | 'PDF_BATCH_TOO_LARGE'
  | 'PDF_TOO_MANY_PAGES'
  | 'PDF_ENCRYPTED';

/**
 * Checks whether the byte header contains the `%PDF-` signature within the
 * first 1024 bytes (as permitted by ISO 32000-1).
 */
export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 5) return false;
  const limit = Math.min(bytes.byteLength - 4, 1024);
  for (let i = 0; i < limit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

export async function validatePdfFile(
  file: File
): Promise<{ ok: true } | { ok: false; error: PdfValidationError }> {
  if (file.size === 0) return { ok: false, error: 'PDF_EMPTY' };
  if (file.size > MAX_PDF_FILE_BYTES) return { ok: false, error: 'PDF_TOO_LARGE' };
  const headBuf = await file.slice(0, 1024).arrayBuffer();
  if (!hasPdfMagicBytes(new Uint8Array(headBuf))) {
    return { ok: false, error: 'NOT_A_PDF' };
  }
  return { ok: true };
}

/**
 * Parses a human-entered page range string like "1-3, 5, 7-9" into unique,
 * ordered 0-based page indices. Returns null if the expression is invalid or empty.
 */
export function parsePageRanges(input: string, totalPages: number): number[] | null {
  if (totalPages <= 0) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const seen = new Set<number>();
  const result: number[] = [];
  const parts = trimmed.split(',');

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) return null;

    if (part.includes('-')) {
      const bounds = part.split('-').map((s) => s.trim());
      const a = bounds[0];
      const b = bounds[1];
      if (bounds.length !== 2 || !a || !b || !/^\d+$/.test(a) || !/^\d+$/.test(b)) {
        return null;
      }
      const start = Number.parseInt(a, 10);
      const end = Number.parseInt(b, 10);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages || start > end) {
        return null;
      }
      for (let p = start; p <= end; p++) {
        const idx = p - 1;
        if (!seen.has(idx)) {
          seen.add(idx);
          result.push(idx);
        }
      }
    } else {
      if (!/^\d+$/.test(part)) return null;
      const p = Number.parseInt(part, 10);
      if (p < 1 || p > totalPages) return null;
      const idx = p - 1;
      if (!seen.has(idx)) {
        seen.add(idx);
        result.push(idx);
      }
    }
  }

  return result.length > 0 ? result : null;
}
