import { getTranslations, type Language } from '../../i18n/translations';
import { createIcon, type IconName } from '../../ui/icons';
import { formatBytes } from '../../ui/formatBytes';
import { sanitizeBaseName } from '../../security/filenames';
import { validateImageFile } from '../../security/validation';
import { decodeHeicToBitmap } from '../../tools/image-studio/heic';
import { createSafeZipBlob } from '../../tools/image-studio/zipPackager';
import { parsePageRanges } from '../../tools/pdf/pdfValidation';
import {
  destroyPdfDocument,
  openPdfDocument,
  renderPdfPageToCanvas,
  extractAllPdfText,
  type LoadedPdf,
} from '../../tools/pdf/pdfRender';
import {
  mergePdfs,
  splitPdfExtract,
  splitPdfIntoChunks,
  organizePdfPages,
  imagesToPdf,
  pdfToImages,
  compressPdf,
  type PdfPageOp,
  type PdfPageSizePreset,
} from '../../tools/pdf/pdfOps';
import { pdfStore, type PdfWorkspaceFile } from '../../state/pdfWorkspace';
import { store as imageStore } from '../../state/workspace';
import type { PdfToolRouteId, ToolRouteId } from '../../router';
import { mountPdfRedactPanel } from './PdfRedactPanel';
import { mountPdfSignPanel } from './PdfSignPanel';
import { mountScanToPdfPanel } from './ScanToPdfPanel';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface PdfToolMeta {
  titleKey: keyof ReturnType<typeof getTranslations>;
  descKey: keyof ReturnType<typeof getTranslations>;
  icon: IconName;
  next: PdfToolRouteId[];
  needsPdf: boolean;
}

const PDF_TOOL_META: Record<PdfToolRouteId, PdfToolMeta> = {
  'pdf-view': {
    titleKey: 'toolPdfViewName',
    descKey: 'toolPdfViewDesc',
    icon: 'eye',
    next: ['pdf-redact', 'pdf-sign', 'pdf-compress', 'pdf-split'],
    needsPdf: true,
  },
  'pdf-merge': {
    titleKey: 'toolPdfMergeName',
    descKey: 'toolPdfMergeDesc',
    icon: 'merge',
    next: ['pdf-organize', 'pdf-compress', 'pdf-sign'],
    needsPdf: true,
  },
  'pdf-split': {
    titleKey: 'toolPdfSplitName',
    descKey: 'toolPdfSplitDesc',
    icon: 'split',
    next: ['pdf-compress', 'pdf-redact', 'pdf-sign'],
    needsPdf: true,
  },
  'pdf-organize': {
    titleKey: 'toolPdfOrganizeName',
    descKey: 'toolPdfOrganizeDesc',
    icon: 'layers',
    next: ['pdf-compress', 'pdf-sign', 'pdf-view'],
    needsPdf: true,
  },
  'images-to-pdf': {
    titleKey: 'toolImagesToPdfName',
    descKey: 'toolImagesToPdfDesc',
    icon: 'filePdf',
    next: ['pdf-view', 'pdf-compress', 'pdf-sign'],
    needsPdf: false,
  },
  'pdf-to-images': {
    titleKey: 'toolPdfToImagesName',
    descKey: 'toolPdfToImagesDesc',
    icon: 'image',
    next: ['pdf-view', 'pdf-compress'],
    needsPdf: true,
  },
  'pdf-compress': {
    titleKey: 'toolPdfCompressName',
    descKey: 'toolPdfCompressDesc',
    icon: 'compress',
    next: ['pdf-view', 'pdf-sign', 'pdf-redact'],
    needsPdf: true,
  },
  'pdf-redact': {
    titleKey: 'toolPdfRedactName',
    descKey: 'toolPdfRedactDesc',
    icon: 'redact',
    next: ['pdf-view', 'pdf-compress', 'pdf-sign'],
    needsPdf: true,
  },
  'pdf-sign': {
    titleKey: 'toolPdfSignName',
    descKey: 'toolPdfSignDesc',
    icon: 'pen',
    next: ['pdf-view', 'pdf-compress'],
    needsPdf: true,
  },
  'scan-to-pdf': {
    titleKey: 'toolScanToPdfName',
    descKey: 'toolScanToPdfDesc',
    icon: 'scan',
    next: ['pdf-view', 'pdf-compress', 'pdf-sign'],
    needsPdf: false,
  },
};

function downloadPdfBytes(bytes: Uint8Array, filename: string): void {
  const base = sanitizeBaseName(filename.replace(/\.pdf$/i, ''));
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  triggerBlobDownload(new Blob([copy], { type: 'application/pdf' }), `${base}.pdf`);
}

