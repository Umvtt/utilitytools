import { describe, expect, it } from 'vitest';

/**
 * Scans raw JPEG bytes for APP1 (0xFFE1) EXIF/XMP metadata segments or GPS ASCII markers.
 */
export function inspectJpegMetadata(bytes: Uint8Array): {
  hasApp1: boolean;
  hasExifHeader: boolean;
  hasGpsString: boolean;
  hasCameraString: boolean;
} {
  let hasApp1 = false;
  let i = 2; // skip SOI (FF D8)
  while (i + 3 < bytes.length) {
    if (bytes[i] !== 0xff) break;
    const marker = bytes[i + 1]!;
    if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
    const segLen = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (marker === 0xe1) {
      hasApp1 = true;
    }
    if (segLen < 2) break;
    i += 2 + segLen;
  }

  const ascii = new TextDecoder('latin1').decode(bytes);
  return {
    hasApp1,
    hasExifHeader: ascii.includes('Exif\0\0'),
    hasGpsString: ascii.includes('GPS_LAT_41.0082') || ascii.includes('N41'),
    hasCameraString: ascii.includes('TestPhone 16 Pro'),
  };
}

/**
 * Builds a minimal valid JPEG containing an APP1 EXIF segment with GPS & camera metadata.
 */
export function buildJpegWithGpsExif(): Uint8Array {
  const payload = new TextEncoder().encode(
    'Exif\0\0MM\0*\0\0\0\x08TestPhone 16 Pro|GPS_LAT_41.0082|GPS_LON_28.9784|2026:12:14 12:00:00'
  );
  const segLen = payload.length + 2;
  const app1 = new Uint8Array(2 + segLen);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1[2] = (segLen >> 8) & 0xff;
  app1[3] = segLen & 0xff;
  app1.set(payload, 4);

  // Minimal SOI + APP1 + EOI structure for metadata marker testing
  const out = new Uint8Array(2 + app1.length + 2);
  out[0] = 0xff;
  out[1] = 0xd8;
  out.set(app1, 2);
  out[out.length - 2] = 0xff;
  out[out.length - 1] = 0xd9;
  return out;
}

describe('JPEG EXIF / GPS metadata detection helper', () => {
  it('detects GPS and camera metadata in a tagged JPEG and confirms clean JPEGs have none', () => {
    const withGps = buildJpegWithGpsExif();
    const before = inspectJpegMetadata(withGps);
    expect(before.hasApp1).toBe(true);
    expect(before.hasExifHeader).toBe(true);
    expect(before.hasGpsString).toBe(true);
    expect(before.hasCameraString).toBe(true);

    // A clean JFIF-only JPEG (like Canvas output) has no APP1/EXIF/GPS markers
    const cleanJpeg = new Uint8Array([
      0xff, 0xd8,
      0xff, 0xe0, 0x00, 0x10,
      0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
      0xff, 0xd9,
    ]);
    const after = inspectJpegMetadata(cleanJpeg);
    expect(after.hasApp1).toBe(false);
    expect(after.hasExifHeader).toBe(false);
    expect(after.hasGpsString).toBe(false);
    expect(after.hasCameraString).toBe(false);
  });
});
