import { translations, type Locale, type Translations } from '../../i18n/translations';
import {
  validateBatchLimits,
  validateImageFile,
  type ValidationErrorCode,
} from '../../security/validation';
import { launchCelebration } from '../../ui/celebration';
import { formatBytes, prefersReducedMotion } from '../../ui/formatBytes';
import { createIcon } from '../../ui/icons';
import type { ToastManager } from '../../ui/toast';
import type { ToolboxTool } from '../registry';
import { ImageEditorModal, type EditorTab } from './ImageEditorModal';
import {
  SLIDER_STEPS,
  bytesToSliderPos,
  computeRealisticMinBytes,
  estimateResizeOutcome,
  estimateTargetSizeOutcome,
  sliderPosToBytes,
} from './sliderMath';
import { createEmptyEdits, hasActiveEdits } from './transforms';
import type {
  FormatChoice,
  ImageProcessSettings,
  QueueItem,
  StudioMode,
} from './types';
import { ImageWorkerPool } from './workerPool';
import { createSafeZipBlob } from './zipPackager';

const LARGE_BATCH_THRESHOLD = 40;
const THUMBNAIL_LIMIT = 60;

interface CardRefs {
  li: HTMLLIElement;
  thumbEl: HTMLDivElement;
  nameEl: HTMLSpanElement;
  metricsEl: HTMLDivElement;
  progressFill: HTMLDivElement;
  badgesEl: HTMLDivElement;
  messageEl: HTMLParagraphElement;
  editBtn: HTMLButtonElement;
  compareBtn: HTMLButtonElement;
  downloadBtn: HTMLButtonElement;
  removeBtn: HTMLButtonElement;
}

async function probeImageDimensions(
  file: File
): Promise<{ width: number; height: number } | null> {
  try {
    const bm = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const dims = { width: bm.width, height: bm.height };
    bm.close();
    return dims;
  } catch {
    return null;
  }
}

export class ImageStudioView implements ToolboxTool {
  public readonly id = 'image-studio';

  private locale: Locale;
  private toast: ToastManager;
  private pool = new ImageWorkerPool();

  private items: QueueItem[] = [];
  private cardMap = new Map<string, CardRefs>();
  private idCounter = 0;

  private isProcessing = false;
  private isCancelled = false;
  private batchFinishedState: 'none' | 'done' | 'partial' | 'cancelled' = 'none';

  // Settings state
  private mode: StudioMode = 'target-size';
  private formatChoice: FormatChoice = 'keep';
  private quality = 0.85;

  // Dynamic slider state
  private targetLimitEnabled = true;
  private targetBytes: number | null = null;
  private targetUnit: 'kb' | 'mb' = 'kb';
  private targetShortcutActive: '25' | '50' | '75' | 'off' | null = '50';

  private resizeWidthPx: number | null = null;
  private resizeShortcutActive: '25' | '50' | '75' | '100' | null = '100';

  private estimateRafId = 0;

  // Root & dynamic DOM refs
  private rootEl: HTMLElement | null = null;
  private heroTitle!: HTMLHeadingElement;
  private heroSubtitle!: HTMLParagraphElement;

  private dropzoneEl!: HTMLDivElement;
  private dropTitleEl!: HTMLHeadingElement;
  private dropSubtitleEl!: HTMLParagraphElement;
  private dropFormatsEl!: HTMLParagraphElement;
  private dropBtnEl!: HTMLButtonElement;
  private fileInputEl!: HTMLInputElement;
  private dragDepth = 0;

  private settingsTitleEl!: HTMLHeadingElement;
  private modeTargetTab!: HTMLButtonElement;
  private modeTargetLabel!: HTMLSpanElement;
  private modeResizeTab!: HTMLButtonElement;
  private modeResizeLabel!: HTMLSpanElement;

  // Target size slider panel
  private targetPanelEl!: HTMLDivElement;
  private targetLabelText!: HTMLSpanElement;
  private targetSliderEl!: HTMLInputElement;
  private targetExactInput!: HTMLInputElement;
  private targetUnitSelect!: HTMLSelectElement;
  private targetMinBoundEl!: HTMLSpanElement;
  private targetMaxBoundEl!: HTMLSpanElement;
  private targetShortcutBtns = new Map<'25' | '50' | '75' | 'off', HTMLButtonElement>();
  private targetHintEl!: HTMLParagraphElement;

  // Resize width slider panel
  private resizePanelEl!: HTMLDivElement;
  private resizeLabelText!: HTMLSpanElement;
  private resizeSliderEl!: HTMLInputElement;
  private resizeExactInput!: HTMLInputElement;
  private resizeMinBoundEl!: HTMLSpanElement;
  private resizeMaxBoundEl!: HTMLSpanElement;
  private resizeShortcutBtns = new Map<'25' | '50' | '75' | '100', HTMLButtonElement>();
  private resizeHintEl!: HTMLParagraphElement;

  // Live Estimate strip
  private estimateStripEl!: HTMLDivElement;
  private estimateTagEl!: HTMLSpanElement;
  private estimateNoteEl!: HTMLSpanElement;
  private estSizeLabelEl!: HTMLSpanElement;
  private estSizeValEl!: HTMLSpanElement;
  private estSavedLabelEl!: HTMLSpanElement;
  private estSavedValEl!: HTMLSpanElement;
  private estDimsLabelEl!: HTMLSpanElement;
  private estDimsValEl!: HTMLSpanElement;

  // Format + Quality + Metadata
  private formatLabelEl!: HTMLSpanElement;
  private formatInfoEl!: HTMLSpanElement;
  private formatButtons = new Map<FormatChoice, HTMLButtonElement>();

  private qualityLabelText!: HTMLSpanElement;
  private qualityInfoEl!: HTMLSpanElement;
  private qualityValueEl!: HTMLSpanElement;
  private qualitySlider!: HTMLInputElement;

  private metadataLabelEl!: HTMLSpanElement;
  private metadataBadgeText!: HTMLSpanElement;
  private metadataHintEl!: HTMLParagraphElement;

  // Workspace
  private workspaceSection!: HTMLElement;
  private largeBatchNoticeEl!: HTMLDivElement;
  private largeBatchTextEl!: HTMLSpanElement;
  private summaryBannerEl!: HTMLDivElement;
  private summaryIconSlot!: HTMLSpanElement;
  private summaryTextEl!: HTMLSpanElement;
  private summarySavingsEl!: HTMLSpanElement;

  private batchProgressWrap!: HTMLDivElement;
  private batchProgressLabel!: HTMLSpanElement;
  private batchProgressPct!: HTMLSpanElement;
  private batchProgressFill!: HTMLDivElement;

  private processBtn!: HTMLButtonElement;
  private processBtnLabel!: HTMLSpanElement;
  private cancelBtn!: HTMLButtonElement;
  private cancelBtnLabel!: HTMLSpanElement;
  private downloadAllBtn!: HTMLButtonElement;
  private downloadAllLabel!: HTMLSpanElement;
  private retryFailedBtn!: HTMLButtonElement;
  private clearAllBtn!: HTMLButtonElement;

  private queueTitleEl!: HTMLHeadingElement;
  private queueCountEl!: HTMLSpanElement;
  private queueListEl!: HTMLUListElement;

  constructor(locale: Locale, toast: ToastManager) {
    this.locale = locale;
    this.toast = toast;
  }

  private get t(): Translations {
    return translations[this.locale];
  }