export function mountPdfWorkspaceView(
  container: HTMLElement,
  toolId: PdfToolRouteId,
  lang: Language,
  onNavigate: (route: ToolRouteId) => void
): () => void {
  const t = getTranslations(lang);
  const meta = PDF_TOOL_META[toolId];
  let subCleanup: (() => void) | null = null;
  let bannerMsg = '';
  let bannerKind: 'ok' | 'err' | '' = '';

  const root = document.createElement('section');
  root.className = 'workspace-view';

  // Header
  const header = document.createElement('div');
  header.className = 'tool-head';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'back-link';
  backBtn.append(createIcon('arrowLeft', 14), document.createTextNode(t.backToTools));
  backBtn.addEventListener('click', () => onNavigate('home'));

  const title = document.createElement('h1');
  title.className = 'tool-head__title';
  title.textContent = t[meta.titleKey];

  const desc = document.createElement('p');
  desc.className = 'tool-head__desc';
  desc.textContent = t[meta.descKey];

  header.append(backBtn, title, desc);

  const pipelineWrap = document.createElement('div');
  const bannerWrap = document.createElement('div');
  const mainPanel = document.createElement('div');
  mainPanel.className = 'tool-panel';
  const dropWrap = document.createElement('div');

  root.append(header, pipelineWrap, bannerWrap, mainPanel, dropWrap);
  container.replaceChildren(root);

  const showBanner = (msg: string, kind: 'ok' | 'err') => {
    bannerMsg = msg;
    bannerKind = kind;
    renderBanner();
  };

  const renderBanner = () => {
    bannerWrap.replaceChildren();
    if (!bannerMsg) return;
    const el = document.createElement('div');
    el.className = `status-banner status-banner--${bannerKind || 'ok'}`;
    el.append(
      createIcon(bannerKind === 'err' ? 'alert' : 'check', 16),
      document.createTextNode(bannerMsg)
    );
    bannerWrap.appendChild(el);
  };

  const renderPipelineBar = () => {
    pipelineWrap.replaceChildren();
    const active = pdfStore.activeFile;
    if (!active) return;

    const bar = document.createElement('div');
    bar.className = 'pipeline-bar';

    const top = document.createElement('div');
    top.className = 'pipeline-bar__top';

    const label = document.createElement('span');
    label.className = 'pipeline-label';
    label.textContent = `${active.name} · ${active.pageCount} ${t.pdfPagesWord} · ${formatBytes(active.size)}`;

    const controls = document.createElement('div');
    controls.className = 'btn-group';

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'btn btn--ghost btn--sm';
    undoBtn.disabled = !pdfStore.canUndo(active.id);
    undoBtn.append(createIcon('undo', 14), document.createTextNode(t.pipelineUndo));
    undoBtn.addEventListener('click', () => pdfStore.undo(active.id));

    const redoBtn = document.createElement('button');
    redoBtn.type = 'button';
    redoBtn.className = 'btn btn--ghost btn--sm';
    redoBtn.disabled = !pdfStore.canRedo(active.id);
    redoBtn.append(createIcon('redo', 14), document.createTextNode(t.pipelineRedo));
    redoBtn.addEventListener('click', () => pdfStore.redo(active.id));

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'btn btn--success btn--sm';
    dlBtn.append(createIcon('download', 14), document.createTextNode(t.pdfDownloadBtn));
    dlBtn.addEventListener('click', () => {
      downloadPdfBytes(active.currentBytes, active.name);
      pdfStore.markSaved(active.id);
    });

    controls.append(undoBtn, redoBtn, dlBtn);
    top.append(label, controls);

    // Steps trail
    const trail = document.createElement('div');
    trail.className = 'pipeline-steps';
    const origChip = document.createElement('span');
    origChip.className = 'step-chip step-chip--origin';
    origChip.textContent = `${t.pipelineOriginal} (${formatBytes(active.originalBytes.byteLength)})`;
    trail.appendChild(origChip);

    for (const s of active.appliedSteps) {
      const sep = document.createElement('span');
      sep.className = 'step-sep';
      sep.textContent = '/';
      const chip = document.createElement('span');
      chip.className = 'step-chip';
      chip.textContent = s;
      trail.append(sep, chip);
    }

    // Active file switcher if multiple PDFs loaded
    if (pdfStore.files.length > 1) {
      const switcher = document.createElement('div');
      switcher.className = 'pdf-file-tabs';
      for (const f of pdfStore.files) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn btn--ghost btn--sm${f.id === active.id ? ' is-active' : ''}`;
        b.textContent = `${f.name} (${f.pageCount}p)`;
        b.addEventListener('click', () => pdfStore.setActive(f.id));
        switcher.appendChild(b);
      }
      bar.append(top, trail, switcher);
    } else {
      bar.append(top, trail);
    }

    // Next handoff row
    const nextRow = document.createElement('div');
    nextRow.className = 'next-row';
    const nextLabel = document.createElement('span');
    nextLabel.className = 'next-row__label';
    nextLabel.textContent = t.pipelineNext;
    nextRow.appendChild(nextLabel);

    for (const nextId of meta.next) {
      const nm = PDF_TOOL_META[nextId];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'next-btn';
      b.append(createIcon(nm.icon, 14), document.createTextNode(t[nm.titleKey]));
      b.addEventListener('click', () => onNavigate(nextId));
      nextRow.appendChild(b);
    }

    bar.appendChild(nextRow);
    pipelineWrap.appendChild(bar);
  };

  const renderDropZone = () => {
    dropWrap.replaceChildren();
    if (!meta.needsPdf) return;

    const dz = document.createElement('div');
    dz.className = `dropzone${pdfStore.files.length > 0 ? ' dropzone--compact' : ''}`;

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.multiple = true;
    input.className = 'sr-only';

    const copy = document.createElement('div');
    copy.className = 'dropzone__copy';
    const strong = document.createElement('div');
    strong.className = 'dropzone__title';
    strong.textContent = pdfStore.files.length > 0 ? t.pdfAddMore : t.pdfDropTitle;
    const sub = document.createElement('div');
    sub.className = 'dropzone__sub';
    sub.textContent = t.pdfDropSub;
    copy.append(strong, sub);

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'btn btn--primary';
    pickBtn.append(createIcon('upload', 15), document.createTextNode(t.pdfChooseBtn));
    pickBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      input.click();
    });

    const handleFiles = async (raw: File[]) => {
      const res = await pdfStore.addFiles(raw);
      const first = res.rejected[0];
      if (first) {
        const msg = first.error === 'PDF_ENCRYPTED' ? t.errPdfEncrypted : t.errNotPdf;
        showBanner(`${first.name}: ${msg}`, 'err');
      } else if (res.added > 0) {
        bannerMsg = '';
        renderBanner();
      }
    };

    input.addEventListener('change', () => {
      const list = input.files ? Array.from(input.files) : [];
      input.value = '';
      if (list.length > 0) void handleFiles(list);
    });

    dz.addEventListener('click', () => input.click());
    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('is-dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('is-dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('is-dragover');
      const list = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
      if (list.length > 0) void handleFiles(list);
    });

    dz.append(input, createIcon('filePdf', 22), copy, pickBtn);
    dropWrap.appendChild(dz);
  };

  const renderMainTool = () => {
    if (subCleanup) {
      subCleanup();
      subCleanup = null;
    }
    mainPanel.replaceChildren();

    const active = pdfStore.activeFile;

    if (toolId === 'images-to-pdf') {
      subCleanup = mountImagesToPdfPanel(mainPanel, lang, async (name, bytes) => {
        await pdfStore.addGeneratedPdf(name, bytes, t.toolImagesToPdfName);
        showBanner(t.pdfCreatedDone, 'ok');
      });
      return;
    }

    if (toolId === 'scan-to-pdf') {
      subCleanup = mountScanToPdfPanel(mainPanel, lang, async (name, bytes) => {
        await pdfStore.addGeneratedPdf(name, bytes, t.toolScanToPdfName);
        showBanner(t.pdfCreatedDone, 'ok');
      });
      return;
    }

    if (!active) {
      const empty = document.createElement('p');
      empty.className = 'field-hint';
      empty.textContent = t.pdfEmptyHint;
      mainPanel.appendChild(empty);
      return;
    }

    if (toolId === 'pdf-view') {
      subCleanup = mountPdfViewerPanel(mainPanel, active, lang);
    } else if (toolId === 'pdf-merge') {
      subCleanup = mountPdfMergePanel(mainPanel, lang, async (bytes) => {
        await pdfStore.addGeneratedPdf('merged.pdf', bytes, t.toolPdfMergeName);
        showBanner(t.pdfMergedDone, 'ok');
      });
    } else if (toolId === 'pdf-split') {
      subCleanup = mountPdfSplitPanel(mainPanel, active, lang, async (bytes, label) => {
        await pdfStore.addGeneratedPdf(`split_${active.name}`, bytes, label);
        showBanner(t.pdfSplitDone, 'ok');
      });
    } else if (toolId === 'pdf-organize') {
      subCleanup = mountPdfOrganizePanel(mainPanel, active, lang, async (bytes) => {
        await pdfStore.commitTransform(active.id, bytes, t.toolPdfOrganizeName);
        showBanner(t.pdfUpdatedDone, 'ok');
      });
    } else if (toolId === 'pdf-to-images') {
      subCleanup = mountPdfToImagesPanel(mainPanel, active, lang, onNavigate);
    } else if (toolId === 'pdf-compress') {
      subCleanup = mountPdfCompressPanel(mainPanel, active, lang, async (bytes, label) => {
        await pdfStore.commitTransform(active.id, bytes, label);
        showBanner(t.pdfCompressedDone, 'ok');
      });
    } else if (toolId === 'pdf-redact') {
      subCleanup = mountPdfRedactPanel(mainPanel, active, lang, async (bytes, label) => {
        await pdfStore.commitTransform(active.id, bytes, label);
        showBanner(t.pdfRedactedDone, 'ok');
      });
    } else if (toolId === 'pdf-sign') {
      subCleanup = mountPdfSignPanel(mainPanel, active, lang, async (bytes, label) => {
        await pdfStore.commitTransform(active.id, bytes, label);
        showBanner(t.pdfSignedDone, 'ok');
      });
    }
  };

  const renderAll = () => {
    renderPipelineBar();
    renderBanner();
    renderMainTool();
    renderDropZone();
  };

  renderAll();
  const unsub = pdfStore.subscribe(renderAll);

  return () => {
    unsub();
    if (subCleanup) subCleanup();
  };
}

/* ===========================
 * 1. PDF VIEWER PANEL
 * =========================== */
function mountPdfViewerPanel(
  container: HTMLElement,
  file: PdfWorkspaceFile,
  lang: Language
): () => void {
  const t = getTranslations(lang);
  let pdfDoc: LoadedPdf | null = null;
  let currentPage = 1;
  let zoom = 1.2;
  let destroyed = false;
  let pageTexts: string[] = [];
  let matchedPages: number[] = [];
  let matchCursor = 0;

  const safetyNote = document.createElement('div');
  safetyNote.className = 'inline-notice';
  safetyNote.append(createIcon('info', 15), document.createTextNode(t.pdfViewSafeNote));

  const toolbar = document.createElement('div');
  toolbar.className = 'redact-toolbar';

  const navGroup = document.createElement('div');
  navGroup.className = 'btn-group';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn--ghost btn--sm';
  prevBtn.append(createIcon('arrowLeft', 14));
  const pageBadge = document.createElement('span');
  pageBadge.className = 'mono-badge';
  pageBadge.textContent = `1 / ${file.pageCount}`;
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn--ghost btn--sm';
  nextBtn.append(createIcon('arrowRight', 14));
  navGroup.append(prevBtn, pageBadge, nextBtn);

  const zoomGroup = document.createElement('div');
  zoomGroup.className = 'btn-group';
  const zoomOutBtn = document.createElement('button');
  zoomOutBtn.type = 'button';
  zoomOutBtn.className = 'btn btn--ghost btn--sm';
  zoomOutBtn.append(createIcon('zoomOut', 14));
  const zoomBadge = document.createElement('span');
  zoomBadge.className = 'mono-badge';
  zoomBadge.textContent = '120%';
  const zoomInBtn = document.createElement('button');
  zoomInBtn.type = 'button';
  zoomInBtn.className = 'btn btn--ghost btn--sm';
  zoomInBtn.append(createIcon('zoomIn', 14));
  zoomGroup.append(zoomOutBtn, zoomBadge, zoomInBtn);

  // Search box
  const searchGroup = document.createElement('div');
  searchGroup.className = 'btn-group';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'text-input text-input--sm';
  searchInput.placeholder = t.pdfSearchPlaceholder;
  const searchResult = document.createElement('span');
  searchResult.className = 'mono-badge';
  const searchNextBtn = document.createElement('button');
  searchNextBtn.type = 'button';
  searchNextBtn.className = 'btn btn--ghost btn--sm';
  searchNextBtn.textContent = t.pdfSearchNext;
  searchNextBtn.disabled = true;
  searchGroup.append(searchInput, searchResult, searchNextBtn);

  toolbar.append(navGroup, zoomGroup, searchGroup);

  const layout = document.createElement('div');
  layout.className = 'pdf-viewer-layout';

  const thumbStrip = document.createElement('div');
  thumbStrip.className = 'pdf-thumb-strip';

  const stage = document.createElement('div');
  stage.className = 'canvas-stage pdf-viewer-stage';
  const canvas = document.createElement('canvas');
  canvas.className = 'pdf-page-canvas';
  stage.appendChild(canvas);

  layout.append(thumbStrip, stage);
  container.append(safetyNote, toolbar, layout);

  const thumbBtns: HTMLButtonElement[] = [];

  const renderPage = async (pageNum: number) => {
    if (!pdfDoc || destroyed) return;
    currentPage = Math.max(1, Math.min(pdfDoc.numPages, pageNum));
    pageBadge.textContent = `${currentPage} / ${pdfDoc.numPages}`;
    zoomBadge.textContent = `${Math.round(zoom * 100)}%`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= pdfDoc.numPages;

    for (let i = 0; i < thumbBtns.length; i++) {
      thumbBtns[i]?.classList.toggle('is-active', i + 1 === currentPage);
    }
    await renderPdfPageToCanvas(pdfDoc, currentPage, zoom, canvas);
  };

  prevBtn.addEventListener('click', () => void renderPage(currentPage - 1));
  nextBtn.addEventListener('click', () => void renderPage(currentPage + 1));
  zoomOutBtn.addEventListener('click', () => {
    zoom = Math.max(0.5, Number((zoom - 0.2).toFixed(2)));
    void renderPage(currentPage);
  });
  zoomInBtn.addEventListener('click', () => {
    zoom = Math.min(2.4, Number((zoom + 0.2).toFixed(2)));
    void renderPage(currentPage);
  });

  const runSearch = () => {
    const q = searchInput.value.trim().toLowerCase();
    if (!q) {
      matchedPages = [];
      searchResult.textContent = '';
      searchNextBtn.disabled = true;
      return;
    }
    matchedPages = [];
    for (let i = 0; i < pageTexts.length; i++) {
      if ((pageTexts[i] ?? '').toLowerCase().includes(q)) matchedPages.push(i + 1);
    }
    matchCursor = 0;
    searchNextBtn.disabled = matchedPages.length === 0;
    const firstMatch = matchedPages[0];
    if (firstMatch === undefined) {
      searchResult.textContent = '0';
    } else {
      searchResult.textContent = `1 / ${matchedPages.length}`;
      void renderPage(firstMatch);
    }
  };

  searchInput.addEventListener('input', runSearch);
  searchNextBtn.addEventListener('click', () => {
    if (matchedPages.length === 0) return;
    matchCursor = (matchCursor + 1) % matchedPages.length;
    const targetPage = matchedPages[matchCursor];
    if (targetPage === undefined) return;
    searchResult.textContent = `${matchCursor + 1} / ${matchedPages.length}`;
    void renderPage(targetPage);
  });

  void openPdfDocument(file.currentBytes).then(async (doc) => {
    if (destroyed) {
      void destroyPdfDocument(doc);
      return;
    }
    pdfDoc = doc;
    await renderPage(1);

    // Render thumbnails progressively (up to 40 thumbnails cleanly)
    const maxThumbs = Math.min(doc.numPages, 40);
    for (let p = 1; p <= maxThumbs; p++) {
      if (destroyed) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pdf-thumb-btn${p === 1 ? ' is-active' : ''}`;
      const tc = document.createElement('canvas');
      tc.className = 'pdf-thumb-canvas';
      const lbl = document.createElement('span');
      lbl.className = 'mono-badge';
      lbl.textContent = String(p);
      btn.append(tc, lbl);
      const pageIdx = p;
      btn.addEventListener('click', () => void renderPage(pageIdx));
      thumbBtns.push(btn);
      thumbStrip.appendChild(btn);
      await renderPdfPageToCanvas(doc, p, 0.25, tc);
    }

    // Extract text in background for instant search
    if (!destroyed) {
      pageTexts = await extractAllPdfText(doc);
    }
  });

  return () => {
    destroyed = true;
    if (pdfDoc) {
      void destroyPdfDocument(pdfDoc);
      pdfDoc = null;
    }
  };
}

