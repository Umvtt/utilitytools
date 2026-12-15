import { getTranslations, type Language } from '../../i18n/translations';
import { createIcon } from '../../ui/icons';
import {
  destroyPdfDocument,
  openPdfDocument,
  renderPdfPageToCanvas,
  type LoadedPdf,
} from '../../tools/pdf/pdfRender';
import { signPdf, type PdfSignaturePlacement } from '../../tools/pdf/pdfOps';
import { validateImageFile } from '../../security/validation';
import type { PdfWorkspaceFile } from '../../state/pdfWorkspace';

interface PlacedSig {
  id: string;
  pageIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
  img: HTMLImageElement;
  pngBytes: Uint8Array;
}

export function mountPdfSignPanel(
  container: HTMLElement,
  file: PdfWorkspaceFile,
  lang: Language,
  onCommit: (newBytes: Uint8Array, stepLabel: string) => Promise<void>
): () => void {
  const t = getTranslations(lang);
  container.replaceChildren();

  let pdfDoc: LoadedPdf | null = null;
  let currentPage = 1;
  let destroyed = false;
  let baseCanvas: HTMLCanvasElement | null = null;
  let inkColor = '#141413';
  let activeSig: { img: HTMLImageElement; pngBytes: Uint8Array; aspect: number } | null = null;
  let placements: PlacedSig[] = [];
  let selectedId: string | null = null;
  let dragging = false;
  let dragOffset = { x: 0, y: 0 };

  // Signature creator panel
  const creator = document.createElement('div');
  creator.className = 'sign-creator';

  const modeTabs = document.createElement('div');
  modeTabs.className = 'segmented';
  const drawTab = document.createElement('button');
  drawTab.type = 'button';
  drawTab.className = 'segmented__btn is-active';
  drawTab.textContent = t.pdfSignDraw;
  const typeTab = document.createElement('button');
  typeTab.type = 'button';
  typeTab.className = 'segmented__btn';
  typeTab.textContent = t.pdfSignType;
  const uploadTab = document.createElement('button');
  uploadTab.type = 'button';
  uploadTab.className = 'segmented__btn';
  uploadTab.textContent = t.pdfSignUpload;
  modeTabs.append(drawTab, typeTab, uploadTab);

  // Ink selector
  const inkRow = document.createElement('div');
  inkRow.className = 'btn-group';
  const inks: Array<{ label: string; color: string }> = [
    { label: t.pdfSignInkBlack, color: '#141413' },
    { label: t.pdfSignInkBlue, color: '#153b8a' },
    { label: t.pdfSignInkRed, color: '#b42318' },
  ];
  const inkBtns: HTMLButtonElement[] = [];
  for (const ink of inks) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn btn--ghost btn--sm${ink.color === inkColor ? ' is-active' : ''}`;
    b.textContent = ink.label;
    b.addEventListener('click', () => {
      inkColor = ink.color;
      for (const other of inkBtns) other.classList.remove('is-active');
      b.classList.add('is-active');
      if (typeInput.value.trim()) renderTypedSignature();
    });
    inkBtns.push(b);
    inkRow.appendChild(b);
  }

  const creatorTop = document.createElement('div');
  creatorTop.className = 'redact-toolbar';
  creatorTop.append(modeTabs, inkRow);

  // Draw pad
  const drawPane = document.createElement('div');
  drawPane.className = 'sign-pane';
  const pad = document.createElement('canvas');
  pad.width = 520;
  pad.height = 160;
  pad.className = 'sign-pad';
  const padCtx = pad.getContext('2d')!;
  padCtx.lineCap = 'round';
  padCtx.lineJoin = 'round';
  padCtx.lineWidth = 3;

  let drawing = false;
  let padHasInk = false;
  const padPt = (e: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * pad.width,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * pad.height,
    };
  };
  pad.addEventListener('pointerdown', (e) => {
    pad.setPointerCapture(e.pointerId);
    drawing = true;
    padHasInk = true;
    const pt = padPt(e);
    padCtx.strokeStyle = inkColor;
    padCtx.beginPath();
    padCtx.moveTo(pt.x, pt.y);
  });
  pad.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const pt = padPt(e);
    padCtx.lineTo(pt.x, pt.y);
    padCtx.stroke();
  });
  const endDraw = () => {
    if (!drawing) return;
    drawing = false;
    if (padHasInk) void captureCanvasAsSig(pad);
  };
  pad.addEventListener('pointerup', endDraw);
  pad.addEventListener('pointercancel', endDraw);

  const clearPadBtn = document.createElement('button');
  clearPadBtn.type = 'button';
  clearPadBtn.className = 'btn btn--ghost btn--sm';
  clearPadBtn.textContent = t.pdfSignClearPad;
  clearPadBtn.addEventListener('click', () => {
    padCtx.clearRect(0, 0, pad.width, pad.height);
    padHasInk = false;
    activeSig = null;
    syncControls();
  });
  drawPane.append(pad, clearPadBtn);

  // Type pane
  const typePane = document.createElement('div');
  typePane.className = 'sign-pane is-hidden';
  const typeInput = document.createElement('input');
  typeInput.type = 'text';
  typeInput.className = 'text-input';
  typeInput.placeholder = t.pdfSignTypePlaceholder;
  const typePreview = document.createElement('canvas');
  typePreview.width = 520;
  typePreview.height = 120;
  typePreview.className = 'sign-pad';
  const renderTypedSignature = () => {
    const text = typeInput.value.trim();
    const ctx = typePreview.getContext('2d')!;
    ctx.clearRect(0, 0, typePreview.width, typePreview.height);
    if (!text) {
      activeSig = null;
      syncControls();
      return;
    }
    ctx.fillStyle = inkColor;
    ctx.font = 'italic 48px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, typePreview.width / 2, typePreview.height / 2, typePreview.width - 32);
    void captureCanvasAsSig(typePreview);
  };
  typeInput.addEventListener('input', renderTypedSignature);
  typePane.append(typeInput, typePreview);

  // Upload pane
  const uploadPane = document.createElement('div');
  uploadPane.className = 'sign-pane is-hidden';
  const uploadInput = document.createElement('input');
  uploadInput.type = 'file';
  uploadInput.accept = 'image/png,image/jpeg,image/webp';
  uploadInput.className = 'text-input';
  uploadInput.addEventListener('change', async () => {
    const f = uploadInput.files?.[0];
    if (!f) return;
    const valid = await validateImageFile(f);
    if (!valid.ok) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.min(600, img.naturalWidth);
      c.height = Math.round((c.width / img.naturalWidth) * img.naturalHeight);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      void captureCanvasAsSig(c);
    };
    img.src = url;
  });
  uploadPane.appendChild(uploadInput);

  const setTab = (tab: 'draw' | 'type' | 'upload') => {
    drawTab.classList.toggle('is-active', tab === 'draw');
    typeTab.classList.toggle('is-active', tab === 'type');
    uploadTab.classList.toggle('is-active', tab === 'upload');
    drawPane.classList.toggle('is-hidden', tab !== 'draw');
    typePane.classList.toggle('is-hidden', tab !== 'type');
    uploadPane.classList.toggle('is-hidden', tab !== 'upload');
  };
  drawTab.addEventListener('click', () => setTab('draw'));
  typeTab.addEventListener('click', () => setTab('type'));
  uploadTab.addEventListener('click', () => setTab('upload'));

  creator.append(creatorTop, drawPane, typePane, uploadPane);

  // Page placement controls
  const pageBar = document.createElement('div');
  pageBar.className = 'redact-toolbar';

  const pageNav = document.createElement('div');
  pageNav.className = 'btn-group';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn--ghost btn--sm';
  prevBtn.append(createIcon('arrowLeft', 14));
  const pageLabel = document.createElement('span');
  pageLabel.className = 'mono-badge';
  pageLabel.textContent = `1 / ${file.pageCount}`;
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn--ghost btn--sm';
  nextBtn.append(createIcon('arrowRight', 14));
  pageNav.append(prevBtn, pageLabel, nextBtn);

  const placeActions = document.createElement('div');
  placeActions.className = 'redact-toolbar__actions';

  const placeBtn = document.createElement('button');
  placeBtn.type = 'button';
  placeBtn.className = 'btn btn--ghost btn--sm';
  placeBtn.append(createIcon('plus', 14), document.createTextNode(t.pdfSignPlaceBtn));

  const sizeSlider = document.createElement('input');
  sizeSlider.type = 'range';
  sizeSlider.min = '10';
  sizeSlider.max = '60';
  sizeSlider.value = '26';
  sizeSlider.className = 'compact-range';
  sizeSlider.setAttribute('aria-label', t.pdfSignSize);

  const removeSelBtn = document.createElement('button');
  removeSelBtn.type = 'button';
  removeSelBtn.className = 'btn btn--ghost btn--sm';
  removeSelBtn.append(createIcon('trash', 14), document.createTextNode(t.redactDeleteArea));

  placeActions.append(placeBtn, sizeSlider, removeSelBtn);
  pageBar.append(pageNav, placeActions);

  // Stage canvas
  const stage = document.createElement('div');
  stage.className = 'canvas-stage';
  const canvas = document.createElement('canvas');
  canvas.className = 'interactive-canvas';
  stage.appendChild(canvas);

  const hint = document.createElement('p');
  hint.className = 'field-hint';
  hint.textContent = t.pdfSignHint;

  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';
  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'btn btn--primary';
  applyBtn.append(createIcon('pen', 16), document.createTextNode(t.pdfSignApply));
  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';
  applyRow.append(applyBtn, statusEl);

  container.append(creator, pageBar, stage, hint, applyRow);

  async function captureCanvasAsSig(srcCanvas: HTMLCanvasElement): Promise<void> {
    const blob = await new Promise<Blob | null>((r) => srcCanvas.toBlob(r, 'image/png'));
    if (!blob) return;
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      activeSig = {
        img,
        pngBytes,
        aspect: srcCanvas.width / Math.max(1, srcCanvas.height),
      };
      syncControls();
    };
    img.src = url;
  }

  const syncControls = () => {
    pageLabel.textContent = `${currentPage} / ${file.pageCount}`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= file.pageCount;
    placeBtn.disabled = !activeSig;
    removeSelBtn.disabled = !selectedId;
    applyBtn.disabled = placements.length === 0;
  };

  const redraw = () => {
    if (!baseCanvas) return;
    canvas.width = baseCanvas.width;
    canvas.height = baseCanvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(baseCanvas, 0, 0);
    const pageSigs = placements.filter((p) => p.pageIndex === currentPage - 1);
    for (const s of pageSigs) {
      const rx = s.x * canvas.width;
      const ry = s.y * canvas.height;
      const rw = s.w * canvas.width;
      const rh = s.h * canvas.height;
      ctx.drawImage(s.img, rx, ry, rw, rh);
      if (s.id === selectedId) {
        ctx.save();
        ctx.strokeStyle = '#d9411e';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.restore();
      }
    }
    syncControls();
  };

  const renderPage = async (pageNum: number) => {
    if (!pdfDoc || destroyed) return;
    currentPage = Math.max(1, Math.min(pdfDoc.numPages, pageNum));
    selectedId = null;
    baseCanvas = await renderPdfPageToCanvas(pdfDoc, currentPage, 1.35);
    if (destroyed) return;
    redraw();
  };

  placeBtn.addEventListener('click', () => {
    if (!activeSig || !baseCanvas) return;
    const w = Number(sizeSlider.value) / 100;
    const pageAspect = baseCanvas.width / Math.max(1, baseCanvas.height);
    const h = (w * pageAspect) / activeSig.aspect;
    const placed: PlacedSig = {
      id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      pageIndex: currentPage - 1,
      x: Math.max(0.05, 0.5 - w / 2),
      y: Math.max(0.05, 0.72 - h / 2),
      w,
      h: Math.min(0.4, h),
      img: activeSig.img,
      pngBytes: activeSig.pngBytes,
    };
    placements.push(placed);
    selectedId = placed.id;
    redraw();
  });

  sizeSlider.addEventListener('input', () => {
    const sel = placements.find((p) => p.id === selectedId);
    if (!sel || !baseCanvas) return;
    const aspect = (sel.w * baseCanvas.width) / Math.max(1, sel.h * baseCanvas.height);
    const w = Number(sizeSlider.value) / 100;
    const pageAspect = baseCanvas.width / Math.max(1, baseCanvas.height);
    sel.w = w;
    sel.h = Math.min(0.5, (w * pageAspect) / Math.max(0.2, aspect));
    sel.x = Math.min(1 - sel.w, sel.x);
    sel.y = Math.min(1 - sel.h, sel.y);
    redraw();
  });

  removeSelBtn.addEventListener('click', () => {
    if (!selectedId) return;
    placements = placements.filter((p) => p.id !== selectedId);
    selectedId = null;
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
    const pt = normPt(e);
    const pageSigs = placements.filter((p) => p.pageIndex === currentPage - 1);
    for (let i = pageSigs.length - 1; i >= 0; i--) {
      const s = pageSigs[i];
      if (!s) continue;
      if (pt.x >= s.x && pt.x <= s.x + s.w && pt.y >= s.y && pt.y <= s.y + s.h) {
        selectedId = s.id;
        dragging = true;
        dragOffset = { x: pt.x - s.x, y: pt.y - s.y };
        canvas.setPointerCapture(e.pointerId);
        redraw();
        return;
      }
    }
    selectedId = null;
    redraw();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || !selectedId) return;
    const sel = placements.find((p) => p.id === selectedId);
    if (!sel) return;
    const pt = normPt(e);
    sel.x = Math.min(1 - sel.w, Math.max(0, pt.x - dragOffset.x));
    sel.y = Math.min(1 - sel.h, Math.max(0, pt.y - dragOffset.y));
    redraw();
  });

  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });

  prevBtn.addEventListener('click', () => void renderPage(currentPage - 1));
  nextBtn.addEventListener('click', () => void renderPage(currentPage + 1));

  applyBtn.addEventListener('click', async () => {
    if (placements.length === 0) return;
    applyBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const payload: PdfSignaturePlacement[] = placements.map((p) => ({
        pageIndex: p.pageIndex,
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        pngBytes: p.pngBytes,
      }));
      const outBytes = await signPdf(file.currentBytes, payload);
      await onCommit(outBytes, t.toolPdfSignName);
    } catch {
      statusEl.textContent = t.statusError;
      applyBtn.disabled = false;
    }
  });

  void openPdfDocument(file.currentBytes).then((doc) => {
    if (destroyed) {
      void destroyPdfDocument(doc);
      return;
    }
    pdfDoc = doc;
    void renderPage(1);
  });

  return () => {
    destroyed = true;
    if (pdfDoc) {
      void destroyPdfDocument(pdfDoc);
      pdfDoc = null;
    }
  };
}
