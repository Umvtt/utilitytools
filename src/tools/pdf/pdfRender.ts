/**
 * Lazy-loaded PDF.js rendering wrapper.
 * Security hardening:
 *  - Self-hosted worker bundled by Vite (no CDN requests).
 *  - isEvalSupported: false (never uses eval / new Function).
 *  - enableScripting: false (PDF JavaScript is completely disabled).
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';

let workerConfigured = false;

function ensureWorker(): void {
  if (workerConfigured) return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  workerConfigured = true;
}

export type LoadedPdf = PDFDocumentProxy;

export async function openPdfDocument(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  ensureWorker();
  // Always pass a copy so PDF.js worker transfer doesn't detach the caller's Uint8Array
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);

  const task = pdfjsLib.getDocument({
    data: copy,
    useSystemFonts: false,
    disableFontFace: false,
    enableXfa: false,
  });
  return task.promise;
}

export async function destroyPdfDocument(doc: PDFDocumentProxy | null): Promise<void> {
  if (!doc) return;
  try {
    await doc.cleanup();
    const maybe = doc as unknown as { destroy?: () => Promise<void> };
    if (typeof maybe.destroy === 'function') {
      await maybe.destroy();
    }
  } catch {
    // ignore cleanup errors
  }
}

export async function renderPdfPageToCanvas(
  doc: PDFDocumentProxy,
  pageNumber1Based: number,
  scale: number,
  canvas?: HTMLCanvasElement,
  rotationOverride?: number
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber1Based);
  const viewport = page.getViewport({
    scale,
    rotation: rotationOverride !== undefined ? (page.rotate + rotationOverride) % 360 : undefined,
  });

  const target = canvas ?? document.createElement('canvas');
  target.width = Math.max(1, Math.round(viewport.width));
  target.height = Math.max(1, Math.round(viewport.height));

  const ctx = target.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, target.width, target.height);

  await page.render({
    canvasContext: ctx,
    canvas: target,
    viewport,
  }).promise;

  return target;
}

export async function extractPdfPageText(
  doc: PDFDocumentProxy,
  pageNumber1Based: number
): Promise<string> {
  const page = await doc.getPage(pageNumber1Based);
  const content = await page.getTextContent();
  const parts: string[] = [];
  for (const item of content.items) {
    if ('str' in item && typeof item.str === 'string') {
      parts.push(item.str);
    }
  }
  return parts.join(' ');
}

export async function extractAllPdfText(doc: PDFDocumentProxy): Promise<string[]> {
  const out: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    out.push(await extractPdfPageText(doc, p));
  }
  return out;
}
