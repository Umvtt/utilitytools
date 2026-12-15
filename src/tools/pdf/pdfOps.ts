/**
 * Core PDF editing, conversion, compression, signing, and true redaction operations.
 * Uses pdf-lib for PDF structure assembly and pdfjs-dist (lazy) for rendering.
 */

import { PDFDocument, PDFName, degrees } from 'pdf-lib';
import { layoutRedactLabel } from '../image-studio/transforms';
import { destroyPdfDocument, openPdfDocument, renderPdfPageToCanvas } from './pdfRender';

export interface PdfRedactBox {
  id: string;
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
  labelText?: boolean;
}

export interface PdfSignaturePlacement {
  pageIndex: number; // 0-based
  x: number; // normalized 0..1 from left
  y: number; // normalized 0..1 from top
  w: number; // normalized width
  h: number; // normalized height
  pngBytes: Uint8Array;
}

export interface PdfPageOp {
  pageIndex: number; // 0-based index in source PDF
  rotateDelta: number; // 0, 90, 180, 270
}

export type PdfPageSizePreset = 'fit' | 'a4' | 'letter';

const PAGE_DIMS_PT: Record<Exclude<PdfPageSizePreset, 'fit'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

/**
 * Clears identifying PDF metadata fields and removes document-level JavaScript
 * or OpenAction hooks from the catalog.
 */
export function stripPdfMetadata(doc: PDFDocument): void {
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setProducer('');
  doc.setCreator('');
  try {
    doc.setCreationDate(new Date(0));
    doc.setModificationDate(new Date(0));
  } catch {
    // ignore if unsupported
  }
  try {
    const catalog = doc.catalog;
    catalog.delete(PDFName.of('OpenAction'));
    catalog.delete(PDFName.of('AA'));
    const names = catalog.lookup(PDFName.of('Names')) as unknown as {
      delete?: (k: PDFName) => void;
    } | null;
    if (names && typeof names.delete === 'function') {
      names.delete(PDFName.of('JavaScript'));
    }
  } catch {
    // catalog may not contain those keys
  }
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    if (doc.isEncrypted) {
      throw new Error('PDF_ENCRYPTED');
    }
    return doc.getPageCount();
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'PDF_ENCRYPTED' || /encrypt/i.test(msg)) {
      throw new Error('PDF_ENCRYPTED');
    }
    throw err;
  }
}

export async function mergePdfs(pdfList: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create({ updateMetadata: false });
  for (const bytes of pdfList) {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const indices = src.getPageIndices();
    const copied = await out.copyPages(src, indices);
    for (const page of copied) {
      out.addPage(page);
    }
  }
  stripPdfMetadata(out);
  return out.save({ useObjectStreams: true });
}

export async function splitPdfExtract(
  pdfBytes: Uint8Array,
  pageIndices0Based: number[]
): Promise<Uint8Array> {
  const src = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const out = await PDFDocument.create({ updateMetadata: false });
  const copied = await out.copyPages(src, pageIndices0Based);
  for (const page of copied) {
    out.addPage(page);
  }
  stripPdfMetadata(out);
  return out.save({ useObjectStreams: true });
}

export async function splitPdfIntoChunks(
  pdfBytes: Uint8Array,
  pagesPerChunk: number,
  baseName: string
): Promise<Array<{ name: string; bytes: Uint8Array }>> {
  const src = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const step = Math.max(1, Math.floor(pagesPerChunk));
  const results: Array<{ name: string; bytes: Uint8Array }> = [];

  for (let start = 0; start < total; start += step) {
    const end = Math.min(total, start + step);
    const indices: number[] = [];
    for (let i = start; i < end; i++) indices.push(i);
    const out = await PDFDocument.create({ updateMetadata: false });
    const copied = await out.copyPages(src, indices);
    for (const page of copied) out.addPage(page);
    stripPdfMetadata(out);
    const bytes = await out.save({ useObjectStreams: true });
    const suffix = start + 1 === end ? `p${start + 1}` : `p${start + 1}-${end}`;
    results.push({ name: `${baseName}_${suffix}.pdf`, bytes });
  }
  return results;
}

export async function organizePdfPages(
  pdfBytes: Uint8Array,
  ops: PdfPageOp[]
): Promise<Uint8Array> {
  const src = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const out = await PDFDocument.create({ updateMetadata: false });
  const indices = ops.map((o) => o.pageIndex);
  const copied = await out.copyPages(src, indices);
  for (let i = 0; i < copied.length; i++) {
    const page = copied[i];
    const op = ops[i];
    if (!page || !op) continue;
    const delta = ((op.rotateDelta % 360) + 360) % 360;
    if (delta !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + delta) % 360));
    }
    out.addPage(page);
  }
  stripPdfMetadata(out);
  return out.save({ useObjectStreams: true });
}

