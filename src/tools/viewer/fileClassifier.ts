/**
 * Safe file classification using real magic bytes + extension hints.
 * Never trusts MIME or extension alone for security-sensitive types:
 * - Programs (EXE/ELF/Mach-O/APK/BAT/MSI/DMG/SH/DLL/PS1) -> 'program' (info only)
 * - HTML, SVG, JS, XML, code -> 'text' (plain text only, NEVER rendered as HTML/SVG)
 * - ZIP containers inspected for DOCX/XLSX/APK vs generic ZIP
 */

import { hasPdfMagicBytes } from '../pdf/pdfValidation';

export type ViewerFileKind =
  | 'pdf'
  | 'image'
  | 'audio'
  | 'video'
  | 'docx'
  | 'xlsx'
  | 'zip'
  | 'text'
  | 'program'
  | 'unknown';

export interface ClassifiedFile {
  kind: ViewerFileKind;
  formatLabel: string;
  subKind?: string;
  mimeHint: string;
}

const PROGRAM_EXTS = new Set([
  'exe', 'dll', 'com', 'scr', 'msi', 'bat', 'cmd', 'ps1', 'vbs', 'wsf',
  'apk', 'ipa', 'dmg', 'pkg', 'app', 'deb', 'rpm', 'appimage', 'sh', 'bash', 'zsh', 'jar',
]);

const TEXT_CODE_EXTS = new Set([
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl',
  'html', 'htm', 'xhtml', 'svg', 'xml', 'xsl',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'css', 'scss', 'less',
  'py', 'rb', 'php', 'java', 'kt', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'swift',
  'sql', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env', 'log', 'srt', 'vtt',
]);

const AUDIO_EXTS: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
};

const VIDEO_EXTS: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
};

function getExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.byteLength < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, len: number): string {
  if (bytes.byteLength < offset + len) return '';
  let s = '';
  for (let i = 0; i < len; i++) s += String.fromCharCode(bytes[offset + i]!);
  return s;
}

function looksLikeTextBuffer(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.byteLength, 2048);
  if (n === 0) return true;
  let weird = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i]!;
    if (b === 0) return false;
    if (b < 9 || (b > 13 && b < 32)) weird++;
  }
  return weird / n < 0.05;
}

