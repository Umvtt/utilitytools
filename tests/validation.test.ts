import { describe, expect, it } from 'vitest';
import {
  SECURITY_LIMITS,
  looksLikeSvg,
  sniffImageType,
  validateBatchLimits,
  validateDimensions,
  validateImageFile,
} from '../src/security/validation';

function makeBlob(bytes: number[] | Uint8Array, name: string, type = ''): File {
  const arr = new Uint8Array(bytes.length);
  arr.set(bytes);
  return new File([arr], name, { type });
}

describe('magic-byte sniffing & file validation', () => {
  it('detects real JPEG, PNG, WebP, and HEIC headers', () => {
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0x00, 0x00, 0x00,
      0x57, 0x45, 0x42, 0x50, // WEBP
    ]);
    const heic = new Uint8Array([
      0x00, 0x00, 0x00, 0x18,
      0x66, 0x74, 0x79, 0x70, // ftyp
      0x68, 0x65, 0x69, 0x63, // heic
      0x00, 0x00, 0x00, 0x00,
    ]);
    const heifCompat = new Uint8Array([
      0x00, 0x00, 0x00, 0x18,
      0x66, 0x74, 0x79, 0x70, // ftyp
      0x6d, 0x69, 0x66, 0x31, // mif1
      0x00, 0x00, 0x00, 0x00,
      0x68, 0x65, 0x69, 0x63, // heic
    ]);

    expect(sniffImageType(jpg)).toBe('image/jpeg');
    expect(sniffImageType(png)).toBe('image/png');
    expect(sniffImageType(webp)).toBe('image/webp');
    expect(sniffImageType(heic)).toBe('image/heic');
    expect(sniffImageType(heifCompat)).toBe('image/heic');
  });

  it('rejects fake extensions and non-image payloads', async () => {
    const htmlAsJpg = makeBlob(
      new TextEncoder().encode('<html><script>alert(1)</script></html>'),
      'vacation.jpg',
      'image/jpeg'
    );
    const res = await validateImageFile(htmlAsJpg);
    expect(res).toEqual({ ok: false, error: 'unsupported_type' });

    const empty = makeBlob([], 'empty.png', 'image/png');
    expect(await validateImageFile(empty)).toEqual({ ok: false, error: 'unsupported_type' });
  });

  it('rejects SVG by content, MIME, or extension even when disguised as JPG', async () => {
    const svgText = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
    const disguised = makeBlob(new TextEncoder().encode(svgText), 'innocent.jpg', 'image/jpeg');
    expect(looksLikeSvg(new TextEncoder().encode(svgText), 'innocent.jpg', 'image/jpeg')).toBe(true);
    expect(await validateImageFile(disguised)).toEqual({ ok: false, error: 'svg_rejected' });

    const xmlSvg = '<?xml version="1.0"?><svg width="10" height="10"></svg>';
    const xmlDisguised = makeBlob(new TextEncoder().encode(xmlSvg), 'logo.png', 'image/png');
    expect(await validateImageFile(xmlDisguised)).toEqual({ ok: false, error: 'svg_rejected' });
  });

  it('enforces file size, image dimension, and batch limits', async () => {
    // Oversized file mock (> 50 MB)
    const hugeFake = {
      size: SECURITY_LIMITS.MAX_FILE_BYTES + 1,
      name: 'huge.jpg',
      type: 'image/jpeg',
      slice: () => new Blob([]),
    } as unknown as File;
    expect(await validateImageFile(hugeFake)).toEqual({ ok: false, error: 'file_too_large' });

    expect(validateDimensions(4000, 3000)).toBe(true);
    expect(validateDimensions(20000, 100)).toBe(false);
    expect(validateDimensions(12000, 12000)).toBe(false); // 144 MP > 100 MP
    expect(validateDimensions(0, 100)).toBe(false);

    expect(validateBatchLimits(SECURITY_LIMITS.MAX_BATCH_FILES, 1000, 100)).toBe('batch_too_many');
    expect(validateBatchLimits(1, SECURITY_LIMITS.MAX_BATCH_BYTES, 1)).toBe('batch_too_large');
    expect(validateBatchLimits(10, 5_000_000, 1_000_000)).toBeNull();
  });
});
