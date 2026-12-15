import { getTranslations, type Language } from '../../i18n/translations';
import { createIcon } from '../../ui/icons';
import { createCustomSelect } from '../../ui/controls';
import { formatBytes } from '../../ui/formatBytes';
import { sanitizeBaseName } from '../../security/filenames';
import { decodeHeicToBitmap } from '../../tools/image-studio/heic';
import { classifyFileBytes, type ClassifiedFile } from '../../tools/viewer/fileClassifier';
import { safeUnzip } from '../../tools/viewer/safeZip';
import { convertSubtitleToVtt } from '../../tools/viewer/subtitles';
import {
  MAX_TEXT_PREVIEW_BYTES,
  formatJsonSafe,
  parseCsv,
  parseSafeMarkdown,
} from '../../tools/viewer/textFormats';
import { convertDocxToPdf, parseDocxBytes } from '../../tools/viewer/docxParser';
import { parseXlsxBytes } from '../../tools/viewer/xlsxParser';
import {
  destroyPdfDocument,
  extractAllPdfText,
  openPdfDocument,
  renderPdfPageToCanvas,
  type LoadedPdf,
} from '../../tools/pdf/pdfRender';
import { viewerStore, type ViewerItem } from '../../state/viewerWorkspace';
import { pdfStore } from '../../state/pdfWorkspace';
import { store as imageStore } from '../../state/workspace';
import type { ToolRouteId, ViewerToolRouteId } from '../../router';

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

/**
 * Confirmation modal before opening any external link found inside DOCX or Markdown.
 */
function openExternalLinkConfirm(url: string, lang: Language): void {
  const t = getTranslations(lang);
  const backdrop = document.createElement('div');
  backdrop.className = 'ft-select-backdrop';
  backdrop.style.display = 'flex';
  backdrop.style.alignItems = 'center';
  backdrop.style.justifyContent = 'center';
  backdrop.style.padding = '16px';

  const dialog = document.createElement('div');
  dialog.className = 'tool-panel';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.style.maxWidth = '480px';
  dialog.style.width = '100%';

  const title = document.createElement('h2');
  title.className = 'tool-head__title';
  title.style.fontSize = '1.1rem';
  title.textContent = t.viewerLinkConfirmTitle;

  const msg = document.createElement('p');
  msg.className = 'field-hint';
  msg.textContent = t.viewerLinkConfirmBody;

  const urlBox = document.createElement('code');
  urlBox.className = 'viewer-url-box';
  urlBox.textContent = url;

  const actions = document.createElement('div');
  actions.className = 'pdf-apply-row';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn--ghost';
  cancelBtn.textContent = t.closeLabel;

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'btn btn--primary';
  openBtn.append(createIcon('externalLink', 14), document.createTextNode(t.viewerLinkOpenBtn));

  const close = () => backdrop.remove();
  cancelBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  openBtn.addEventListener('click', () => {
    window.open(url, '_blank', 'noopener,noreferrer');
    close();
  });

  actions.append(cancelBtn, openBtn);
  dialog.append(title, msg, urlBox, actions);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  cancelBtn.focus();
}

