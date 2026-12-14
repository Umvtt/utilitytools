import { translations, type Locale, type Translations } from '../../i18n/translations';
import { formatBytes } from '../../ui/formatBytes';
import { createIcon } from '../../ui/icons';
import { decodeHeicToBitmap } from './heic';
import {
  MIN_BLUR_STRENGTH,
  clampNormalizedRect,
  cloneEdits,
  computeAspectCrop,
  createEmptyEdits,
  getFinalEditedDimensions,
  getOrientedDimensions,
  renderEditedCanvas,
  rotateDegrees,
} from './transforms';
import type { ImageEdits, NormalizedRect, PrivacyMode, QueueItem } from './types';

export type EditorTab = 'crop' | 'rotate' | 'blur' | 'compare';

type DragMode =
  | { kind: 'none' }
  | { kind: 'crop-move'; startX: number; startY: number; orig: NormalizedRect }
  | {
      kind: 'crop-corner';
      corner: 'nw' | 'ne' | 'sw' | 'se';
      orig: NormalizedRect;
    }
  | { kind: 'blur-draw'; startX: number; startY: number; curX: number; curY: number };

const MAX_PREVIEW_SIDE = 1100;

export class ImageEditorModal {
  private locale: Locale;
  private item: QueueItem;
  private draft: ImageEdits;
  private activeTab: EditorTab;
  private onApply: (edits: ImageEdits) => void;
  private onClose: () => void;

  private backdrop!: HTMLDivElement;
  private stageEl!: HTMLDivElement;
  private controlsEl!: HTMLDivElement;
  private tabButtons = new Map<EditorTab, HTMLButtonElement>();

  // Decoded bitmaps for fast preview (scaled down for crisp 60fps interaction; full-res runs in Worker)
  private sourceBitmap: ImageBitmap | null = null;
  private processedBitmap: ImageBitmap | null = null;
  private previewSource: HTMLCanvasElement | null = null;

