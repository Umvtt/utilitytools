import { getTranslations, type Language } from '../../i18n/translations';
import { createIcon } from '../../ui/icons';
import {
  destroyPdfDocument,
  openPdfDocument,
  renderPdfPageToCanvas,
  type LoadedPdf,
} from '../../tools/pdf/pdfRender';
import {
  paintPdfRedactionsOnCanvas,
  redactPdf,
  type PdfRedactBox,
} from '../../tools/pdf/pdfOps';
import type { PdfWorkspaceFile } from '../../state/pdfWorkspace';

type DragMode = 'none' | 'create' | 'move' | 'resize-nw' | 'resize-ne' | 'resize-sw' | 'resize-se';

export function mountPdfRedactPanel(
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
  const regionsByPage: Record<number, PdfRedactBox[]> = {};
  let selectedId: string | null = null;
  let useLabel = false;
  let flattenAll = false;
  let dragMode: DragMode = 'none';
  let dragStart = { x: 0, y: 0 };
  let dragOrigBox: PdfRedactBox | null = null;
  let draftBox: PdfRedactBox | null = null;
  const undoHistory: Array<{ pageIdx: number; boxes: PdfRedactBox[] }> = [];

  // Notice banner: clearly explains rasterization & non-searchable text
  const notice = document.createElement('div');
  notice.className = 'inline-notice';
  notice.append(createIcon('info', 16), document.createTextNode(t.pdfRedactNotice));

  // Toolbar
  const bar = document.createElement('div');
  bar.className = 'redact-toolbar';

  const pageNav = document.createElement('div');
  pageNav.className = 'btn-group';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn--ghost btn--sm';
  prevBtn.append(createIcon('arrowLeft', 14));
  prevBtn.setAttribute('aria-label', t.pdfPrevPage);

  const pageLabel = document.createElement('span');
  pageLabel.className = 'mono-badge';
  pageLabel.textContent = `1 / ${file.pageCount}`;

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn--ghost btn--sm';
  nextBtn.append(createIcon('arrowRight', 14));
  nextBtn.setAttribute('aria-label', t.pdfNextPage);

  pageNav.append(prevBtn, pageLabel, nextBtn);

  const actions = document.createElement('div');
  actions.className = 'redact-toolbar__actions';

  const countEl = document.createElement('span');
  countEl.className = 'mono-badge';

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'btn btn--ghost btn--sm';
  delBtn.append(createIcon('trash', 14), document.createTextNode(t.redactDeleteArea));

  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'btn btn--ghost btn--sm';
  undoBtn.append(createIcon('undo', 14), document.createTextNode(t.redactUndoArea));

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn--ghost btn--sm';
  clearBtn.textContent = t.redactClearAreas;

  actions.append(countEl, delBtn, undoBtn, clearBtn);
  bar.append(pageNav, actions);

  // Options row
  const optsRow = document.createElement('div');
  optsRow.className = 'pdf-options-row';

  const labelWrap = document.createElement('label');
  labelWrap.className = 'checkbox-line';
  const labelChk = document.createElement('input');
  labelChk.type = 'checkbox';
  labelChk.checked = false;
  labelWrap.append(labelChk, document.createTextNode(t.redactLabelToggle));

  const flattenWrap = document.createElement('label');
  flattenWrap.className = 'checkbox-line';
  const flattenChk = document.createElement('input');
  flattenChk.type = 'checkbox';
  flattenChk.checked = false;
  flattenWrap.append(flattenChk, document.createTextNode(t.pdfRedactFlattenAll));

  optsRow.append(labelWrap, flattenWrap);

  // Canvas stage
  const stage = document.createElement('div');
  stage.className = 'canvas-stage';
  const canvas = document.createElement('canvas');
  canvas.className = 'interactive-canvas';
  canvas.tabIndex = 0;
  stage.appendChild(canvas);

  const hint = document.createElement('p');
  hint.className = 'field-hint';
  hint.textContent = t.pdfRedactHint;

  // Apply row
  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';
  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'btn btn--primary';
  applyBtn.append(createIcon('redact', 16), document.createTextNode(t.pdfRedactApply));
  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';
  applyRow.append(applyBtn, statusEl);

  container.append(notice, bar, optsRow, stage, hint, applyRow);

  const getBoxes = (): PdfRedactBox[] => {
    const idx = currentPage - 1;
    if (!regionsByPage[idx]) regionsByPage[idx] = [];
    return regionsByPage[idx];
  };

  const totalBoxCount = (): number =>
    Object.values(regionsByPage).reduce((sum, list) => sum + list.length, 0);

  const pushUndo = () => {
    const idx = currentPage - 1;
    undoHistory.push({
      pageIdx: idx,
      boxes: getBoxes().map((b) => ({ ...b })),
    });
    if (undoHistory.length > 30) undoHistory.shift();
  };

  const syncControls = () => {
    const total = totalBoxCount();
    pageLabel.textContent = `${currentPage} / ${file.pageCount}`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= file.pageCount;
    countEl.textContent = `${total} ${total === 1 ? t.redactAreaSingle : t.redactAreasCount}`;
    delBtn.disabled = !selectedId;
    undoBtn.disabled = undoHistory.length === 0;
    clearBtn.disabled = getBoxes().length === 0;
    applyBtn.disabled = total === 0 && !flattenAll;
  };

  const redraw = () => {
    if (!baseCanvas) return;
    canvas.width = baseCanvas.width;
    canvas.height = baseCanvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(baseCanvas, 0, 0);
    const boxes = getBoxes();
    paintPdfRedactionsOnCanvas(canvas, boxes);

    // Draw selection outline & corner handles for selected box
    const sel = boxes.find((b) => b.id === selectedId);
    if (sel) {
      const rx = sel.x * canvas.width;
      const ry = sel.y * canvas.height;
      const rw = sel.w * canvas.width;
      const rh = sel.h * canvas.height;
      ctx.save();
      ctx.strokeStyle = '#d9411e';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);
      const hs = 8;
      ctx.fillStyle = '#d9411e';
      const corners: [number, number][] = [
        [rx, ry],
        [rx + rw, ry],
        [rx, ry + rh],
        [rx + rw, ry + rh],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
      }
      ctx.restore();
    }

    if (draftBox) {
      paintPdfRedactionsOnCanvas(canvas, [draftBox]);
      ctx.save();
      ctx.strokeStyle = '#d9411e';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.strokeRect(
        draftBox.x * canvas.width,
        draftBox.y * canvas.height,
        draftBox.w * canvas.width,
        draftBox.h * canvas.height
      );
      ctx.restore();
    }
    syncControls();
  };

  const renderPage = async (pageNum: number) => {
    if (!pdfDoc || destroyed) return;
    currentPage = Math.max(1, Math.min(pdfDoc.numPages, pageNum));
    selectedId = null;
    baseCanvas = await renderPdfPageToCanvas(pdfDoc, currentPage, 1.4);
    if (destroyed) return;
    redraw();
  };

  const normPt = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width))),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / Math.max(1, r.height))),
    };
  };

  const hitHandle = (pt: { x: number; y: number }, box: PdfRedactBox): DragMode | null => {
    const tol = 0.025;
    if (Math.hypot(pt.x - box.x, pt.y - box.y) < tol) return 'resize-nw';
    if (Math.hypot(pt.x - (box.x + box.w), pt.y - box.y) < tol) return 'resize-ne';
    if (Math.hypot(pt.x - box.x, pt.y - (box.y + box.h)) < tol) return 'resize-sw';
    if (Math.hypot(pt.x - (box.x + box.w), pt.y - (box.y + box.h)) < tol) return 'resize-se';
    return null;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!baseCanvas) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = normPt(e);
    dragStart = pt;

    const boxes = getBoxes();
    const sel = boxes.find((b) => b.id === selectedId);
    if (sel) {
      const h = hitHandle(pt, sel);
      if (h) {
        pushUndo();
        dragMode = h;
        dragOrigBox = { ...sel };
        return;
      }
    }

    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      if (!b) continue;
      if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
        selectedId = b.id;
        pushUndo();
        dragMode = 'move';
        dragOrigBox = { ...b };
        redraw();
        return;
      }
    }

    selectedId = null;
    dragMode = 'create';
    draftBox = {
      id: `rb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      x: pt.x,
      y: pt.y,
      w: 0,
      h: 0,
      labelText: useLabel,
    };
    redraw();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (dragMode === 'none') return;
    const pt = normPt(e);
    if (dragMode === 'create' && draftBox) {
      draftBox.x = Math.min(dragStart.x, pt.x);
      draftBox.y = Math.min(dragStart.y, pt.y);
      draftBox.w = Math.abs(pt.x - dragStart.x);
      draftBox.h = Math.abs(pt.y - dragStart.y);
      redraw();
      return;
    }

    const sel = getBoxes().find((b) => b.id === selectedId);
    if (!sel || !dragOrigBox) return;

    const dx = pt.x - dragStart.x;
    const dy = pt.y - dragStart.y;
    const minSize = 0.015;

    if (dragMode === 'move') {
      sel.x = Math.min(1 - sel.w, Math.max(0, dragOrigBox.x + dx));
      sel.y = Math.min(1 - sel.h, Math.max(0, dragOrigBox.y + dy));
    } else if (dragMode === 'resize-se') {
      sel.w = Math.max(minSize, Math.min(1 - dragOrigBox.x, dragOrigBox.w + dx));
      sel.h = Math.max(minSize, Math.min(1 - dragOrigBox.y, dragOrigBox.h + dy));
    } else if (dragMode === 'resize-nw') {
      const nx = Math.min(dragOrigBox.x + dragOrigBox.w - minSize, Math.max(0, dragOrigBox.x + dx));
      const ny = Math.min(dragOrigBox.y + dragOrigBox.h - minSize, Math.max(0, dragOrigBox.y + dy));
      sel.w = dragOrigBox.x + dragOrigBox.w - nx;
      sel.h = dragOrigBox.y + dragOrigBox.h - ny;
      sel.x = nx;
      sel.y = ny;
    } else if (dragMode === 'resize-ne') {
      const ny = Math.min(dragOrigBox.y + dragOrigBox.h - minSize, Math.max(0, dragOrigBox.y + dy));
      sel.w = Math.max(minSize, Math.min(1 - dragOrigBox.x, dragOrigBox.w + dx));
      sel.h = dragOrigBox.y + dragOrigBox.h - ny;
      sel.y = ny;
    } else if (dragMode === 'resize-sw') {
      const nx = Math.min(dragOrigBox.x + dragOrigBox.w - minSize, Math.max(0, dragOrigBox.x + dx));
      sel.w = dragOrigBox.x + dragOrigBox.w - nx;
      sel.h = Math.max(minSize, Math.min(1 - dragOrigBox.y, dragOrigBox.h + dy));
      sel.x = nx;
    }
    redraw();
  });

  const finishDrag = () => {
    if (dragMode === 'create' && draftBox) {
      if (draftBox.w >= 0.012 && draftBox.h >= 0.012) {
        pushUndo();
        getBoxes().push(draftBox);
        selectedId = draftBox.id;
      }
      draftBox = null;
    }
    dragMode = 'none';
    dragOrigBox = null;
    redraw();
  };

  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);

  canvas.addEventListener('keydown', (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
      e.preventDefault();
      pushUndo();
      regionsByPage[currentPage - 1] = getBoxes().filter((b) => b.id !== selectedId);
      selectedId = null;
      redraw();
    }
  });

  prevBtn.addEventListener('click', () => void renderPage(currentPage - 1));
  nextBtn.addEventListener('click', () => void renderPage(currentPage + 1));

  labelChk.addEventListener('change', () => {
    useLabel = labelChk.checked;
    for (const list of Object.values(regionsByPage)) {
      for (const b of list) b.labelText = useLabel;
    }
    redraw();
  });

  flattenChk.addEventListener('change', () => {
    flattenAll = flattenChk.checked;
    syncControls();
  });

  delBtn.addEventListener('click', () => {
    if (!selectedId) return;
    pushUndo();
    regionsByPage[currentPage - 1] = getBoxes().filter((b) => b.id !== selectedId);
    selectedId = null;
    redraw();
  });

  undoBtn.addEventListener('click', () => {
    const prev = undoHistory.pop();
    if (!prev) return;
    regionsByPage[prev.pageIdx] = prev.boxes;
    selectedId = null;
    if (prev.pageIdx + 1 !== currentPage) {
      void renderPage(prev.pageIdx + 1);
    } else {
      redraw();
    }
  });

  clearBtn.addEventListener('click', () => {
    if (getBoxes().length === 0) return;
    pushUndo();
    regionsByPage[currentPage - 1] = [];
    selectedId = null;
    redraw();
  });

  applyBtn.addEventListener('click', async () => {
    const total = totalBoxCount();
    if (total === 0 && !flattenAll) return;
    applyBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const outBytes = await redactPdf(
        file.currentBytes,
        regionsByPage,
        { flattenAllPages: flattenAll, dpi: 220 },
        (done, all) => {
          statusEl.textContent = `${t.statusProcessing} (${done}/${all})`;
        }
      );
      await onCommit(outBytes, `${t.toolPdfRedactName} (${total})`);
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
