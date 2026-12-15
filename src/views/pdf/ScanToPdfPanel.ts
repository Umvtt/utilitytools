import { getTranslations, type Language } from '../../i18n/translations';
import { createIcon } from '../../ui/icons';
import { validateImageFile } from '../../security/validation';
import { decodeHeicToBitmap } from '../../tools/image-studio/heic';
import {
  defaultQuad,
  warpAndEnhanceScan,
  type QuadCorners,
  type ScanFilterMode,
} from '../../tools/pdf/scanEnhance';
import { imagesToPdf, type PdfPageSizePreset } from '../../tools/pdf/pdfOps';
import { store as imageStore } from '../../state/workspace';

interface ScanPage {
  id: string;
  name: string;
  srcCanvas: HTMLCanvasElement;
  quad: QuadCorners;
  filter: ScanFilterMode;
}

type CornerKey = keyof QuadCorners;

export function mountScanToPdfPanel(
  container: HTMLElement,
  lang: Language,
  onCreatedPdf: (name: string, bytes: Uint8Array) => Promise<void>
): () => void {
  const t = getTranslations(lang);
  container.replaceChildren();

  const pages: ScanPage[] = [];
  let activeIdx = 0;
  let previewMode = false;
  let activeCorner: CornerKey | null = null;
  let pageSize: PdfPageSizePreset = 'a4';

  // Drop / add images bar
  const topRow = document.createElement('div');
  topRow.className = 'redact-toolbar';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
  fileInput.multiple = true;
  fileInput.className = 'sr-only';

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'btn btn--primary btn--sm';
  addBtn.append(createIcon('plus', 14), document.createTextNode(t.scanAddPhotos));
  addBtn.addEventListener('click', () => fileInput.click());

  const importImgBtn = document.createElement('button');
  importImgBtn.type = 'button';
  importImgBtn.className = 'btn btn--ghost btn--sm';
  importImgBtn.textContent = t.pdfUseLoadedImages;
  importImgBtn.classList.toggle('is-hidden', imageStore.getValidFiles().length === 0);

  const pageCountBadge = document.createElement('span');
  pageCountBadge.className = 'mono-badge';
  pageCountBadge.textContent = `0 ${t.pdfPagesWord}`;

  topRow.append(fileInput, addBtn, importImgBtn, pageCountBadge);

  // Filter & page controls
  const controlsRow = document.createElement('div');
  controlsRow.className = 'redact-toolbar is-hidden';

  const pageNav = document.createElement('div');
  pageNav.className = 'btn-group';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn--ghost btn--sm';
  prevBtn.append(createIcon('arrowLeft', 14));
  const pageIdxBadge = document.createElement('span');
  pageIdxBadge.className = 'mono-badge';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn--ghost btn--sm';
  nextBtn.append(createIcon('arrowRight', 14));
  pageNav.append(prevBtn, pageIdxBadge, nextBtn);

  const filterSelect = document.createElement('select');
  filterSelect.className = 'select-input';
  const filters: Array<{ value: ScanFilterMode; label: string }> = [
    { value: 'clean', label: t.scanFilterClean },
    { value: 'bw', label: t.scanFilterBw },
    { value: 'grayscale', label: t.scanFilterGray },
    { value: 'original', label: t.scanFilterOriginal },
  ];
  for (const f of filters) {
    const opt = document.createElement('option');
    opt.value = f.value;
    opt.textContent = f.label;
    filterSelect.appendChild(opt);
  }

  const rotateBtn = document.createElement('button');
  rotateBtn.type = 'button';
  rotateBtn.className = 'btn btn--ghost btn--sm';
  rotateBtn.append(createIcon('rotateRight', 14), document.createTextNode('90°'));

  const previewBtn = document.createElement('button');
  previewBtn.type = 'button';
  previewBtn.className = 'btn btn--ghost btn--sm';
  previewBtn.append(createIcon('eye', 14), document.createTextNode(t.scanPreviewBtn));

  const resetQuadBtn = document.createElement('button');
  resetQuadBtn.type = 'button';
  resetQuadBtn.className = 'btn btn--ghost btn--sm';
  resetQuadBtn.textContent = t.scanResetCorners;

  controlsRow.append(pageNav, filterSelect, rotateBtn, previewBtn, resetQuadBtn);

  // Canvas stage
  const stage = document.createElement('div');
  stage.className = 'canvas-stage is-hidden';
  const canvas = document.createElement('canvas');
  canvas.className = 'interactive-canvas';
  stage.appendChild(canvas);

  const hint = document.createElement('p');
  hint.className = 'field-hint';
  hint.textContent = t.scanHint;

  // Build PDF row
  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';

  const sizeSelect = document.createElement('select');
  sizeSelect.className = 'select-input';
  for (const [val, lbl] of [
    ['a4', 'A4'],
    ['letter', 'Letter'],
    ['fit', t.pdfSizeFit],
  ] as const) {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = lbl;
    sizeSelect.appendChild(o);
  }
  sizeSelect.addEventListener('change', () => {
    pageSize = sizeSelect.value as PdfPageSizePreset;
  });

  const buildBtn = document.createElement('button');
  buildBtn.type = 'button';
  buildBtn.className = 'btn btn--primary';
  buildBtn.disabled = true;
  buildBtn.append(createIcon('scan', 16), document.createTextNode(t.scanBuildPdf));

  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';

  applyRow.append(sizeSelect, buildBtn, statusEl);
  container.append(topRow, controlsRow, stage, hint, applyRow);

  async function loadPhotoFile(file: File): Promise<ScanPage | null> {
    const check = await validateImageFile(file);
    if (!check.ok) return null;
    const bmp =
      check.detectedType === 'image/heic'
        ? await decodeHeicToBitmap(file)
        : await createImageBitmap(file);
    const maxW = 1600;
    const scale = Math.min(1, maxW / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * scale));
    c.height = Math.max(1, Math.round(bmp.height * scale));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return {
      id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: file.name,
      srcCanvas: c,
      quad: defaultQuad(),
      filter: 'clean',
    };
  }

  const redraw = () => {
    pageCountBadge.textContent = `${pages.length} ${t.pdfPagesWord}`;
    const hasPages = pages.length > 0;
    controlsRow.classList.toggle('is-hidden', !hasPages);
    stage.classList.toggle('is-hidden', !hasPages);
    buildBtn.disabled = !hasPages;
    if (!hasPages) return;

    activeIdx = Math.max(0, Math.min(pages.length - 1, activeIdx));
    const page = pages[activeIdx];
    if (!page) return;
    pageIdxBadge.textContent = `${activeIdx + 1} / ${pages.length}`;
    prevBtn.disabled = activeIdx === 0;
    nextBtn.disabled = activeIdx === pages.length - 1;
    filterSelect.value = page.filter;
    previewBtn.classList.toggle('is-active', previewMode);

    if (previewMode) {
      const sctx = page.srcCanvas.getContext('2d')!;
      const srcData = sctx.getImageData(0, 0, page.srcCanvas.width, page.srcCanvas.height);
      const outData = warpAndEnhanceScan(srcData, page.quad, page.filter, 1200);
      canvas.width = outData.width;
      canvas.height = outData.height;
      canvas.getContext('2d')!.putImageData(outData, 0, 0);
      return;
    }

    canvas.width = page.srcCanvas.width;
    canvas.height = page.srcCanvas.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(page.srcCanvas, 0, 0);

    // Draw corner polygon & handles
    const pts = [page.quad.tl, page.quad.tr, page.quad.br, page.quad.bl].map((p) => ({
      x: p.x * canvas.width,
      y: p.y * canvas.height,
    }));

    ctx.save();
    ctx.strokeStyle = '#d9411e';
    ctx.lineWidth = Math.max(2, canvas.width / 350);
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
    ctx.closePath();
    ctx.stroke();

    const r = Math.max(10, canvas.width / 70);
    for (const pt of pts) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d9411e';
      ctx.stroke();
    }
    ctx.restore();
  };

  const addFiles = async (rawFiles: File[]) => {
    statusEl.textContent = t.statusProcessing;
    for (const f of rawFiles) {
      const p = await loadPhotoFile(f);
      if (p) pages.push(p);
    }
    statusEl.textContent = '';
    previewMode = false;
    redraw();
  };

  fileInput.addEventListener('change', () => {
    const list = fileInput.files ? Array.from(fileInput.files) : [];
    fileInput.value = '';
    if (list.length > 0) void addFiles(list);
  });

  importImgBtn.addEventListener('click', () => {
    const files = imageStore.getValidFiles().map((i) => i.file);
    if (files.length > 0) void addFiles(files);
  });

  prevBtn.addEventListener('click', () => {
    activeIdx--;
    previewMode = false;
    redraw();
  });
  nextBtn.addEventListener('click', () => {
    activeIdx++;
    previewMode = false;
    redraw();
  });

  filterSelect.addEventListener('change', () => {
    const cur = pages[activeIdx];
    if (!cur) return;
    cur.filter = filterSelect.value as ScanFilterMode;
    redraw();
  });

  rotateBtn.addEventListener('click', () => {
    const p = pages[activeIdx];
    if (!p) return;
    const rot = document.createElement('canvas');
    rot.width = p.srcCanvas.height;
    rot.height = p.srcCanvas.width;
    const ctx = rot.getContext('2d')!;
    ctx.translate(rot.width / 2, rot.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(p.srcCanvas, -p.srcCanvas.width / 2, -p.srcCanvas.height / 2);
    p.srcCanvas = rot;
    p.quad = defaultQuad();
    redraw();
  });

  previewBtn.addEventListener('click', () => {
    previewMode = !previewMode;
    redraw();
  });

  resetQuadBtn.addEventListener('click', () => {
    const cur = pages[activeIdx];
    if (!cur) return;
    cur.quad = defaultQuad();
    previewMode = false;
    redraw();
  });

  const normPt = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width))),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / Math.max(1, r.height))),
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    const cur = pages[activeIdx];
    if (previewMode || !cur) return;
    const pt = normPt(e);
    const quad = cur.quad;
    let bestKey: CornerKey | null = null;
    let bestDist = 0.08;
    for (const key of ['tl', 'tr', 'br', 'bl'] as CornerKey[]) {
      const d = Math.hypot(pt.x - quad[key].x, pt.y - quad[key].y);
      if (d < bestDist) {
        bestDist = d;
        bestKey = key;
      }
    }
    if (bestKey) {
      activeCorner = bestKey;
      canvas.setPointerCapture(e.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const cur = pages[activeIdx];
    if (!activeCorner || !cur) return;
    cur.quad[activeCorner] = normPt(e);
    redraw();
  });

  canvas.addEventListener('pointerup', () => {
    activeCorner = null;
  });

  buildBtn.addEventListener('click', async () => {
    if (pages.length === 0) return;
    buildBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const renderedImages: Array<{
        bytes: Uint8Array;
        mime: 'image/jpeg';
        width: number;
        height: number;
      }> = [];

      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        if (!p) continue;
        statusEl.textContent = `${t.statusProcessing} (${i + 1}/${pages.length})`;
        const srcData = p.srcCanvas
          .getContext('2d')!
          .getImageData(0, 0, p.srcCanvas.width, p.srcCanvas.height);
        const outData = warpAndEnhanceScan(srcData, p.quad, p.filter, 1800);
        const c = document.createElement('canvas');
        c.width = outData.width;
        c.height = outData.height;
        c.getContext('2d')!.putImageData(outData, 0, 0);
        const blob = await new Promise<Blob>((resolve, reject) =>
          c.toBlob((b) => (b ? resolve(b) : reject(new Error('Encode failed'))), 'image/jpeg', 0.88)
        );
        renderedImages.push({
          bytes: new Uint8Array(await blob.arrayBuffer()),
          mime: 'image/jpeg',
          width: c.width,
          height: c.height,
        });
      }

      const pdfBytes = await imagesToPdf(renderedImages, { pageSize, marginPt: 18 });
      await onCreatedPdf('scanned_document.pdf', pdfBytes);
      statusEl.textContent = t.statusDone;
    } catch {
      statusEl.textContent = t.statusError;
    } finally {
      buildBtn.disabled = false;
    }
  });

  return () => {
    // nothing to destroy
  };
}