export async function imagesToPdf(
  images: Array<{
    bytes: Uint8Array;
    mime: 'image/jpeg' | 'image/png';
    width: number;
    height: number;
  }>,
  opts: { pageSize: PdfPageSizePreset; marginPt: number }
): Promise<Uint8Array> {
  const out = await PDFDocument.create({ updateMetadata: false });

  for (const img of images) {
    const embedded =
      img.mime === 'image/png' ? await out.embedPng(img.bytes) : await out.embedJpg(img.bytes);

    let pageW: number;
    let pageH: number;
    if (opts.pageSize === 'fit') {
      // Treat pixels as 72pt/inch (capped reasonably) + margin
      pageW = embedded.width + opts.marginPt * 2;
      pageH = embedded.height + opts.marginPt * 2;
    } else {
      const [bw, bh] = PAGE_DIMS_PT[opts.pageSize];
      // Auto-orient landscape images onto landscape page
      if (embedded.width > embedded.height) {
        pageW = bh;
        pageH = bw;
      } else {
        pageW = bw;
        pageH = bh;
      }
    }

    const page = out.addPage([pageW, pageH]);
    const availW = Math.max(10, pageW - opts.marginPt * 2);
    const availH = Math.max(10, pageH - opts.marginPt * 2);
    const scale = Math.min(availW / embedded.width, availH / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  stripPdfMetadata(out);
  return out.save({ useObjectStreams: true });
}

async function canvasToBytes(
  canvas: HTMLCanvasElement,
  mime: 'image/jpeg' | 'image/png' | 'image/webp',
  quality: number
): Promise<{ blob: Blob; bytes: Uint8Array }> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas encoding failed'))),
      mime,
      mime === 'image/png' ? undefined : quality
    );
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { blob, bytes };
}

export async function pdfToImages(
  pdfBytes: Uint8Array,
  opts: {
    format: 'image/jpeg' | 'image/png' | 'image/webp';
    quality: number;
    dpi: number;
    pageIndices?: number[];
  },
  onProgress?: (done: number, total: number) => void
): Promise<Array<{ pageNumber: number; blob: Blob; width: number; height: number }>> {
  const doc = await openPdfDocument(pdfBytes);
  try {
    const indices =
      opts.pageIndices && opts.pageIndices.length > 0
        ? opts.pageIndices
        : Array.from({ length: doc.numPages }, (_, i) => i);

    const scale = opts.dpi / 72;
    const results: Array<{ pageNumber: number; blob: Blob; width: number; height: number }> = [];

    for (let i = 0; i < indices.length; i++) {
      const pageIdx = indices[i];
      if (pageIdx === undefined) continue;
      const pageNum = pageIdx + 1;
      const canvas = await renderPdfPageToCanvas(doc, pageNum, scale);
      const { blob } = await canvasToBytes(canvas, opts.format, opts.quality);
      results.push({
        pageNumber: pageNum,
        blob,
        width: canvas.width,
        height: canvas.height,
      });
      onProgress?.(i + 1, indices.length);
    }
    return results;
  } finally {
    await destroyPdfDocument(doc);
  }
}

export async function compressPdf(
  pdfBytes: Uint8Array,
  opts: { dpi: number; jpegQuality: number },
  onProgress?: (done: number, total: number) => void
): Promise<Uint8Array> {
  const pdfJsDoc = await openPdfDocument(pdfBytes);
  try {
    const out = await PDFDocument.create({ updateMetadata: false });
    const scale = opts.dpi / 72;

    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const jsPage = await pdfJsDoc.getPage(p);
      const vp72 = jsPage.getViewport({ scale: 1 });
      const canvas = await renderPdfPageToCanvas(pdfJsDoc, p, scale);
      const { bytes } = await canvasToBytes(canvas, 'image/jpeg', opts.jpegQuality);
      const jpg = await out.embedJpg(bytes);
      const page = out.addPage([vp72.width, vp72.height]);
      page.drawImage(jpg, { x: 0, y: 0, width: vp72.width, height: vp72.height });
      onProgress?.(p, pdfJsDoc.numPages);
    }

    stripPdfMetadata(out);
    return out.save({ useObjectStreams: true });
  } finally {
    await destroyPdfDocument(pdfJsDoc);
  }
}