  public mount(container: HTMLElement): void {
    this.rootEl = container;
    container.replaceChildren();

    // Hero
    const hero = document.createElement('section');
    hero.className = 'tool-hero';
    this.heroTitle = document.createElement('h2');
    this.heroTitle.className = 'tool-hero__title';
    this.heroSubtitle = document.createElement('p');
    this.heroSubtitle.className = 'tool-hero__subtitle';
    hero.append(this.heroTitle, this.heroSubtitle);

    // Adaptive Dropzone
    this.dropzoneEl = document.createElement('div');
    this.dropzoneEl.className = 'dropzone';
    this.dropzoneEl.tabIndex = 0;
    this.dropzoneEl.setAttribute('role', 'button');

    const dropIcon = document.createElement('div');
    dropIcon.className = 'dropzone__icon';
    dropIcon.appendChild(createIcon('upload', 28));

    const dropContent = document.createElement('div');
    dropContent.className = 'dropzone__content';

    this.dropTitleEl = document.createElement('h3');
    this.dropTitleEl.className = 'dropzone__title';

    this.dropSubtitleEl = document.createElement('p');
    this.dropSubtitleEl.className = 'dropzone__subtitle';

    this.dropFormatsEl = document.createElement('p');
    this.dropFormatsEl.className = 'dropzone__formats';

    dropContent.append(this.dropTitleEl, this.dropSubtitleEl, this.dropFormatsEl);

    this.dropBtnEl = document.createElement('button');
    this.dropBtnEl.type = 'button';
    this.dropBtnEl.className = 'btn btn--primary';

    this.fileInputEl = document.createElement('input');
    this.fileInputEl.type = 'file';
    this.fileInputEl.multiple = true;
    this.fileInputEl.accept =
      'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,.jpg,.jpeg,.png,.webp';
    this.fileInputEl.className = 'sr-only-input';
    this.fileInputEl.tabIndex = -1;

    this.dropzoneEl.append(dropIcon, dropContent, this.dropBtnEl, this.fileInputEl);
    this.bindDropzoneEvents();

    // Settings panel
    const settingsPanel = this.buildSettingsPanel();

    // Workspace section
    this.workspaceSection = document.createElement('section');
    this.workspaceSection.className = 'panel is-hidden';

    this.largeBatchNoticeEl = document.createElement('div');
    this.largeBatchNoticeEl.className = 'notice-bar is-hidden';
    this.largeBatchNoticeEl.appendChild(createIcon('info', 16));
    this.largeBatchTextEl = document.createElement('span');
    this.largeBatchNoticeEl.appendChild(this.largeBatchTextEl);

    this.summaryBannerEl = document.createElement('div');
    this.summaryBannerEl.className = 'summary-banner is-hidden';
    this.summaryBannerEl.setAttribute('role', 'status');
    this.summaryBannerEl.setAttribute('aria-live', 'polite');

    const summaryLeft = document.createElement('span');
    summaryLeft.className = 'summary-banner__left';
    this.summaryIconSlot = document.createElement('span');
    this.summaryTextEl = document.createElement('span');
    summaryLeft.append(this.summaryIconSlot, this.summaryTextEl);
    this.summarySavingsEl = document.createElement('span');
    this.summaryBannerEl.append(summaryLeft, this.summarySavingsEl);

    // Overall batch progress
    this.batchProgressWrap = document.createElement('div');
    this.batchProgressWrap.className = 'batch-progress is-hidden';
    const progressMeta = document.createElement('div');
    progressMeta.className = 'batch-progress__meta';
    this.batchProgressLabel = document.createElement('span');
    this.batchProgressPct = document.createElement('span');
    progressMeta.append(this.batchProgressLabel, this.batchProgressPct);

    const batchTrack = document.createElement('div');
    batchTrack.className = 'progress-track';
    this.batchProgressFill = document.createElement('div');
    this.batchProgressFill.className = 'progress-track__fill';
    batchTrack.appendChild(this.batchProgressFill);
    this.batchProgressWrap.append(progressMeta, batchTrack);

    // Action bar (sticky on phones)
    const actionBar = document.createElement('div');
    actionBar.className = 'action-bar';

    const leftActions = document.createElement('div');
    leftActions.className = 'action-bar__group';

    this.processBtn = document.createElement('button');
    this.processBtn.type = 'button';
    this.processBtn.className = 'btn btn--primary';
    this.processBtn.appendChild(createIcon('sparkles', 17));
    this.processBtnLabel = document.createElement('span');
    this.processBtn.appendChild(this.processBtnLabel);
    this.processBtn.addEventListener('click', () => void this.startProcessing());

    this.cancelBtn = document.createElement('button');
    this.cancelBtn.type = 'button';
    this.cancelBtn.className = 'btn btn--danger is-hidden';
    this.cancelBtn.appendChild(createIcon('stop', 15));
    this.cancelBtnLabel = document.createElement('span');
    this.cancelBtn.appendChild(this.cancelBtnLabel);
    this.cancelBtn.addEventListener('click', () => this.cancelProcessing());

    this.downloadAllBtn = document.createElement('button');
    this.downloadAllBtn.type = 'button';
    this.downloadAllBtn.className = 'btn btn--success is-hidden';
    this.downloadAllBtn.appendChild(createIcon('zip', 17));
    this.downloadAllLabel = document.createElement('span');
    this.downloadAllBtn.appendChild(this.downloadAllLabel);
    this.downloadAllBtn.addEventListener('click', () => void this.downloadResults());

    leftActions.append(this.processBtn, this.cancelBtn, this.downloadAllBtn);

    const rightActions = document.createElement('div');
    rightActions.className = 'action-bar__group';

    this.retryFailedBtn = document.createElement('button');
    this.retryFailedBtn.type = 'button';
    this.retryFailedBtn.className = 'btn btn--ghost btn--sm is-hidden';
    this.retryFailedBtn.addEventListener('click', () => void this.retryFailed());

    this.clearAllBtn = document.createElement('button');
    this.clearAllBtn.type = 'button';
    this.clearAllBtn.className = 'btn btn--ghost btn--sm';
    this.clearAllBtn.addEventListener('click', () => this.clearAll());

    rightActions.append(this.retryFailedBtn, this.clearAllBtn);
    actionBar.append(leftActions, rightActions);

    // Queue header & list
    const queueHeader = document.createElement('div');
    queueHeader.className = 'queue-header';
    this.queueTitleEl = document.createElement('h3');
    this.queueTitleEl.className = 'panel__title';
    this.queueCountEl = document.createElement('span');
    this.queueCountEl.className = 'queue-count';
    queueHeader.append(this.queueTitleEl, this.queueCountEl);

    this.queueListEl = document.createElement('ul');
    this.queueListEl.className = 'queue-list';

    const stack = document.createElement('div');
    stack.style.display = 'flex';
    stack.style.flexDirection = 'column';
    stack.style.gap = '14px';
    stack.append(
      this.largeBatchNoticeEl,
      this.summaryBannerEl,
      this.batchProgressWrap,
      actionBar,
      queueHeader,
      this.queueListEl
    );

    this.workspaceSection.appendChild(stack);
    container.append(hero, this.dropzoneEl, settingsPanel, this.workspaceSection);

    this.renderText();
    this.syncSlidersFromQueue(false);
  }

  public setLocale(locale: Locale): void {
    this.locale = locale;
    this.renderText();
    this.refreshAllCardsText();
    this.syncSlidersFromQueue(false);
    this.updateWorkspaceControls();
  }

  public destroy(): void {
    cancelAnimationFrame(this.estimateRafId);
    this.pool.dispose();
    for (const item of this.items) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    this.items = [];
    this.cardMap.clear();
    document.body.classList.remove('is-large-batch');
    if (this.rootEl) {
      this.rootEl.replaceChildren();
    }
  }

  private buildSettingsPanel(): HTMLElement {
    const panel = document.createElement('section');
    panel.className = 'panel';

    // Header with Mode Tabs
    const header = document.createElement('div');
    header.className = 'panel__header';

    this.settingsTitleEl = document.createElement('h3');
    this.settingsTitleEl.className = 'panel__title';

    const tabs = document.createElement('div');
    tabs.className = 'mode-tabs';
    tabs.setAttribute('role', 'tablist');

    this.modeTargetTab = document.createElement('button');
    this.modeTargetTab.type = 'button';
    this.modeTargetTab.className = 'mode-tab';
    this.modeTargetTab.setAttribute('role', 'tab');
    this.modeTargetTab.setAttribute('aria-selected', 'true');
    this.modeTargetTab.appendChild(createIcon('sliders', 15));
    this.modeTargetLabel = document.createElement('span');
    this.modeTargetTab.appendChild(this.modeTargetLabel);
    this.modeTargetTab.addEventListener('click', () => this.switchMode('target-size'));

    this.modeResizeTab = document.createElement('button');
    this.modeResizeTab.type = 'button';
    this.modeResizeTab.className = 'mode-tab';
    this.modeResizeTab.setAttribute('role', 'tab');
    this.modeResizeTab.setAttribute('aria-selected', 'false');
    this.modeResizeTab.appendChild(createIcon('resize', 15));
    this.modeResizeLabel = document.createElement('span');
    this.modeResizeTab.appendChild(this.modeResizeLabel);
    this.modeResizeTab.addEventListener('click', () => this.switchMode('resize'));

    tabs.append(this.modeTargetTab, this.modeResizeTab);
    header.append(this.settingsTitleEl, tabs);

    // Two-column layout: Left = dynamic slider + live estimate, Right = format + quality + metadata
    const layout = document.createElement('div');
    layout.className = 'settings-layout';

    const leftCol = document.createElement('div');
    leftCol.className = 'settings-col';

    // Target Size Slider Box
    this.targetPanelEl = document.createElement('div');
    this.targetPanelEl.className = 'slider-box';

    const targetTop = document.createElement('div');
    targetTop.className = 'slider-top-row';
    const targetLabel = document.createElement('label');
    targetLabel.className = 'setting-label';
    targetLabel.htmlFor = 'ft-target-slider';
    this.targetLabelText = document.createElement('span');
    targetLabel.appendChild(this.targetLabelText);

    const exactTargetGroup = document.createElement('div');
    exactTargetGroup.className = 'exact-input-group';

    this.targetExactInput = document.createElement('input');
    this.targetExactInput.type = 'number';
    this.targetExactInput.min = '1';
    this.targetExactInput.step = 'any';
    this.targetExactInput.className = 'text-input text-input--compact';
    this.targetExactInput.addEventListener('input', () => this.onTargetExactInput());

    this.targetUnitSelect = document.createElement('select');
    this.targetUnitSelect.className = 'select-input';
    const optKb = document.createElement('option');
    optKb.value = 'kb';
    optKb.textContent = 'KB';
    const optMb = document.createElement('option');
    optMb.value = 'mb';
    optMb.textContent = 'MB';
    this.targetUnitSelect.append(optKb, optMb);
    this.targetUnitSelect.addEventListener('change', () => {
      this.targetUnit = this.targetUnitSelect.value === 'mb' ? 'mb' : 'kb';
      this.syncTargetExactInputFromBytes();
    });

    exactTargetGroup.append(this.targetExactInput, this.targetUnitSelect);
    targetTop.append(targetLabel, exactTargetGroup);

    this.targetSliderEl = document.createElement('input');
    this.targetSliderEl.id = 'ft-target-slider';
    this.targetSliderEl.type = 'range';
    this.targetSliderEl.min = '0';
    this.targetSliderEl.max = String(SLIDER_STEPS);
    this.targetSliderEl.step = '1';
    this.targetSliderEl.className = 'ft-slider';
    this.targetSliderEl.addEventListener('input', () => this.onTargetSliderMove());

    const targetBounds = document.createElement('div');
    targetBounds.className = 'slider-bounds';
    this.targetMinBoundEl = document.createElement('span');
    this.targetMaxBoundEl = document.createElement('span');
    targetBounds.append(this.targetMinBoundEl, this.targetMaxBoundEl);

    const targetShortcuts = document.createElement('div');
    targetShortcuts.className = 'shortcut-row';
    for (const key of ['25', '50', '75', 'off'] as const) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'preset-chip';
      chip.setAttribute('aria-pressed', 'false');
      chip.addEventListener('click', () => this.applyTargetShortcut(key));
      this.targetShortcutBtns.set(key, chip);
      targetShortcuts.appendChild(chip);
    }