  // Interactive canvas refs
  private editCanvas!: HTMLCanvasElement;
  private drag: DragMode = { kind: 'none' };
  private privacyMode: PrivacyMode = 'blackout';
  private blurStrength = 75;
  private compareSplit = 50; // 0..100%

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }
  };

  constructor(params: {
    locale: Locale;
    item: QueueItem;
    initialTab: EditorTab;
    onApply: (edits: ImageEdits) => void;
    onClose: () => void;
  }) {
    this.locale = params.locale;
    this.item = params.item;
    this.draft = cloneEdits(params.item.edits);
    this.activeTab = params.initialTab;
    this.onApply = params.onApply;
    this.onClose = params.onClose;
  }

  private get t(): Translations {
    return translations[this.locale];
  }

  public async open(): Promise<void> {
    this.buildModalShell();
    document.body.appendChild(this.backdrop);
    window.addEventListener('keydown', this.handleKeyDown);

    try {
      if (this.item.detectedType === 'image/heic') {
        this.sourceBitmap = await decodeHeicToBitmap(this.item.file);
      } else {
        this.sourceBitmap = await createImageBitmap(this.item.file, {
          imageOrientation: 'from-image',
        });
      }

      // Create a smooth preview-sized source canvas so dragging crop/blur stays 60fps
      const sw = this.sourceBitmap.width;
      const sh = this.sourceBitmap.height;
      const scale = Math.min(1, MAX_PREVIEW_SIDE / Math.max(sw, sh));
      const pw = Math.max(1, Math.round(sw * scale));
      const ph = Math.max(1, Math.round(sh * scale));
      const c = document.createElement('canvas');
      c.width = pw;
      c.height = ph;
      const ctx = c.getContext('2d');
      ctx?.drawImage(this.sourceBitmap, 0, 0, pw, ph);
      this.previewSource = c;

      if (this.item.result) {
        this.processedBitmap = await createImageBitmap(this.item.result.blob);
      }

      this.renderActiveTab();
    } catch {
      this.stageEl.replaceChildren();
      const err = document.createElement('p');
      err.className = 'file-card__error';
      err.textContent = this.t.errCorruptImage;
      this.stageEl.appendChild(err);
    }
  }

  public close(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    this.sourceBitmap?.close();
    this.processedBitmap?.close();
    this.sourceBitmap = null;
    this.processedBitmap = null;
    this.previewSource = null;
    this.backdrop?.remove();
    this.onClose();
  }

  private buildModalShell(): void {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'modal-backdrop';
    this.backdrop.setAttribute('role', 'dialog');
    this.backdrop.setAttribute('aria-modal', 'true');
    this.backdrop.setAttribute('aria-label', this.t.editorTitle);
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    const dialog = document.createElement('div');
    dialog.className = 'modal-dialog';

    // Header
    const header = document.createElement('div');
    header.className = 'modal-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'modal-title-group';
    const title = document.createElement('h3');
    title.className = 'modal-title';
    title.textContent = this.t.editorTitle;
    const sub = document.createElement('p');
    sub.className = 'modal-subtitle';
    // Strictly plain text — never HTML
    sub.textContent = this.item.displayName;
    titleGroup.append(title, sub);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'mini-btn';
    closeBtn.setAttribute('aria-label', this.t.editorClose);
    closeBtn.appendChild(createIcon('close', 16));
    closeBtn.addEventListener('click', () => this.close());

    header.append(titleGroup, closeBtn);

    // Tabs
    const tabs = document.createElement('div');
    tabs.className = 'editor-tabs';
    tabs.setAttribute('role', 'tablist');

    const tabDefs: Array<{ id: EditorTab; icon: 'crop' | 'rotateRight' | 'blur' | 'compare'; label: string }> = [
      { id: 'crop', icon: 'crop', label: this.t.editorTabCrop },
      { id: 'rotate', icon: 'rotateRight', label: this.t.editorTabRotate },
      { id: 'blur', icon: 'blur', label: this.t.editorTabBlur },
      { id: 'compare', icon: 'compare', label: this.t.editorTabCompare },
    ];

    for (const def of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(def.id === this.activeTab));
      btn.appendChild(createIcon(def.icon, 15));
      const span = document.createElement('span');
      span.textContent = def.label;
      btn.appendChild(span);
      btn.addEventListener('click', () => {
        this.activeTab = def.id;
        for (const [k, b] of this.tabButtons) {
          b.setAttribute('aria-selected', String(k === def.id));
        }
        this.renderActiveTab();
      });
      this.tabButtons.set(def.id, btn);
      tabs.appendChild(btn);
    }

    // Stage
    this.stageEl = document.createElement('div');
    this.stageEl.className = 'editor-stage';
    const loading = document.createElement('p');
    loading.className = 'setting-hint';
    loading.textContent = this.t.editorLoading;
    this.stageEl.appendChild(loading);

    // Controls
    this.controlsEl = document.createElement('div');
    this.controlsEl.className = 'editor-controls';

    // Footer
    const footer = document.createElement('div');
    footer.className = 'editor-footer';

    const resetAllBtn = document.createElement('button');
    resetAllBtn.type = 'button';
    resetAllBtn.className = 'btn btn--ghost btn--sm';
    resetAllBtn.appendChild(createIcon('undo', 15));
    const resetSpan = document.createElement('span');
    resetSpan.textContent = this.t.editorResetAll;
    resetAllBtn.appendChild(resetSpan);
    resetAllBtn.addEventListener('click', () => {
      this.draft = createEmptyEdits();
      this.renderActiveTab();
    });

    const rightFooter = document.createElement('div');
    rightFooter.className = 'editor-btn-group';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn--ghost btn--sm';
    cancelBtn.textContent = this.t.actionCancel;
    cancelBtn.addEventListener('click', () => this.close());

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'btn btn--primary btn--sm';
    applyBtn.appendChild(createIcon('check', 15));
    const applySpan = document.createElement('span');
    applySpan.textContent = this.t.editorApply;
    applyBtn.appendChild(applySpan);
    applyBtn.addEventListener('click', () => {
      this.onApply(cloneEdits(this.draft));
      this.close();
    });

    rightFooter.append(cancelBtn, applyBtn);
    footer.append(resetAllBtn, rightFooter);

    dialog.append(header, tabs, this.stageEl, this.controlsEl, footer);
    this.backdrop.appendChild(dialog);
  }

  private renderActiveTab(): void {
    if (!this.previewSource || !this.sourceBitmap) return;
    this.stageEl.replaceChildren();
    this.controlsEl.replaceChildren();

    if (this.activeTab === 'compare') {
      this.renderCompareTab();
      return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'editor-canvas-wrap';

    this.editCanvas = document.createElement('canvas');
    this.editCanvas.className =
      this.activeTab === 'blur' ? 'editor-canvas is-crosshair' : 'editor-canvas';
    wrap.appendChild(this.editCanvas);
    this.stageEl.appendChild(wrap);

    if (this.activeTab === 'crop') {
      this.bindCropPointerEvents();
      this.renderCropControls();
    } else if (this.activeTab === 'rotate') {
      this.renderRotateControls();
    } else if (this.activeTab === 'blur') {
      this.bindBlurPointerEvents();
      this.renderBlurControls();
    }

    this.redrawEditCanvas();
  }

  private redrawEditCanvas(): void {
    if (!this.previewSource || !this.editCanvas) return;

    // Render oriented + blurred preview (crop overlay is drawn on top in Crop tab,
    // and applied cleanly in Rotate tab)
    const previewEdits: ImageEdits = {
      rotation: this.draft.rotation,
      flipH: this.draft.flipH,
      flipV: this.draft.flipV,
      crop: this.activeTab === 'rotate' ? this.draft.crop : null,
      blurRegions: this.draft.blurRegions,
    };

    const rendered = renderEditedCanvas(
      this.previewSource,
      this.previewSource.width,
      this.previewSource.height,
      previewEdits,
      (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      }
    ) as HTMLCanvasElement;

    this.editCanvas.width = rendered.width;
    this.editCanvas.height = rendered.height;
    const ctx = this.editCanvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, rendered.width, rendered.height);
    ctx.drawImage(rendered, 0, 0);

    // Draw interactive crop overlay in Crop tab
    if (this.activeTab === 'crop') {
      const rect = this.draft.crop ?? { x: 0, y: 0, w: 1, h: 1 };
      const rx = rect.x * rendered.width;
      const ry = rect.y * rendered.height;
      const rw = rect.w * rendered.width;
      const rh = rect.h * rendered.height;

      // Dim outside region
      ctx.save();
      ctx.fillStyle = 'rgba(10, 15, 28, 0.52)';
      ctx.fillRect(0, 0, rendered.width, ry);
      ctx.fillRect(0, ry + rh, rendered.width, rendered.height - (ry + rh));
      ctx.fillRect(0, ry, rx, rh);
      ctx.fillRect(rx + rw, ry, rendered.width - (rx + rw), rh);

      // Crop border + rule-of-thirds grid
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, rendered.width * 0.003);
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      for (const f of [1 / 3, 2 / 3]) {
        ctx.beginPath();
        ctx.moveTo(rx + rw * f, ry);
        ctx.lineTo(rx + rw * f, ry + rh);
        ctx.moveTo(rx, ry + rh * f);
        ctx.lineTo(rx + rw, ry + rh * f);
        ctx.stroke();
      }

      // Corner handles
      const hs = Math.max(10, Math.min(20, rendered.width * 0.025));
      ctx.fillStyle = '#4f46e5';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      const corners = [
        [rx, ry],
        [rx + rw, ry],
        [rx, ry + rh],
        [rx + rw, ry + rh],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillRect(cx! - hs / 2, cy! - hs / 2, hs, hs);
        ctx.strokeRect(cx! - hs / 2, cy! - hs / 2, hs, hs);
      }
      ctx.restore();
    }

    // Draw in-progress blur box outline in Blur tab
    if (this.activeTab === 'blur' && this.drag.kind === 'blur-draw') {
      const x = Math.min(this.drag.startX, this.drag.curX) * rendered.width;
      const y = Math.min(this.drag.startY, this.drag.curY) * rendered.height;
      const w = Math.abs(this.drag.curX - this.drag.startX) * rendered.width;
      const h = Math.abs(this.drag.curY - this.drag.startY) * rendered.height;
      ctx.save();
      ctx.fillStyle = 'rgba(79, 70, 229, 0.22)';
      ctx.strokeStyle = '#4f46e5';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }
  }

  private getNormalizedPointer(e: PointerEvent): { x: number; y: number } {
    const rect = this.editCanvas.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  }

  private bindCropPointerEvents(): void {
    const canvas = this.editCanvas;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const pt = this.getNormalizedPointer(e);
      const cur = this.draft.crop ?? { x: 0, y: 0, w: 1, h: 1 };
      const hitRadius = 0.08;

      const corners: Array<{ id: 'nw' | 'ne' | 'sw' | 'se'; cx: number; cy: number }> = [
        { id: 'nw', cx: cur.x, cy: cur.y },
        { id: 'ne', cx: cur.x + cur.w, cy: cur.y },
        { id: 'sw', cx: cur.x, cy: cur.y + cur.h },
        { id: 'se', cx: cur.x + cur.w, cy: cur.y + cur.h },
      ];

      for (const c of corners) {
        if (Math.hypot(pt.x - c.cx, pt.y - c.cy) <= hitRadius) {
          this.drag = { kind: 'crop-corner', corner: c.id, orig: { ...cur } };
          return;
        }
      }

      if (
        pt.x >= cur.x &&
        pt.x <= cur.x + cur.w &&
        pt.y >= cur.y &&
        pt.y <= cur.y + cur.h
      ) {
        this.drag = { kind: 'crop-move', startX: pt.x, startY: pt.y, orig: { ...cur } };
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (this.drag.kind === 'none') return;
      const pt = this.getNormalizedPointer(e);

      if (this.drag.kind === 'crop-move') {
        const dx = pt.x - this.drag.startX;
        const dy = pt.y - this.drag.startY;
        this.draft.crop = clampNormalizedRect({
          x: this.drag.orig.x + dx,
          y: this.drag.orig.y + dy,
          w: this.drag.orig.w,
          h: this.drag.orig.h,
        });
      } else if (this.drag.kind === 'crop-corner') {
        const o = this.drag.orig;
        let x1 = o.x;
        let y1 = o.y;
        let x2 = o.x + o.w;
        let y2 = o.y + o.h;
        const minS = 0.06;

        if (this.drag.corner === 'nw') {
          x1 = Math.min(x2 - minS, pt.x);
          y1 = Math.min(y2 - minS, pt.y);
        } else if (this.drag.corner === 'ne') {
          x2 = Math.max(x1 + minS, pt.x);
          y1 = Math.min(y2 - minS, pt.y);
        } else if (this.drag.corner === 'sw') {
          x1 = Math.min(x2 - minS, pt.x);
          y2 = Math.max(y1 + minS, pt.y);
        } else if (this.drag.corner === 'se') {
          x2 = Math.max(x1 + minS, pt.x);
          y2 = Math.max(y1 + minS, pt.y);
        }
        this.draft.crop = clampNormalizedRect({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, minS);
      }

      this.redrawEditCanvas();
      this.updateCropDimensionBadge();
    });

    const endDrag = () => {
      this.drag = { kind: 'none' };
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
  }

  private cropDimsEl: HTMLSpanElement | null = null;

  private updateCropDimensionBadge(): void {
    if (!this.cropDimsEl || !this.sourceBitmap) return;
    const dims = getFinalEditedDimensions(
      this.sourceBitmap.width,
      this.sourceBitmap.height,
      this.draft
    );
    this.cropDimsEl.textContent = `${dims.width} × ${dims.height} px`;
  }

  private renderCropControls(): void {
    const toolbar = document.createElement('div');
    toolbar.className = 'editor-toolbar';

    const ratios = document.createElement('div');
    ratios.className = 'editor-btn-group';

    const presets: Array<{ label: string; ratio: number | null }> = [
      { label: this.t.cropReset, ratio: null },
      { label: '1:1', ratio: 1 },
      { label: '4:3', ratio: 4 / 3 },
      { label: '16:9', ratio: 16 / 9 },
      { label: '3:2', ratio: 3 / 2 },
    ];

    for (const p of presets) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'preset-chip';
      chip.textContent = p.label;
      chip.addEventListener('click', () => {
        if (!this.sourceBitmap) return;
        if (p.ratio === null) {
          this.draft.crop = null;
        } else {
          const oriented = getOrientedDimensions(
            this.sourceBitmap.width,
            this.sourceBitmap.height,
            this.draft.rotation
          );
          this.draft.crop = computeAspectCrop(oriented.width, oriented.height, p.ratio);
        }
        this.redrawEditCanvas();
        this.updateCropDimensionBadge();
      });
      ratios.appendChild(chip);
    }

    this.cropDimsEl = document.createElement('span');
    this.cropDimsEl.className = 'badge badge--accent';
    this.updateCropDimensionBadge();

    toolbar.append(ratios, this.cropDimsEl);

    const hint = document.createElement('p');
    hint.className = 'setting-hint';
    hint.textContent = this.t.cropHint;

    this.controlsEl.append(toolbar, hint);
  }

  private renderRotateControls(): void {
    const toolbar = document.createElement('div');
    toolbar.className = 'editor-toolbar';

    const group = document.createElement('div');
    group.className = 'editor-btn-group';

    const makeBtn = (
      iconName: 'rotateLeft' | 'rotateRight' | 'flipH' | 'flipV',
      label: string,
      onClick: () => void
    ) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--ghost btn--sm';
      btn.appendChild(createIcon(iconName, 16));
      const span = document.createElement('span');
      span.textContent = label;
      btn.appendChild(span);
      btn.addEventListener('click', () => {
        onClick();
        this.redrawEditCanvas();
      });
      return btn;
    };

    group.append(
      makeBtn('rotateLeft', this.t.rotateLeft, () => {
        this.draft.rotation = rotateDegrees(this.draft.rotation, -90);
      }),
      makeBtn('rotateRight', this.t.rotateRight, () => {
        this.draft.rotation = rotateDegrees(this.draft.rotation, 90);
      }),
      makeBtn('flipH', this.t.flipHorizontal, () => {
        this.draft.flipH = !this.draft.flipH;
      }),
      makeBtn('flipV', this.t.flipVertical, () => {
        this.draft.flipV = !this.draft.flipV;
      })
    );

    toolbar.appendChild(group);

    const hint = document.createElement('p');
    hint.className = 'setting-hint';
    hint.textContent = this.t.rotateHint;

    this.controlsEl.append(toolbar, hint);
  }

  private blurCountBadge: HTMLSpanElement | null = null;

  private updateBlurBadge(): void {
    if (!this.blurCountBadge) return;
    this.blurCountBadge.textContent = `${this.draft.blurRegions.length} ${this.t.blurCount}`;
  }

  private bindBlurPointerEvents(): void {
    const canvas = this.editCanvas;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const pt = this.getNormalizedPointer(e);
      this.drag = {
        kind: 'blur-draw',
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
      };
      this.redrawEditCanvas();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (this.drag.kind !== 'blur-draw') return;
      const pt = this.getNormalizedPointer(e);
      this.drag.curX = pt.x;
      this.drag.curY = pt.y;
      this.redrawEditCanvas();
    });

    const finishBlur = () => {
      if (this.drag.kind !== 'blur-draw') return;
      const x = Math.min(this.drag.startX, this.drag.curX);
      const y = Math.min(this.drag.startY, this.drag.curY);
      const w = Math.abs(this.drag.curX - this.drag.startX);
      const h = Math.abs(this.drag.curY - this.drag.startY);
      this.drag = { kind: 'none' };

      if (w >= 0.015 && h >= 0.015) {
        this.draft.blurRegions.push({
          ...clampNormalizedRect({ x, y, w, h }, 0.015),
          mode: this.privacyMode,
          strength: Math.max(MIN_BLUR_STRENGTH, this.blurStrength),
        });
        this.updateBlurBadge();
      }
      this.redrawEditCanvas();
    };

    canvas.addEventListener('pointerup', finishBlur);
    canvas.addEventListener('pointercancel', finishBlur);
  }

  private renderBlurControls(): void {
    const toolbar = document.createElement('div');
    toolbar.className = 'editor-toolbar';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'editor-btn-group';

    const blackoutBtn = document.createElement('button');
    blackoutBtn.type = 'button';
    blackoutBtn.className = 'preset-chip';
    blackoutBtn.textContent = this.t.privacyModeBlackout;
    blackoutBtn.setAttribute('aria-pressed', String(this.privacyMode === 'blackout'));

    const blurBtn = document.createElement('button');
    blurBtn.type = 'button';
    blurBtn.className = 'preset-chip';
    blurBtn.textContent = this.t.privacyModeBlur;
    blurBtn.setAttribute('aria-pressed', String(this.privacyMode === 'blur'));

    const strengthWrap = document.createElement('div');
    strengthWrap.className = 'editor-btn-group';
    strengthWrap.classList.toggle('is-hidden', this.privacyMode !== 'blur');

    const strengthLabel = document.createElement('label');
    strengthLabel.className = 'setting-label';
    strengthLabel.htmlFor = 'ft-blur-strength';
    strengthLabel.textContent = `${this.t.blurStrength}: ${this.blurStrength}%`;

    const slider = document.createElement('input');
    slider.id = 'ft-blur-strength';
    slider.type = 'range';
    slider.min = String(MIN_BLUR_STRENGTH);
    slider.max = '100';
    slider.value = String(this.blurStrength);
    slider.className = 'ft-slider';
    slider.style.width = '128px';
    const setFill = (v: number) => {
      const pct = ((v - MIN_BLUR_STRENGTH) / (100 - MIN_BLUR_STRENGTH)) * 100;
      slider.style.setProperty('--slider-pct', `${pct.toFixed(1)}%`);
    };
    setFill(this.blurStrength);
    slider.addEventListener('input', () => {
      this.blurStrength = Math.max(MIN_BLUR_STRENGTH, Number(slider.value));
      strengthLabel.textContent = `${this.t.blurStrength}: ${this.blurStrength}%`;
      setFill(this.blurStrength);
    });

    strengthWrap.append(strengthLabel, slider);
    leftGroup.append(blackoutBtn, blurBtn, strengthWrap);

    const rightGroup = document.createElement('div');
    rightGroup.className = 'editor-btn-group';

    this.blurCountBadge = document.createElement('span');
    this.blurCountBadge.className = 'badge badge--accent';
    this.updateBlurBadge();

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'btn btn--ghost btn--sm';
    undoBtn.appendChild(createIcon('undo', 14));
    const undoSpan = document.createElement('span');
    undoSpan.textContent = this.t.blurUndo;
    undoBtn.appendChild(undoSpan);
    undoBtn.addEventListener('click', () => {
      this.draft.blurRegions.pop();
      this.updateBlurBadge();
      this.redrawEditCanvas();
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn--ghost btn--sm';
    clearBtn.textContent = this.t.blurClear;
    clearBtn.addEventListener('click', () => {
      this.draft.blurRegions = [];
      this.updateBlurBadge();
      this.redrawEditCanvas();
    });

    rightGroup.append(this.blurCountBadge, undoBtn, clearBtn);
    toolbar.append(leftGroup, rightGroup);

    const warningBanner = document.createElement('div');
    warningBanner.className = 'summary-banner summary-banner--warning';
    warningBanner.classList.toggle('is-hidden', this.privacyMode !== 'blur');
    warningBanner.setAttribute('role', 'alert');
    const warnLeft = document.createElement('span');
    warnLeft.className = 'summary-banner__left';
    warnLeft.appendChild(createIcon('alert', 16));
    const warnText = document.createElement('span');
    warnText.textContent = this.t.blurWarning;
    warnLeft.appendChild(warnText);
    warningBanner.appendChild(warnLeft);

    const hint = document.createElement('p');
    hint.className = 'setting-hint';
    hint.textContent =
      this.privacyMode === 'blackout' ? this.t.blackoutHint : this.t.blurHint;

    const setMode = (next: PrivacyMode) => {
      this.privacyMode = next;
      blackoutBtn.setAttribute('aria-pressed', String(next === 'blackout'));
      blurBtn.setAttribute('aria-pressed', String(next === 'blur'));
      strengthWrap.classList.toggle('is-hidden', next !== 'blur');
      warningBanner.classList.toggle('is-hidden', next !== 'blur');
      hint.textContent = next === 'blackout' ? this.t.blackoutHint : this.t.blurHint;
    };

    blackoutBtn.addEventListener('click', () => setMode('blackout'));
    blurBtn.addEventListener('click', () => setMode('blur'));

    this.controlsEl.append(toolbar, warningBanner, hint);
  }

  private renderCompareTab(): void {
    if (!this.previewSource || !this.sourceBitmap) return;

    // Build After canvas (either processed output if available & edits unchanged, or live edited preview)
    const afterCanvas = (
      this.processedBitmap
        ? (() => {
            const c = document.createElement('canvas');
            c.width = this.processedBitmap.width;
            c.height = this.processedBitmap.height;
            c.getContext('2d')?.drawImage(this.processedBitmap, 0, 0);
            return c;
          })()
        : renderEditedCanvas(
            this.previewSource,
            this.previewSource.width,
            this.previewSource.height,
            this.draft,
            (w, h) => {
              const c = document.createElement('canvas');
              c.width = w;
              c.height = h;
              return c;
            }
          )
    ) as HTMLCanvasElement;

    // Match display dimensions cleanly inside the split container
    const dispW = afterCanvas.width;
    const dispH = afterCanvas.height;

    const beforeCanvas = document.createElement('canvas');
    beforeCanvas.className = 'compare-canvas';
    beforeCanvas.width = dispW;
    beforeCanvas.height = dispH;
    beforeCanvas.getContext('2d')?.drawImage(this.previewSource, 0, 0, dispW, dispH);

    const afterDisplay = document.createElement('canvas');
    afterDisplay.className = 'compare-canvas';
    afterDisplay.width = dispW;
    afterDisplay.height = dispH;
    afterDisplay.getContext('2d')?.drawImage(afterCanvas, 0, 0, dispW, dispH);

    const compareWrap = document.createElement('div');
    compareWrap.className = 'compare-wrap';

    const afterLayer = document.createElement('div');
    afterLayer.className = 'compare-after-layer';
    afterLayer.appendChild(afterDisplay);

    const divider = document.createElement('div');
    divider.className = 'compare-divider';
    const handle = document.createElement('div');
    handle.className = 'compare-handle';
    handle.appendChild(createIcon('compare', 16));
    divider.appendChild(handle);

    const beforePill = document.createElement('span');
    beforePill.className = 'compare-pill compare-pill--before';
    beforePill.textContent = `${this.t.compareBefore} (${formatBytes(this.item.originalBytes)})`;

    const afterPill = document.createElement('span');
    afterPill.className = 'compare-pill compare-pill--after';
    afterPill.textContent = this.item.result
      ? `${this.t.compareAfter} (${formatBytes(this.item.result.outputBytes)})`
      : this.t.compareAfter;

    compareWrap.append(beforeCanvas, afterLayer, divider, beforePill, afterPill);
    this.stageEl.appendChild(compareWrap);

    // Accessible range slider synced with pointer drag
    const splitSlider = document.createElement('input');
    splitSlider.type = 'range';
    splitSlider.min = '0';
    splitSlider.max = '100';
    splitSlider.value = String(this.compareSplit);
    splitSlider.className = 'ft-slider';
    splitSlider.setAttribute('aria-label', this.t.compareSliderLabel);

    const applySplit = (pct: number) => {
      this.compareSplit = Math.min(100, Math.max(0, pct));
      afterLayer.style.clipPath = `inset(0 0 0 ${this.compareSplit}%)`;
      divider.style.left = `${this.compareSplit}%`;
      splitSlider.value = String(Math.round(this.compareSplit));
      splitSlider.style.setProperty('--pct', `${this.compareSplit}%`);
    };

    applySplit(this.compareSplit);

    splitSlider.addEventListener('input', () => {
      applySplit(Number(splitSlider.value));
    });

    let dragging = false;
    const updateFromPointer = (e: PointerEvent) => {
      const r = compareWrap.getBoundingClientRect();
      const pct = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
      applySplit(pct);
    };

    compareWrap.addEventListener('pointerdown', (e) => {
      dragging = true;
      compareWrap.setPointerCapture(e.pointerId);
      updateFromPointer(e);
    });
    compareWrap.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      updateFromPointer(e);
    });
    compareWrap.addEventListener('pointerup', () => {
      dragging = false;
    });
    compareWrap.addEventListener('pointercancel', () => {
      dragging = false;
    });

    const hint = document.createElement('p');
    hint.className = 'setting-hint';
    hint.textContent = this.item.result
      ? this.t.compareHintProcessed
      : this.t.compareHintPreview;

    this.controlsEl.append(splitSlider, hint);
  }
}
