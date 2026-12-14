import { describe, expect, it } from 'vitest';
import {
  buildSafeOutputName,
  deduplicateZipNames,
  sanitizeBaseName,
} from '../src/security/filenames';

describe('safe filename sanitization & ZIP deduplication', () => {
  it('strips folder paths and traversal attempts', () => {
    expect(buildSafeOutputName('../../etc/passwd.jpg', 'image/webp')).toBe('passwd.webp');
    expect(buildSafeOutputName('C:\\Users\\admin\\..\\secret\\photo.png', 'image/jpeg')).toBe(
      'photo.jpg'
    );
    expect(sanitizeBaseName('../../../..')).toBe('image');
  });

  it('removes hostile HTML, control chars, bidi overrides, and Windows reserved names', () => {
    const xss = buildSafeOutputName('<img src=x onerror=alert(1)>.png', 'image/png');
    expect(xss).not.toContain('<');
    expect(xss).not.toContain('>');
    expect(xss).toMatch(/\.png$/);

    const bidi = sanitizeBaseName('invoice\u202egpj.exe');
    expect(bidi).not.toContain('\u202e');

    const ctrl = sanitizeBaseName('bad\x00\x1fname\x7f');
    expect(ctrl).toBe('bad__name_');

    expect(buildSafeOutputName('CON.jpg', 'image/jpeg')).toBe('_CON.jpg');
    expect(buildSafeOutputName('nul.png', 'image/webp')).toBe('_nul.webp');
  });

  it('caps overly long filenames and deduplicates case-insensitively', () => {
    const longName = `${'a'.repeat(300)}.jpg`;
    const safe = buildSafeOutputName(longName, 'image/jpeg');
    expect(safe.length).toBeLessThanOrEqual(104);

    const unique = deduplicateZipNames(['Photo.jpg', 'photo.jpg', 'PHOTO.jpg', 'other.jpg']);
    expect(unique).toEqual(['Photo.jpg', 'photo (2).jpg', 'PHOTO (3).jpg', 'other.jpg']);
  });
});