    this.targetHintEl = document.createElement('p');
    this.targetHintEl.className = 'setting-hint';

    this.targetPanelEl.append(
      targetTop,
      this.targetSliderEl,
      targetBounds,
      targetShortcuts,
      this.targetHintEl
    );

    // Resize Width Slider Box
    this.resizePanelEl = document.createElement('div');
    this.resizePanelEl.className = 'slider-box is-hidden';

    const resizeTop = document.createElement('div');
    resizeTop.className = 'slider-top-row';
    const resizeLabel = document.createElement('label');
    resizeLabel.className = 'setting-label';
    resizeLabel.htmlFor = 'ft-resize-slider';
    this.resizeLabelText = document.createElement('span');
    resizeLabel.appendChild(this.resizeLabelText);

    const exactResizeGroup = document.createElement('div');
    exactResizeGroup.className = 'exact-input-group';
    this.resizeExactInput = document.createElement('input');
    this.resizeExactInput.type = 'number';
    this.resizeExactInput.min = '16';
    this.resizeExactInput.step = '1';
    this.resizeExactInput.className = 'text-input text-input--compact';
    this.resizeExactInput.addEventListener('input', () => this.onResizeExactInput());
    const pxUnit = document.createElement('span');
    pxUnit.className = 'unit-tag';
    pxUnit.textContent = 'px';
    exactResizeGroup.append(this.resizeExactInput, pxUnit);
    resizeTop.append(resizeLabel, exactResizeGroup);

    this.resizeSliderEl = document.createElement('input');
    this.resizeSliderEl.id = 'ft-resize-slider';
    this.resizeSliderEl.type = 'range';
    this.resizeSliderEl.min = '64';
    this.resizeSliderEl.max = '1000';
    this.resizeSliderEl.step = '1';
    this.resizeSliderEl.className = 'ft-slider';
    this.resizeSliderEl.addEventListener('input', () => this.onResizeSliderMove());

    const resizeBounds = document.createElement('div');
    resizeBounds.className = 'slider-bounds';
    this.resizeMinBoundEl = document.createElement('span');
    this.resizeMaxBoundEl = document.createElement('span');
    resizeBounds.append(this.resizeMinBoundEl, this.resizeMaxBoundEl);

