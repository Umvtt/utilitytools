import { translations, type Locale } from '../i18n/translations';
import type { ImageToolRouteId, ToolRouteId } from '../router';
import type { PipelineStep, WorkspaceStore } from '../state/workspace';
import {
  SLIDER_STEPS,
  bytesToSliderPos,
  computeRealisticMinBytes,
  estimateResizeOutcome,
  estimateTargetSizeOutcome,
  sliderPosToBytes,
} from '../tools/image-studio/sliderMath';
import type { FormatChoice } from '../tools/image-studio/types';
import { createSafeZipBlob } from '../tools/image-studio/zipPackager';
import { launchCelebration } from '../ui/celebration';
import { formatBytes } from '../ui/formatBytes';
import { createIcon } from '../ui/icons';
import type { ToastManager } from '../ui/toast';
import { openCompareModal } from './CompareModal';
import { CropCanvasEditor, type CropState } from './CropCanvas';
import { TOOL_CATALOG } from './HomeView';
import { RedactCanvasEditor } from './RedactCanvas';

const NEXT_SUGGESTIONS: Record<ImageToolRouteId, Array<Exclude<ToolRouteId, 'home'>>> = {
  redact: ['crop', 'resize', 'compress', 'images-to-pdf'],
  crop: ['resize', 'compress', 'convert', 'images-to-pdf'],
  resize: ['compress', 'convert', 'metadata', 'images-to-pdf'],
  compress: ['convert', 'redact', 'metadata', 'images-to-pdf'],
  convert: ['compress', 'resize', 'metadata', 'images-to-pdf'],
  metadata: ['compress', 'convert', 'redact', 'images-to-pdf'],
};