export function mountViewerWorkspaceView(
  container: HTMLElement,
  toolId: ViewerToolRouteId,
  lang: Language,
  onNavigate: (route: ToolRouteId) => void
): () => void {
  const t = getTranslations(lang);
  let subCleanup: (() => void) | null = null;

  const root = document.createElement('section');
  root.className = 'workspace-view';

  const header = document.createElement('div');
  header.className = 'tool-head';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'back-link';
  backBtn.append(createIcon('arrowLeft', 14), document.createTextNode(t.backToTools));
  backBtn.addEventListener('click', () => onNavigate('home'));

  const title = document.createElement('h1');
  title.className = 'tool-head__title';
  title.textContent = toolId === 'docx-to-pdf' ? t.toolDocxToPdfName : t.toolFileViewerName;

  const desc = document.createElement('p');
  desc.className = 'tool-head__desc';
  desc.textContent = toolId === 'docx-to-pdf' ? t.toolDocxToPdfDesc : t.toolFileViewerDesc;

  header.append(backBtn, title, desc);

  const mainPanel = document.createElement('div');
  mainPanel.className = 'tool-panel';
  const dropWrap = document.createElement('div');

  root.append(header, mainPanel, dropWrap);
  container.replaceChildren(root);

  const renderDropzone = () => {
    dropWrap.replaceChildren();
    const dz = document.createElement('div');
    dz.className = `dropzone${viewerStore.items.length > 0 ? ' dropzone--compact' : ''}`;

    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = toolId === 'file-viewer';
    if (toolId === 'docx-to-pdf') {
      input.accept = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    input.className = 'sr-only';

    const copy = document.createElement('div');
    copy.className = 'dropzone__copy';
    const strong = document.createElement('div');
    strong.className = 'dropzone__title';
    strong.textContent = toolId === 'docx-to-pdf' ? t.docxDropTitle : t.viewerDropTitle;
    const sub = document.createElement('div');
    sub.className = 'dropzone__sub';
    sub.textContent = toolId === 'docx-to-pdf' ? t.docxDropSub : t.viewerDropSub;
    copy.append(strong, sub);

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'btn btn--primary';
    pickBtn.append(createIcon('upload', 15), document.createTextNode(t.homeDropButton));
    pickBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      input.click();
    });

    const handleFiles = async (files: File[]) => {
      if (files.length === 0) return;
      await viewerStore.addFiles(files);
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

    dz.append(input, createIcon('fileText', 22), copy, pickBtn);
    dropWrap.appendChild(dz);
  };

  const renderMain = () => {
    if (subCleanup) {
      subCleanup();
      subCleanup = null;
    }
    mainPanel.replaceChildren();

    if (toolId === 'docx-to-pdf') {
      subCleanup = mountDocxToPdfPanel(mainPanel, lang, onNavigate);
      return;
    }

    const active = viewerStore.activeItem;
    if (!active) {
      const empty = document.createElement('p');
      empty.className = 'field-hint';
      empty.textContent = t.viewerEmptyHint;
      mainPanel.appendChild(empty);
      return;
    }

    // File tabs if multiple files loaded
    if (viewerStore.items.length > 1) {
      const tabs = document.createElement('div');
      tabs.className = 'pdf-file-tabs';
      for (const item of viewerStore.items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn btn--ghost btn--sm${item.id === active.id ? ' is-active' : ''}`;
        b.textContent = item.file.name;
        b.addEventListener('click', () => viewerStore.setActive(item.id));
        tabs.appendChild(b);
      }
      mainPanel.appendChild(tabs);
    }

    const body = document.createElement('div');
    body.className = 'viewer-body';
    mainPanel.appendChild(body);

    subCleanup = renderFilePreview(body, active.file, active.info, lang, onNavigate);
  };

  const renderAll = () => {
    renderMain();
    renderDropzone();
  };

  renderAll();
  const unsub = viewerStore.subscribe(renderAll);

  return () => {
    unsub();
    if (subCleanup) subCleanup();
  };
}

/**
 * Renders any single File safely inside `container`. Also reused for in-memory ZIP entry previews!
 */
function renderFilePreview(
  container: HTMLElement,
  file: File,
  info: ClassifiedFile,
  lang: Language,
  onNavigate: (route: ToolRouteId) => void
): () => void {
  const t = getTranslations(lang);
  const cleanups: Array<() => void> = [];
  const registerCleanup = (fn: () => void) => cleanups.push(fn);

  // File info header bar
  const metaBar = document.createElement('div');
  metaBar.className = 'viewer-meta-bar';
  const nameEl = document.createElement('strong');
  nameEl.className = 'viewer-meta-bar__name';
  nameEl.textContent = file.name;
  const badge = document.createElement('span');
  badge.className = 'mono-badge';
  badge.textContent = `${info.formatLabel} · ${formatBytes(file.size)}`;
  metaBar.append(nameEl, badge);
  container.appendChild(metaBar);

  // 1. PROGRAM FILES -> info only, never executed or previewed
  if (info.kind === 'program') {
    const notice = document.createElement('div');
    notice.className = 'inline-notice';
    notice.append(createIcon('alert', 16), document.createTextNode(t.viewerProgramBlocked));

    const table = document.createElement('div');
    table.className = 'viewer-kv-grid';
    const rows: [string, string][] = [
      [t.viewerFieldName, file.name],
      [t.viewerFieldSize, formatBytes(file.size)],
      [t.viewerFieldType, info.formatLabel],
    ];
    for (const [k, v] of rows) {
      const kl = document.createElement('span');
      kl.className = 'viewer-kv__k';
      kl.textContent = k;
      const vl = document.createElement('span');
      vl.className = 'viewer-kv__v';
      vl.textContent = v;
      table.append(kl, vl);
    }
    container.append(notice, table);
    return () => {};
  }

  // 2. AUDIO PLAYER
  if (info.kind === 'audio') {
    const url = URL.createObjectURL(file);
    registerCleanup(() => URL.revokeObjectURL(url));

    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'metadata';
    audio.src = url;
    audio.className = 'viewer-audio';

    const ctrlRow = document.createElement('div');
    ctrlRow.className = 'redact-toolbar';
    const speedSel = createCustomSelect({
      ariaLabel: t.viewerSpeedLabel,
      value: '1',
      compact: true,
      options: [
        { value: '0.5', label: '0.5×' },
        { value: '0.75', label: '0.75×' },
        { value: '1', label: '1×' },
        { value: '1.25', label: '1.25×' },
        { value: '1.5', label: '1.5×' },
        { value: '2', label: '2×' },
      ],
      onChange: (val) => {
        audio.playbackRate = Number(val);
      },
    });
    registerCleanup(() => speedSel.destroy());

    const errMsg = document.createElement('div');
    errMsg.className = 'inline-notice is-hidden';
    errMsg.append(createIcon('alert', 15), document.createTextNode(t.viewerMediaUnsupported));

    audio.addEventListener('error', () => {
      errMsg.classList.remove('is-hidden');
    });

    ctrlRow.append(speedSel.el);
    container.append(audio, ctrlRow, errMsg);
    return () => cleanups.forEach((fn) => fn());
  }

  // 3. VIDEO PLAYER (speed, fullscreen, SRT/VTT subtitles)
  if (info.kind === 'video') {
    const url = URL.createObjectURL(file);
    registerCleanup(() => URL.revokeObjectURL(url));

    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    video.className = 'viewer-video';

    const ctrlRow = document.createElement('div');
    ctrlRow.className = 'redact-toolbar';

    const speedSel = createCustomSelect({
      ariaLabel: t.viewerSpeedLabel,
      value: '1',
      compact: true,
      options: [
        { value: '0.5', label: '0.5×' },
        { value: '0.75', label: '0.75×' },
        { value: '1', label: '1×' },
        { value: '1.25', label: '1.25×' },
        { value: '1.5', label: '1.5×' },
        { value: '2', label: '2×' },
      ],
      onChange: (val) => {
        video.playbackRate = Number(val);
      },
    });
    registerCleanup(() => speedSel.destroy());

    const fsBtn = document.createElement('button');
    fsBtn.type = 'button';
    fsBtn.className = 'btn btn--ghost btn--sm';
    fsBtn.textContent = t.viewerFullscreen;
    fsBtn.addEventListener('click', () => {
      if (typeof video.requestFullscreen === 'function') {
        void video.requestFullscreen();
      }
    });

    const subInput = document.createElement('input');
    subInput.type = 'file';
    subInput.accept = '.srt,.vtt,text/vtt';
    subInput.className = 'sr-only';

    const subBtn = document.createElement('button');
    subBtn.type = 'button';
    subBtn.className = 'btn btn--ghost btn--sm';
    subBtn.textContent = t.viewerLoadSubtitles;
    subBtn.addEventListener('click', () => subInput.click());

    const subStatus = document.createElement('span');
    subStatus.className = 'mono-badge';
    let subUrl: string | null = null;

    subInput.addEventListener('change', async () => {
      const f = subInput.files?.[0];
      subInput.value = '';
      if (!f) return;
      const raw = await f.text();
      const vtt = convertSubtitleToVtt(raw);
      if (subUrl) URL.revokeObjectURL(subUrl);
      subUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
      registerCleanup(() => {
        if (subUrl) URL.revokeObjectURL(subUrl);
      });
      for (const old of Array.from(video.querySelectorAll('track'))) old.remove();
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = f.name;
      track.src = subUrl;
      track.default = true;
      video.appendChild(track);
      subStatus.textContent = f.name;
    });

    const errMsg = document.createElement('div');
    errMsg.className = 'inline-notice is-hidden';
    errMsg.append(createIcon('alert', 15), document.createTextNode(t.viewerMediaUnsupported));
    video.addEventListener('error', () => errMsg.classList.remove('is-hidden'));

    ctrlRow.append(speedSel.el, fsBtn, subInput, subBtn, subStatus);
    container.append(video, ctrlRow, errMsg);
    return () => cleanups.forEach((fn) => fn());
  }

  // 4. IMAGES (JPG, PNG, WebP, GIF, BMP, AVIF, HEIC)
  if (info.kind === 'image') {
    const stage = document.createElement('div');
    stage.className = 'canvas-stage';
    const dimBadge = document.createElement('span');
    dimBadge.className = 'mono-badge';
    container.append(stage, dimBadge);

    if (info.subKind === 'heic') {
      const status = document.createElement('p');
      status.className = 'field-hint';
      status.textContent = t.statusDecodingHeic;
      stage.appendChild(status);
      void decodeHeicToBitmap(file)
        .then((bmp) => {
          const c = document.createElement('canvas');
          c.width = bmp.width;
          c.height = bmp.height;
          c.className = 'pdf-page-canvas';
          c.getContext('2d')!.drawImage(bmp, 0, 0);
          dimBadge.textContent = `${bmp.width} × ${bmp.height}`;
          bmp.close();
          stage.replaceChildren(c);
        })
        .catch(() => {
          status.textContent = t.errHeicFailed;
        });
    } else {
      const url = URL.createObjectURL(file);
      registerCleanup(() => URL.revokeObjectURL(url));
      const img = document.createElement('img');
      img.src = url;
      img.alt = file.name;
      img.className = 'viewer-img';
      img.addEventListener('load', () => {
        dimBadge.textContent = `${img.naturalWidth} × ${img.naturalHeight}`;
      });
      img.addEventListener('error', () => {
        stage.replaceChildren(
          Object.assign(document.createElement('p'), {
            className: 'field-hint',
            textContent: t.errCorruptImage,
          })
        );
      });
      stage.appendChild(img);
    }

    if (['jpeg', 'png', 'webp', 'heic'].includes(info.subKind ?? '')) {
      const handoff = document.createElement('button');
      handoff.type = 'button';
      handoff.className = 'btn btn--ghost btn--sm';
      handoff.textContent = t.pdfSendToImageTools;
      handoff.addEventListener('click', async () => {
        await imageStore.addFiles([file]);
        onNavigate('compress');
      });
      container.appendChild(handoff);
    }
    return () => cleanups.forEach((fn) => fn());
  }

  // 5. PDF (zoom, search, thumbnails, scripts disabled)
  if (info.kind === 'pdf') {
    let pdfDoc: LoadedPdf | null = null;
    let currentPage = 1;
    let zoom = 1.15;
    let destroyed = false;
    let pageTexts: string[] = [];
    let matchedPages: number[] = [];
    let matchCursor = 0;

    const safeNote = document.createElement('div');
    safeNote.className = 'inline-notice';
    safeNote.append(createIcon('info', 15), document.createTextNode(t.pdfViewSafeNote));

    const bar = document.createElement('div');
    bar.className = 'redact-toolbar';
    const nav = document.createElement('div');
    nav.className = 'btn-group';
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn btn--ghost btn--sm';
    prevBtn.append(createIcon('arrowLeft', 14));
    const pageBadge = document.createElement('span');
    pageBadge.className = 'mono-badge';
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn btn--ghost btn--sm';
    nextBtn.append(createIcon('arrowRight', 14));
    nav.append(prevBtn, pageBadge, nextBtn);

    const zoomGrp = document.createElement('div');
    zoomGrp.className = 'btn-group';
    const zOut = document.createElement('button');
    zOut.type = 'button';
    zOut.className = 'btn btn--ghost btn--sm';
    zOut.append(createIcon('zoomOut', 14));
    const zBadge = document.createElement('span');
    zBadge.className = 'mono-badge';
    zBadge.textContent = '115%';
    const zIn = document.createElement('button');
    zIn.type = 'button';
    zIn.className = 'btn btn--ghost btn--sm';
    zIn.append(createIcon('zoomIn', 14));
    zoomGrp.append(zOut, zBadge, zIn);

    const searchGrp = document.createElement('div');
    searchGrp.className = 'btn-group';
    const sInp = document.createElement('input');
    sInp.type = 'search';
    sInp.className = 'text-input text-input--sm';
    sInp.placeholder = t.pdfSearchPlaceholder;
    const sBadge = document.createElement('span');
    sBadge.className = 'mono-badge';
    const sNext = document.createElement('button');
    sNext.type = 'button';
    sNext.className = 'btn btn--ghost btn--sm';
    sNext.textContent = t.pdfSearchNext;
    sNext.disabled = true;
    searchGrp.append(sInp, sBadge, sNext);

    bar.append(nav, zoomGrp, searchGrp);

    const layout = document.createElement('div');
    layout.className = 'pdf-viewer-layout';
    const thumbStrip = document.createElement('div');
    thumbStrip.className = 'pdf-thumb-strip';
    const stage = document.createElement('div');
    stage.className = 'canvas-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-page-canvas';
    stage.appendChild(canvas);
    layout.append(thumbStrip, stage);
    container.append(safeNote, bar, layout);

    const thumbBtns: HTMLButtonElement[] = [];
    const renderPage = async (p: number) => {
      if (!pdfDoc || destroyed) return;
      currentPage = Math.max(1, Math.min(pdfDoc.numPages, p));
      pageBadge.textContent = `${currentPage} / ${pdfDoc.numPages}`;
      zBadge.textContent = `${Math.round(zoom * 100)}%`;
      prevBtn.disabled = currentPage <= 1;
      nextBtn.disabled = currentPage >= pdfDoc.numPages;
      thumbBtns.forEach((b, i) => b.classList.toggle('is-active', i + 1 === currentPage));
      await renderPdfPageToCanvas(pdfDoc, currentPage, zoom, canvas);
    };

    prevBtn.addEventListener('click', () => void renderPage(currentPage - 1));
    nextBtn.addEventListener('click', () => void renderPage(currentPage + 1));
    zOut.addEventListener('click', () => {
      zoom = Math.max(0.5, Number((zoom - 0.2).toFixed(2)));
      void renderPage(currentPage);
    });
    zIn.addEventListener('click', () => {
      zoom = Math.min(2.4, Number((zoom + 0.2).toFixed(2)));
      void renderPage(currentPage);
    });

    sInp.addEventListener('input', () => {
      const q = sInp.value.trim().toLowerCase();
      if (!q) {
        matchedPages = [];
        sBadge.textContent = '';
        sNext.disabled = true;
        return;
      }
      matchedPages = [];
      for (let i = 0; i < pageTexts.length; i++) {
        if ((pageTexts[i] ?? '').toLowerCase().includes(q)) matchedPages.push(i + 1);
      }
      matchCursor = 0;
      sNext.disabled = matchedPages.length === 0;
      const first = matchedPages[0];
      if (first === undefined) sBadge.textContent = '0';
      else {
        sBadge.textContent = `1 / ${matchedPages.length}`;
        void renderPage(first);
      }
    });
    sNext.addEventListener('click', () => {
      if (matchedPages.length === 0) return;
      matchCursor = (matchCursor + 1) % matchedPages.length;
      const target = matchedPages[matchCursor];
      if (target !== undefined) {
        sBadge.textContent = `${matchCursor + 1} / ${matchedPages.length}`;
        void renderPage(target);
      }
    });

    void file.arrayBuffer().then(async (buf) => {
      try {
        const doc = await openPdfDocument(new Uint8Array(buf));
        if (destroyed) {
          void destroyPdfDocument(doc);
          return;
        }
        pdfDoc = doc;
        await renderPage(1);
        const maxT = Math.min(doc.numPages, 40);
        for (let p = 1; p <= maxT; p++) {
          if (destroyed) return;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `pdf-thumb-btn${p === 1 ? ' is-active' : ''}`;
          const tc = document.createElement('canvas');
          tc.className = 'pdf-thumb-canvas';
          const lbl = document.createElement('span');
          lbl.className = 'mono-badge';
          lbl.textContent = String(p);
          b.append(tc, lbl);
          const idx = p;
          b.addEventListener('click', () => void renderPage(idx));
          thumbBtns.push(b);
          thumbStrip.appendChild(b);
          await renderPdfPageToCanvas(doc, p, 0.25, tc);
        }
        if (!destroyed) pageTexts = await extractAllPdfText(doc);
      } catch {
        stage.replaceChildren(
          Object.assign(document.createElement('p'), {
            className: 'field-hint',
            textContent: t.errNotPdf,
          })
        );
      }
    });

    return () => {
      destroyed = true;
      void destroyPdfDocument(pdfDoc);
    };
  }

  // 6. TEXT & CODE (TXT, MD, CSV, JSON, HTML, SVG, JS, etc. — strictly plain text!)
  if (info.kind === 'text') {
    const safeNote = document.createElement('div');
    safeNote.className = 'inline-notice';
    safeNote.append(createIcon('info', 15), document.createTextNode(t.viewerPlainTextNote));
    container.appendChild(safeNote);

    const contentWrap = document.createElement('div');
    container.appendChild(contentWrap);

    void file
      .slice(0, MAX_TEXT_PREVIEW_BYTES)
      .text()
      .then((raw) => {
        const sub = info.subKind ?? 'txt';
        if (sub === 'csv' || sub === 'tsv') {
          const { rows, truncated } = parseCsv(raw, sub === 'tsv' ? '\t' : ',');
          const tableWrap = document.createElement('div');
          tableWrap.className = 'viewer-table-wrap';
          const table = document.createElement('table');
          table.className = 'viewer-table';
          for (let r = 0; r < rows.length; r++) {
            const tr = document.createElement('tr');
            for (const cell of rows[r]!) {
              const td = document.createElement(r === 0 ? 'th' : 'td');
              td.textContent = cell;
              tr.appendChild(td);
            }
            table.appendChild(tr);
          }
          tableWrap.appendChild(table);
          contentWrap.appendChild(tableWrap);
          if (truncated) {
            const p = document.createElement('p');
            p.className = 'field-hint';
            p.textContent = t.viewerTruncatedNote;
            contentWrap.appendChild(p);
          }
          return;
        }

        if (sub === 'md' || sub === 'markdown') {
          const blocks = parseSafeMarkdown(raw);
          const docBox = document.createElement('div');
          docBox.className = 'viewer-doc';
          for (const b of blocks) {
            if (b.type === 'heading') {
              const h = document.createElement(`h${Math.min(4, b.level + 1)}`);
              h.textContent = b.text;
              docBox.appendChild(h);
            } else if (b.type === 'code') {
              const pre = document.createElement('pre');
              pre.className = 'viewer-code';
              pre.textContent = b.text;
              docBox.appendChild(pre);
            } else if (b.type === 'list') {
              const ul = document.createElement('ul');
              for (const item of b.items) {
                const li = document.createElement('li');
                li.textContent = item;
                ul.appendChild(li);
              }
              docBox.appendChild(ul);
            } else {
              const p = document.createElement('p');
              for (const part of b.parts) {
                if (part.href) {
                  const btn = document.createElement('button');
                  btn.type = 'button';
                  btn.className = 'viewer-link-btn';
                  btn.textContent = part.text;
                  const targetUrl = part.href;
                  btn.addEventListener('click', () => openExternalLinkConfirm(targetUrl, lang));
                  p.appendChild(btn);
                } else {
                  p.appendChild(document.createTextNode(part.text));
                }
              }
              docBox.appendChild(p);
            }
          }
          contentWrap.appendChild(docBox);
          return;
        }

        const pre = document.createElement('pre');
        pre.className = 'viewer-code';
        pre.textContent = sub === 'json' ? formatJsonSafe(raw).formatted : raw;
        contentWrap.appendChild(pre);
      });

    return () => {};
  }

  // 7. DOCX PREVIEW
  if (info.kind === 'docx') {
    const caveat = document.createElement('div');
    caveat.className = 'inline-notice';
    caveat.append(createIcon('info', 15), document.createTextNode(t.viewerDocxCaveat));

    const handoffBtn = document.createElement('button');
    handoffBtn.type = 'button';
    handoffBtn.className = 'btn btn--ghost btn--sm';
    handoffBtn.append(createIcon('filePdf', 14), document.createTextNode(t.toolDocxToPdfName));
    handoffBtn.addEventListener('click', () => onNavigate('docx-to-pdf'));

    const docBox = document.createElement('div');
    docBox.className = 'viewer-doc';

    container.append(caveat, handoffBtn, docBox);

    void file.arrayBuffer().then((buf) => {
      try {
        const parsed = parseDocxBytes(new Uint8Array(buf));
        for (const block of parsed.blocks) {
          if (block.type === 'heading' || block.type === 'paragraph') {
            const el = document.createElement(
              block.type === 'heading' ? `h${block.level + 1}` : 'p'
            );
            if (block.type === 'paragraph' && block.isListItem) {
              el.className = 'viewer-doc__li';
              el.appendChild(document.createTextNode('• '));
            }
            for (const run of block.runs) {
              if (run.href) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'viewer-link-btn';
                btn.textContent = run.text;
                const targetUrl = run.href;
                btn.addEventListener('click', () => openExternalLinkConfirm(targetUrl, lang));
                el.appendChild(btn);
              } else {
                const span = document.createElement('span');
                span.textContent = run.text;
                if (run.bold) span.style.fontWeight = '700';
                if (run.italic) span.style.fontStyle = 'italic';
                if (run.underline) span.style.textDecoration = 'underline';
                el.appendChild(span);
              }
            }
            docBox.appendChild(el);
          } else if (block.type === 'table') {
            const tw = document.createElement('div');
            tw.className = 'viewer-table-wrap';
            const tbl = document.createElement('table');
            tbl.className = 'viewer-table';
            for (let r = 0; r < block.rows.length; r++) {
              const tr = document.createElement('tr');
              for (const c of block.rows[r]!) {
                const td = document.createElement(r === 0 ? 'th' : 'td');
                td.textContent = c;
                tr.appendChild(td);
              }
              tbl.appendChild(tr);
            }
            tw.appendChild(tbl);
            docBox.appendChild(tw);
          } else if (block.type === 'image') {
            const copy = new Uint8Array(block.bytes.byteLength);
            copy.set(block.bytes);
            const url = URL.createObjectURL(new Blob([copy], { type: block.mime }));
            registerCleanup(() => URL.revokeObjectURL(url));
            const img = document.createElement('img');
            img.src = url;
            img.alt = '';
            img.className = 'viewer-img';
            docBox.appendChild(img);
          }
        }
      } catch {
        docBox.textContent = t.viewerDocParseError;
      }
    });

    return () => cleanups.forEach((fn) => fn());
  }

  // 8. XLSX PREVIEW
  if (info.kind === 'xlsx') {
    const caveat = document.createElement('div');
    caveat.className = 'inline-notice';
    caveat.append(createIcon('info', 15), document.createTextNode(t.viewerXlsxCaveat));

    const bar = document.createElement('div');
    bar.className = 'redact-toolbar';
    const tableWrap = document.createElement('div');
    tableWrap.className = 'viewer-table-wrap';

    container.append(caveat, bar, tableWrap);

    void file.arrayBuffer().then((buf) => {
      try {
        const parsed = parseXlsxBytes(new Uint8Array(buf));
        if (parsed.sheets.length === 0) {
          tableWrap.textContent = t.viewerDocParseError;
          return;
        }
        const renderSheet = (idx: number) => {
          const sheet = parsed.sheets[idx];
          if (!sheet) return;
          tableWrap.replaceChildren();
          const tbl = document.createElement('table');
          tbl.className = 'viewer-table';
          for (let r = 0; r < sheet.rows.length; r++) {
            const tr = document.createElement('tr');
            for (const val of sheet.rows[r]!) {
              const td = document.createElement(r === 0 ? 'th' : 'td');
              td.textContent = val;
              tr.appendChild(td);
            }
            tbl.appendChild(tr);
          }
          tableWrap.appendChild(tbl);
        };

        const sheetSel = createCustomSelect({
          ariaLabel: t.viewerSheetLabel,
          value: '0',
          options: parsed.sheets.map((s, i) => ({ value: String(i), label: s.name })),
          onChange: (v) => renderSheet(Number(v)),
        });
        registerCleanup(() => sheetSel.destroy());
        bar.appendChild(sheetSel.el);
        renderSheet(0);
      } catch {
        tableWrap.textContent = t.viewerDocParseError;
      }
    });

    return () => cleanups.forEach((fn) => fn());
  }

  // 9. ZIP VIEWER (list + in-memory preview, ZIP-bomb protected)
  if (info.kind === 'zip') {
    const listWrap = document.createElement('div');
    listWrap.className = 'file-list';
    const previewWrap = document.createElement('div');
    previewWrap.className = 'viewer-zip-preview';
    container.append(listWrap, previewWrap);

    let entryCleanup: (() => void) | null = null;
    registerCleanup(() => entryCleanup?.());

    void file.arrayBuffer().then((buf) => {
      try {
        const res = safeUnzip(new Uint8Array(buf));
        const filesOnly = res.entries.filter((e) => !e.isDir);
        if (filesOnly.length === 0) {
          listWrap.textContent = t.viewerZipEmpty;
          return;
        }
        for (const entry of filesOnly) {
          const row = document.createElement('div');
          row.className = 'file-card';
          const body = document.createElement('div');
          body.className = 'file-card__body';
          const nm = document.createElement('div');
          nm.className = 'file-card__name';
          nm.textContent = entry.path;
          const mt = document.createElement('div');
          mt.className = 'file-card__meta';
          mt.textContent = formatBytes(entry.size);
          body.append(nm, mt);

          const prevBtn = document.createElement('button');
          prevBtn.type = 'button';
          prevBtn.className = 'btn btn--ghost btn--sm';
          prevBtn.append(createIcon('eye', 14), document.createTextNode(t.scanPreviewBtn));
          prevBtn.addEventListener('click', () => {
            entryCleanup?.();
            previewWrap.replaceChildren();
            const copy = new Uint8Array(entry.data.byteLength);
            copy.set(entry.data);
            const entryInfo = classifyFileBytes(entry.path, copy.subarray(0, 4096));
            const virtFile = new File([copy], entry.path.split('/').pop() || entry.path, {
              type: entryInfo.mimeHint,
            });
            entryCleanup = renderFilePreview(previewWrap, virtFile, entryInfo, lang, onNavigate);
          });

          row.append(body, prevBtn);
          listWrap.appendChild(row);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const notice = document.createElement('div');
        notice.className = 'status-banner status-banner--err';
        notice.append(
          createIcon('alert', 16),
          document.createTextNode(
            msg === 'ZIP_BOMB_DETECTED' || msg === 'ZIP_TOO_MANY_ENTRIES'
              ? t.viewerZipBombBlocked
              : t.viewerDocParseError
          )
        );
        listWrap.appendChild(notice);
      }
    });

    return () => cleanups.forEach((fn) => fn());
  }

  // 10. UNKNOWN BINARY
  const unknownNote = document.createElement('div');
  unknownNote.className = 'inline-notice';
  unknownNote.append(createIcon('info', 16), document.createTextNode(t.viewerUnsupportedFormat));
  container.appendChild(unknownNote);
  return () => {};
}

/* ===========================
 * WORD (DOCX) TO PDF PANEL
 * =========================== */
function mountDocxToPdfPanel(
  container: HTMLElement,
  lang: Language,
  onNavigate: (route: ToolRouteId) => void
): () => void {
  const t = getTranslations(lang);

  const limitsNotice = document.createElement('div');
  limitsNotice.className = 'inline-notice';
  limitsNotice.append(createIcon('info', 16), document.createTextNode(t.docxToPdfLimitsNotice));
  container.appendChild(limitsNotice);

  const docxItem: ViewerItem | undefined = viewerStore.items.find(
    (i) => i.info.kind === 'docx'
  );

  if (!docxItem) {
    const empty = document.createElement('p');
    empty.className = 'field-hint';
    empty.textContent = t.docxEmptyHint;
    container.appendChild(empty);
    return () => {};
  }

  const infoRow = document.createElement('div');
  infoRow.className = 'file-card';
  const body = document.createElement('div');
  body.className = 'file-card__body';
  const nm = document.createElement('div');
  nm.className = 'file-card__name';
  nm.textContent = docxItem.file.name;
  const mt = document.createElement('div');
  mt.className = 'file-card__meta';
  mt.textContent = formatBytes(docxItem.file.size);
  body.append(nm, mt);
  infoRow.appendChild(body);

  const applyRow = document.createElement('div');
  applyRow.className = 'pdf-apply-row';

  const convertBtn = document.createElement('button');
  convertBtn.type = 'button';
  convertBtn.className = 'btn btn--primary';
  convertBtn.append(createIcon('filePdf', 15), document.createTextNode(t.docxConvertBtn));

  const statusEl = document.createElement('span');
  statusEl.className = 'field-hint';

  const resultRow = document.createElement('div');
  resultRow.className = 'pdf-apply-row is-hidden';

  let outPdfBytes: Uint8Array | null = null;
  const outName = `${sanitizeBaseName(docxItem.file.name.replace(/\.docx$/i, ''))}.pdf`;

  const dlBtn = document.createElement('button');
  dlBtn.type = 'button';
  dlBtn.className = 'btn btn--success';
  dlBtn.append(createIcon('download', 15), document.createTextNode(t.pdfDownloadBtn));
  dlBtn.addEventListener('click', () => {
    if (!outPdfBytes) return;
    const copy = new Uint8Array(outPdfBytes.byteLength);
    copy.set(outPdfBytes);
    triggerBlobDownload(new Blob([copy], { type: 'application/pdf' }), outName);
  });

  const viewPdfBtn = document.createElement('button');
  viewPdfBtn.type = 'button';
  viewPdfBtn.className = 'btn btn--ghost';
  viewPdfBtn.append(createIcon('eye', 15), document.createTextNode(t.toolPdfViewName));
  viewPdfBtn.addEventListener('click', () => onNavigate('pdf-view'));

  resultRow.append(dlBtn, viewPdfBtn);

  convertBtn.addEventListener('click', async () => {
    convertBtn.disabled = true;
    statusEl.textContent = t.statusProcessing;
    try {
      const bytes = new Uint8Array(await docxItem.file.arrayBuffer());
      outPdfBytes = await convertDocxToPdf(bytes);
      await pdfStore.addGeneratedPdf(outName, outPdfBytes, t.toolDocxToPdfName);
      statusEl.textContent = t.pdfCreatedDone;
      resultRow.classList.remove('is-hidden');
    } catch {
      statusEl.textContent = t.viewerDocParseError;
    } finally {
      convertBtn.disabled = false;
    }
  });

  applyRow.append(convertBtn, statusEl);
  container.append(infoRow, applyRow, resultRow);
  return () => {};
}
