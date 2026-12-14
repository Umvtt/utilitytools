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
import type {
  FormatChoice,
  ImageProcessSettings,
  QueueItem,
} from './types';
import { ImageWorkerPool } from './workerPool';
import { createSafeZipBlob } from './zipPackager';

const LARGE_BATCH_THRESHOLD = 40;
const THUMBNAIL_LIMIT = 60;

type TargetPreset = 'off' | '200kb' | '500kb' | '1mb' | '2mb' | 'custom';

interface CardRefs {
  li: HTMLLIElement;
  nameEl: HTMLSpanElement;
  sizesEl: HTMLSpanElement;
  progressFill: HTMLDivElement;
  badgesEl: HTMLDivElement;
  messageEl: HTMLParagraphElement;
  downloadBtn: HTMLButtonElement;
  removeBtn: HTMLButtonElement;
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
  private formatChoice: FormatChoice = 'keep';
  private quality = 0.85;
  private targetPreset: TargetPreset = 'off';
  private customTargetValue = 2;
  private customTargetUnit: 'kb' | 'mb' = 'mb';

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
  private formatLabelEl!: HTMLSpanElement;
  private formatButtons = new Map<FormatChoice, HTMLButtonElement>();

  private targetLabelEl!: HTMLSpanElement;
  private targetHintEl!: HTMLParagraphElement;
  private targetPresetButtons = new Map<TargetPreset, HTMLButtonElement>();
  private customTargetRow!: HTMLDivElement;
  private customTargetInput!: HTMLInputElement;
  private customTargetUnitSelect!: HTMLSelectElement;

  private qualityLabelText!: HTMLSpanElement;
  private qualityValueEl!: HTMLSpanElement;
  private qualitySlider!: HTMLInputElement;

  private metadataLabelEl!: HTMLSpanElement;
  private metadataBadgeText!: HTMLSpanElement;
  private metadataHintEl!: HTMLParagraphElement;

  private workspaceSection!: HTMLElement;
  private largeBatchNoticeEl!: HTMLDivElement;
  private summaryBannerEl!: HTMLDivElement;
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

    // Dropzone
    this.dropzoneEl = document.createElement('div');
    this.dropzoneEl.className = 'dropzone';
    this.dropzoneEl.tabIndex = 0;
    this.dropzoneEl.setAttribute('role', 'button');

    const dropIcon = document.createElement('div');
    dropIcon.className = 'dropzone__icon';
    dropIcon.appendChild(createIcon('upload', 28));

    this.dropTitleEl = document.createElement('h3');
    this.dropTitleEl.className = 'dropzone__title';

    this.dropSubtitleEl = document.createElement('p');
    this.dropSubtitleEl.className = 'dropzone__subtitle';

    this.dropBtnEl = document.createElement('button');
    this.dropBtnEl.type = 'button';
    this.dropBtnEl.className = 'btn btn--primary';

    this.dropFormatsEl = document.createElement('p');
    this.dropFormatsEl.className = 'dropzone__formats';

    this.fileInputEl = document.createElement('input');
    this.fileInputEl.type = 'file';
    this.fileInputEl.multiple = true;
    this.fileInputEl.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,.jpg,.jpeg,.png,.webp';
    this.fileInputEl.className = 'sr-only-input';
    this.fileInputEl.tabIndex = -1;

    this.dropzoneEl.append(
      dropIcon,
      this.dropTitleEl,
      this.dropSubtitleEl,
      this.dropBtnEl,
      this.dropFormatsEl,
      this.fileInputEl
    );

    this.bindDropzoneEvents();

    // Settings panel
    const settingsPanel = this.buildSettingsPanel();

    // Workspace section (hidden until files are added)
    this.workspaceSection = document.createElement('section');
    this.workspaceSection.className = 'panel is-hidden';

    this.largeBatchNoticeEl = document.createElement('div');
    this.largeBatchNoticeEl.className = 'notice-bar is-hidden';

    this.summaryBannerEl = document.createElement('div');
    this.summaryBannerEl.className = 'summary-banner is-hidden';
    this.summaryBannerEl.setAttribute('role', 'status');
    this.summaryBannerEl.setAttribute('aria-live', 'polite');
    this.summaryTextEl = document.createElement('span');
    this.summarySavingsEl = document.createElement('span');
    this.summaryBannerEl.append(this.summaryTextEl, this.summarySavingsEl);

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