    const resizeShortcuts = document.createElement('div');
    resizeShortcuts.className = 'shortcut-row';
    for (const key of ['25', '50', '75', '100'] as const) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'preset-chip';
      chip.setAttribute('aria-pressed', 'false');
      chip.addEventListener('click', () => this.applyResizeShortcut(key));
      this.resizeShortcutBtns.set(key, chip);
      resizeShortcuts.appendChild(chip);
    }

    this.resizeHintEl = document.createElement('p');
    this.resizeHintEl.className = 'setting-hint';

    this.resizePanelEl.append(
      resizeTop,
      this.resizeSliderEl,
      resizeBounds,
      resizeShortcuts,
      this.resizeHintEl
    );

    // Live Estimate Strip
    this.estimateStripEl = document.createElement('div');
    this.estimateStripEl.className = 'estimate-strip is-hidden';
    this.estimateStripEl.setAttribute('aria-live', 'polite');

    const estHead = document.createElement('div');
    estHead.className = 'estimate-strip__header';
    this.estimateTagEl = document.createElement('span');
    this.estimateTagEl.className = 'estimate-tag';
    this.estimateNoteEl = document.createElement('span');
    this.estimateNoteEl.className = 'setting-hint';
    estHead.append(this.estimateTagEl, this.estimateNoteEl);

    const estGrid = document.createElement('div');
    estGrid.className = 'estimate-grid';

    const makeCell = () => {
      const cell = document.createElement('div');
      cell.className = 'estimate-cell';
      const label = document.createElement('span');
      label.className = 'estimate-cell__label';
      const val = document.createElement('span');
      val.className = 'estimate-cell__val';
      cell.append(label, val);
      return { cell, label, val };
    };

    const cSize = makeCell();
    const cSaved = makeCell();
    const cDims = makeCell();
    this.estSizeLabelEl = cSize.label;
    this.estSizeValEl = cSize.val;
    this.estSavedLabelEl = cSaved.label;
    this.estSavedValEl = cSaved.val;
    this.estDimsLabelEl = cDims.label;
    this.estDimsValEl = cDims.val;

    estGrid.append(cSize.cell, cSaved.cell, cDims.cell);
    this.estimateStripEl.append(estHead, estGrid);

    leftCol.append(this.targetPanelEl, this.resizePanelEl, this.estimateStripEl);

    // Right column: Format + Quality + Metadata
    const rightCol = document.createElement('div');
    rightCol.className = 'settings-col';

    // Format
    const formatGroup = document.createElement('div');
    formatGroup.className = 'setting-group';
    const formatLabelRow = document.createElement('div');
    formatLabelRow.className = 'setting-label';
    const formatLeft = document.createElement('span');
    formatLeft.className = 'setting-label__left';
    this.formatLabelEl = document.createElement('span');
    this.formatInfoEl = document.createElement('span');
    this.formatInfoEl.className = 'info-dot';
    this.formatInfoEl.appendChild(createIcon('info', 14));
    formatLeft.append(this.formatLabelEl, this.formatInfoEl);
    formatLabelRow.appendChild(formatLeft);

    const formatSeg = document.createElement('div');
    formatSeg.className = 'seg-group';
    const formats: FormatChoice[] = ['keep', 'image/jpeg', 'image/png', 'image/webp'];
    for (const fmt of formats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.setAttribute('aria-pressed', String(fmt === this.formatChoice));
      btn.addEventListener('click', () => {
        this.formatChoice = fmt;
        for (const [k, b] of this.formatButtons) {
          b.setAttribute('aria-pressed', String(k === fmt));
        }
        this.scheduleEstimateUpdate();
        this.markSettingsChanged();
      });
      this.formatButtons.set(fmt, btn);
      formatSeg.appendChild(btn);
    }
    formatGroup.append(formatLabelRow, formatSeg);

    // Quality
    const qualityGroup = document.createElement('div');
    qualityGroup.className = 'setting-group';
    const qualityLabelRow = document.createElement('label');
    qualityLabelRow.className = 'setting-label';
    qualityLabelRow.htmlFor = 'ft-quality-slider';

    const qualityLeft = document.createElement('span');
    qualityLeft.className = 'setting-label__left';
    this.qualityLabelText = document.createElement('span');
    this.qualityInfoEl = document.createElement('span');
    this.qualityInfoEl.className = 'info-dot';
    this.qualityInfoEl.appendChild(createIcon('info', 14));
    qualityLeft.append(this.qualityLabelText, this.qualityInfoEl);

    this.qualityValueEl = document.createElement('span');
    this.qualityValueEl.textContent = `${Math.round(this.quality * 100)}%`;
    qualityLabelRow.append(qualityLeft, this.qualityValueEl);

    this.qualitySlider = document.createElement('input');
    this.qualitySlider.id = 'ft-quality-slider';
    this.qualitySlider.type = 'range';
    this.qualitySlider.min = '25';
    this.qualitySlider.max = '100';
    this.qualitySlider.step = '1';
    this.qualitySlider.value = String(Math.round(this.quality * 100));
    this.qualitySlider.className = 'ft-slider';
    this.updateSliderFill(this.qualitySlider, 25, 100, 85);
    this.qualitySlider.addEventListener('input', () => {
      const val = Number(this.qualitySlider.value);
      this.quality = Math.min(1, Math.max(0.25, val / 100));
      this.qualityValueEl.textContent = `${val}%`;
      this.updateSliderFill(this.qualitySlider, 25, 100, val);
      this.scheduleEstimateUpdate();
      this.markSettingsChanged();
    });
    qualityGroup.append(qualityLabelRow, this.qualitySlider);

    // Metadata
    const metaGroup = document.createElement('div');
    metaGroup.className = 'setting-group';
    this.metadataLabelEl = document.createElement('span');
    this.metadataLabelEl.className = 'setting-label';
    const metadataCard = document.createElement('div');
    metadataCard.className = 'metadata-card';
    metadataCard.appendChild(createIcon('shield', 16));
    this.metadataBadgeText = document.createElement('span');
    metadataCard.appendChild(this.metadataBadgeText);
    this.metadataHintEl = document.createElement('p');
    this.metadataHintEl.className = 'setting-hint';
    metaGroup.append(this.metadataLabelEl, metadataCard, this.metadataHintEl);

    rightCol.append(formatGroup, qualityGroup, metaGroup);
    layout.append(leftCol, rightCol);
    panel.append(header, layout);
    return panel;
  }

  private switchMode(next: StudioMode): void {
    if (this.mode === next) return;
    this.mode = next;
    this.modeTargetTab.setAttribute('aria-selected', String(next === 'target-size'));
    this.modeResizeTab.setAttribute('aria-selected', String(next === 'resize'));
    this.targetPanelEl.classList.toggle('is-hidden', next !== 'target-size');
    this.resizePanelEl.classList.toggle('is-hidden', next !== 'resize');
    this.scheduleEstimateUpdate();
    this.markSettingsChanged();
  }

  private getValidItems(): QueueItem[] {
    return this.items.filter((i) => i.detectedType !== null);
  }

  private getReferenceItem(): QueueItem | null {
    const valid = this.getValidItems();
    if (valid.length === 0) return null;
    // Reference the largest image so the slider covers the full batch cleanly
    return valid.reduce((largest, cur) =>
      cur.originalBytes > largest.originalBytes ? cur : largest
    );
  }

  private getMaxDimensionsItem(): QueueItem | null {
    const withDims = this.getValidItems().filter(
      (i) => i.originalWidth !== null && i.originalHeight !== null
    );
    if (withDims.length === 0) return null;
    return withDims.reduce((widest, cur) =>
      (cur.originalWidth ?? 0) > (widest.originalWidth ?? 0) ? cur : widest
    );
  }

  private updateSliderFill(el: HTMLInputElement, min: number, max: number, val: number): void {
    const pct = max > min ? Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100)) : 100;
    el.style.setProperty('--slider-pct', `${pct.toFixed(1)}%`);
  }

  private syncSlidersFromQueue(resetDefaults: boolean): void {
    const ref = this.getReferenceItem();
    const hasValid = ref !== null;

    // 1. Target Size slider
    this.targetPanelEl.classList.toggle('is-disabled', !hasValid);
    this.targetSliderEl.disabled = !hasValid || !this.targetLimitEnabled;
    this.targetExactInput.disabled = !hasValid;
    this.targetUnitSelect.disabled = !hasValid;
    for (const btn of this.targetShortcutBtns.values()) {
      btn.disabled = !hasValid;
    }

    if (!hasValid) {
      this.targetBytes = null;
      this.targetExactInput.value = '';
      this.targetMinBoundEl.textContent = '—';
      this.targetMaxBoundEl.textContent = '—';
      this.targetSliderEl.value = '500';
      this.updateSliderFill(this.targetSliderEl, 0, SLIDER_STEPS, 0);
      this.targetHintEl.textContent = this.t.targetSizeDisabledHint;
    } else {
      const maxBytes = ref.originalBytes;
      const minBytes = computeRealisticMinBytes(maxBytes);
      this.targetMinBoundEl.textContent = formatBytes(minBytes);
      this.targetMaxBoundEl.textContent = formatBytes(maxBytes);

      if (resetDefaults || this.targetBytes === null) {
        this.targetLimitEnabled = true;
        this.targetShortcutActive = '50';
        this.targetBytes = Math.max(minBytes, Math.min(maxBytes, Math.round(maxBytes * 0.5)));
        this.targetUnit = this.targetBytes >= 1024 * 1024 ? 'mb' : 'kb';
        this.targetUnitSelect.value = this.targetUnit;
      } else {
        this.targetBytes = Math.max(minBytes, Math.min(maxBytes, this.targetBytes));
      }

      if (this.targetLimitEnabled && this.targetBytes !== null) {
        const pos = bytesToSliderPos(this.targetBytes, minBytes, maxBytes);
        this.targetSliderEl.disabled = false;
        this.targetSliderEl.value = String(pos);
        this.targetSliderEl.setAttribute('aria-valuetext', formatBytes(this.targetBytes));
        this.updateSliderFill(this.targetSliderEl, 0, SLIDER_STEPS, pos);
        this.syncTargetExactInputFromBytes();
      } else {
        this.targetSliderEl.disabled = true;
        this.targetExactInput.value = '';
        this.updateSliderFill(this.targetSliderEl, 0, SLIDER_STEPS, SLIDER_STEPS);
      }

      this.targetHintEl.textContent =
        this.getValidItems().length > 1
          ? `${this.t.targetSizeHint} ${this.t.targetSizeBatchNote}`
          : this.t.targetSizeHint;
    }

    for (const [key, btn] of this.targetShortcutBtns) {
      btn.setAttribute('aria-pressed', String(hasValid && this.targetShortcutActive === key));
    }

    // 2. Resize Width slider
    const dimRef = this.getMaxDimensionsItem();
    const hasDims = dimRef !== null && dimRef.originalWidth !== null;
    this.resizePanelEl.classList.toggle('is-disabled', !hasDims);
    this.resizeSliderEl.disabled = !hasDims;
    this.resizeExactInput.disabled = !hasDims;
    for (const btn of this.resizeShortcutBtns.values()) {
      btn.disabled = !hasDims;
    }

    if (!hasDims) {
      this.resizeWidthPx = null;
      this.resizeExactInput.value = '';
      this.resizeMinBoundEl.textContent = '—';
      this.resizeMaxBoundEl.textContent = '—';
      this.updateSliderFill(this.resizeSliderEl, 0, 100, 0);
      this.resizeHintEl.textContent = this.t.resizeDisabledHint;
    } else {
      const maxW = dimRef.originalWidth!;
      const minW = Math.min(64, maxW);
      this.resizeSliderEl.min = String(minW);
      this.resizeSliderEl.max = String(maxW);
      this.resizeMinBoundEl.textContent = `${minW} px`;
      this.resizeMaxBoundEl.textContent = `${maxW} px`;

      if (resetDefaults || this.resizeWidthPx === null) {
        this.resizeWidthPx = maxW;
        this.resizeShortcutActive = '100';
      } else {
        this.resizeWidthPx = Math.max(minW, Math.min(maxW, this.resizeWidthPx));
      }

      this.resizeSliderEl.value = String(this.resizeWidthPx);
      this.resizeSliderEl.setAttribute('aria-valuetext', `${this.resizeWidthPx} px`);
      this.resizeExactInput.value = String(this.resizeWidthPx);
      this.updateSliderFill(this.resizeSliderEl, minW, maxW, this.resizeWidthPx);
      this.resizeHintEl.textContent = this.t.resizeHint;
    }

    for (const [key, btn] of this.resizeShortcutBtns) {
      btn.setAttribute('aria-pressed', String(hasDims && this.resizeShortcutActive === key));
    }

    this.scheduleEstimateUpdate();
  }

  private syncTargetExactInputFromBytes(): void {
    if (!this.targetLimitEnabled || this.targetBytes === null) {
      this.targetExactInput.value = '';
      return;
    }
    if (this.targetUnit === 'mb') {
      const mb = this.targetBytes / (1024 * 1024);
      this.targetExactInput.value = mb >= 10 ? mb.toFixed(1) : mb.toFixed(2);
    } else {
      const kb = this.targetBytes / 1024;
      this.targetExactInput.value = kb < 10 ? kb.toFixed(1) : String(Math.round(kb));
    }
  }

  private onTargetSliderMove(): void {
    const ref = this.getReferenceItem();
    if (!ref) return;
    const maxBytes = ref.originalBytes;
    const minBytes = computeRealisticMinBytes(maxBytes);
    const pos = Number(this.targetSliderEl.value);

    this.targetLimitEnabled = true;
    this.targetShortcutActive = null;
    this.targetBytes = sliderPosToBytes(pos, minBytes, maxBytes);
    this.targetUnit = this.targetBytes >= 1024 * 1024 ? 'mb' : 'kb';
    this.targetUnitSelect.value = this.targetUnit;
    this.targetSliderEl.setAttribute('aria-valuetext', formatBytes(this.targetBytes));
    this.updateSliderFill(this.targetSliderEl, 0, SLIDER_STEPS, pos);
    this.syncTargetExactInputFromBytes();

    for (const btn of this.targetShortcutBtns.values()) {
      btn.setAttribute('aria-pressed', 'false');
    }

    this.scheduleEstimateUpdate();
    this.markSettingsChanged();
  }

  private onTargetExactInput(): void {
    const ref = this.getReferenceItem();
    if (!ref) return;
    const parsed = Number(this.targetExactInput.value);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    const maxBytes = ref.originalBytes;
    const minBytes = computeRealisticMinBytes(maxBytes);
    const rawBytes = Math.round(parsed * (this.targetUnit === 'mb' ? 1024 * 1024 : 1024));
    const clamped = Math.max(minBytes, Math.min(maxBytes, rawBytes));

    this.targetLimitEnabled = true;
    this.targetShortcutActive = null;
    this.targetBytes = clamped;
    this.targetSliderEl.disabled = false;
    const pos = bytesToSliderPos(clamped, minBytes, maxBytes);
    this.targetSliderEl.value = String(pos);
    this.targetSliderEl.setAttribute('aria-valuetext', formatBytes(clamped));
    this.updateSliderFill(this.targetSliderEl, 0, SLIDER_STEPS, pos);

    for (const btn of this.targetShortcutBtns.values()) {
      btn.setAttribute('aria-pressed', 'false');
    }

    this.scheduleEstimateUpdate();
    this.markSettingsChanged();
  }

  private applyTargetShortcut(key: '25' | '50' | '75' | 'off'): void {
    const ref = this.getReferenceItem();
    if (!ref) return;
    const maxBytes = ref.originalBytes;
    const minBytes = computeRealisticMinBytes(maxBytes);

    this.targetShortcutActive = key;
    if (key === 'off') {
      this.targetLimitEnabled = false;
      this.targetSliderEl.disabled = true;
      this.targetExactInput.value = '';
      this.updateSliderFill(this.targetSliderEl, 0, SLIDER_STEPS, SLIDER_STEPS);
    } else {
      const pct = Number(key) / 100;
      const bytes = Math.max(minBytes, Math.min(maxBytes, Math.round(maxBytes * pct)));
      this.targetLimitEnabled = true;
      this.targetBytes = bytes;
      this.targetUnit = bytes >= 1024 * 1024 ? 'mb' : 'kb';
      this.targetUnitSelect.value = this.targetUnit;
      this.targetSliderEl.disabled = false;
      const pos = bytesToSliderPos(bytes, minBytes, maxBytes);
      this.targetSliderEl.value = String(pos);
      this.targetSliderEl.setAttribute('aria-valuetext', formatBytes(bytes));
      this.updateSliderFill(this.targetSliderEl, 0, SLIDER_STEPS, pos);
      this.syncTargetExactInputFromBytes();
    }

    for (const [k, btn] of this.targetShortcutBtns) {
      btn.setAttribute('aria-pressed', String(k === key));
    }

    this.scheduleEstimateUpdate();
    this.markSettingsChanged();
  }

  private onResizeSliderMove(): void {
    const dimRef = this.getMaxDimensionsItem();
    if (!dimRef || !dimRef.originalWidth) return;
    const maxW = dimRef.originalWidth;
    const minW = Math.min(64, maxW);
    const val = Math.max(minW, Math.min(maxW, Number(this.resizeSliderEl.value)));

    this.resizeWidthPx = val;
    this.resizeShortcutActive = null;
    this.resizeExactInput.value = String(val);
    this.resizeSliderEl.setAttribute('aria-valuetext', `${val} px`);
    this.updateSliderFill(this.resizeSliderEl, minW, maxW, val);

    for (const btn of this.resizeShortcutBtns.values()) {
      btn.setAttribute('aria-pressed', 'false');
    }

    this.scheduleEstimateUpdate();
    this.markSettingsChanged();
  }

  private onResizeExactInput(): void {
    const dimRef = this.getMaxDimensionsItem();
    if (!dimRef || !dimRef.originalWidth) return;
    const parsed = Math.round(Number(this.resizeExactInput.value));
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    const maxW = dimRef.originalWidth;
    const minW = Math.min(64, maxW);
    const clamped = Math.max(minW, Math.min(maxW, parsed));
    this.resizeWidthPx = clamped;
    this.resizeShortcutActive = null;
    this.resizeSliderEl.value = String(clamped);
    this.resizeSliderEl.setAttribute('aria-valuetext', `${clamped} px`);
    this.updateSliderFill(this.resizeSliderEl, minW, maxW, clamped);

    for (const btn of this.resizeShortcutBtns.values()) {
      btn.setAttribute('aria-pressed', 'false');
    }

    this.scheduleEstimateUpdate();
    this.markSettingsChanged();
  }

  private applyResizeShortcut(key: '25' | '50' | '75' | '100'): void {
    const dimRef = this.getMaxDimensionsItem();
    if (!dimRef || !dimRef.originalWidth) return;
    const maxW = dimRef.originalWidth;
    const minW = Math.min(64, maxW);
    const val = Math.max(minW, Math.min(maxW, Math.round(maxW * (Number(key) / 100))));

    this.resizeWidthPx = val;
    this.resizeShortcutActive = key;
    this.resizeSliderEl.value = String(val);
    this.resizeSliderEl.setAttribute('aria-valuetext', `${val} px`);
    this.resizeExactInput.value = String(val);
    this.updateSliderFill(this.resizeSliderEl, minW, maxW, val);

    for (const [k, btn] of this.resizeShortcutBtns) {
      btn.setAttribute('aria-pressed', String(k === key));
    }

    this.scheduleEstimateUpdate();
    this.markSettingsChanged();
  }

  private scheduleEstimateUpdate(): void {
    if (this.estimateRafId) return;
    this.estimateRafId = requestAnimationFrame(() => {
      this.estimateRafId = 0;
      this.renderLiveEstimate();
    });
  }

  private renderLiveEstimate(): void {
    const ref = this.mode === 'resize' ? this.getMaxDimensionsItem() : this.getReferenceItem();
    if (!ref) {
      this.estimateStripEl.classList.add('is-hidden');
      return;
    }

    this.estimateStripEl.classList.remove('is-hidden');
    const validCount = this.getValidItems().length;
    this.estimateNoteEl.textContent =
      validCount > 1 ? ref.displayName : `${formatBytes(ref.originalBytes)}`;

    if (this.mode === 'resize' && ref.originalWidth && ref.originalHeight && this.resizeWidthPx) {
      const est = estimateResizeOutcome({
        originalBytes: ref.originalBytes,
        originalWidth: ref.originalWidth,
        originalHeight: ref.originalHeight,
        maxWidth: this.resizeWidthPx,
        format: this.formatChoice,
        quality: this.quality,
      });
      this.estSizeValEl.textContent = `~${formatBytes(est.estimatedBytes)}`;
      this.estSavedValEl.textContent = est.estimatedSavingsPct > 0 ? `~${est.estimatedSavingsPct}%` : '0%';
      this.estDimsValEl.textContent =
        est.estimatedWidth && est.estimatedHeight
          ? `${est.estimatedWidth}×${est.estimatedHeight}`
          : '—';
    } else {
      const target = this.targetLimitEnabled ? this.targetBytes : null;
      const est = estimateTargetSizeOutcome({
        originalBytes: ref.originalBytes,
        originalWidth: ref.originalWidth,
        originalHeight: ref.originalHeight,
        targetBytes: target,
        format: this.formatChoice,
        quality: this.quality,
      });
      this.estSizeValEl.textContent = `~${formatBytes(est.estimatedBytes)}`;
      this.estSavedValEl.textContent = est.estimatedSavingsPct > 0 ? `~${est.estimatedSavingsPct}%` : '0%';
      this.estDimsValEl.textContent =
        est.estimatedWidth && est.estimatedHeight
          ? `${est.estimatedWidth}×${est.estimatedHeight}`
          : '—';
    }
  }

  private bindDropzoneEvents(): void {
    const openPicker = () => {
      if (this.isProcessing) return;
      this.fileInputEl.value = '';
      this.fileInputEl.click();
    };

    this.dropzoneEl.addEventListener('click', (e) => {
      if (e.target === this.fileInputEl) return;
      openPicker();
    });

    this.dropBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      openPicker();
    });

    this.dropzoneEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPicker();
      }
    });

    this.fileInputEl.addEventListener('change', () => {
      if (this.fileInputEl.files && this.fileInputEl.files.length > 0) {
        void this.addFiles(Array.from(this.fileInputEl.files));
      }
    });

    this.dropzoneEl.addEventListener('dragenter', (e) => {
      e.preventDefault();
      this.dragDepth++;
      this.dropzoneEl.classList.add('is-dragover');
      this.dropTitleEl.textContent = this.t.dropActiveTitle;
    });

    this.dropzoneEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    });

    this.dropzoneEl.addEventListener('dragleave', (e) => {
      e.preventDefault();
      this.dragDepth = Math.max(0, this.dragDepth - 1);
      if (this.dragDepth === 0) {
        this.dropzoneEl.classList.remove('is-dragover');
        this.updateDropzoneMode();
      }
    });

    this.dropzoneEl.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dragDepth = 0;
      this.dropzoneEl.classList.remove('is-dragover');
      this.updateDropzoneMode();
      const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
      if (files.length > 0) {
        void this.addFiles(files);
      }
    });
  }

  private updateDropzoneMode(): void {
    const compact = this.items.length > 0;
    this.dropzoneEl.classList.toggle('is-compact', compact);
    this.dropTitleEl.textContent = compact ? this.t.dropCompactTitle : this.t.dropTitle;
    this.dropBtnEl.className = compact ? 'btn btn--ghost btn--sm' : 'btn btn--primary';
    this.dropBtnEl.replaceChildren();
    if (compact) {
      this.dropBtnEl.appendChild(createIcon('plus', 15));
    }
    const label = document.createElement('span');
    label.textContent = compact ? this.t.actionAddMore : this.t.dropButton;
    this.dropBtnEl.appendChild(label);
  }

  private getCurrentSettings(): ImageProcessSettings {
    return {
      mode: this.mode,
      format: this.formatChoice,
      quality: this.quality,
      targetBytes:
        this.mode === 'target-size' && this.targetLimitEnabled ? this.targetBytes : null,
      maxWidthPx: this.mode === 'resize' ? this.resizeWidthPx : null,
    };
  }

  private markSettingsChanged(): void {
    if (this.isProcessing) return;
    let changed = false;
    for (const item of this.items) {
      if (
        item.detectedType &&
        (item.status === 'done' || item.status === 'target-missed' || item.status === 'cancelled')
      ) {
        item.status = 'queued';
        item.progress = 0;
        item.result = null;
        changed = true;
        this.updateCard(item);
      }
    }
    if (changed) {
      this.batchFinishedState = 'none';
      this.updateWorkspaceControls();
    }
  }

  private async addFiles(incoming: File[]): Promise<void> {
    if (incoming.length === 0) return;

    const hadValidBefore = this.getValidItems().length > 0;
    let currentBytes = this.items.reduce((sum, item) => sum + item.originalBytes, 0);
    let batchLimitNotified = false;
    const newlyAdded: QueueItem[] = [];

    for (const file of incoming) {
      const batchErr = validateBatchLimits(this.items.length, currentBytes, file.size);
      if (batchErr) {
        if (!batchLimitNotified) {
          this.toast.show(this.errorMessageForCode(batchErr), 'error');
          batchLimitNotified = true;
        }
        break;
      }

      const validation = await validateImageFile(file);
      const id = `img-${++this.idCounter}`;
      const canCreateThumb =
        validation.ok &&
        validation.detectedType !== 'image/heic' &&
        this.items.length < THUMBNAIL_LIMIT;

      let origW: number | null = null;
      let origH: number | null = null;
      if (
        validation.ok &&
        validation.detectedType !== 'image/heic' &&
        this.items.length < LARGE_BATCH_THRESHOLD
      ) {
        const probed = await probeImageDimensions(file);
        if (probed) {
          origW = probed.width;
          origH = probed.height;
        }
      }

      const item: QueueItem = {
        id,
        file,
        displayName: file.name || 'image',
        detectedType: validation.ok ? validation.detectedType : null,
        status: validation.ok ? 'queued' : 'error',
        progress: 0,
        originalBytes: file.size,
        originalWidth: origW,
        originalHeight: origH,
        edits: createEmptyEdits(),
        result: null,
        errorKey: validation.ok ? null : validation.error,
        previewUrl: canCreateThumb ? URL.createObjectURL(file) : null,
      };

      this.items.push(item);
      currentBytes += file.size;
      newlyAdded.push(item);
    }

    if (newlyAdded.length === 0) return;

    this.batchFinishedState = 'none';
    const isLarge = this.items.length >= LARGE_BATCH_THRESHOLD;
    document.body.classList.toggle('is-large-batch', isLarge);

    const fragment = document.createDocumentFragment();
    newlyAdded.forEach((item, idx) => {
      const refs = this.createCardElement(item, !isLarge && idx < 8 ? idx * 26 : 0);
      this.cardMap.set(item.id, refs);
      fragment.appendChild(refs.li);
    });
    this.queueListEl.appendChild(fragment);

    this.updateDropzoneMode();
    this.syncSlidersFromQueue(!hadValidBefore);
    this.updateWorkspaceControls();
  }

  private createCardElement(item: QueueItem, staggerMs: number): CardRefs {
    const li = document.createElement('li');
    li.className = 'file-card is-entering';
    li.dataset.id = item.id;
    if (staggerMs > 0) {
      li.style.animationDelay = `${staggerMs}ms`;
    }

    const thumb = document.createElement('div');
    thumb.className = 'file-card__thumb';
    if (item.previewUrl) {
      const img = document.createElement('img');
      img.src = item.previewUrl;
      img.alt = '';
      img.decoding = 'async';
      img.loading = 'lazy';
      thumb.appendChild(img);
    } else if (item.detectedType === 'image/heic') {
      thumb.textContent = 'HEIC';
    } else if (item.detectedType) {
      thumb.appendChild(createIcon('image', 20));
    } else {
      thumb.appendChild(createIcon('alert', 20));
    }

    const body = document.createElement('div');
    body.className = 'file-card__body';

    const top = document.createElement('div');
    top.className = 'file-card__top';

    const nameEl = document.createElement('span');
    nameEl.className = 'file-card__name';
    nameEl.textContent = item.displayName;
    nameEl.title = item.displayName;

    const metricsEl = document.createElement('div');
    metricsEl.className = 'file-card__metrics';

    top.append(nameEl, metricsEl);

    const progressTrack = document.createElement('div');
    progressTrack.className = 'progress-track';
    const progressFill = document.createElement('div');
    progressFill.className = 'progress-track__fill';
    progressTrack.appendChild(progressFill);

    const badgesEl = document.createElement('div');
    badgesEl.className = 'file-card__badges';

    const messageEl = document.createElement('p');
    messageEl.className = 'file-card__error is-hidden';

    body.append(top, progressTrack, badgesEl, messageEl);

    const actions = document.createElement('div');
    actions.className = 'file-card__actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'mini-btn';
    editBtn.appendChild(createIcon('crop', 16));
    editBtn.addEventListener('click', () => this.openEditor(item, 'crop'));

    const compareBtn = document.createElement('button');
    compareBtn.type = 'button';
    compareBtn.className = 'mini-btn is-hidden';
    compareBtn.appendChild(createIcon('compare', 16));
    compareBtn.addEventListener('click', () => this.openEditor(item, 'compare'));

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'mini-btn mini-btn--download is-hidden';
    downloadBtn.appendChild(createIcon('download', 16));
    downloadBtn.addEventListener('click', () => this.downloadSingle(item));

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'mini-btn mini-btn--remove';
    removeBtn.appendChild(createIcon('trash', 16));
    removeBtn.addEventListener('click', () => this.removeItem(item.id));

    actions.append(editBtn, compareBtn, downloadBtn, removeBtn);
    li.append(thumb, body, actions);

    const refs: CardRefs = {
      li,
      thumbEl: thumb,
      nameEl,
      metricsEl,
      progressFill,
      badgesEl,
      messageEl,
      editBtn,
      compareBtn,
      downloadBtn,
      removeBtn,
    };

    this.renderCardState(item, refs, false);
    return refs;
  }

  private openEditor(item: QueueItem, initialTab: EditorTab): void {
    if (this.isProcessing || !item.detectedType) return;
    const modal = new ImageEditorModal({
      locale: this.locale,
      item,
      initialTab,
      onApply: (edits) => {
        item.edits = edits;
        item.status = 'queued';
        item.progress = 0;
        item.result = null;
        this.batchFinishedState = 'none';
        this.updateCard(item, false);
        this.updateWorkspaceControls();
      },
      onClose: () => {
        // nothing extra needed
      },
    });
    void modal.open();
  }

  private updateCard(item: QueueItem, animateCompletion = false): void {
    const refs = this.cardMap.get(item.id);
    if (!refs) return;
    this.renderCardState(item, refs, animateCompletion);
  }

  private renderCardState(item: QueueItem, refs: CardRefs, animateCompletion: boolean): void {
    const isValid = item.detectedType !== null;
    const isEdited = hasActiveEdits(item.edits);

    refs.editBtn.setAttribute('aria-label', `${this.t.editFileLabel}: ${item.displayName}`);
    refs.editBtn.title = this.t.editFileLabel;
    refs.editBtn.disabled = this.isProcessing || !isValid;
    refs.editBtn.classList.toggle('is-hidden', !isValid);

    refs.compareBtn.setAttribute('aria-label', `${this.t.compareFileLabel}: ${item.displayName}`);
    refs.compareBtn.title = this.t.compareFileLabel;
    refs.compareBtn.disabled = this.isProcessing;
    refs.compareBtn.classList.toggle('is-hidden', !isValid || (!item.result && !isEdited));

    refs.downloadBtn.setAttribute('aria-label', `${this.t.downloadFileLabel}: ${item.displayName}`);
    refs.downloadBtn.title = this.t.downloadFileLabel;
    refs.removeBtn.setAttribute('aria-label', `${this.t.removeFileLabel}: ${item.displayName}`);
    refs.removeBtn.title = this.t.removeFileLabel;
    refs.removeBtn.disabled = this.isProcessing;

    refs.progressFill.style.width = `${Math.max(0, Math.min(100, item.progress))}%`;
    refs.progressFill.classList.toggle(
      'is-active',
      item.status === 'processing' || item.status === 'decoding-heic'
    );
    refs.progressFill.classList.toggle('is-done', item.status === 'done');
    refs.progressFill.classList.toggle('is-warning', item.status === 'target-missed');
    refs.progressFill.classList.toggle('is-error', item.status === 'error');

    // Metrics: Dimensions + Sizes (with inline SVG arrowRight icon, no text arrows)
    if (item.result) {
      const targetOut = item.result.outputBytes;
      if (
        animateCompletion &&
        !prefersReducedMotion() &&
        this.items.length < LARGE_BATCH_THRESHOLD
      ) {
        this.animateSizeCountdown(refs.metricsEl, item, item.originalBytes, targetOut);
        refs.li.classList.remove('is-just-done');
        void refs.li.offsetWidth;
        refs.li.classList.add('is-just-done');
      } else {
        this.setMetricsComparison(refs.metricsEl, item, targetOut);
      }
      refs.downloadBtn.classList.remove('is-hidden');
    } else {
      refs.metricsEl.replaceChildren();
      if (item.originalWidth && item.originalHeight) {
        const dimSpan = document.createElement('span');
        dimSpan.textContent = `${item.originalWidth}×${item.originalHeight}`;
        refs.metricsEl.appendChild(dimSpan);
      }
      const sizeSpan = document.createElement('span');
      sizeSpan.textContent = formatBytes(item.originalBytes);
      refs.metricsEl.appendChild(sizeSpan);
      refs.downloadBtn.classList.add('is-hidden');
    }

    // Status & detail badges
    refs.badgesEl.replaceChildren();
    const statusBadge = document.createElement('span');
    switch (item.status) {
      case 'queued':
        statusBadge.className = 'badge';
        statusBadge.textContent = this.t.statusQueued;
        break;
      case 'decoding-heic':
        statusBadge.className = 'badge badge--accent';
        statusBadge.textContent = this.t.statusDecodingHeic;
        break;
      case 'processing':
        statusBadge.className = 'badge badge--accent';
        statusBadge.textContent = this.t.statusProcessing;
        break;
      case 'done':
        statusBadge.className = 'badge badge--success';
        statusBadge.appendChild(createIcon('check', 12));
        statusBadge.appendChild(document.createTextNode(this.t.statusDone));
        break;
      case 'target-missed':
        statusBadge.className = 'badge badge--warning';
        statusBadge.textContent = this.t.statusTargetMissed;
        break;
      case 'error':
        statusBadge.className = 'badge badge--danger';
        statusBadge.textContent = this.t.statusError;
        break;
      case 'cancelled':
        statusBadge.className = 'badge';
        statusBadge.textContent = this.t.statusCancelled;
        break;
    }
    refs.badgesEl.appendChild(statusBadge);

    if (hasActiveEdits(item.edits)) {
      const editedBadge = document.createElement('span');
      editedBadge.className = 'badge badge--accent';
      editedBadge.textContent = this.t.badgeEdited;
      refs.badgesEl.appendChild(editedBadge);
    }

    if (item.result) {
      const fmtBadge = document.createElement('span');
      fmtBadge.className = 'badge';
      fmtBadge.textContent = item.result.outputFormat.replace('image/', '').toUpperCase();
      refs.badgesEl.appendChild(fmtBadge);

      const metaBadge = document.createElement('span');
      metaBadge.className = 'badge badge--success';
      metaBadge.textContent = this.t.badgeMetadataStripped;
      refs.badgesEl.appendChild(metaBadge);

      if (item.result.alreadyUnderTarget) {
        const underBadge = document.createElement('span');
        underBadge.className = 'badge badge--accent';
        underBadge.textContent = this.t.badgeUnderTarget;
        refs.badgesEl.appendChild(underBadge);
      }

      if (item.result.fromHeic) {
        const heicBadge = document.createElement('span');
        heicBadge.className = 'badge badge--accent';
        heicBadge.textContent = this.t.badgeHeicConverted;
        refs.badgesEl.appendChild(heicBadge);
      }

      if (item.result.resized) {
        const resBadge = document.createElement('span');
        resBadge.className = 'badge';
        resBadge.textContent = this.t.badgeResized;
        refs.badgesEl.appendChild(resBadge);
      }
    }

    // Error or target-missed warning
    if (item.status === 'error' && item.errorKey) {
      refs.messageEl.className = 'file-card__error';
      refs.messageEl.textContent = this.errorMessageForCode(item.errorKey);
    } else if (item.status === 'target-missed') {
      refs.messageEl.className = 'file-card__warning';
      refs.messageEl.textContent = this.t.errTargetUnreachable;
    } else {
      refs.messageEl.className = 'file-card__error is-hidden';
      refs.messageEl.textContent = '';
    }
  }

  private setMetricsComparison(el: HTMLElement, item: QueueItem, displayedBytes: number): void {
    el.replaceChildren();
    const res = item.result;
    if (res) {
      const dimPair = document.createElement('span');
      dimPair.className = 'metric-pair';
      const dimsChanged =
        res.outputWidth !== res.originalWidth || res.outputHeight !== res.originalHeight;
      if (dimsChanged) {
        dimPair.append(
          document.createTextNode(`${res.originalWidth}×${res.originalHeight}`),
          createIcon('arrowRight', 13),
          document.createTextNode(`${res.outputWidth}×${res.outputHeight}`)
        );
      } else {
        dimPair.textContent = `${res.outputWidth}×${res.outputHeight}`;
      }
      el.appendChild(dimPair);
    }

    const sizePair = document.createElement('span');
    sizePair.className = 'metric-pair';
    const origSpan = document.createElement('span');
    origSpan.textContent = formatBytes(item.originalBytes);

    const newStrong = document.createElement('strong');
    const diffPct =
      item.originalBytes > 0
        ? Math.round(((item.originalBytes - displayedBytes) / item.originalBytes) * 100)
        : 0;
    const pctText = diffPct > 0 ? ` (-${diffPct}%)` : '';
    newStrong.textContent = `${formatBytes(displayedBytes)}${pctText}`;

    sizePair.append(origSpan, createIcon('arrowRight', 13), newStrong);
    el.appendChild(sizePair);
  }

  private animateSizeCountdown(
    el: HTMLElement,
    item: QueueItem,
    fromBytes: number,
    toBytes: number
  ): void {
    const duration = 380;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(fromBytes + (toBytes - fromBytes) * eased);
      this.setMetricsComparison(el, item, current);
      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        this.setMetricsComparison(el, item, toBytes);
      }
    };

    requestAnimationFrame(tick);
  }

  private removeItem(id: string): void {
    if (this.isProcessing) return;
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx === -1) return;

    const removedItem = this.items[idx]!;
    const refs = this.cardMap.get(id);

    const finalizeRemoval = () => {
      const useFlip = !prefersReducedMotion() && this.items.length < LARGE_BATCH_THRESHOLD;
      const beforeRects = new Map<HTMLElement, DOMRect>();
      if (useFlip) {
        for (const other of this.items) {
          if (other.id === id) continue;
          const otherRefs = this.cardMap.get(other.id);
          if (otherRefs) {
            beforeRects.set(otherRefs.li, otherRefs.li.getBoundingClientRect());
          }
        }
      }

      this.items.splice(idx, 1);
      refs?.li.remove();
      this.cardMap.delete(id);

      if (useFlip) {
        for (const [el, before] of beforeRects) {
          const after = el.getBoundingClientRect();
          const dy = before.top - after.top;
          if (Math.abs(dy) > 1) {
            el.style.transition = 'none';
            el.style.transform = `translateY(${dy}px)`;
            requestAnimationFrame(() => {
              el.style.transition = 'transform 240ms var(--ease-smooth)';
              el.style.transform = '';
            });
          }
        }
      }

      document.body.classList.toggle('is-large-batch', this.items.length >= LARGE_BATCH_THRESHOLD);
      if (this.items.length === 0) {
        this.batchFinishedState = 'none';
      }
      this.updateDropzoneMode();
      this.syncSlidersFromQueue(false);
      this.updateWorkspaceControls();

      // Offer Undo for 6 seconds; revoke thumbnail only if undo expires
      this.toast.show(this.t.undoRemovedOne, {
        actionLabel: this.t.actionUndo,
        durationMs: 6000,
        onAction: () => {
          this.restoreItems([{ item: removedItem, index: idx }]);
        },
        onExpire: () => {
          if (removedItem.previewUrl) URL.revokeObjectURL(removedItem.previewUrl);
        },
      });
    };

    if (refs && !prefersReducedMotion() && this.items.length < LARGE_BATCH_THRESHOLD) {
      refs.li.classList.add('is-leaving');
      window.setTimeout(finalizeRemoval, 200);
    } else {
      finalizeRemoval();
    }
  }

  private clearAll(): void {
    if (this.isProcessing || this.items.length === 0) return;
    const snapshot = this.items.map((item, index) => ({ item, index }));
    this.items = [];
    this.cardMap.clear();
    this.queueListEl.replaceChildren();
    this.batchFinishedState = 'none';
    document.body.classList.remove('is-large-batch');
    this.updateDropzoneMode();
    this.syncSlidersFromQueue(false);
    this.updateWorkspaceControls();

    this.toast.show(this.t.undoClearedAll, {
      actionLabel: this.t.actionUndo,
      durationMs: 6000,
      onAction: () => {
        this.restoreItems(snapshot);
      },
      onExpire: () => {
        for (const entry of snapshot) {
          if (entry.item.previewUrl) URL.revokeObjectURL(entry.item.previewUrl);
        }
      },
    });
  }

  private restoreItems(entries: Array<{ item: QueueItem; index: number }>): void {
    if (this.isProcessing) return;
    const sorted = [...entries].sort((a, b) => a.index - b.index);
    for (const { item, index } of sorted) {
      if (this.cardMap.has(item.id)) continue;
      const insertAt = Math.min(index, this.items.length);
      this.items.splice(insertAt, 0, item);
      const refs = this.createCardElement(item, 0);
      this.cardMap.set(item.id, refs);

      const nextItem = this.items[insertAt + 1];
      const nextEl = nextItem ? this.cardMap.get(nextItem.id)?.li ?? null : null;
      this.queueListEl.insertBefore(refs.li, nextEl);
    }

    document.body.classList.toggle('is-large-batch', this.items.length >= LARGE_BATCH_THRESHOLD);
    this.updateDropzoneMode();
    this.syncSlidersFromQueue(false);
    this.updateWorkspaceControls();
  }

  private async startProcessing(): Promise<void> {
    if (this.isProcessing) return;

    const targets = this.items.filter(
      (i) => i.detectedType !== null && (i.status === 'queued' || i.status === 'cancelled')
    );
    if (targets.length === 0) return;

    this.isProcessing = true;
    this.isCancelled = false;
    this.batchFinishedState = 'none';
    this.pool.reset();
    this.updateWorkspaceControls();

    const settings = this.getCurrentSettings();
    let completedCount = 0;
    let nextIndex = 0;

    const updateBatchBar = () => {
      const pct = Math.round((completedCount / targets.length) * 100);
      this.batchProgressLabel.textContent = `${completedCount} / ${targets.length}`;
      this.batchProgressPct.textContent = `${pct}%`;
      this.batchProgressFill.style.width = `${pct}%`;
      this.batchProgressFill.classList.toggle('is-active', this.isProcessing);
    };

    updateBatchBar();

    const runNext = async (): Promise<void> => {
      while (!this.isCancelled) {
        const myIdx = nextIndex++;
        if (myIdx >= targets.length) return;
        const item = targets[myIdx]!;
        if (!item.detectedType) continue;

        item.status = 'processing';
        item.progress = 8;
        item.errorKey = null;
        this.updateCard(item);

        try {
          const result = await this.pool.processFile({
            id: item.id,
            file: item.file,
            detectedType: item.detectedType,
            settings,
            edits: item.edits,
            callbacks: {
              onStatus: (st) => {
                if (this.isCancelled) return;
                item.status = st;
                this.updateCard(item);
              },
              onProgress: (pct) => {
                if (this.isCancelled) return;
                item.progress = pct;
                const refs = this.cardMap.get(item.id);
                if (refs) {
                  refs.progressFill.style.width = `${pct}%`;
                }
              },
            },
          });

          if (this.isCancelled) {
            item.status = 'cancelled';
            item.progress = 0;
            this.updateCard(item);
            return;
          }

          item.originalWidth = result.originalWidth;
          item.originalHeight = result.originalHeight;
          item.result = result;
          item.progress = 100;
          item.status = result.targetReached ? 'done' : 'target-missed';

          // Replace card thumbnail with processed/redacted result so hidden areas aren't shown
          if (this.items.length < THUMBNAIL_LIMIT) {
            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            item.previewUrl = URL.createObjectURL(result.blob);
            const refs = this.cardMap.get(item.id);
            if (refs) {
              const img = document.createElement('img');
              img.src = item.previewUrl;
              img.alt = '';
              img.decoding = 'async';
              refs.thumbEl.replaceChildren(img);
            }
          }

          this.updateCard(item, true);
        } catch (err) {
          const code = err instanceof Error ? err.message : 'unknown';
          if (code === 'cancelled' || this.isCancelled) {
            item.status = 'cancelled';
            item.progress = 0;
          } else {
            item.status = 'error';
            item.progress = 100;
            item.errorKey = code;
          }
          this.updateCard(item);
        } finally {
          completedCount++;
          updateBatchBar();
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(this.pool.concurrency, targets.length) },
      () => runNext()
    );
    await Promise.all(workers);

    this.isProcessing = false;
    this.batchProgressFill.classList.remove('is-active');

    const succeeded = this.items.filter((i) => i.result !== null);
    const failed = this.items.filter((i) => i.status === 'error');

    if (this.isCancelled) {
      this.batchFinishedState = 'cancelled';
    } else if (succeeded.length > 0 && failed.length === 0) {
      this.batchFinishedState = 'done';
      launchCelebration();
    } else if (succeeded.length > 0) {
      this.batchFinishedState = 'partial';
      launchCelebration();
    } else {
      this.batchFinishedState = 'partial';
    }

    for (const item of this.items) {
      const refs = this.cardMap.get(item.id);
      if (refs) {
        refs.removeBtn.disabled = false;
        refs.editBtn.disabled = item.detectedType === null;
        refs.compareBtn.disabled = false;
      }
    }

    this.syncSlidersFromQueue(false);
    this.updateWorkspaceControls();
  }

  private cancelProcessing(): void {
    if (!this.isProcessing) return;
    this.isCancelled = true;
    this.pool.cancelAll();
    for (const item of this.items) {
      if (
        item.status === 'queued' ||
        item.status === 'processing' ||
        item.status === 'decoding-heic'
      ) {
        item.status = 'cancelled';
        item.progress = 0;
        this.updateCard(item);
      }
    }
    this.updateWorkspaceControls();
  }

  private async retryFailed(): Promise<void> {
    if (this.isProcessing) return;
    let count = 0;
    for (const item of this.items) {
      if (item.status === 'error' && item.detectedType !== null) {
        item.status = 'queued';
        item.progress = 0;
        item.errorKey = null;
        this.updateCard(item);
        count++;
      }
    }
    if (count > 0) {
      await this.startProcessing();
    }
  }

  private downloadSingle(item: QueueItem): void {
    if (!item.result) return;
    this.triggerBlobDownload(item.result.blob, item.result.outputName);
  }

  private async downloadResults(): Promise<void> {
    const ready = this.items.filter((i) => i.result !== null);
    if (ready.length === 0) return;

    if (ready.length === 1) {
      this.downloadSingle(ready[0]!);
      return;
    }

    this.downloadAllBtn.disabled = true;
    try {
      const zipBlob = await createSafeZipBlob(
        ready.map((i) => ({
          name: i.result!.outputName,
          blob: i.result!.blob,
        }))
      );
      this.triggerBlobDownload(zipBlob, 'file-toolbox-images.zip');
    } finally {
      this.downloadAllBtn.disabled = false;
    }
  }

  private triggerBlobDownload(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  private errorMessageForCode(code: string): string {
    switch (code as ValidationErrorCode | string) {
      case 'svg_rejected':
        return this.t.errSvgRejected;
      case 'unsupported_type':
        return this.t.errUnsupportedType;
      case 'file_too_large':
        return this.t.errFileTooLarge;
      case 'batch_too_many':
        return this.t.errBatchTooMany;
      case 'batch_too_large':
        return this.t.errBatchTooLarge;
      case 'dimensions_too_large':
        return this.t.errDimensionsTooLarge;
      case 'corrupt_image':
        return this.t.errCorruptImage;
      case 'heic_failed':
        return this.t.errHeicFailed;
      case 'cancelled':
        return this.t.errCancelled;
      default:
        return this.t.errUnknown;
    }
  }

  private refreshAllCardsText(): void {
    for (const item of this.items) {
      this.updateCard(item, false);
    }
  }

  private updateWorkspaceControls(): void {
    const hasItems = this.items.length > 0;
    this.workspaceSection.classList.toggle('is-hidden', !hasItems);

    this.largeBatchNoticeEl.classList.toggle(
      'is-hidden',
      this.items.length < LARGE_BATCH_THRESHOLD
    );

    const queuedCount = this.items.filter(
      (i) => i.detectedType !== null && (i.status === 'queued' || i.status === 'cancelled')
    ).length;
    const readyItems = this.items.filter((i) => i.result !== null);
    const retryableFailed = this.items.filter(
      (i) => i.status === 'error' && i.detectedType !== null
    ).length;

    this.queueCountEl.textContent = `${this.items.length} ${this.t.summaryFiles}`;

    this.processBtn.disabled = this.isProcessing || queuedCount === 0;
    this.processBtnLabel.textContent = this.isProcessing
      ? this.t.actionProcessing
      : this.t.actionProcess;

    this.cancelBtn.classList.toggle('is-hidden', !this.isProcessing);
    this.batchProgressWrap.classList.toggle('is-hidden', !this.isProcessing);

    this.downloadAllBtn.classList.toggle(
      'is-hidden',
      this.isProcessing || readyItems.length === 0
    );
    this.downloadAllLabel.textContent =
      readyItems.length === 1 ? this.t.actionDownloadOne : this.t.actionDownloadZip;

    this.retryFailedBtn.classList.toggle(
      'is-hidden',
      this.isProcessing || retryableFailed === 0
    );
    this.clearAllBtn.disabled = this.isProcessing;

    if (this.batchFinishedState === 'none' || this.isProcessing) {
      this.summaryBannerEl.classList.add('is-hidden');
    } else {
      this.summaryBannerEl.classList.remove('is-hidden');
      const isCleanSuccess = this.batchFinishedState === 'done';
      this.summaryBannerEl.className = isCleanSuccess
        ? 'summary-banner summary-banner--success'
        : 'summary-banner summary-banner--warning';
      this.summaryIconSlot.replaceChildren(createIcon(isCleanSuccess ? 'check' : 'alert', 17));

      this.summaryTextEl.textContent =
        this.batchFinishedState === 'done'
          ? this.t.summaryDoneBanner
          : this.batchFinishedState === 'cancelled'
            ? this.t.summaryCancelledBanner
            : this.t.summaryPartialBanner;

      if (readyItems.length > 0) {
        const origTotal = readyItems.reduce((s, i) => s + i.originalBytes, 0);
        const outTotal = readyItems.reduce((s, i) => s + i.result!.outputBytes, 0);
        const saved = Math.max(0, origTotal - outTotal);
        const pct = origTotal > 0 ? Math.round((saved / origTotal) * 100) : 0;
        this.summarySavingsEl.textContent =
          saved > 0
            ? `${formatBytes(saved)} ${this.t.summarySaved} (${pct}%)`
            : `${readyItems.length} ${this.t.summaryFiles}`;
      } else {
        this.summarySavingsEl.textContent = '';
      }
    }
  }

  private renderText(): void {
    const t = this.t;
    this.heroTitle.textContent = t.toolImageTitle;
    this.heroSubtitle.textContent = t.toolImageSubtitle;

    this.dropSubtitleEl.textContent = t.dropSubtitle;
    this.dropFormatsEl.textContent = t.dropFormats;
    this.dropzoneEl.setAttribute('aria-label', `${t.dropTitle}. ${t.dropSubtitle}`);
    this.updateDropzoneMode();

    this.settingsTitleEl.textContent = t.settingsTitle;
    this.modeTargetLabel.textContent = t.modeTargetSize;
    this.modeTargetTab.title = t.modeTargetTooltip;
    this.modeResizeLabel.textContent = t.modeResize;
    this.modeResizeTab.title = t.modeResizeTooltip;

    this.targetLabelText.textContent = t.targetSizeLabel;
    this.targetExactInput.setAttribute('aria-label', t.targetSizeExactLabel);
    this.targetUnitSelect.setAttribute('aria-label', t.targetSizeExactLabel);
    this.targetShortcutBtns.get('25')!.textContent = '25%';
    this.targetShortcutBtns.get('50')!.textContent = '50%';
    this.targetShortcutBtns.get('75')!.textContent = '75%';
    this.targetShortcutBtns.get('off')!.textContent = t.targetSizeOff;

    this.resizeLabelText.textContent = t.resizeWidthLabel;
    this.resizeExactInput.setAttribute('aria-label', t.resizeExactLabel);
    this.resizeShortcutBtns.get('25')!.textContent = '25%';
    this.resizeShortcutBtns.get('50')!.textContent = '50%';
    this.resizeShortcutBtns.get('75')!.textContent = '75%';
    this.resizeShortcutBtns.get('100')!.textContent = t.resizeOriginalBtn;

    this.estimateTagEl.textContent = t.estimateTag;
    this.estSizeLabelEl.textContent = t.estimateSizeLabel;
    this.estSavedLabelEl.textContent = t.estimateSavingLabel;
    this.estDimsLabelEl.textContent = t.estimateDimsLabel;

    this.formatLabelEl.textContent = t.formatLabel;
    this.formatInfoEl.title = t.formatTooltip;
    this.formatButtons.get('keep')!.textContent = t.formatKeep;
    this.formatButtons.get('image/jpeg')!.textContent = t.formatJpeg;
    this.formatButtons.get('image/png')!.textContent = t.formatPng;
    this.formatButtons.get('image/webp')!.textContent = t.formatWebp;

    this.qualityLabelText.textContent = t.qualityLabel;
    this.qualityInfoEl.title = t.qualityTooltip;
    this.metadataLabelEl.textContent = t.metadataLabel;
    this.metadataBadgeText.textContent = t.metadataAlwaysOn;
    this.metadataHintEl.textContent = t.metadataHint;

    this.largeBatchTextEl.textContent = t.largeBatchNotice;
    this.cancelBtnLabel.textContent = t.actionCancel;
    this.retryFailedBtn.textContent = t.actionRetryFailed;
    this.clearAllBtn.textContent = t.actionClearAll;
    this.queueTitleEl.textContent = t.queueTitle;

    this.updateWorkspaceControls();
  }
}