/* ===========================
 * 2. PDF MERGE PANEL
 * =========================== */
function mountPdfMergePanel(
  container: HTMLElement,
  lang: Language,
  onMerged: (bytes: Uint8Array) => Promise<void>
): () => void {
  const t = getTranslations(lang);

  const list = document.createElement('div');
  list.className = 'file-list';

  for (let i = 0; i < pdfStore.files.length; i++) {
    const f = pdfStore.files[i];
    if (!f) continue;
    const row = document.createElement('div');
    row.className = 'file-card';

    const info = document.createElement('div');
    info.className = 'file-card__body';
    const nameEl = document.createElement('div');
    nameEl.className = 'file-card__name';
    nameEl.textContent = `${i + 1}. ${f.name}`;
    const metaEl = document.createElement('div');
    metaEl.className = 'file-card__meta';
    metaEl.textContent = `${f.pageCount} ${t.pdfPagesWord} · ${formatBytes(f.size)}`;
    info.append(nameEl, metaEl);

    const acts = document.createElement('div');
    acts.className = 'btn-group';

    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'btn btn--ghost btn--sm';
    up.disabled = i === 0;
    up.append(createIcon('arrowUp', 14));
    up.addEventListener('click', () => pdfStore.moveFile(i, -1));

    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'btn btn--ghost btn--sm';
    down.disabled = i === pdfStore.files.length - 1;
    down.append(createIcon('arrowDown', 14));
    down.addEventListener('click', () => pdfStore.moveFile(i, 1));

    const rem = document.createElement('button');
    rem.type = 'button';
    rem.className = 'btn btn--ghost btn--sm';
    rem.append(createIcon('trash', 14));
    rem.addEventListener('click', () => pdfStore.removeFile(f.id));

    acts.append(up, down, rem);
    row.append(info, acts);
    list.appendChild(row);
  }

  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';

  const mergeBtn = document.createElement('button');
  mergeBtn.type = 'button';
  mergeBtn.className = 'btn btn--primary';
  mergeBtn.disabled = pdfStore.files.length < 2;
  mergeBtn.append(createIcon('merge', 16), document.createTextNode(t.pdfMergeBtn));

  const hint = document.createElement('span');
  hint.className = 'field-hint';
  hint.textContent = pdfStore.files.length < 2 ? t.pdfMergeNeedTwo : '';

  mergeBtn.addEventListener('click', async () => {
    mergeBtn.disabled = true;
    hint.textContent = t.statusProcessing;
    try {
      const bytes = await mergePdfs(pdfStore.files.map((f) => f.currentBytes));
      await onMerged(bytes);
    } catch {
      hint.textContent = t.statusError;
      mergeBtn.disabled = false;
    }
  });

  applyRow.append(mergeBtn, hint);
  container.append(list, applyRow);
  return () => {};
}