    // Action bar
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
    this.retryFailedBtn.className = 'btn btn--ghost is-hidden';
    this.retryFailedBtn.addEventListener('click', () => void this.retryFailed());

    this.clearAllBtn = document.createElement('button');
    this.clearAllBtn.type = 'button';
    this.clearAllBtn.className = 'btn btn--ghost';
    this.clearAllBtn.addEventListener('click', () => this.clearAll());

    rightActions.append(this.retryFailedBtn, this.clearAllBtn);
    actionBar.append(leftActions, rightActions);

    // Queue header & list
    const queueHeader = document.createElement('div');
    queueHeader.className = 'queue-header';
    this.queueTitleEl = document.createElement('h3');
    this.queueTitleEl.className = 'panel__title';
    this.queueTitleEl.style.margin = '0';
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
  }

  public setLocale(locale: Locale): void {
    this.locale = locale;
    this.renderText();
    this.refreshAllCardsText();
    this.updateWorkspaceControls();
  }

  public destroy(): void {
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

    this.settingsTitleEl = document.createElement('h3');
    this.settingsTitleEl.className = 'panel__title';

    const grid = document.createElement('div');
    grid.className = 'settings-grid';

    // 1. Format selector
    const formatGroup = document.createElement('div');
    formatGroup.className = 'setting-group';
    this.formatLabelEl = document.createElement('span');
    this.formatLabelEl.className = 'setting-label';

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
        this.markSettingsChanged();
      });
      this.formatButtons.set(fmt, btn);
      formatSeg.appendChild(btn);
    }

    formatGroup.append(this.formatLabelEl, formatSeg);

    // 2. Target file size
    const targetGroup = document.createElement('div');
    targetGroup.className = 'setting-group';
    this.targetLabelEl = document.createElement('span');
    this.targetLabelEl.className = 'setting-label';

    const presetRow = document.createElement('div');
    presetRow.className = 'preset-row';
    const presets: TargetPreset[] = ['off', '200kb', '500kb', '1mb', '2mb', 'custom'];
    for (const preset of presets) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'preset-chip';
      chip.setAttribute('aria-pressed', String(preset === this.targetPreset));
      chip.addEventListener('click', () => {
        this.targetPreset = preset;
        for (const [k, c] of this.targetPresetButtons) {
          c.setAttribute('aria-pressed', String(k === preset));
        }
        this.customTargetRow.classList.toggle('is-hidden', preset !== 'custom');
        this.markSettingsChanged();
      });
      this.targetPresetButtons.set(preset, chip);
      presetRow.appendChild(chip);
    }

    this.customTargetRow = document.createElement('div');
    this.customTargetRow.className = 'custom-target-row is-hidden';

    this.customTargetInput = document.createElement('input');
    this.customTargetInput.type = 'number';
    this.customTargetInput.min = '10';
    this.customTargetInput.max = '50000';
    this.customTargetInput.step = 'any';
    this.customTargetInput.value = String(this.customTargetValue);
    this.customTargetInput.className = 'text-input';
    this.customTargetInput.setAttribute('aria-label', 'Target file size value');
    this.customTargetInput.addEventListener('input', () => {
      const parsed = Number(this.customTargetInput.value);
      if (Number.isFinite(parsed) && parsed > 0) {
        this.customTargetValue = parsed;
        this.markSettingsChanged();
      }
    });

    this.customTargetUnitSelect = document.createElement('select');
    this.customTargetUnitSelect.className = 'select-input';
    this.customTargetUnitSelect.setAttribute('aria-label', 'Target file size unit');
    const optKb = document.createElement('option');
    optKb.value = 'kb';
    optKb.textContent = 'KB';
    const optMb = document.createElement('option');
    optMb.value = 'mb';
    optMb.textContent = 'MB';
    this.customTargetUnitSelect.append(optKb, optMb);
    this.customTargetUnitSelect.value = this.customTargetUnit;
    this.customTargetUnitSelect.addEventListener('change', () => {
      this.customTargetUnit = this.customTargetUnitSelect.value === 'kb' ? 'kb' : 'mb';
      this.markSettingsChanged();
    });

    this.customTargetRow.append(this.customTargetInput, this.customTargetUnitSelect);

    this.targetHintEl = document.createElement('p');
    this.targetHintEl.className = 'setting-hint';

    targetGroup.append(this.targetLabelEl, presetRow, this.customTargetRow, this.targetHintEl);

    // 3. Quality + Metadata removal
    const qualityMetaGroup = document.createElement('div');
    qualityMetaGroup.className = 'setting-group';

    const qualityLabelRow = document.createElement('label');
    qualityLabelRow.className = 'setting-label';
    qualityLabelRow.htmlFor = 'ft-quality-slider';
    this.qualityLabelText = document.createElement('span');
    this.qualityValueEl = document.createElement('span');
    this.qualityValueEl.textContent = `${Math.round(this.quality * 100)}%`;
    qualityLabelRow.append(this.qualityLabelText, this.qualityValueEl);

    this.qualitySlider = document.createElement('input');
    this.qualitySlider.id = 'ft-quality-slider';
    this.qualitySlider.type = 'range';
    this.qualitySlider.min = '25';
    this.qualitySlider.max = '100';
    this.qualitySlider.step = '1';
    this.qualitySlider.value = String(Math.round(this.quality * 100));
    this.qualitySlider.className = 'range-input';
    this.qualitySlider.addEventListener('input', () => {
      const val = Number(this.qualitySlider.value);
      this.quality = Math.min(1, Math.max(0.25, val / 100));
      this.qualityValueEl.textContent = `${val}%`;
      this.markSettingsChanged();
    });

    this.metadataLabelEl = document.createElement('span');
    this.metadataLabelEl.className = 'setting-label';
    this.metadataLabelEl.style.marginTop = '6px';

    const metadataCard = document.createElement('div');
    metadataCard.className = 'metadata-card';
    metadataCard.appendChild(createIcon('shield', 16));
    this.metadataBadgeText = document.createElement('span');
    metadataCard.appendChild(this.metadataBadgeText);

    this.metadataHintEl = document.createElement('p');
    this.metadataHintEl.className = 'setting-hint';

    qualityMetaGroup.append(
      qualityLabelRow,
      this.qualitySlider,
      this.metadataLabelEl,
      metadataCard,
      this.metadataHintEl
    );

    grid.append(formatGroup, targetGroup, qualityMetaGroup);
    panel.append(this.settingsTitleEl, grid);
    return panel;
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
        this.dropTitleEl.textContent = this.t.dropTitle;
      }
    });

    this.dropzoneEl.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dragDepth = 0;
      this.dropzoneEl.classList.remove('is-dragover');
      this.dropTitleEl.textContent = this.t.dropTitle;
      const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
      if (files.length > 0) {
        void this.addFiles(files);
      }
    });
  }

  private getCurrentSettings(): ImageProcessSettings {
    let targetBytes: number | null = null;
    switch (this.targetPreset) {
      case 'off':
        targetBytes = null;
        break;
      case '200kb':
        targetBytes = 200 * 1024;
        break;
      case '500kb':
        targetBytes = 500 * 1024;
        break;
      case '1mb':
        targetBytes = 1024 * 1024;
        break;
      case '2mb':
        targetBytes = 2 * 1024 * 1024;
        break;
      case 'custom': {
        const multiplier = this.customTargetUnit === 'kb' ? 1024 : 1024 * 1024;
        targetBytes = Math.max(10 * 1024, Math.round(this.customTargetValue * multiplier));
        break;
      }
    }

    return {
      format: this.formatChoice,
      quality: this.quality,
      targetBytes,
    };
  }

  private markSettingsChanged(): void {
    if (this.isProcessing) return;
    // Allow re-running already-processed items with updated settings
    let changed = false;
    for (const item of this.items) {
      if (item.detectedType && (item.status === 'done' || item.status === 'target-missed' || item.status === 'cancelled')) {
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

      const item: QueueItem = {
        id,
        file,
        displayName: file.name || 'image',
        detectedType: validation.ok ? validation.detectedType : null,
        status: validation.ok ? 'queued' : 'error',
        progress: 0,
        originalBytes: file.size,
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
      const refs = this.createCardElement(item, !isLarge && idx < 8 ? idx * 28 : 0);
      this.cardMap.set(item.id, refs);
      fragment.appendChild(refs.li);
    });
    this.queueListEl.appendChild(fragment);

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
    } else {
      thumb.textContent =
        item.detectedType === 'image/heic'
          ? 'HEIC'
          : item.detectedType
            ? item.detectedType.replace('image/', '').toUpperCase()
            : '!';
    }

    const body = document.createElement('div');
    body.className = 'file-card__body';

    const top = document.createElement('div');
    top.className = 'file-card__top';

    const nameEl = document.createElement('span');
    nameEl.className = 'file-card__name';
    // Always plain text — never HTML
    nameEl.textContent = item.displayName;
    nameEl.title = item.displayName;

    const sizesEl = document.createElement('span');
    sizesEl.className = 'file-card__sizes';

    top.append(nameEl, sizesEl);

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

    actions.append(downloadBtn, removeBtn);
    li.append(thumb, body, actions);

    const refs: CardRefs = {
      li,
      nameEl,
      sizesEl,
      progressFill,
      badgesEl,
      messageEl,
      downloadBtn,
      removeBtn,
    };

    this.renderCardState(item, refs, false);
    return refs;
  }

  private updateCard(item: QueueItem, animateCompletion = false): void {
    const refs = this.cardMap.get(item.id);
    if (!refs) return;
    this.renderCardState(item, refs, animateCompletion);
  }

  private renderCardState(item: QueueItem, refs: CardRefs, animateCompletion: boolean): void {
    refs.downloadBtn.setAttribute('aria-label', `${this.t.downloadFileLabel}: ${item.displayName}`);
    refs.removeBtn.setAttribute('aria-label', `${this.t.removeFileLabel}: ${item.displayName}`);
    refs.removeBtn.disabled = this.isProcessing;

    // Progress bar
    refs.progressFill.style.width = `${Math.max(0, Math.min(100, item.progress))}%`;
    refs.progressFill.classList.toggle(
      'is-active',
      item.status === 'processing' || item.status === 'decoding-heic'
    );
    refs.progressFill.classList.toggle('is-done', item.status === 'done');
    refs.progressFill.classList.toggle('is-warning', item.status === 'target-missed');
    refs.progressFill.classList.toggle('is-error', item.status === 'error');

    // Sizes display (with animated countdown when finishing)
    if (item.result) {
      const targetOut = item.result.outputBytes;
      if (
        animateCompletion &&
        !prefersReducedMotion() &&
        this.items.length < LARGE_BATCH_THRESHOLD
      ) {
        this.animateSizeCountdown(refs.sizesEl, item.originalBytes, targetOut);
        refs.li.classList.remove('is-just-done');
        void refs.li.offsetWidth;
        refs.li.classList.add('is-just-done');
      } else {
        this.setSizeComparison(refs.sizesEl, item.originalBytes, targetOut);
      }
      refs.downloadBtn.classList.remove('is-hidden');
    } else {
      refs.sizesEl.textContent = formatBytes(item.originalBytes);
      refs.downloadBtn.classList.add('is-hidden');
    }

    // Status & detail badges (all plain text)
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
        statusBadge.textContent = this.t.statusDone;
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

    if (item.result) {
      const fmtBadge = document.createElement('span');
      fmtBadge.className = 'badge';
      fmtBadge.textContent = item.result.outputFormat.replace('image/', '').toUpperCase();
      refs.badgesEl.appendChild(fmtBadge);

      const metaBadge = document.createElement('span');
      metaBadge.className = 'badge badge--success';
      metaBadge.textContent = this.t.badgeMetadataStripped;
      refs.badgesEl.appendChild(metaBadge);

      if (item.result.fromHeic) {
        const heicBadge = document.createElement('span');
        heicBadge.className = 'badge badge--accent';
        heicBadge.textContent = this.t.badgeHeicConverted;
        refs.badgesEl.appendChild(heicBadge);
      }

      if (item.result.resized) {
        const resBadge = document.createElement('span');
        resBadge.className = 'badge';
        resBadge.textContent = `${this.t.badgeResized} (${item.result.outputWidth}×${item.result.outputHeight})`;
        refs.badgesEl.appendChild(resBadge);
      }
    }

    // Error or target-missed warning message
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

  private setSizeComparison(el: HTMLElement, origBytes: number, newBytes: number): void {
    el.replaceChildren();
    const origSpan = document.createElement('span');
    origSpan.textContent = `${formatBytes(origBytes)} → `;
    const newStrong = document.createElement('strong');
    const diffPct = origBytes > 0 ? Math.round(((origBytes - newBytes) / origBytes) * 100) : 0;
    const pctText = diffPct > 0 ? ` (-${diffPct}%)` : '';
    newStrong.textContent = `${formatBytes(newBytes)}${pctText}`;
    el.append(origSpan, newStrong);
  }

  private animateSizeCountdown(el: HTMLElement, fromBytes: number, toBytes: number): void {
    const duration = 380;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(fromBytes + (toBytes - fromBytes) * eased);
      this.setSizeComparison(el, fromBytes, current);
      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        this.setSizeComparison(el, fromBytes, toBytes);
      }
    };

    requestAnimationFrame(tick);
  }

  private removeItem(id: string): void {
    if (this.isProcessing) return;
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx === -1) return;

    const item = this.items[idx]!;
    const refs = this.cardMap.get(id);

    const finalizeRemoval = () => {
      // Capture positions of remaining cards for smooth FLIP glide
      const useFlip =
        !prefersReducedMotion() && this.items.length < LARGE_BATCH_THRESHOLD;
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

      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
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

      document.body.classList.toggle(
        'is-large-batch',
        this.items.length >= LARGE_BATCH_THRESHOLD
      );
      if (this.items.length === 0) {
        this.batchFinishedState = 'none';
      }
      this.updateWorkspaceControls();
    };

    if (refs && !prefersReducedMotion() && this.items.length < LARGE_BATCH_THRESHOLD) {
      refs.li.classList.add('is-leaving');
      window.setTimeout(finalizeRemoval, 210);
    } else {
      finalizeRemoval();
    }
  }

  private clearAll(): void {
    if (this.isProcessing) return;
    for (const item of this.items) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    this.items = [];
    this.cardMap.clear();
    this.queueListEl.replaceChildren();
    this.batchFinishedState = 'none';
    document.body.classList.remove('is-large-batch');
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

          item.result = result;
          item.progress = 100;
          item.status = result.targetReached ? 'done' : 'target-missed';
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

    // Re-enable remove buttons
    for (const item of this.items) {
      const refs = this.cardMap.get(item.id);
      if (refs) refs.removeBtn.disabled = false;
    }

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

    // Summary banner
    if (this.batchFinishedState === 'none' || this.isProcessing) {
      this.summaryBannerEl.classList.add('is-hidden');
    } else {
      this.summaryBannerEl.classList.remove('is-hidden');
      const isCleanSuccess = this.batchFinishedState === 'done';
      this.summaryBannerEl.className = isCleanSuccess
        ? 'summary-banner summary-banner--success'
        : 'summary-banner summary-banner--warning';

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

    this.dropTitleEl.textContent = t.dropTitle;
    this.dropSubtitleEl.textContent = t.dropSubtitle;
    this.dropBtnEl.textContent = t.dropButton;
    this.dropFormatsEl.textContent = t.dropFormats;
    this.dropzoneEl.setAttribute('aria-label', `${t.dropTitle}. ${t.dropSubtitle}`);

    this.settingsTitleEl.textContent = t.settingsTitle;
    this.formatLabelEl.textContent = t.formatLabel;
    this.formatButtons.get('keep')!.textContent = t.formatKeep;
    this.formatButtons.get('image/jpeg')!.textContent = t.formatJpeg;
    this.formatButtons.get('image/png')!.textContent = t.formatPng;
    this.formatButtons.get('image/webp')!.textContent = t.formatWebp;

    this.targetLabelEl.textContent = t.targetSizeLabel;
    this.targetHintEl.textContent = t.targetSizeHint;
    this.targetPresetButtons.get('off')!.textContent = t.targetSizeOff;
    this.targetPresetButtons.get('200kb')!.textContent = '200 KB';
    this.targetPresetButtons.get('500kb')!.textContent = '500 KB';
    this.targetPresetButtons.get('1mb')!.textContent = '1 MB';
    this.targetPresetButtons.get('2mb')!.textContent = '2 MB';
    this.targetPresetButtons.get('custom')!.textContent = t.targetSizeCustom;

    this.qualityLabelText.textContent = t.qualityLabel;
    this.metadataLabelEl.textContent = t.metadataLabel;
    this.metadataBadgeText.textContent = t.metadataAlwaysOn;
    this.metadataHintEl.textContent = t.metadataHint;

    this.largeBatchNoticeEl.textContent = t.largeBatchNotice;
    this.cancelBtnLabel.textContent = t.actionCancel;
    this.retryFailedBtn.textContent = t.actionRetryFailed;
    this.clearAllBtn.textContent = t.actionClearAll;
    this.queueTitleEl.textContent = t.queueTitle;

    this.updateWorkspaceControls();
  }
}
