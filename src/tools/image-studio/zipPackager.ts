import { zipSync } from 'fflate';
import { deduplicateZipNames } from '../../security/filenames';

export interface ZipInputEntry {
  name: string;
  blob: Blob;
}

/**
 * Packages processed images into a ZIP archive with guaranteed flat, safe, unique filenames.
 * Uses STORE mode (level: 0) because JPG/PNG/WebP are already compressed, making
 * batch zipping nearly instant even for hundreds of photos.
 */
export async function createSafeZipBlob(entries: ZipInputEntry[]): Promise<Blob> {
  const uniqueNames = deduplicateZipNames(entries.map((e) => e.name));
  const filesMap: Record<string, Uint8Array> = {};

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const safeName = uniqueNames[i]!;
    const buf = await entry.blob.arrayBuffer();
    filesMap[safeName] = new Uint8Array(buf);
  }

  const zipped = zipSync(filesMap, { level: 0 });
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return new Blob([copy], { type: 'application/zip' });
}