/* ===========================
 * 3. PDF SPLIT PANEL
 * =========================== */
function mountPdfSplitPanel(
  container: HTMLElement,
  file: PdfWorkspaceFile,
  lang: Language,
  onExtracted: (bytes: Uint8Array, label: string) => Promise<void>
): () => void {
  const t = getTranslations(lang);

  // Extract range section
  const rangeLabel = document.createElement('label');
  rangeLabel.className = 'field-label';
  rangeLabel.textContent = `${t.pdfSplitRangeLabel} (1–${file.pageCount})`;

  const rangeRow = document.createElement('div');
  rangeRow.className = 'pdf-apply-row';

  const rangeInput = document.createElement('input');
  rangeInput.type = 'text';
  rangeInput.className = 'text-input';
  rangeInput.placeholder = `1-${Math.min(2, file.pageCount)}`;
  rangeInput.value = `1-${Math.min(2, file.pageCount)}`;

  const extractBtn = document.createElement('button');
  extractBtn.type = 'button';
  extractBtn.className = 'btn btn--primary';
  extractBtn.append(createIcon('split', 15), document.createTextNode(t.pdfSplitExtractBtn));

  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';

  extractBtn.addEventListener('click', async () => {
    const indices = parsePageRanges(rangeInput.value, file.pageCount);
    if (!indices) {
      statusEl.textContent = t.pdfSplitInvalidRange;
      return;
    }
    extractBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const out = await splitPdfExtract(file.currentBytes, indices);
      await onExtracted(out, `${t.toolPdfSplitName} (${rangeInput.value.trim()})`);
    } catch {
      statusEl.textContent = t.statusError;
    } finally {
      extractBtn.disabled = false;
    }
  });

  rangeRow.append(rangeInput, extractBtn);

  // Divider
  const hr = document.createElement('hr');
  hr.className = 'section-rule';

  // Split every N pages into ZIP
  const chunkRow = document.createElement('div');
  chunkRow.className = 'pdf-apply-row';
  const chunkLabel = document.createElement('span');
  chunkLabel.className = 'field-label';
  chunkLabel.textContent = t.pdfSplitEveryLabel;

  const chunkInput = document.createElement('input');
  chunkInput.type = 'number';
  chunkInput.min = '1';
  chunkInput.max = String(file.pageCount);
  chunkInput.value = '1';
  chunkInput.className = 'text-input text-input--xs';

  const zipBtn = document.createElement('button');
  zipBtn.type = 'button';
  zipBtn.className = 'btn btn--ghost';
  zipBtn.append(createIcon('zip', 15), document.createTextNode(t.pdfSplitZipBtn));

  zipBtn.addEventListener('click', async () => {
    zipBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const n = Math.max(1, Number.parseInt(chunkInput.value, 10) || 1);
      const base = sanitizeBaseName(file.name.replace(/\.pdf$/i, ''));
      const chunks = await splitPdfIntoChunks(file.currentBytes, n, base);
      const entries = chunks.map((c) => {
        const copy = new Uint8Array(c.bytes.byteLength);
        copy.set(c.bytes);
        return {
          name: c.name,
          blob: new Blob([copy], { type: 'application/pdf' }),
        };
      });
      const zipBlob = await createSafeZipBlob(entries);
      triggerBlobDownload(zipBlob, `${base}_split.zip`);
      statusEl.textContent = t.statusDone;
    } catch {
      statusEl.textContent = t.statusError;
    } finally {
      zipBtn.disabled = false;
    }
  });

  chunkRow.append(chunkLabel, chunkInput, zipBtn);
  container.append(rangeLabel, rangeRow, hr, chunkRow, statusEl);
  return () => {};
}

