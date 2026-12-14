import type { OutputFormat } from '../tools/image-studio/types';

const WINDOWS_RESERVED = new Set([
  'con', 'prn', 'aux', 'nul',
  'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
  'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9',
]);

// Strips ASCII control chars, DEL, Unicode bidi overrides, and filesystem-unsafe chars
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS_RE = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/g;

export function extensionForFormat(format: OutputFormat): string {
  switch (format) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
  }
}

/**
 * Turns any untrusted filename into a flat, safe filename with the requested extension.
 * Guarantees: no folder paths, no traversal (..), no control/bidi/illegal chars,
 * no Windows reserved device names, and bounded length.
 */
export function sanitizeBaseName(rawName: string): string {
  // Take only the last segment across both POSIX and Windows separators
  const normalized = rawName.replace(/\\/g, '/');
  const segments = normalized.split('/').filter((s) => s.length > 0 && s !== '.' && s !== '..');
  const lastSegment = segments.length > 0 ? segments[segments.length - 1]! : '';

  // Remove existing extension if present (only the final dot segment if not leading dot)
  const dotIdx = lastSegment.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? lastSegment.slice(0, dotIdx) : lastSegment;

  // Strip unsafe characters and collapse whitespace
  let stem = rawStem
    .replace(UNSAFE_CHARS_RE, '_')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '')
    .trim();

  // Prevent any residual traversal pattern
  stem = stem.replace(/\.{2,}/g, '.');

  if (!stem || stem === '.') {
    stem = 'image';
  }

  // Prefix Windows reserved device names
  if (WINDOWS_RESERVED.has(stem.toLowerCase())) {
    stem = `_${stem}`;
  }

  // Cap length to 100 characters
  if (stem.length > 100) {
    stem = stem.slice(0, 100).replace(/[. ]+$/, '') || 'image';
  }

  return stem;
}

export function buildSafeOutputName(rawName: string, format: OutputFormat): string {
  const stem = sanitizeBaseName(rawName);
  return `${stem}${extensionForFormat(format)}`;
}

/**
 * Assigns guaranteed unique, case-insensitive safe filenames for a ZIP archive
 * so no two entries can overwrite each other on Windows, macOS, or Linux.
 */
export function deduplicateZipNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const dotIdx = name.lastIndexOf('.');
    const stem = dotIdx > 0 ? name.slice(0, dotIdx) : name;
    const ext = dotIdx > 0 ? name.slice(dotIdx) : '';

    let candidate = `${stem}${ext}`;
    let counter = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${stem} (${counter})${ext}`;
      counter++;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}