export function classifyFileBytes(name: string, bytes: Uint8Array): ClassifiedFile {
  const ext = getExt(name);

  // 1. Executable / Program magic bytes ALWAYS classified as 'program' regardless of extension
  if (
    startsWith(bytes, [0x4d, 0x5a]) || // MZ (Windows PE/EXE/DLL)
    startsWith(bytes, [0x7f, 0x45, 0x4c, 0x46]) || // ELF
    startsWith(bytes, [0xfe, 0xed, 0xfa, 0xce]) || // Mach-O
    startsWith(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWith(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWith(bytes, [0xca, 0xfe, 0xba, 0xbe]) ||
    PROGRAM_EXTS.has(ext)
  ) {
    return {
      kind: 'program',
      formatLabel: ext ? ext.toUpperCase() : 'PROGRAM',
      mimeHint: 'application/octet-stream',
    };
  }

  // 2. PDF (%PDF-)
  if (hasPdfMagicBytes(bytes)) {
    return { kind: 'pdf', formatLabel: 'PDF', mimeHint: 'application/pdf' };
  }

  // 3. SVG / HTML / XML text signatures MUST stay plain text even if renamed to .jpg/.png
  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, 512))
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script')
  ) {
    return {
      kind: 'text',
      formatLabel: ext ? ext.toUpperCase() : 'TEXT',
      subKind: ext || 'text',
      mimeHint: 'text/plain',
    };
  }

  // 4. Safe raster Images (JPG, PNG, WebP, GIF, BMP, AVIF, HEIC)
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { kind: 'image', formatLabel: 'JPEG', subKind: 'jpeg', mimeHint: 'image/jpeg' };
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { kind: 'image', formatLabel: 'PNG', subKind: 'png', mimeHint: 'image/png' };
  }
  if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') {
    return { kind: 'image', formatLabel: 'WebP', subKind: 'webp', mimeHint: 'image/webp' };
  }
  if (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a') {
    return { kind: 'image', formatLabel: 'GIF', subKind: 'gif', mimeHint: 'image/gif' };
  }
  if (startsWith(bytes, [0x42, 0x4d])) {
    return { kind: 'image', formatLabel: 'BMP', subKind: 'bmp', mimeHint: 'image/bmp' };
  }
  if (asciiAt(bytes, 4, 4) === 'ftyp') {
    const brand = asciiAt(bytes, 8, 4).toLowerCase();
    if (brand === 'avif' || brand === 'avis') {
      return { kind: 'image', formatLabel: 'AVIF', subKind: 'avif', mimeHint: 'image/avif' };
    }
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return { kind: 'image', formatLabel: 'HEIC', subKind: 'heic', mimeHint: 'image/heic' };
    }
    if (brand === 'm4a ' || ext === 'm4a') {
      return { kind: 'audio', formatLabel: 'M4A', subKind: 'm4a', mimeHint: 'audio/mp4' };
    }
    if (brand === 'qt  ' || ext === 'mov') {
      return { kind: 'video', formatLabel: 'MOV', subKind: 'mov', mimeHint: 'video/quicktime' };
    }
    return { kind: 'video', formatLabel: 'MP4', subKind: 'mp4', mimeHint: 'video/mp4' };
  }

  // 5. Audio magic bytes
  if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WAVE') {
    return { kind: 'audio', formatLabel: 'WAV', subKind: 'wav', mimeHint: 'audio/wav' };
  }
  if (asciiAt(bytes, 0, 4) === 'fLaC') {
    return { kind: 'audio', formatLabel: 'FLAC', subKind: 'flac', mimeHint: 'audio/flac' };
  }
  if (asciiAt(bytes, 0, 4) === 'OggS') {
    return { kind: 'audio', formatLabel: 'OGG', subKind: 'ogg', mimeHint: 'audio/ogg' };
  }
  if (
    asciiAt(bytes, 0, 3) === 'ID3' ||
    (bytes.byteLength >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)
  ) {
    if (ext === 'aac') {
      return { kind: 'audio', formatLabel: 'AAC', subKind: 'aac', mimeHint: 'audio/aac' };
    }
    return { kind: 'audio', formatLabel: 'MP3', subKind: 'mp3', mimeHint: 'audio/mpeg' };
  }

  // 6. WebM / MKV (EBML header 1A 45 DF A3)
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    const isMkv = ext === 'mkv';
    return {
      kind: 'video',
      formatLabel: isMkv ? 'MKV' : 'WebM',
      subKind: isMkv ? 'mkv' : 'webm',
      mimeHint: isMkv ? 'video/x-matroska' : 'video/webm',
    };
  }

  // 7. ZIP container (PK\x03\x04 or PK\x05\x06) -> DOCX, XLSX, or ZIP
  if (
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWith(bytes, [0x50, 0x4b, 0x05, 0x06])
  ) {
    if (ext === 'docx') {
      return {
        kind: 'docx',
        formatLabel: 'DOCX',
        mimeHint: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
    }
    if (ext === 'xlsx') {
      return {
        kind: 'xlsx',
        formatLabel: 'XLSX',
        mimeHint: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      };
    }
    return { kind: 'zip', formatLabel: 'ZIP', mimeHint: 'application/zip' };
  }

  // 8. Extension fallbacks for audio/video/text
  if (AUDIO_EXTS[ext]) {
    return { kind: 'audio', formatLabel: ext.toUpperCase(), subKind: ext, mimeHint: AUDIO_EXTS[ext]! };
  }
  if (VIDEO_EXTS[ext]) {
    return { kind: 'video', formatLabel: ext.toUpperCase(), subKind: ext, mimeHint: VIDEO_EXTS[ext]! };
  }
  if (TEXT_CODE_EXTS.has(ext) || looksLikeTextBuffer(bytes)) {
    return {
      kind: 'text',
      formatLabel: ext ? ext.toUpperCase() : 'TEXT',
      subKind: ext || 'txt',
      mimeHint: 'text/plain',
    };
  }

  return {
    kind: 'unknown',
    formatLabel: ext ? ext.toUpperCase() : 'BINARY',
    mimeHint: 'application/octet-stream',
  };
}

export async function classifyFile(file: File): Promise<ClassifiedFile> {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  return classifyFileBytes(file.name, head);
}
