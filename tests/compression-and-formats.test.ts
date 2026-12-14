import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { compressToTarget, resolveOutputFormat } from '../src/tools/image-studio/engine';
import { createSafeZipBlob } from '../src/tools/image-studio/zipPackager';

/**
 * Simulates realistic image encoding where byte size scales with pixel area and quality.
 */
function createMockEncoder(bytesPerPixelAtMaxQ: number, minOverheadBytes = 2000) {
  return async (width: number, height: number, quality: number): Promise<Blob> => {
    const size = Math.max(
      minOverheadBytes,
      Math.round(width * height * bytesPerPixelAtMaxQ * (0.2 + 0.8 * quality))
    );
    return new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
  };
}

describe('format conversion & target-size compression engine', () => {
  it('resolves output formats correctly (including HEIC -> JPG when keeping original)', () => {
    expect(resolveOutputFormat('keep', 'image/jpeg')).toBe('image/jpeg');
    expect(resolveOutputFormat('keep', 'image/png')).toBe('image/png');
    expect(resolveOutputFormat('keep', 'image/webp')).toBe('image/webp');
    expect(resolveOutputFormat('keep', 'image/heic')).toBe('image/jpeg');
    expect(resolveOutputFormat('image/webp', 'image/heic')).toBe('image/webp');
    expect(resolveOutputFormat('image/png', 'image/jpeg')).toBe('image/png');
  });

  it('reduces quality first before resizing when quality alone can meet the target', async () => {
    const encode = createMockEncoder(0.5); // 1000x1000 at q=1 -> 500 KB; at q=0.25 -> 200 KB
    const targetBytes = 300_000;

    const result = await compressToTarget({
      originalWidth: 1000,
      originalHeight: 1000,
      format: 'image/jpeg',
      startQuality: 0.95,
      targetBytes,
      encode,
    });

    expect(result.targetReached).toBe(true);
    expect(result.blob.size).toBeLessThanOrEqual(targetBytes);
    // Should NOT have resized because quality reduction alone was enough
    expect(result.width).toBe(1000);
    expect(result.height).toBe(1000);
    expect(result.quality).toBeLessThan(0.95);
    expect(result.quality).toBeGreaterThanOrEqual(0.25);
  });

  it('reduces dimensions when minimum quality is still above the target size', async () => {
    const encode = createMockEncoder(0.5); // 1000x1000 at q=0.25 -> 200 KB
    const targetBytes = 80_000;

    const result = await compressToTarget({
      originalWidth: 1000,
      originalHeight: 500,
      format: 'image/webp',
      startQuality: 0.9,
      targetBytes,
      encode,
    });

    expect(result.targetReached).toBe(true);
    expect(result.blob.size).toBeLessThanOrEqual(targetBytes);
    expect(result.width).toBeLessThan(1000);
    expect(result.height).toBeLessThan(500);
    // Aspect ratio preserved (2:1)
    expect(Math.abs(result.width / result.height - 2)).toBeLessThan(0.05);
  });

  it('reports targetReached=false when the target cannot be reached', async () => {
    const encode = createMockEncoder(0.5, 50_000); // minimum possible size is 50 KB
    const result = await compressToTarget({
      originalWidth: 800,
      originalHeight: 600,
      format: 'image/jpeg',
      startQuality: 0.85,
      targetBytes: 10_000, // impossible
      encode,
    });

    expect(result.targetReached).toBe(false);
    expect(result.blob.size).toBeGreaterThan(10_000);
  });

  it('creates a valid ZIP archive with deduplicated flat filenames', async () => {
    const zipBlob = await createSafeZipBlob([
      { name: 'photo.jpg', blob: new Blob([new Uint8Array([1, 2, 3])]) },
      { name: 'Photo.jpg', blob: new Blob([new Uint8Array([4, 5, 6, 7])]) },
    ]);

    const zipBytes = new Uint8Array(await zipBlob.arrayBuffer());
    const unpacked = unzipSync(zipBytes);
    const keys = Object.keys(unpacked).sort();

    expect(keys).toEqual(['Photo (2).jpg', 'photo.jpg']);
    expect(Array.from(unpacked['photo.jpg']!)).toEqual([1, 2, 3]);
    expect(Array.from(unpacked['Photo (2).jpg']!)).toEqual([4, 5, 6, 7]);
  });
});