/* ===========================
 * 4. PDF ORGANIZE PAGES PANEL
 * =========================== */
function mountPdfOrganizePanel(
  container: HTMLElement,
  file: PdfWorkspaceFile,
  lang: Language,
  onApply: (bytes: Uint8Array) => Promise<void>
): () => void {
  const t = getTranslations(lang);
  let destroyed = false;
  let pdfDoc: LoadedPdf | null = null;

  interface OrgItem {
    pageIndex: number;
    rotateDelta: number;
    deleted: boolean;
  }

  const items: OrgItem[] = Array.from({ length: file.pageCount }, (_, i) => ({
    pageIndex: i,
    rotateDelta: 0,
    deleted: false,
  }));

  const grid = document.createElement('div');
  grid.className = 'pdf-org-grid';

  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';
  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'btn btn--primary';
  applyBtn.append(createIcon('check', 15), document.createTextNode(t.pdfOrganizeApply));
  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';
  applyRow.append(applyBtn, statusEl);

  container.append(grid, applyRow);

  const thumbCache = new Map<number, HTMLCanvasElement>();

  const renderGrid = () => {
    grid.replaceChildren();
    const kept = items.filter((it) => !it.deleted);
    applyBtn.disabled = kept.length === 0;

    for (let pos = 0; pos < items.length; pos++) {
      const it = items[pos];
      if (!it) continue;
      const card = document.createElement('div');
      card.className = `pdf-org-card${it.deleted ? ' is-deleted' : ''}`;

      const thumbBox = document.createElement('div');
      thumbBox.className = 'pdf-org-thumb';
      const cached = thumbCache.get(it.pageIndex);
      if (cached) {
        const clone = document.createElement('canvas');
        clone.width = cached.width;
        clone.height = cached.height;
        clone.getContext('2d')!.drawImage(cached, 0, 0);
        clone.style.transform = `rotate(${it.rotateDelta}deg)`;
        thumbBox.appendChild(clone);
      } else {
        thumbBox.textContent = `#${it.pageIndex + 1}`;
      }

      const num = document.createElement('div');
      num.className = 'mono-badge';
      num.textContent = `${t.pdfPageWord} ${it.pageIndex + 1}${it.rotateDelta ? ` · ${it.rotateDelta}°` : ''}`;

      const acts = document.createElement('div');
      acts.className = 'btn-group';

      const leftBtn = document.createElement('button');
      leftBtn.type = 'button';
      leftBtn.className = 'btn btn--ghost btn--sm';
      leftBtn.disabled = pos === 0;
      leftBtn.append(createIcon('arrowLeft', 13));
      leftBtn.addEventListener('click', () => {
        const a = items[pos - 1];
        const b = items[pos];
        if (!a || !b) return;
        items[pos - 1] = b;
        items[pos] = a;
        renderGrid();
      });

      const rightBtn = document.createElement('button');
      rightBtn.type = 'button';
      rightBtn.className = 'btn btn--ghost btn--sm';
      rightBtn.disabled = pos === items.length - 1;
      rightBtn.append(createIcon('arrowRight', 13));
      rightBtn.addEventListener('click', () => {
        const a = items[pos + 1];
        const b = items[pos];
        if (!a || !b) return;
        items[pos + 1] = b;
        items[pos] = a;
        renderGrid();
      });

      const rotBtn = document.createElement('button');
      rotBtn.type = 'button';
      rotBtn.className = 'btn btn--ghost btn--sm';
      rotBtn.append(createIcon('rotateRight', 13));
      rotBtn.addEventListener('click', () => {
        it.rotateDelta = (it.rotateDelta + 90) % 360;
        renderGrid();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--ghost btn--sm';
      delBtn.append(createIcon(it.deleted ? 'undo' : 'trash', 13));
      delBtn.addEventListener('click', () => {
        it.deleted = !it.deleted;
        renderGrid();
      });

      acts.append(leftBtn, rightBtn, rotBtn, delBtn);
      card.append(thumbBox, num, acts);
      grid.appendChild(card);
    }
  };

  applyBtn.addEventListener('click', async () => {
    const ops: PdfPageOp[] = items
      .filter((it) => !it.deleted)
      .map((it) => ({ pageIndex: it.pageIndex, rotateDelta: it.rotateDelta }));
    if (ops.length === 0) return;
    applyBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const out = await organizePdfPages(file.currentBytes, ops);
      await onApply(out);
    } catch {
      statusEl.textContent = t.statusError;
      applyBtn.disabled = false;
    }
  });

  renderGrid();

  void openPdfDocument(file.currentBytes).then(async (doc) => {
    if (destroyed) {
      void destroyPdfDocument(doc);
      return;
    }
    pdfDoc = doc;
    const limit = Math.min(doc.numPages, 40);
    for (let i = 0; i < limit; i++) {
      if (destroyed) return;
      const c = await renderPdfPageToCanvas(doc, i + 1, 0.3);
      thumbCache.set(i, c);
      renderGrid();
    }
  });

  return () => {
    destroyed = true;
    if (pdfDoc) {
      void destroyPdfDocument(pdfDoc);
      pdfDoc = null;
    }
  };
}

/* ===========================
 * 5. IMAGES TO PDF PANEL
 * =========================== */
function mountImagesToPdfPanel(
  container: HTMLElement,
  lang: Language,
  onCreated: (name: string, bytes: Uint8Array) => Promise<void>
): () => void {
  const t = getTranslations(lang);
  const imgFiles: File[] = [];
  let pageSize: PdfPageSizePreset = 'a4';
  let marginPt = 24;

  const topRow = document.createElement('div');
  topRow.className = 'redact-toolbar';

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
  input.multiple = true;
  input.className = 'sr-only';

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'btn btn--primary btn--sm';
  addBtn.append(createIcon('plus', 14), document.createTextNode(t.homeChooseBtn));
  addBtn.addEventListener('click', () => input.click());

  const useLoadedBtn = document.createElement('button');
  useLoadedBtn.type = 'button';
  useLoadedBtn.className = 'btn btn--ghost btn--sm';
  useLoadedBtn.textContent = t.pdfUseLoadedImages;
  useLoadedBtn.classList.toggle('is-hidden', imageStore.getValidFiles().length === 0);

  const sizeSel = document.createElement('select');
  sizeSel.className = 'select-input';
  for (const [v, lbl] of [
    ['a4', 'A4'],
    ['letter', 'Letter'],
    ['fit', t.pdfSizeFit],
  ] as const) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = lbl;
    sizeSel.appendChild(o);
  }
  sizeSel.addEventListener('change', () => {
    pageSize = sizeSel.value as PdfPageSizePreset;
  });

  const marginSel = document.createElement('select');
  marginSel.className = 'select-input';
  for (const [v, lbl] of [
    ['0', t.pdfMarginNone],
    ['24', t.pdfMarginSmall],
    ['48', t.pdfMarginNormal],
  ] as const) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = lbl;
    if (v === '24') o.selected = true;
    marginSel.appendChild(o);
  }
  marginSel.addEventListener('change', () => {
    marginPt = Number(marginSel.value);
  });

  topRow.append(input, addBtn, useLoadedBtn, sizeSel, marginSel);

  const list = document.createElement('div');
  list.className = 'file-list';

  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';
  const createBtn = document.createElement('button');
  createBtn.type = 'button';
  createBtn.className = 'btn btn--primary';
  createBtn.disabled = true;
  createBtn.append(createIcon('filePdf', 15), document.createTextNode(t.pdfCreateBtn));
  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';
  applyRow.append(createBtn, statusEl);

  container.append(topRow, list, applyRow);

  const renderList = () => {
    list.replaceChildren();
    createBtn.disabled = imgFiles.length === 0;
    for (let i = 0; i < imgFiles.length; i++) {
      const f = imgFiles[i];
      if (!f) continue;
      const row = document.createElement('div');
      row.className = 'file-card';
      const body = document.createElement('div');
      body.className = 'file-card__body';
      const nm = document.createElement('div');
      nm.className = 'file-card__name';
      nm.textContent = `${i + 1}. ${f.name}`;
      const mt = document.createElement('div');
      mt.className = 'file-card__meta';
      mt.textContent = formatBytes(f.size);
      body.append(nm, mt);

      const acts = document.createElement('div');
      acts.className = 'btn-group';
      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'btn btn--ghost btn--sm';
      up.disabled = i === 0;
      up.append(createIcon('arrowUp', 14));
      up.addEventListener('click', () => {
        const a = imgFiles[i - 1];
        const b = imgFiles[i];
        if (!a || !b) return;
        imgFiles[i - 1] = b;
        imgFiles[i] = a;
        renderList();
      });
      const down = document.createElement('button');
      down.type = 'button';
      down.className = 'btn btn--ghost btn--sm';
      down.disabled = i === imgFiles.length - 1;
      down.append(createIcon('arrowDown', 14));
      down.addEventListener('click', () => {
        const a = imgFiles[i + 1];
        const b = imgFiles[i];
        if (!a || !b) return;
        imgFiles[i + 1] = b;
        imgFiles[i] = a;
        renderList();
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn--ghost btn--sm';
      del.append(createIcon('trash', 14));
      del.addEventListener('click', () => {
        imgFiles.splice(i, 1);
        renderList();
      });
      acts.append(up, down, del);
      row.append(body, acts);
      list.appendChild(row);
    }
  };

  const addValidated = async (raw: File[]) => {
    for (const f of raw) {
      const check = await validateImageFile(f);
      if (check.ok) imgFiles.push(f);
    }
    renderList();
  };

  input.addEventListener('change', () => {
    const raw = input.files ? Array.from(input.files) : [];
    input.value = '';
    if (raw.length > 0) void addValidated(raw);
  });

  useLoadedBtn.addEventListener('click', () => {
    const loaded = imageStore.getValidFiles().map((x) => x.file);
    if (loaded.length > 0) void addValidated(loaded);
  });

  // Pre-populate from loaded image workspace if any exist
  if (imageStore.getValidFiles().length > 0) {
    for (const item of imageStore.getValidFiles()) {
      imgFiles.push(item.file);
    }
    renderList();
  }

  createBtn.addEventListener('click', async () => {
    if (imgFiles.length === 0) return;
    createBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const prepared: Array<{
        bytes: Uint8Array;
        mime: 'image/jpeg' | 'image/png';
        width: number;
        height: number;
      }> = [];

      for (const f of imgFiles) {
        const check = await validateImageFile(f);
        if (!check.ok) continue;
        const bmp =
          check.detectedType === 'image/heic'
            ? await decodeHeicToBitmap(f)
            : await createImageBitmap(f);
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        c.getContext('2d')!.drawImage(bmp, 0, 0);
        bmp.close();

        const targetMime: 'image/jpeg' | 'image/png' =
          check.detectedType === 'image/png' ? 'image/png' : 'image/jpeg';
        const encBlob = await new Promise<Blob>((resolve, reject) =>
          c.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Encode failed'))),
            targetMime,
            targetMime === 'image/jpeg' ? 0.92 : undefined
          )
        );
        prepared.push({
          bytes: new Uint8Array(await encBlob.arrayBuffer()),
          mime: targetMime,
          width: c.width,
          height: c.height,
        });
      }

      const out = await imagesToPdf(prepared, { pageSize, marginPt });
      await onCreated('images.pdf', out);
      statusEl.textContent = t.statusDone;
    } catch {
      statusEl.textContent = t.statusError;
    } finally {
      createBtn.disabled = false;
    }
  });

  return () => {};
}

