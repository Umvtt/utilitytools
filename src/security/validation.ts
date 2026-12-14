export type DetectedImageType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic';

export type ValidationErrorCode =
  | 'svg_rejected'
  | 'unsupported_type'
  | 'file_too_large'
  | 'dimensions_too_large'
  | 'batch_too_many'
  | 'batch_too_large';

export const SECURITY_LIMITS = {
  MAX_FILE_BYTES: 50 * 1024 * 1024, // 50 MB per image
  MAX_BATCH_FILES: 500,
  MAX_BATCH_BYTES: 1024 * 1024 * 1024, // 1 GB total
  MAX_IMAGE_DIMENSION: 16384, // px
  MAX_IMAGE_PIXELS: 100_000_000, // 100 MP
  HEADER_SNIFF_BYTES: 512,
} as const;

const HEIC_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
]);

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]!);
  }
  return out;
}

/**
 * Checks whether raw header bytes look like an SVG/XML document.
 */
export function looksLikeSvg(bytes: Uint8Array, fileName = '', declaredMime = ''): boolean {
  const lowerName = fileName.trim().toLowerCase();
  const lowerMime = declaredMime.trim().toLowerCase();
  if (lowerMime.includes('svg') || lowerName.endsWith('.svg') || lowerName.endsWith('.svgz')) {
    return true;
  }

  // Decode up to 512 leading bytes as latin1/ascii to check for <svg or <?xml ... <svg
  const sampleLen = Math.min(bytes.length, 512);
  let text = '';
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i]!;
    if (b === 0) continue;
    text += String.fromCharCode(b);
  }
  // Strip UTF-8 BOM if present
  const cleaned = text.replace(/^\uFEFF/, '').trimStart().toLowerCase();
  if (cleaned.startsWith('<svg') || cleaned.startsWith('<!doctype svg')) {
    return true;
  }
  if (cleaned.startsWith('<?xml') && cleaned.includes('<svg')) {
    return true;
  }
  return false;
}

/**
 * Detects real image type strictly from magic bytes (never trusts file extensions or MIME).
 */
export function sniffImageType(bytes: Uint8Array): DetectedImageType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WEBP'
  ) {
    return 'image/webp';
  }

  // HEIC / HEIF: ISO BMFF 'ftyp' box at offset 4..7
  if (readAscii(bytes, 4, 4) === 'ftyp') {
    const boxSize =
      ((bytes[0]! << 24) >>> 0) |
      (bytes[1]! << 16) |
      (bytes[2]! << 8) |
      bytes[3]!;
    const majorBrand = readAscii(bytes, 8, 4).toLowerCase();
    if (HEIC_BRANDS.has(majorBrand)) {
      return 'image/heic';
    }
    // Check compatible brands starting at byte 16 (4-byte aligned) within boxSize
    const maxOffset = Math.min(bytes.length, boxSize > 16 ? boxSize : 64, 64);
    for (let offset = 16; offset + 4 <= maxOffset; offset += 4) {
      const brand = readAscii(bytes, offset, 4).toLowerCase();
      if (HEIC_BRANDS.has(brand)) {
        return 'image/heic';
      }
    }
  }

  return null;
}

export interface FileValidationResult {
  ok: true;
  detectedType: DetectedImageType;
}

export interface FileValidationFailure {
  ok: false;
  error: ValidationErrorCode;
}

export async function validateImageFile(
  file: Blob & { name?: string; type?: string }
): Promise<FileValidationResult | FileValidationFailure> {
  if (file.size === 0) {
    return { ok: false, error: 'unsupported_type' };
  }

  if (file.size > SECURITY_LIMITS.MAX_FILE_BYTES) {
    return { ok: false, error: 'file_too_large' };
  }

  const headerBuf = await file.slice(0, SECURITY_LIMITS.HEADER_SNIFF_BYTES).arrayBuffer();
  const headerBytes = new Uint8Array(headerBuf);

  if (looksLikeSvg(headerBytes, file.name ?? '', file.type ?? '')) {
    return { ok: false, error: 'svg_rejected' };
  }

  const detectedType = sniffImageType(headerBytes);
  if (!detectedType) {
    return { ok: false, error: 'unsupported_type' };
  }

  return { ok: true, detectedType };
}

export function validateDimensions(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
  if (width <= 0 || height <= 0) return false;
  if (width > SECURITY_LIMITS.MAX_IMAGE_DIMENSION || height > SECURITY_LIMITS.MAX_IMAGE_DIMENSION) {
    return false;
  }
  if (width * height > SECURITY_LIMITS.MAX_IMAGE_PIXELS) {
    return false;
  }
  return true;
}

export function validateBatchLimits(
  currentCount: number,
  currentBytes: number,
  incomingFileBytes: number
): ValidationErrorCode | null {
  if (currentCount + 1 > SECURITY_LIMITS.MAX_BATCH_FILES) {
    return 'batch_too_many';
  }
  if (currentBytes + incomingFileBytes > SECURITY_LIMITS.MAX_BATCH_BYTES) {
    return 'batch_too_large';
  }
  return null;
}