export function mountToolWorkspaceView(params: {
  container: HTMLElement;
  toolId: ImageToolRouteId;
  locale: Locale;
  store: WorkspaceStore;
  toast: ToastManager;
  onNavigate: (route: ToolRouteId) => void;
}): () => void {
  const { container, toolId, locale, store, toast, onNavigate } = params;
  const t = translations[locale];
  const toolDef = TOOL_CATALOG.find((x) => x.id === toolId)!;
  container.replaceChildren();

  const wrap = document.createElement('div');
  wrap.className = 'view-enter';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '20px';

  let activeFileId: string | null = store.getValidFiles()[0]?.id ?? null;
  let redactEditor: RedactCanvasEditor | null = null;
  let lastBatchState: 'none' | 'done' | 'partial' | 'cancelled' = 'none';

  // Header
  const header = document.createElement('div');
  header.className = 'tool-header';
  const headerLeft = document.createElement('div');
  headerLeft.className = 'tool-header__left';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'back-link';
  backBtn.append(createIcon('arrowLeft', 15), document.createTextNode(t.backToTools));
  backBtn.addEventListener('click', () => onNavigate('home'));

  const title = document.createElement('h1');
  title.className = 'tool-title';
  title.textContent = t[toolDef.nameKey];

  const sub = document.createElement('p');
  sub.className = 'tool-sub';
  sub.textContent = t[toolDef.descKey];

  headerLeft.append(backBtn, title, sub);
  header.appendChild(headerLeft);

  // Connected Pipeline Bar
  const pipelineBar = document.createElement('section');
  pipelineBar.className = 'pipeline-bar';

  // Tool Controls Surface
  const toolSurface = document.createElement('section');
  toolSurface.className = 'work-surface';

  // Shared Dropzone
  const dropzone = document.createElement('div');
  dropzone.className = 'dropzone';
  dropzone.tabIndex = 0;
  dropzone.setAttribute('role', 'button');
  const dropIcon = document.createElement('span');
  dropIcon.className = 'dropzone__icon';
  dropIcon.appendChild(createIcon('upload', 20));
  const dropText = document.createElement('div');
  dropText.className = 'dropzone__text';
  const dropTitle = document.createElement('p');
  dropTitle.className = 'dropzone__title';
  dropTitle.textContent = t.pipelineDropHere;
  const dropSub = document.createElement('p');
  dropSub.className = 'dropzone__sub';
  dropSub.textContent = t.pipelineDropFormats;
  dropText.append(dropTitle, dropSub);
  const pickBtn = document.createElement('button');
  pickBtn.type = 'button';
  pickBtn.className = 'btn btn--ghost btn--sm';
  pickBtn.append(createIcon('plus', 15), document.createTextNode(t.pipelineAddFiles));
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.multiple = true;
  fileInput.accept =
    'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,.jpg,.jpeg,.png,.webp';
  fileInput.className = 'sr-only-input';
  fileInput.tabIndex = -1;
  dropzone.append(dropIcon, dropText, pickBtn, fileInput);

  const openPicker = () => {
    if (store.isProcessing) return;
    fileInput.value = '';
    fileInput.click();
  };
  dropzone.addEventListener('click', (e) => {
    if (e.target !== fileInput) openPicker();
  });
  pickBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPicker();
  });
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  });
  fileInput.addEventListener('change', async () => {
    if (fileInput.files && fileInput.files.length > 0) {
      const res = await store.addFiles(Array.from(fileInput.files));
      if (res.batchError) {
        toast.show(
          res.batchError === 'batch_too_many' ? t.errBatchTooMany : t.errBatchTooLarge,
          'error'
        );
      }
      if (!activeFileId) activeFileId = store.getValidFiles()[0]?.id ?? null;
      renderToolControls();
    }
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
    if (files.length > 0) {
      const res = await store.addFiles(files);
      if (res.batchError) {
        toast.show(
          res.batchError === 'batch_too_many' ? t.errBatchTooMany : t.errBatchTooLarge,
          'error'
        );
      }
      if (!activeFileId) activeFileId = store.getValidFiles()[0]?.id ?? null;
      renderToolControls();
    }
  });

  // Action bar + summary + file list
  const summaryEl = document.createElement('div');
  summaryEl.className = 'alert-bar alert-bar--success is-hidden';
  summaryEl.setAttribute('role', 'status');
  summaryEl.setAttribute('aria-live', 'polite');

  const actionBar = document.createElement('div');
  actionBar.className = 'action-bar action-bar--sticky';

  const leftActs = document.createElement('div');
  leftActs.className = 'btn-group';

  const runBtn = document.createElement('button');
  runBtn.type = 'button';
  runBtn.className = 'btn btn--primary';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn--danger is-hidden';
  cancelBtn.append(createIcon('stop', 14), document.createTextNode(t.pipelineCancel));
  cancelBtn.addEventListener('click', () => {
    store.cancel();
    lastBatchState = 'cancelled';
  });

  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.className = 'btn btn--success is-hidden';

  leftActs.append(runBtn, cancelBtn, downloadBtn);

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn--ghost btn--sm';
  clearBtn.textContent = t.pipelineClearFiles;
  clearBtn.addEventListener('click', () => {
    const snap = store.clearAllFiles();
    if (snap.length === 0) return;
    activeFileId = null;
    lastBatchState = 'none';
    renderToolControls();
    toast.show(t.undoCleared, {
      actionLabel: t.undoLabel,
      onAction: () => {
        store.restoreFiles(snap);
        activeFileId = store.getValidFiles()[0]?.id ?? null;
        renderToolControls();
      },
      onExpire: () => store.revokeFileUrls(snap.map((s) => s.file)),
    });
  });

  actionBar.append(leftActs, clearBtn);

  const fileListEl = document.createElement('ul');
  fileListEl.className = 'file-list';

  // Helper: trigger download
  const triggerDownload = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  downloadBtn.addEventListener('click', async () => {
    const ready = store.getReadyFiles();
    if (ready.length === 0) return;
    if (ready.length === 1) {
      const r = ready[0]!.result!;
      triggerDownload(r.blob, r.outputName);
      return;
    }
    downloadBtn.disabled = true;
    try {
      const zip = await createSafeZipBlob(
        ready.map((f) => ({ name: f.result!.outputName, blob: f.result!.blob }))
      );
      triggerDownload(zip, 'file-toolbox-images.zip');
    } finally {
      downloadBtn.disabled = false;
    }
  });

  // Helper: run current tool + entire chain from original
  const executeChain = async () => {
    if (toolId === 'metadata') {
      store.upsertStep({ tool: 'metadata' });
    }
    lastBatchState = 'none';
    await store.runPipeline((ok, failed) => {
      if (store.isCancelled) {
        lastBatchState = 'cancelled';
      } else if (ok > 0 && failed === 0) {
        lastBatchState = 'done';
        launchCelebration();
      } else {
        lastBatchState = 'partial';
      }
      renderDynamicState();
    });
  };

  runBtn.addEventListener('click', () => void executeChain());

  // Format step label for pipeline bar
  const formatStepLabel = (step: PipelineStep): string => {
    switch (step.tool) {
      case 'redact': {
        const total = store.files.reduce((s, f) => s + f.redactRegions.length, 0);
        return `${t.toolRedactName} (${total})`;
      }
      case 'crop':
        return `${t.toolCropName}${step.rotation ? ` ${step.rotation}°` : ''}`;
      case 'resize':
        return `${t.toolResizeName} ${step.maxWidthPx}px`;
      case 'compress':
        return step.targetBytes
          ? `${t.toolCompressName} ≤ ${formatBytes(step.targetBytes)}`
          : `${t.toolCompressName} (${Math.round(step.quality * 100)}%)`;
      case 'convert':
        return `${t.toolConvertName} ${step.format === 'keep' ? '' : step.format.replace('image/', '').toUpperCase()}`.trim();
      case 'metadata':
        return t.toolMetadataName;
    }
  };

  const renderPipelineBar = () => {
    pipelineBar.replaceChildren();
    const valid = store.getValidFiles();
    pipelineBar.classList.toggle('is-hidden', valid.length === 0);
    if (valid.length === 0) return;

    const top = document.createElement('div');
    top.className = 'pipeline-bar__top';

    const label = document.createElement('span');
    label.className = 'pipeline-label';
    label.textContent = `${t.pipelineTitle} · ${valid.length} ${valid.length === 1 ? t.fileWord : t.filesWord}`;

    const undoRedo = document.createElement('div');
    undoRedo.className = 'btn-group';
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'btn btn--ghost btn--sm';
    undoBtn.disabled = !store.canUndo || store.isProcessing;
    undoBtn.append(createIcon('undo', 14), document.createTextNode(t.pipelineUndo));
    undoBtn.addEventListener('click', () => {
      store.undoStep();
      renderToolControls();
    });

    const redoBtn = document.createElement('button');
    redoBtn.type = 'button';
    redoBtn.className = 'btn btn--ghost btn--sm';
    redoBtn.disabled = !store.canRedo || store.isProcessing;
    redoBtn.append(createIcon('redo', 14), document.createTextNode(t.pipelineRedo));
    redoBtn.addEventListener('click', () => {
      store.redoStep();
      renderToolControls();
    });

    undoRedo.append(undoBtn, redoBtn);
    top.append(label, undoRedo);

    const stepsRow = document.createElement('div');
    stepsRow.className = 'pipeline-steps';

    const origChip = document.createElement('span');
    origChip.className = 'step-chip step-chip--orig';
    const totalBytes = valid.reduce((s, f) => s + f.originalBytes, 0);
    origChip.textContent = `${t.pipelineOriginal} (${formatBytes(totalBytes)})`;
    stepsRow.appendChild(origChip);

    for (const step of store.steps) {
      const sep = document.createElement('span');
      sep.className = 'step-sep';
      sep.textContent = '/';
      const chip = document.createElement('span');
      chip.className = 'step-chip';
      const txt = document.createElement('span');
      txt.textContent = formatStepLabel(step);
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'step-chip__rm';
      rm.setAttribute('aria-label', t.pipelineRemoveStep);
      rm.appendChild(createIcon('close', 13));
      rm.disabled = store.isProcessing;
      rm.addEventListener('click', () => {
        store.removeStep(step.id);
        renderToolControls();
      });
      chip.append(txt, rm);
      stepsRow.append(sep, chip);
    }

    // "Next: ..." quick-send strip to chain into another tool without downloading/re-uploading
    const nextStrip = document.createElement('div');
    nextStrip.className = 'next-strip';
    const nextLbl = document.createElement('span');
    nextLbl.className = 'next-label';
    nextLbl.textContent = t.pipelineNext;
    nextStrip.appendChild(nextLbl);

    for (const nextId of NEXT_SUGGESTIONS[toolId]) {
      const def = TOOL_CATALOG.find((x) => x.id === nextId)!;
      const nb = document.createElement('button');
      nb.type = 'button';
      nb.className = 'next-btn';
      nb.append(createIcon(def.icon, 14), document.createTextNode(t[def.nameKey]));
      nb.addEventListener('click', () => onNavigate(nextId));
      nextStrip.appendChild(nb);
    }

    pipelineBar.append(top, stepsRow, nextStrip);
  };

  // Render tool-specific controls
  const renderToolControls = () => {
    redactEditor?.destroy();
    redactEditor = null;
    toolSurface.replaceChildren();

    const valid = store.getValidFiles();
    const refLargest = valid.length
      ? valid.reduce((a, b) => (b.originalBytes > a.originalBytes ? b : a))
      : null;

    if (toolId === 'compress') {
      const existing = store.steps.find((s) => s.tool === 'compress');
      let quality = existing && existing.tool === 'compress' ? existing.quality : 0.85;
      let targetBytes: number | null =
        existing && existing.tool === 'compress'
          ? existing.targetBytes
          : refLargest
            ? Math.round(refLargest.originalBytes * 0.5)
            : null;
      let unit: 'kb' | 'mb' = targetBytes && targetBytes >= 1048576 ? 'mb' : 'kb';

      const maxB = refLargest?.originalBytes ?? 1024 * 1024;
      const minB = computeRealisticMinBytes(maxB);

      const topRow = document.createElement('div');
      topRow.className = 'setting-row';
      const lbl = document.createElement('label');
      lbl.className = 'setting-label';
      lbl.htmlFor = 'ft-compress-slider';
      lbl.textContent = t.targetSizeLabel;

      const exactGroup = document.createElement('div');
      exactGroup.className = 'exact-input-group';
      const exactInput = document.createElement('input');
      exactInput.type = 'number';
      exactInput.min = '1';
      exactInput.step = 'any';
      exactInput.className = 'text-input text-input--compact';
      exactInput.disabled = !refLargest;
      const unitSelect = document.createElement('select');
      unitSelect.className = 'select-input';
      unitSelect.disabled = !refLargest;
      unitSelect.append(
        Object.assign(document.createElement('option'), { value: 'kb', textContent: 'KB' }),
        Object.assign(document.createElement('option'), { value: 'mb', textContent: 'MB' })
      );
      unitSelect.value = unit;
      exactGroup.append(exactInput, unitSelect);
      topRow.append(lbl, exactGroup);

      const slider = document.createElement('input');
      slider.id = 'ft-compress-slider';
      slider.type = 'range';
      slider.min = '0';
      slider.max = String(SLIDER_STEPS);
      slider.className = 'ft-slider';
      slider.disabled = !refLargest || targetBytes === null;

      const bounds = document.createElement('div');
      bounds.className = 'slider-bounds';
      bounds.append(
        Object.assign(document.createElement('span'), { textContent: refLargest ? formatBytes(minB) : '—' }),
        Object.assign(document.createElement('span'), { textContent: refLargest ? formatBytes(maxB) : '—' })
      );

      const shortcuts = document.createElement('div');
      shortcuts.className = 'btn-group';
      const estBar = document.createElement('div');
      estBar.className = refLargest ? 'estimate-bar' : 'estimate-bar is-hidden';
      const makeEst = (label: string) => {
        const c = document.createElement('div');
        c.className = 'estimate-cell';
        const l = document.createElement('span');
        l.className = 'estimate-cell__label';
        l.textContent = label;
        const v = document.createElement('span');
        v.className = 'estimate-cell__val';
        c.append(l, v);
        return { c, v };
      };
      const eSize = makeEst(t.estSize);
      const eSaved = makeEst(t.estSaved);
      const eDims = makeEst(t.estDims);
      estBar.append(eSize.c, eSaved.c, eDims.c);

      const syncUI = (commit: boolean) => {
        if (refLargest && targetBytes !== null) {
          targetBytes = Math.max(minB, Math.min(maxB, targetBytes));
          const pos = bytesToSliderPos(targetBytes, minB, maxB);
          slider.disabled = false;
          slider.value = String(pos);
          slider.style.setProperty('--slider-pct', `${(pos / 10).toFixed(1)}%`);
          unit = targetBytes >= 1048576 ? 'mb' : 'kb';
          unitSelect.value = unit;
          exactInput.value =
            unit === 'mb'
              ? (targetBytes / 1048576).toFixed(2)
              : String(Math.round(targetBytes / 1024));
        } else {
          slider.disabled = true;
          slider.style.setProperty('--slider-pct', refLargest ? '100%' : '0%');
          exactInput.value = '';
        }

        if (refLargest) {
          const est = estimateTargetSizeOutcome({
            originalBytes: refLargest.originalBytes,
            originalWidth: refLargest.originalWidth,
            originalHeight: refLargest.originalHeight,
            targetBytes,
            format: 'keep',
            quality,
          });
          eSize.v.textContent = `~${formatBytes(est.estimatedBytes)}`;
          eSaved.v.textContent = est.estimatedSavingsPct > 0 ? `~${est.estimatedSavingsPct}%` : '0%';
          eDims.v.textContent =
            est.estimatedWidth && est.estimatedHeight
              ? `${est.estimatedWidth}×${est.estimatedHeight}`
              : '—';
        }
        if (commit && refLargest) {
          store.upsertStep({ tool: 'compress', targetBytes, quality });
        }
      };

      for (const key of ['25', '50', '75', 'off'] as const) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'preset-chip';
        chip.disabled = !refLargest;
        chip.textContent = key === 'off' ? t.targetSizeOff : `${key}%`;
        chip.addEventListener('click', () => {
          targetBytes = key === 'off' ? null : Math.round(maxB * (Number(key) / 100));
          syncUI(true);
        });
        shortcuts.appendChild(chip);
      }

      slider.addEventListener('input', () => {
        targetBytes = sliderPosToBytes(Number(slider.value), minB, maxB);
        syncUI(false);
      });
      slider.addEventListener('change', () => syncUI(true));
      exactInput.addEventListener('change', () => {
        const v = Number(exactInput.value);
        if (!Number.isFinite(v) || v <= 0) return;
        targetBytes = Math.round(v * (unitSelect.value === 'mb' ? 1048576 : 1024));
        syncUI(true);
      });
      unitSelect.addEventListener('change', () => {
        unit = unitSelect.value === 'mb' ? 'mb' : 'kb';
        if (targetBytes) {
          exactInput.value =
            unit === 'mb'
              ? (targetBytes / 1048576).toFixed(2)
              : String(Math.round(targetBytes / 1024));
        }
      });

      const hint = document.createElement('p');
      hint.className = 'setting-hint';
      hint.textContent = refLargest ? t.targetSizeHint : t.targetSizeDisabledHint;

      toolSurface.append(topRow, slider, bounds, shortcuts, estBar, hint);
      syncUI(false);
    } else if (toolId === 'convert') {
      const existing = store.steps.find((s) => s.tool === 'convert');
      let fmt: FormatChoice = existing && existing.tool === 'convert' ? existing.format : 'image/webp';
      let quality = existing && existing.tool === 'convert' ? existing.quality : 0.85;

      const lbl = document.createElement('span');
      lbl.className = 'setting-label';
      lbl.textContent = t.formatLabel;

      const group = document.createElement('div');
      group.className = 'btn-group';
      const choices: Array<{ id: FormatChoice; label: string }> = [
        { id: 'keep', label: t.formatKeep },
        { id: 'image/jpeg', label: t.formatJpeg },
        { id: 'image/png', label: t.formatPng },
        { id: 'image/webp', label: t.formatWebp },
      ];
      const btns = new Map<FormatChoice, HTMLButtonElement>();
      for (const c of choices) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'seg-btn';
        b.textContent = c.label;
        b.setAttribute('aria-pressed', String(c.id === fmt));
        b.addEventListener('click', () => {
          fmt = c.id;
          for (const [k, btn] of btns) btn.setAttribute('aria-pressed', String(k === fmt));
          store.upsertStep({ tool: 'convert', format: fmt, quality });
        });
        btns.set(c.id, b);
        group.appendChild(b);
      }

      const qRow = document.createElement('div');
      qRow.className = 'setting-row';
      const qLbl = document.createElement('label');
      qLbl.className = 'setting-label';
      qLbl.htmlFor = 'ft-convert-q';
      qLbl.textContent = `${t.qualityLabel}: ${Math.round(quality * 100)}%`;
      const qSlider = document.createElement('input');
      qSlider.id = 'ft-convert-q';
      qSlider.type = 'range';
      qSlider.min = '25';
      qSlider.max = '100';
      qSlider.value = String(Math.round(quality * 100));
      qSlider.className = 'ft-slider';
      qSlider.style.setProperty('--slider-pct', `${((quality * 100 - 25) / 75) * 100}%`);
      qSlider.addEventListener('input', () => {
        const v = Number(qSlider.value);
        quality = v / 100;
        qLbl.textContent = `${t.qualityLabel}: ${v}%`;
        qSlider.style.setProperty('--slider-pct', `${((v - 25) / 75) * 100}%`);
      });
      qSlider.addEventListener('change', () => {
        store.upsertStep({ tool: 'convert', format: fmt, quality });
      });
      qRow.append(qLbl);

      const hint = document.createElement('p');
      hint.className = 'setting-hint';
      hint.textContent = t.convertHint;

      toolSurface.append(lbl, group, qRow, qSlider, hint);
    } else if (toolId === 'resize') {
      const withDims = valid.filter((f) => f.originalWidth !== null);
      const widest = withDims.length
        ? withDims.reduce((a, b) => ((b.originalWidth ?? 0) > (a.originalWidth ?? 0) ? b : a))
        : null;
      const maxW = widest?.originalWidth ?? 1600;
      const minW = Math.min(64, maxW);
      const existing = store.steps.find((s) => s.tool === 'resize');
      let curW = existing && existing.tool === 'resize' ? Math.min(maxW, existing.maxWidthPx) : maxW;

      const topRow = document.createElement('div');
      topRow.className = 'setting-row';
      const lbl = document.createElement('label');
      lbl.className = 'setting-label';
      lbl.htmlFor = 'ft-resize-w';
      lbl.textContent = t.resizeWidthLabel;
      const exactGroup = document.createElement('div');
      exactGroup.className = 'exact-input-group';
      const exactInput = document.createElement('input');
      exactInput.type = 'number';
      exactInput.min = String(minW);
      exactInput.max = String(maxW);
      exactInput.className = 'text-input text-input--compact';
      exactInput.disabled = !widest;
      exactGroup.append(exactInput, Object.assign(document.createElement('span'), { textContent: 'px' }));
      topRow.append(lbl, exactGroup);

      const slider = document.createElement('input');
      slider.id = 'ft-resize-w';
      slider.type = 'range';
      slider.min = String(minW);
      slider.max = String(maxW);
      slider.className = 'ft-slider';
      slider.disabled = !widest;

      const bounds = document.createElement('div');
      bounds.className = 'slider-bounds';
      bounds.append(
        Object.assign(document.createElement('span'), { textContent: widest ? `${minW} px` : '—' }),
        Object.assign(document.createElement('span'), { textContent: widest ? `${maxW} px` : '—' })
      );

      const shortcuts = document.createElement('div');
      shortcuts.className = 'btn-group';
      const estBar = document.createElement('div');
      estBar.className = widest ? 'estimate-bar' : 'estimate-bar is-hidden';
      const makeEst = (label: string) => {
        const c = document.createElement('div');
        c.className = 'estimate-cell';
        const l = document.createElement('span');
        l.className = 'estimate-cell__label';
        l.textContent = label;
        const v = document.createElement('span');
        v.className = 'estimate-cell__val';
        c.append(l, v);
        return { c, v };
      };
      const eSize = makeEst(t.estSize);
      const eSaved = makeEst(t.estSaved);
      const eDims = makeEst(t.estDims);
      estBar.append(eSize.c, eSaved.c, eDims.c);

      const syncResize = (commit: boolean) => {
        if (!widest) return;
        curW = Math.max(minW, Math.min(maxW, Math.round(curW)));
        slider.value = String(curW);
        exactInput.value = String(curW);
        const pct = maxW > minW ? ((curW - minW) / (maxW - minW)) * 100 : 100;
        slider.style.setProperty('--slider-pct', `${pct.toFixed(1)}%`);
        const est = estimateResizeOutcome({
          originalBytes: widest.originalBytes,
          originalWidth: widest.originalWidth!,
          originalHeight: widest.originalHeight!,
          maxWidth: curW,
          format: 'keep',
          quality: 0.85,
        });
        eSize.v.textContent = `~${formatBytes(est.estimatedBytes)}`;
        eSaved.v.textContent = est.estimatedSavingsPct > 0 ? `~${est.estimatedSavingsPct}%` : '0%';
        eDims.v.textContent = `${est.estimatedWidth}×${est.estimatedHeight}`;
        if (commit) store.upsertStep({ tool: 'resize', maxWidthPx: curW });
      };

      for (const pct of [25, 50, 75, 100]) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'preset-chip';
        chip.disabled = !widest;
        chip.textContent = pct === 100 ? t.resizeOriginal : `${pct}%`;
        chip.addEventListener('click', () => {
          curW = Math.round(maxW * (pct / 100));
          syncResize(true);
        });
        shortcuts.appendChild(chip);
      }

      slider.addEventListener('input', () => {
        curW = Number(slider.value);
        syncResize(false);
      });
      slider.addEventListener('change', () => syncResize(true));
      exactInput.addEventListener('change', () => {
        const v = Number(exactInput.value);
        if (Number.isFinite(v) && v > 0) {
          curW = v;
          syncResize(true);
        }
      });

      const hint = document.createElement('p');
      hint.className = 'setting-hint';
      hint.textContent = widest ? t.resizeHint : t.resizeDisabledHint;

      toolSurface.append(topRow, slider, bounds, shortcuts, estBar, hint);
      syncResize(false);
    } else if (toolId === 'crop' || toolId === 'redact') {
      if (valid.length === 0) {
        const hint = document.createElement('p');
        hint.className = 'setting-hint';
        hint.textContent = t.pipelineDropHere;
        toolSurface.appendChild(hint);
      } else {
        if (!activeFileId || !valid.some((f) => f.id === activeFileId)) {
          activeFileId = valid[0]!.id;
        }
        if (valid.length > 1) {
          const strip = document.createElement('div');
          strip.className = 'file-picker-strip';
          for (const f of valid) {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.className = 'file-tab';
            tab.textContent = f.displayName;
            tab.setAttribute('aria-selected', String(f.id === activeFileId));
            tab.addEventListener('click', () => {
              activeFileId = f.id;
              renderToolControls();
            });
            strip.appendChild(tab);
          }
          toolSurface.appendChild(strip);
        }

        const current = valid.find((f) => f.id === activeFileId)!;
        const editorHost = document.createElement('div');
        editorHost.style.display = 'flex';
        editorHost.style.flexDirection = 'column';
        editorHost.style.gap = '12px';
        toolSurface.appendChild(editorHost);

        if (toolId === 'redact') {
          redactEditor = new RedactCanvasEditor({
            container: editorHost,
            locale,
            item: current,
            onChange: () => {
              if (store.hasAnyRedactions()) {
                store.upsertStep({ tool: 'redact' });
              } else {
                const s = store.steps.find((st) => st.tool === 'redact');
                if (s) store.removeStep(s.id);
              }
            },
          });
          void redactEditor.mount();
        } else {
          const initial: CropState = current.cropOverride ?? {
            rotation: 0,
            flipH: false,
            flipV: false,
            crop: null,
          };
          const cropEditor = new CropCanvasEditor({
            container: editorHost,
            locale,
            item: current,
            initial,
            onChange: (next) => {
              current.cropOverride = next;
              store.upsertStep({
                tool: 'crop',
                rotation: next.rotation,
                flipH: next.flipH,
                flipV: next.flipV,
                crop: next.crop,
              });
            },
          });
          void cropEditor.mount();
        }
      }
    } else if (toolId === 'metadata') {
      const intro = document.createElement('p');
      intro.className = 'setting-hint';
      intro.textContent = t.metadataIntro;
      toolSurface.appendChild(intro);
    }
  };

  const renderFileList = () => {
    fileListEl.replaceChildren();
    for (const item of store.files) {
      const li = document.createElement('li');
      li.className = 'file-row';

      const thumb = document.createElement('div');
      thumb.className = 'file-row__thumb';
      if (item.previewUrl) {
        const img = document.createElement('img');
        img.src = item.previewUrl;
        img.alt = '';
        img.decoding = 'async';
        thumb.appendChild(img);
      } else {
        thumb.textContent =
          item.detectedType === 'image/heic'
            ? 'HEIC'
            : item.detectedType
              ? item.detectedType.replace('image/', '').toUpperCase()
              : '!';
      }

      const body = document.createElement('div');
      body.className = 'file-row__body';

      const top = document.createElement('div');
      top.className = 'file-row__top';
      const nameEl = document.createElement('span');
      nameEl.className = 'file-row__name';
      nameEl.textContent = item.displayName;
      nameEl.title = item.displayName;

      const metrics = document.createElement('div');
      metrics.className = 'file-row__metrics';
      if (item.result) {
        const res = item.result;
        const dims = document.createElement('span');
        dims.className = 'metric-pair';
        if (res.outputWidth !== res.originalWidth || res.outputHeight !== res.originalHeight) {
          dims.append(
            document.createTextNode(`${res.originalWidth}×${res.originalHeight}`),
            createIcon('arrowRight', 12),
            document.createTextNode(`${res.outputWidth}×${res.outputHeight}`)
          );
        } else {
          dims.textContent = `${res.outputWidth}×${res.outputHeight}`;
        }
        const sizes = document.createElement('span');
        sizes.className = 'metric-pair';
        const diff =
          item.originalBytes > 0
            ? Math.round(((item.originalBytes - res.outputBytes) / item.originalBytes) * 100)
            : 0;
        const outStrong = document.createElement('strong');
        outStrong.textContent = `${formatBytes(res.outputBytes)}${diff > 0 ? ` (-${diff}%)` : ''}`;
        sizes.append(
          document.createTextNode(formatBytes(item.originalBytes)),
          createIcon('arrowRight', 12),
          outStrong
        );
        metrics.append(dims, sizes);
      } else {
        if (item.originalWidth && item.originalHeight) {
          metrics.append(
            Object.assign(document.createElement('span'), {
              textContent: `${item.originalWidth}×${item.originalHeight}`,
            })
          );
        }
        metrics.append(
          Object.assign(document.createElement('span'), {
            textContent: formatBytes(item.originalBytes),
          })
        );
      }

      top.append(nameEl, metrics);

      const track = document.createElement('div');
      track.className = 'progress-track';
      const fill = document.createElement('div');
      fill.className = 'progress-track__fill';
      fill.style.width = `${item.progress}%`;
      fill.classList.toggle('is-done', item.status === 'done');
      fill.classList.toggle('is-error', item.status === 'error');
      track.appendChild(fill);

      const meta = document.createElement('div');
      meta.className = 'file-row__meta';
      const st = document.createElement('span');
      if (item.status === 'done') {
        st.className = 'status-text--ok';
        st.textContent = `${t.statusDone} · ${item.result!.outputFormat.replace('image/', '').toUpperCase()}`;
      } else if (item.status === 'target-missed') {
        st.className = 'status-text--warn';
        st.textContent = t.errTargetUnreachable;
      } else if (item.status === 'error') {
        st.className = 'status-text--err';
        st.textContent = errorText(item.errorKey);
      } else if (item.status === 'processing') {
        st.textContent = t.statusProcessing;
      } else if (item.status === 'decoding-heic') {
        st.textContent = t.statusDecodingHeic;
      } else if (item.status === 'cancelled') {
        st.textContent = t.statusCancelled;
      } else {
        st.textContent = t.statusReady;
      }
      meta.appendChild(st);

      if (item.redactRegions.length > 0) {
        const n = item.redactRegions.length;
        meta.append(
          Object.assign(document.createElement('span'), {
            textContent: `${n} ${n === 1 ? t.redactAreaSingle : t.redactAreasCount}`,
          })
        );
      }

      body.append(top, track, meta);

      const acts = document.createElement('div');
      acts.className = 'file-row__actions';

      if (item.result) {
        const cmpBtn = document.createElement('button');
        cmpBtn.type = 'button';
        cmpBtn.className = 'mini-btn';
        cmpBtn.title = t.compareBtnLabel;
        cmpBtn.setAttribute('aria-label', `${t.compareBtnLabel}: ${item.displayName}`);
        cmpBtn.appendChild(createIcon('compare', 15));
        cmpBtn.addEventListener('click', () => void openCompareModal(item, locale));

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'mini-btn';
        dlBtn.title = t.downloadBtnLabel;
        dlBtn.setAttribute('aria-label', `${t.downloadBtnLabel}: ${item.displayName}`);
        dlBtn.appendChild(createIcon('download', 15));
        dlBtn.addEventListener('click', () => triggerDownload(item.result!.blob, item.result!.outputName));

        acts.append(cmpBtn, dlBtn);
      }

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'mini-btn mini-btn--danger';
      rmBtn.title = t.removeBtnLabel;
      rmBtn.setAttribute('aria-label', `${t.removeBtnLabel}: ${item.displayName}`);
      rmBtn.disabled = store.isProcessing;
      rmBtn.appendChild(createIcon('trash', 15));
      rmBtn.addEventListener('click', () => {
        const res = store.removeFile(item.id);
        if (!res) return;
        if (activeFileId === item.id) activeFileId = store.getValidFiles()[0]?.id ?? null;
        renderToolControls();
        toast.show(t.undoRemoved, {
          actionLabel: t.undoLabel,
          onAction: () => {
            store.restoreFiles([{ file: res.removed, index: res.index }]);
            if (!activeFileId) activeFileId = res.removed.id;
            renderToolControls();
          },
          onExpire: () => store.revokeFileUrls([res.removed]),
        });
      });

      acts.appendChild(rmBtn);
      li.append(thumb, body, acts);
      fileListEl.appendChild(li);
    }
  };

  const errorText = (code: string | null): string => {
    switch (code) {
      case 'svg_rejected':
        return t.errSvgRejected;
      case 'unsupported_type':
        return t.errUnsupportedType;
      case 'file_too_large':
        return t.errFileTooLarge;
      case 'dimensions_too_large':
        return t.errDimensionsTooLarge;
      case 'corrupt_image':
        return t.errCorruptImage;
      case 'heic_failed':
        return t.errHeicFailed;
      default:
        return t.errUnknown;
    }
  };

  const renderDynamicState = () => {
    const hasFiles = store.files.length > 0;
    const valid = store.getValidFiles();
    const ready = store.getReadyFiles();

    dropzone.classList.toggle('is-compact', hasFiles);
    actionBar.classList.toggle('is-hidden', !hasFiles);
    fileListEl.classList.toggle('is-hidden', !hasFiles);

    runBtn.disabled = store.isProcessing || valid.length === 0;
    runBtn.replaceChildren(
      document.createTextNode(
        store.isProcessing
          ? `${t.pipelineRunning} (${store.completedCount}/${store.totalTargets})`
          : toolId === 'metadata'
            ? t.metadataButton
            : t.pipelineRun
      ),
      createIcon('arrowRight', 15)
    );

    cancelBtn.classList.toggle('is-hidden', !store.isProcessing);
    downloadBtn.classList.toggle('is-hidden', store.isProcessing || ready.length === 0);
    downloadBtn.replaceChildren(
      createIcon(ready.length > 1 ? 'zip' : 'download', 15),
      document.createTextNode(ready.length > 1 ? t.pipelineDownloadZip : t.pipelineDownloadOne)
    );
    clearBtn.disabled = store.isProcessing;

    if (lastBatchState === 'none' || store.isProcessing) {
      summaryEl.classList.add('is-hidden');
    } else {
      summaryEl.classList.remove('is-hidden');
      summaryEl.className =
        lastBatchState === 'done'
          ? 'alert-bar alert-bar--success'
          : 'alert-bar';
      const origSum = ready.reduce((s, f) => s + f.originalBytes, 0);
      const outSum = ready.reduce((s, f) => s + f.result!.outputBytes, 0);
      const saved = Math.max(0, origSum - outSum);
      const msg =
        lastBatchState === 'done'
          ? t.summaryDone
          : lastBatchState === 'cancelled'
            ? t.summaryCancelled
            : t.summaryPartial;
      summaryEl.textContent =
        saved > 0 ? `${msg} (${formatBytes(saved)} ${t.savedWord})` : msg;
    }

    renderPipelineBar();
    renderFileList();
  };

  wrap.append(header, pipelineBar, toolSurface, dropzone, summaryEl, actionBar, fileListEl);
  container.appendChild(wrap);

  renderToolControls();
  renderDynamicState();

  const unsub = store.subscribe(() => {
    renderDynamicState();
  });

  return () => {
    unsub();
    redactEditor?.destroy();
  };
}