/* ===========================
 * 6. PDF TO IMAGES PANEL
 * =========================== */
function mountPdfToImagesPanel(
  container: HTMLElement,
  file: PdfWorkspaceFile,
  lang: Language,
  onNavigate: (route: ToolRouteId) => void
): () => void {
  const t = getTranslations(lang);
  let format: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg';
  let dpi = 150;

  const optsRow = document.createElement('div');
  optsRow.className = 'redact-toolbar';

  const fmtSel = document.createElement('select');
  fmtSel.className = 'select-input';
  for (const [v, lbl] of [
    ['image/jpeg', 'JPG'],
    ['image/png', 'PNG'],
    ['image/webp', 'WebP'],
  ] as const) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = lbl;
    fmtSel.appendChild(o);
  }
  fmtSel.addEventListener('change', () => {
    format = fmtSel.value as 'image/jpeg' | 'image/png' | 'image/webp';
  });

  const dpiSel = document.createElement('select');
  dpiSel.className = 'select-input';
  for (const [v, lbl] of [
    ['150', '150 DPI'],
    ['220', '220 DPI'],
  ] as const) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = lbl;
    dpiSel.appendChild(o);
  }
  dpiSel.addEventListener('change', () => {
    dpi = Number(dpiSel.value);
  });

  const rangeInput = document.createElement('input');
  rangeInput.type = 'text';
  rangeInput.className = 'text-input text-input--sm';
  rangeInput.placeholder = `${t.pdfAllPages} (1-${file.pageCount})`;

  optsRow.append(fmtSel, dpiSel, rangeInput);

  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'btn btn--primary';
  exportBtn.append(createIcon('download', 15), document.createTextNode(t.pdfExportImagesBtn));

  const sendImgBtn = document.createElement('button');
  sendImgBtn.type = 'button';
  sendImgBtn.className = 'btn btn--ghost';
  sendImgBtn.append(createIcon('image', 15), document.createTextNode(t.pdfSendToImageTools));

  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';

  const renderPages = async () => {
    let indices: number[] | undefined;
    if (rangeInput.value.trim()) {
      const parsed = parsePageRanges(rangeInput.value, file.pageCount);
      if (!parsed) {
        statusEl.textContent = t.pdfSplitInvalidRange;
        return null;
      }
      indices = parsed;
    }
    return pdfToImages(
      file.currentBytes,
      { format, quality: 0.9, dpi, pageIndices: indices },
      (d, all) => {
        statusEl.textContent = `${t.statusProcessing} (${d}/${all})`;
      }
    );
  };

  exportBtn.addEventListener('click', async () => {
    exportBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const rendered = await renderPages();
      if (!rendered || rendered.length === 0) return;
      const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
      const base = sanitizeBaseName(file.name.replace(/\.pdf$/i, ''));

      const firstRendered = rendered[0];
      if (rendered.length === 1 && firstRendered) {
        triggerBlobDownload(firstRendered.blob, `${base}_p${firstRendered.pageNumber}.${ext}`);
      } else {
        const entries = rendered.map((r) => ({
          name: `${base}_p${r.pageNumber}.${ext}`,
          blob: r.blob,
        }));
        const zipBlob = await createSafeZipBlob(entries);
        triggerBlobDownload(zipBlob, `${base}_images.zip`);
      }
      statusEl.textContent = t.statusDone;
    } catch {
      statusEl.textContent = t.statusError;
    } finally {
      exportBtn.disabled = false;
    }
  });

  sendImgBtn.addEventListener('click', async () => {
    sendImgBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const rendered = await renderPages();
      if (!rendered || rendered.length === 0) return;
      const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
      const base = sanitizeBaseName(file.name.replace(/\.pdf$/i, ''));
      const files = rendered.map(
        (r) => new File([r.blob], `${base}_p${r.pageNumber}.${ext}`, { type: format })
      );
      await imageStore.addFiles(files);
      onNavigate('compress');
    } catch {
      statusEl.textContent = t.statusError;
      sendImgBtn.disabled = false;
    }
  });

  applyRow.append(exportBtn, sendImgBtn, statusEl);
  container.append(optsRow, applyRow);
  return () => {};
}