/**
 * Paints solid #000000 redaction boxes (with optional centered white
 * "REDACTED FOR PRIVACY" text) directly onto a rendered page canvas.
 */
export function paintPdfRedactionsOnCanvas(
  canvas: HTMLCanvasElement,
  boxes: PdfRedactBox[]
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  for (const box of boxes) {
    const rx = Math.max(0, Math.floor(box.x * w));
    const ry = Math.max(0, Math.floor(box.y * h));
    const rw = Math.min(w - rx, Math.ceil(box.w * w));
    const rh = Math.min(h - ry, Math.ceil(box.h * h));
    if (rw <= 0 || rh <= 0) continue;

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000000';
    ctx.fillRect(rx, ry, rw, rh);

    if (box.labelText) {
      const layout = layoutRedactLabel(rw, rh);
      if (layout) {
        ctx.imageSmoothingEnabled = true;
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${layout.fontSize}px "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lineHeight = layout.fontSize * 1.25;
        const totalH = lineHeight * layout.lines.length;
        const startY = ry + rh / 2 - totalH / 2 + lineHeight / 2;
        for (let i = 0; i < layout.lines.length; i++) {
          const line = layout.lines[i] ?? '';
          ctx.fillText(line, rx + rw / 2, startY + i * lineHeight, rw - 10);
        }
      }
    }
    ctx.restore();
  }
}

/**
 * True PDF Redaction:
 * For every page that has redaction boxes (or all pages if `flattenAllPages` is true),
 * renders the page to pixels at `dpi` (default 220), permanently replaces the redacted
 * pixels with solid #000000 (and optional label), and writes a clean image-only page
 * into a fresh PDFDocument. Zero text streams, links, annotations, or hidden layers
 * remain on redacted pages. All PDF metadata is stripped.
 */
export async function redactPdf(
  pdfBytes: Uint8Array,
  regionsByPage: Record<number, PdfRedactBox[]>,
  opts: { flattenAllPages?: boolean; dpi?: number } = {},
  onProgress?: (done: number, total: number) => void
): Promise<Uint8Array> {
  const dpi = opts.dpi ?? 220;
  const flattenAll = Boolean(opts.flattenAllPages);

  const srcLibDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pdfJsDoc = await openPdfDocument(pdfBytes);

  try {
    const out = await PDFDocument.create({ updateMetadata: false });
    const total = pdfJsDoc.numPages;
    const scale = dpi / 72;

    for (let pageIdx = 0; pageIdx < total; pageIdx++) {
      const boxes = regionsByPage[pageIdx] ?? [];
      if (boxes.length > 0 || flattenAll) {
        const jsPage = await pdfJsDoc.getPage(pageIdx + 1);
        const vp72 = jsPage.getViewport({ scale: 1 });
        const canvas = await renderPdfPageToCanvas(pdfJsDoc, pageIdx + 1, scale);
        if (boxes.length > 0) {
          paintPdfRedactionsOnCanvas(canvas, boxes);
        }
        // Use lossless PNG so solid #000000 boxes have zero JPEG ringing/bleed
        const { bytes: pngBytes } = await canvasToBytes(canvas, 'image/png', 1);
        const embedded = await out.embedPng(pngBytes);
        const page = out.addPage([vp72.width, vp72.height]);
        page.drawImage(embedded, { x: 0, y: 0, width: vp72.width, height: vp72.height });
      } else {
        const [copied] = await out.copyPages(srcLibDoc, [pageIdx]);
        if (copied) out.addPage(copied);
      }
      onProgress?.(pageIdx + 1, total);
    }

    stripPdfMetadata(out);
    return out.save({ useObjectStreams: true });
  } finally {
    await destroyPdfDocument(pdfJsDoc);
  }
}

export async function signPdf(
  pdfBytes: Uint8Array,
  placements: PdfSignaturePlacement[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const pages = doc.getPages();

  for (const pl of placements) {
    const page = pages[pl.pageIndex];
    if (!page) continue;
    const { width, height } = page.getSize();
    const embedded = await doc.embedPng(pl.pngBytes);

    const drawW = pl.w * width;
    const drawH = pl.h * height;
    const x = pl.x * width;
    // PDF coordinates originate at bottom-left, UI coordinates at top-left
    const y = height - pl.y * height - drawH;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  stripPdfMetadata(doc);
  return doc.save({ useObjectStreams: true });
}
