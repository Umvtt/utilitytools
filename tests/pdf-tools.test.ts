import { describe, it, expect } from 'vitest';
import { PDFDocument, PDFHexString, PDFName, PDFNumber, StandardFonts } from 'pdf-lib';
import { hasPdfMagicBytes, parsePageRanges } from '../src/tools/pdf/pdfValidation';
import {
  getPdfPageCount,
  mergePdfs,
  splitPdfExtract,
  splitPdfIntoChunks,
  organizePdfPages,
  imagesToPdf,
  signPdf,
  stripPdfMetadata,
} from '../src/tools/pdf/pdfOps';
import {
  defaultQuad,
  solveHomography,
  estimateRectifiedSize,
  applyScanFilterInPlace,
} from '../src/tools/pdf/scanEnhance';

async function makeSamplePdf(pageTexts: string[], meta?: { title?: string; author?: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  if (meta?.title) doc.setTitle(meta.title);
  if (meta?.author) doc.setAuthor(meta.author);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of pageTexts) {
    const page = doc.addPage([400, 600]);
    page.drawText(text, { x: 40, y: 500, size: 18, font });
  }
  return doc.save();
}

// 1x1 red PNG
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

describe('PDF validation & page range parsing', () => {
  it('detects valid %PDF- magic bytes and rejects fake files', () => {
    const valid = new TextEncoder().encode('%PDF-1.7\n...');
    const fakeSvg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const fakeExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03]);
    expect(hasPdfMagicBytes(valid)).toBe(true);
    expect(hasPdfMagicBytes(fakeSvg)).toBe(false);
    expect(hasPdfMagicBytes(fakeExe)).toBe(false);
  });

  it('rejects password-protected PDFs with PDF_ENCRYPTED', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([400, 600]);
    const enc = doc.context.obj({
      Filter: PDFName.of('Standard'),
      V: PDFNumber.of(2),
      R: PDFNumber.of(3),
      Length: PDFNumber.of(128),
      P: PDFNumber.of(-3904),
      O: PDFHexString.of('00'.repeat(32)),
      U: PDFHexString.of('11'.repeat(32)),
    });
    doc.context.trailerInfo.Encrypt = doc.context.register(enc);
    const bytes = await doc.save({ useObjectStreams: false });
    await expect(getPdfPageCount(bytes)).rejects.toThrow('PDF_ENCRYPTED');
  });

  it('parses valid page ranges and rejects out-of-bounds or malformed input', () => {
    expect(parsePageRanges('1-3, 5', 6)).toEqual([0, 1, 2, 4]);
    expect(parsePageRanges('2, 2, 1-2', 5)).toEqual([1, 0]);
    expect(parsePageRanges('0-2', 5)).toBeNull();
    expect(parsePageRanges('4-2', 5)).toBeNull();
    expect(parsePageRanges('1-9', 5)).toBeNull();
    expect(parsePageRanges('abc', 5)).toBeNull();
    expect(parsePageRanges('', 5)).toBeNull();
  });
});

describe('PDF core operations (merge, split, organize, images-to-pdf, sign, metadata)', () => {
  it('merges PDFs in order and strips identifying metadata', async () => {
    const a = await makeSamplePdf(['Page A1', 'Page A2'], {
      title: 'SecretTitle',
      author: 'SecretAuthor',
    });
    const b = await makeSamplePdf(['Page B1']);
    const merged = await mergePdfs([a, b]);
    expect(await getPdfPageCount(merged)).toBe(3);

    const loaded = await PDFDocument.load(merged, { updateMetadata: false });
    expect(loaded.getTitle() ?? '').toBe('');
    expect(loaded.getAuthor() ?? '').toBe('');
    expect(loaded.getProducer() ?? '').toBe('');
    expect(loaded.getCreator() ?? '').toBe('');
    const rawStr = new TextDecoder('latin1').decode(merged);
    expect(rawStr).not.toContain('SecretTitle');
    expect(rawStr).not.toContain('SecretAuthor');
  });

  it('splits PDFs by range and into chunks', async () => {
    const src = await makeSamplePdf(['P1', 'P2', 'P3', 'P4', 'P5']);
    const extracted = await splitPdfExtract(src, [1, 3, 4]);
    expect(await getPdfPageCount(extracted)).toBe(3);

    const chunks = await splitPdfIntoChunks(src, 2, 'report');
    expect(chunks.map((c) => c.name)).toEqual([
      'report_p1-2.pdf',
      'report_p3-4.pdf',
      'report_p5.pdf',
    ]);
    expect(await getPdfPageCount(chunks[0]!.bytes)).toBe(2);
    expect(await getPdfPageCount(chunks[2]!.bytes)).toBe(1);
  });

  it('reorders, rotates, and deletes pages cleanly', async () => {
    const src = await makeSamplePdf(['P1', 'P2', 'P3']);
    const out = await organizePdfPages(src, [
      { pageIndex: 2, rotateDelta: 90 },
      { pageIndex: 0, rotateDelta: 180 },
    ]);
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getRotation().angle).toBe(90);
    expect(doc.getPage(1).getRotation().angle).toBe(180);
  });

  it('builds a PDF from PNG images and embeds a signature cleanly', async () => {
    const pdf = await imagesToPdf(
      [
        { bytes: TINY_PNG, mime: 'image/png', width: 100, height: 100 },
        { bytes: TINY_PNG, mime: 'image/png', width: 200, height: 100 },
      ],
      { pageSize: 'a4', marginPt: 24 }
    );
    expect(await getPdfPageCount(pdf)).toBe(2);

    const signed = await signPdf(pdf, [
      { pageIndex: 0, x: 0.5, y: 0.7, w: 0.25, h: 0.1, pngBytes: TINY_PNG },
    ]);
    expect(await getPdfPageCount(signed)).toBe(2);
    const loaded = await PDFDocument.load(signed);
    stripPdfMetadata(loaded);
    expect(loaded.getAuthor() ?? '').toBe('');
  });
});

describe('Scan-to-PDF homography & cleanup filters', () => {
  it('computes identity homography for matching rectangles', () => {
    const pts: [number, number][] = [
      [0, 0],
      [100, 0],
      [100, 200],
      [0, 200],
    ];
    const H = solveHomography(pts, pts);
    expect(H[0]).toBeCloseTo(1, 5);
    expect(H[4]).toBeCloseTo(1, 5);
    expect(H[8]).toBeCloseTo(1, 5);
    expect(H[2]).toBeCloseTo(0, 5);
    expect(H[5]).toBeCloseTo(0, 5);
  });

  it('estimates rectified size and applies B&W filter cleanly', () => {
    const size = estimateRectifiedSize(defaultQuad(), 1000, 1400, 1800);
    expect(size.width).toBe(900);
    expect(size.height).toBe(1260);

    // 4 pixels: dark ink, dark ink, light paper, light paper
    const px = new Uint8ClampedArray([
      20, 20, 20, 255,
      30, 30, 30, 255,
      215, 215, 215, 255,
      235, 235, 235, 255,
    ]);
    applyScanFilterInPlace(px, 'bw');
    expect(px[0]).toBe(0);
    expect(px[8]).toBe(255);
  });
});