/* ===========================
 * 7. PDF COMPRESS PANEL
 * =========================== */
function mountPdfCompressPanel(
  container: HTMLElement,
  file: PdfWorkspaceFile,
  lang: Language,
  onCompressed: (bytes: Uint8Array, label: string) => Promise<void>
): () => void {
  const t = getTranslations(lang);

  const presets: Array<{ id: string; label: string; dpi: number; quality: number }> = [
    { id: 'balanced', label: t.pdfCompressBalanced, dpi: 150, quality: 0.78 },
    { id: 'small', label: t.pdfCompressSmall, dpi: 120, quality: 0.65 },
    { id: 'smallest', label: t.pdfCompressSmallest, dpi: 96, quality: 0.52 },
  ];
  let selected = presets[0]!;

  const seg = document.createElement('div');
  seg.className = 'segmented';
  const btns: HTMLButtonElement[] = [];
  for (const p of presets) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `segmented__btn${p.id === selected.id ? ' is-active' : ''}`;
    b.textContent = p.label;
    b.addEventListener('click', () => {
      selected = p;
      for (const other of btns) other.classList.remove('is-active');
      b.classList.add('is-active');
    });
    btns.push(b);
    seg.appendChild(b);
  }

  const hint = document.createElement('p');
  hint.className = 'field-hint';
  hint.textContent = t.pdfCompressHint;

  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';
  const runBtn = document.createElement('button');
  runBtn.type = 'button';
  runBtn.className = 'btn btn--primary';
  runBtn.append(createIcon('compress', 15), document.createTextNode(t.pdfCompressBtn));
  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';

  runBtn.addEventListener('click', async () => {
    runBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const out = await compressPdf(
        file.currentBytes,
        { dpi: selected.dpi, jpegQuality: selected.quality },
        (d, all) => {
          statusEl.textContent = `${t.statusProcessing} (${d}/${all})`;
        }
      );
      if (out.byteLength >= file.currentBytes.byteLength) {
        statusEl.textContent = `${t.pdfCompressAlreadySmall} (${formatBytes(file.currentBytes.byteLength)})`;
        runBtn.disabled = false;
        return;
      }
      const savedPct = Math.round((1 - out.byteLength / file.currentBytes.byteLength) * 100);
      await onCompressed(out, `${t.toolPdfCompressName} (-${savedPct}%)`);
    } catch {
      statusEl.textContent = t.statusError;
      runBtn.disabled = false;
    }
  });

  applyRow.append(runBtn, statusEl);
  container.append(seg, hint, applyRow);
  return () => {};
}
