import { describe, it, expect } from 'vitest';
import { zipSync } from 'fflate';
import { classifyFileBytes } from '../src/tools/viewer/fileClassifier';
import { safeUnzip, sanitizeZipDisplayPath } from '../src/tools/viewer/safeZip';
import { convertSubtitleToVtt } from '../src/tools/viewer/subtitles';
import { parseCsv, formatJsonSafe, parseSafeMarkdown } from '../src/tools/viewer/textFormats';

const enc = (s: string) => new TextEncoder().encode(s);

describe('Stage 2 file classification & safety', () => {
  it('classifies programs by magic bytes and extension as program-only', () => {
    expect(classifyFileBytes('harmless.txt', new Uint8Array([0x4d, 0x5a, 0x90, 0x00])).kind).toBe(
      'program'
    );
    expect(classifyFileBytes('binary', new Uint8Array([0x7f, 0x45, 0x4c, 0x46])).kind).toBe(
      'program'
    );
    expect(classifyFileBytes('app.apk', new Uint8Array([0x50, 0x4b, 0x03, 0x04])).kind).toBe(
      'program'
    );
    expect(classifyFileBytes('run.bat', enc('@echo off')).kind).toBe('program');
  });

  it('forces SVG and HTML into plain text even if disguised with image extensions', () => {
    const svg = enc('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const html = enc('<!DOCTYPE html><html><script>alert(1)</script></html>');
    expect(classifyFileBytes('evil.jpg', svg).kind).toBe('text');
    expect(classifyFileBytes('page.html', html).kind).toBe('text');
  });

  it('detects PDF, raster images, audio, video, DOCX, XLSX, and ZIP accurately', () => {
    expect(classifyFileBytes('doc.pdf', enc('%PDF-1.7\n')).kind).toBe('pdf');
    expect(classifyFileBytes('a.gif', enc('GIF89a...')).formatLabel).toBe('GIF');
    expect(classifyFileBytes('a.bmp', new Uint8Array([0x42, 0x4d, 0, 0])).formatLabel).toBe('BMP');
    expect(classifyFileBytes('a.wav', enc('RIFF1234WAVE')).formatLabel).toBe('WAV');
    expect(classifyFileBytes('a.flac', enc('fLaC\x00\x00')).formatLabel).toBe('FLAC');
    expect(classifyFileBytes('a.ogg', enc('OggS\x00')).formatLabel).toBe('OGG');
    expect(classifyFileBytes('a.docx', new Uint8Array([0x50, 0x4b, 0x03, 0x04])).kind).toBe('docx');
    expect(classifyFileBytes('a.xlsx', new Uint8Array([0x50, 0x4b, 0x03, 0x04])).kind).toBe('xlsx');
    expect(classifyFileBytes('a.zip', new Uint8Array([0x50, 0x4b, 0x03, 0x04])).kind).toBe('zip');
  });
});

describe('Safe ZIP reader & ZIP-bomb protection', () => {
  it('unzips normal archives and sanitizes traversal paths', () => {
    const archive = zipSync({
      '../evil/hello.txt': enc('Hello ZIP'),
      'nested/data.json': enc('{"ok":true}'),
    });
    const res = safeUnzip(archive);
    expect(res.entries.map((e) => e.path)).toEqual(['evil/hello.txt', 'nested/data.json']);
    expect(sanitizeZipDisplayPath('../../etc\\passwd')).toBe('etc/passwd');
  });

  it('blocks extreme compression-ratio ZIP bombs cleanly', () => {
    // 8 MB of zeros compresses to ~8 KB (ratio ~1000:1, over our 100:1 limit)
    const bombPayload = new Uint8Array(8 * 1024 * 1024);
    const bombZip = zipSync({ 'bomb.txt': bombPayload }, { level: 9 });
    expect(bombZip.byteLength).toBeLessThan(30_000);
    expect(() => safeUnzip(bombZip)).toThrow('ZIP_BOMB_DETECTED');
  });
});

describe('Subtitles & text format parsers', () => {
  it('converts SRT to WebVTT and strips HTML/script tags', () => {
    const srt = '1\r\n00:00:01,250 --> 00:00:03,500\r\n<script>alert(1)</script>Hello <b>world</b>!\r\n';
    const vtt = convertSubtitleToVtt(srt);
    expect(vtt).toContain('WEBVTT');
    expect(vtt).toContain('00:00:01.250 --> 00:00:03.500');
    expect(vtt).toContain('alert(1)Hello world!');
    expect(vtt).not.toContain('<script>');
    expect(vtt).not.toContain('<b>');
  });

  it('parses RFC-4180 CSV, pretty-prints JSON, and blocks javascript: links in Markdown', () => {
    const csv = parseCsv('Name,Note\n"Alice","Line 1, ""quoted"""\nBob,OK\n');
    expect(csv.rows).toEqual([
      ['Name', 'Note'],
      ['Alice', 'Line 1, "quoted"'],
      ['Bob', 'OK'],
    ]);

    expect(formatJsonSafe('{"a":1}').valid).toBe(true);
    expect(formatJsonSafe('{bad').valid).toBe(false);

    const md = parseSafeMarkdown('# Title\n\nClick [ok](https://example.com) and [bad](javascript:alert(1)).');
    expect(md[0]).toEqual({ type: 'heading', level: 1, text: 'Title' });
    const para = md[1];
    expect(para?.type).toBe('paragraph');
    if (para?.type === 'paragraph') {
      expect(para.parts.some((p) => p.href === 'https://example.com')).toBe(true);
      expect(para.parts.some((p) => p.href?.startsWith('javascript:'))).toBe(false);
    }
  });
});
