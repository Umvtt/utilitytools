import { translations, type Locale } from '../i18n/translations';
import type { WorkspaceFile } from '../state/workspace';
import { decodeHeicToBitmap } from '../tools/image-studio/heic';
import {
  MIN_BLUR_STRENGTH,
  clampNormalizedRect,
  createEmptyEdits,
  renderEditedCanvas,
} from '../tools/image-studio/transforms';
import type { BlurRegion, PrivacyMode } from '../tools/image-studio/types';
import { createIcon } from '../ui/icons';

type DragState =
  | { kind: 'none' }
  | { kind: 'draw'; sx: number; sy: number; cx: number; cy: number }
  | { kind: 'move'; idx: number; sx: number; sy: number; orig: BlurRegion }
  | { kind: 'resize'; idx: number; corner: 'nw' | 'ne' | 'sw' | 'se'; orig: BlurRegion };

const MAX_PREVIEW = 1000;

/**
 * Redesigned "Hide private areas" interactive canvas:
 * - Solid Redact (#000000, default) + optional "REDACTED FOR PRIVACY" label toggle (off by default)
 * - Smooth natural Gaussian blur (min strength 50%) with clear text/numbers warning
 * - Select, move, resize, delete, and undo each area with mouse, touch, or keyboard
 * - Live preview uses the exact same renderEditedCanvas() as the worker so preview === saved file
 */
export class RedactCanvasEditor {
  private container: HTMLElement;
  private locale: Locale;
  private item: WorkspaceFile;
  private onChange: () => void;

  private canvas!: HTMLCanvasElement;
  private sourceCanvas: HTMLCanvasElement | null = null;

  private activeMode: PrivacyMode = 'blackout';
  private blurStrength = 75;
  private labelTextEnabled = false;
  private selectedIdx: number | null = null;
  private drag: DragState = { kind: 'none' };
  private areaHistory: BlurRegion[][] = [];

  private redactModeBtn!: HTMLButtonElement;
  private blurModeBtn!: HTMLButtonElement;
  private blurStrengthWrap!: HTMLDivElement;
  private blurSlider!: HTMLInputElement;
  private blurStrengthLbl!: HTMLLabelElement;
  private blurWarningEl!: HTMLDivElement;
  private labelToggleWrap!: HTMLLabelElement;
  private labelToggleInput!: HTMLInputElement;
  private deleteBtn!: HTMLButtonElement;
  private undoBtn!: HTMLButtonElement;
  private countEl!: HTMLSpanElement;

  private onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.selectedIdx !== null) {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      e.preventDefault();
      this.deleteSelected();
    }
  };

  constructor(params: {
    container: HTMLElement;
    locale: Locale;
    item: WorkspaceFile;
    onChange: () => void;
  }) {
    this.container = params.container;
    this.locale = params.locale;
    this.item = params.item;
    this.onChange = params.onChange;
  }

  public async mount(): Promise<void> {
    const t = translations[this.locale];
    this.container.replaceChildren();

    // Top controls row: Mode (Redact default | Blur) + Strength (for Blur) + Label toggle (for Redact)
    const controls = document.createElement('div');
    controls.className = 'setting-row';

    const modeGroup = document.createElement('div');
    modeGroup.className = 'btn-group';

    this.redactModeBtn = document.createElement('button');
    this.redactModeBtn.type = 'button';
    this.redactModeBtn.className = 'preset-chip';
    this.redactModeBtn.textContent = t.redactModeRedact;
    this.redactModeBtn.setAttribute('aria-pressed', 'true');
    this.redactModeBtn.addEventListener('click', () => this.setMode('blackout'));

    this.blurModeBtn = document.createElement('button');
    this.blurModeBtn.type = 'button';
    this.blurModeBtn.className = 'preset-chip';
    this.blurModeBtn.textContent = t.redactModeBlur;
    this.blurModeBtn.setAttribute('aria-pressed', 'false');
    this.blurModeBtn.addEventListener('click', () => this.setMode('blur'));

    this.blurStrengthWrap = document.createElement('div');
    this.blurStrengthWrap.className = 'btn-group is-hidden';

    this.blurStrengthLbl = document.createElement('label');
    this.blurStrengthLbl.className = 'setting-label';
    this.blurStrengthLbl.htmlFor = 'ft-redact-blur-slider';
    this.blurStrengthLbl.textContent = `${t.blurStrength}: ${this.blurStrength}%`;

    this.blurSlider = document.createElement('input');
    this.blurSlider.id = 'ft-redact-blur-slider';
    this.blurSlider.type = 'range';
    this.blurSlider.min = String(MIN_BLUR_STRENGTH);
    this.blurSlider.max = '100';
    this.blurSlider.value = String(this.blurStrength);
    this.blurSlider.className = 'ft-slider';
    this.blurSlider.style.width = '120px';
    this.updateBlurSliderFill();
    this.blurSlider.addEventListener('input', () => {
      this.blurStrength = Math.max(MIN_BLUR_STRENGTH, Number(this.blurSlider.value));
      this.blurStrengthLbl.textContent = `${t.blurStrength}: ${this.blurStrength}%`;
      this.updateBlurSliderFill();
      if (this.selectedIdx !== null) {
        const reg = this.item.redactRegions[this.selectedIdx];
        if (reg && reg.mode === 'blur') {
          reg.strength = this.blurStrength;
          this.redraw();
          this.onChange();
        }
      }
    });
    this.blurStrengthWrap.append(this.blurStrengthLbl, this.blurSlider);
    modeGroup.append(this.redactModeBtn, this.blurModeBtn, this.blurStrengthWrap);

    const actionGroup = document.createElement('div');
    actionGroup.className = 'btn-group';

    this.countEl = document.createElement('span');
    this.countEl.className = 'setting-hint';
    this.countEl.style.fontFamily = 'var(--font-mono)';

    this.deleteBtn = document.createElement('button');
    this.deleteBtn.type = 'button';
    this.deleteBtn.className = 'btn btn--ghost btn--sm';
    this.deleteBtn.disabled = true;
    this.deleteBtn.append(createIcon('trash', 14), document.createTextNode(t.redactDeleteArea));
    this.deleteBtn.addEventListener('click', () => this.deleteSelected());

    this.undoBtn = document.createElement('button');
    this.undoBtn.type = 'button';
    this.undoBtn.className = 'btn btn--ghost btn--sm';
    this.undoBtn.disabled = true;
    this.undoBtn.append(createIcon('undo', 14), document.createTextNode(t.redactUndoArea));
    this.undoBtn.addEventListener('click', () => this.undoArea());

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn--ghost btn--sm';
    clearBtn.textContent = t.redactClearAreas;
    clearBtn.addEventListener('click', () => {
      if (this.item.redactRegions.length === 0) return;
      this.pushSnapshot();
      this.item.redactRegions = [];
      this.selectedIdx = null;
      this.syncToolbar();
      this.redraw();
      this.onChange();
    });

    actionGroup.append(this.countEl, this.deleteBtn, this.undoBtn, clearBtn);
    controls.append(modeGroup, actionGroup);

    // Optional "REDACTED FOR PRIVACY" toggle (off by default)
    this.labelToggleWrap = document.createElement('label');
    this.labelToggleWrap.className = 'check-toggle';
    this.labelToggleInput = document.createElement('input');
    this.labelToggleInput.type = 'checkbox';
    this.labelToggleInput.checked = this.labelTextEnabled;
    this.labelToggleInput.addEventListener('change', () => {
      this.labelTextEnabled = this.labelToggleInput.checked;
      // Also apply to selected blackout box if one is selected
      if (this.selectedIdx !== null) {
        const reg = this.item.redactRegions[this.selectedIdx];
        if (reg && reg.mode === 'blackout') {
          reg.labelText = this.labelTextEnabled;
        }
      } else {
        // Apply toggle to existing blackout boxes for immediate clear feedback
        for (const r of this.item.redactRegions) {
          if (r.mode === 'blackout') r.labelText = this.labelTextEnabled;
        }
      }
      this.redraw();
      this.onChange();
    });
    const toggleText = document.createElement('span');
    toggleText.textContent = t.redactLabelToggle;
    this.labelToggleWrap.append(this.labelToggleInput, toggleText);

    // Blur warning banner (visible when Blur is selected)
    this.blurWarningEl = document.createElement('div');
    this.blurWarningEl.className = 'alert-bar is-hidden';
    this.blurWarningEl.setAttribute('role', 'alert');
    this.blurWarningEl.append(createIcon('alert', 16), document.createTextNode(t.blurWarning));

    // Canvas stage
    const stage = document.createElement('div');
    stage.className = 'canvas-stage';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'interactive-canvas is-crosshair';
    stage.appendChild(this.canvas);

    const hint = document.createElement('p');
    hint.className = 'setting-hint';
    hint.textContent = `${t.redactHint} ${t.redactSelectHint}`;

    this.container.append(controls, this.labelToggleWrap, this.blurWarningEl, stage, hint);
    window.addEventListener('keydown', this.onKeyDown);

    this.bindPointerEvents();
    this.syncToolbar();

    // Decode preview source
    try {
      const bm =
        this.item.detectedType === 'image/heic'
          ? await decodeHeicToBitmap(this.item.file)
          : await createImageBitmap(this.item.file, { imageOrientation: 'from-image' });
      const scale = Math.min(1, MAX_PREVIEW / Math.max(bm.width, bm.height));
      const pw = Math.max(1, Math.round(bm.width * scale));
      const ph = Math.max(1, Math.round(bm.height * scale));
      const c = document.createElement('canvas');
      c.width = pw;
      c.height = ph;
      c.getContext('2d')?.drawImage(bm, 0, 0, pw, ph);
      bm.close();
      this.sourceCanvas = c;
      this.redraw();
    } catch {
      hint.textContent = t.errCorruptImage;
    }
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private pushSnapshot(): void {
    this.areaHistory.push(this.item.redactRegions.map((r) => ({ ...r })));
    if (this.areaHistory.length > 30) this.areaHistory.shift();
  }

  private undoArea(): void {
    const prev = this.areaHistory.pop();
    if (!prev) return;
    this.item.redactRegions = prev;
    this.selectedIdx = null;
    this.syncToolbar();
    this.redraw();
    this.onChange();
  }

  private deleteSelected(): void {
    if (this.selectedIdx === null) return;
    this.pushSnapshot();
    this.item.redactRegions.splice(this.selectedIdx, 1);
    this.selectedIdx = null;
    this.syncToolbar();
    this.redraw();
    this.onChange();
  }

  private setMode(mode: PrivacyMode): void {
    this.activeMode = mode;
    if (this.selectedIdx !== null) {
      const reg = this.item.redactRegions[this.selectedIdx];
      if (reg && reg.mode !== mode) {
        this.pushSnapshot();
        reg.mode = mode;
        reg.strength = Math.max(MIN_BLUR_STRENGTH, this.blurStrength);
        reg.labelText = mode === 'blackout' ? this.labelTextEnabled : false;
        this.redraw();
        this.onChange();
      }
    }
    this.syncToolbar();
  }

  private updateBlurSliderFill(): void {
    const pct = ((this.blurStrength - MIN_BLUR_STRENGTH) / (100 - MIN_BLUR_STRENGTH)) * 100;
    this.blurSlider.style.setProperty('--slider-pct', `${pct.toFixed(1)}%`);
  }

  private syncToolbar(): void {
    const t = translations[this.locale];
    const sel =
      this.selectedIdx !== null ? this.item.redactRegions[this.selectedIdx] ?? null : null;
    const effectiveMode = sel ? sel.mode : this.activeMode;

    this.redactModeBtn.setAttribute('aria-pressed', String(effectiveMode === 'blackout'));
    this.blurModeBtn.setAttribute('aria-pressed', String(effectiveMode === 'blur'));
    this.blurStrengthWrap.classList.toggle('is-hidden', effectiveMode !== 'blur');
    this.blurWarningEl.classList.toggle('is-hidden', effectiveMode !== 'blur');
    this.labelToggleWrap.classList.toggle('is-hidden', effectiveMode !== 'blackout');

    this.deleteBtn.disabled = sel === null;
    this.undoBtn.disabled = this.areaHistory.length === 0;
    const n = this.item.redactRegions.length;
    this.countEl.textContent = `${n} ${n === 1 ? t.redactAreaSingle : t.redactAreasCount}`;
  }

  private normPointer(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width))),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / Math.max(1, r.height))),
    };
  }

  private bindPointerEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      const pt = this.normPointer(e);

      // 1. Check corner handles of currently selected box first
      if (this.selectedIdx !== null) {
        const sel = this.item.redactRegions[this.selectedIdx];
        if (sel) {
          const corners: Array<{ c: 'nw' | 'ne' | 'sw' | 'se'; x: number; y: number }> = [
            { c: 'nw', x: sel.x, y: sel.y },
            { c: 'ne', x: sel.x + sel.w, y: sel.y },
            { c: 'sw', x: sel.x, y: sel.y + sel.h },
            { c: 'se', x: sel.x + sel.w, y: sel.y + sel.h },
          ];
          for (const h of corners) {
            if (Math.hypot(pt.x - h.x, pt.y - h.y) <= 0.055) {
              this.pushSnapshot();
              this.drag = { kind: 'resize', idx: this.selectedIdx, corner: h.c, orig: { ...sel } };
              return;
            }
          }
        }
      }

      // 2. Check if clicking inside any existing box (topmost first) -> select & move
      for (let i = this.item.redactRegions.length - 1; i >= 0; i--) {
        const reg = this.item.redactRegions[i]!;
        if (
          pt.x >= reg.x &&
          pt.x <= reg.x + reg.w &&
          pt.y >= reg.y &&
          pt.y <= reg.y + reg.h
        ) {
          this.selectedIdx = i;
          this.activeMode = reg.mode;
          if (reg.mode === 'blackout') {
            this.labelToggleInput.checked = Boolean(reg.labelText);
          }
          this.pushSnapshot();
          this.drag = { kind: 'move', idx: i, sx: pt.x, sy: pt.y, orig: { ...reg } };
          this.syncToolbar();
          this.redraw();
          return;
        }
      }

      // 3. Otherwise start drawing a new box
      this.selectedIdx = null;
      this.drag = { kind: 'draw', sx: pt.x, sy: pt.y, cx: pt.x, cy: pt.y };
      this.syncToolbar();
      this.redraw();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.drag.kind === 'none') return;
      const pt = this.normPointer(e);

      if (this.drag.kind === 'draw') {
        this.drag.cx = pt.x;
        this.drag.cy = pt.y;
      } else if (this.drag.kind === 'move') {
        const reg = this.item.redactRegions[this.drag.idx];
        if (reg) {
          const next = clampNormalizedRect(
            {
              x: this.drag.orig.x + (pt.x - this.drag.sx),
              y: this.drag.orig.y + (pt.y - this.drag.sy),
              w: this.drag.orig.w,
              h: this.drag.orig.h,
            },
            0.015
          );
          reg.x = next.x;
          reg.y = next.y;
        }
      } else if (this.drag.kind === 'resize') {
        const reg = this.item.redactRegions[this.drag.idx];
        if (reg) {
          const o = this.drag.orig;
          let x1 = o.x;
          let y1 = o.y;
          let x2 = o.x + o.w;
          let y2 = o.y + o.h;
          const minS = 0.025;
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
          const next = clampNormalizedRect({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, minS);
          reg.x = next.x;
          reg.y = next.y;
          reg.w = next.w;
          reg.h = next.h;
        }
      }
      this.redraw();
    });

    const endDrag = () => {
      if (this.drag.kind === 'draw') {
        const x = Math.min(this.drag.sx, this.drag.cx);
        const y = Math.min(this.drag.sy, this.drag.cy);
        const w = Math.abs(this.drag.cx - this.drag.sx);
        const h = Math.abs(this.drag.cy - this.drag.sy);
        this.drag = { kind: 'none' };
        if (w >= 0.015 && h >= 0.015) {
          this.pushSnapshot();
          this.item.redactRegions.push({
            ...clampNormalizedRect({ x, y, w, h }, 0.015),
            mode: this.activeMode,
            strength: Math.max(MIN_BLUR_STRENGTH, this.blurStrength),
            labelText: this.activeMode === 'blackout' ? this.labelTextEnabled : false,
          });
          this.selectedIdx = this.item.redactRegions.length - 1;
          this.syncToolbar();
          this.redraw();
          this.onChange();
          return;
        }
      } else if (this.drag.kind === 'move' || this.drag.kind === 'resize') {
        this.drag = { kind: 'none' };
        this.onChange();
      }
      this.drag = { kind: 'none' };
      this.redraw();
    };

    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  private redraw(): void {
    if (!this.sourceCanvas) return;

    // Render using exact same transforms as worker (respecting any rotate/flip on this file)
    const edits = createEmptyEdits();
    if (this.item.cropOverride) {
      edits.rotation = this.item.cropOverride.rotation;
      edits.flipH = this.item.cropOverride.flipH;
      edits.flipV = this.item.cropOverride.flipV;
    }
    edits.blurRegions = this.item.redactRegions;

    const rendered = renderEditedCanvas(
      this.sourceCanvas,
      this.sourceCanvas.width,
      this.sourceCanvas.height,
      edits,
      (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      }
    ) as HTMLCanvasElement;

    this.canvas.width = rendered.width;
    this.canvas.height = rendered.height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(rendered, 0, 0);

    // Selection outline & handles on selected region
    if (this.selectedIdx !== null) {
      const sel = this.item.redactRegions[this.selectedIdx];
      if (sel) {
        const rx = sel.x * rendered.width;
        const ry = sel.y * rendered.height;
        const rw = sel.w * rendered.width;
        const rh = sel.h * rendered.height;
        ctx.save();
        ctx.strokeStyle = '#d9411e';
        ctx.lineWidth = Math.max(2, rendered.width * 0.003);
        ctx.strokeRect(rx, ry, rw, rh);
        const hs = Math.max(10, Math.min(18, rendered.width * 0.022));
        ctx.fillStyle = '#d9411e';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        for (const [cx, cy] of [
          [rx, ry],
          [rx + rw, ry],
          [rx, ry + rh],
          [rx + rw, ry + rh],
        ]) {
          ctx.fillRect(cx! - hs / 2, cy! - hs / 2, hs, hs);
          ctx.strokeRect(cx! - hs / 2, cy! - hs / 2, hs, hs);
        }
        ctx.restore();
      }
    }

    // In-progress draw preview
    if (this.drag.kind === 'draw') {
      const x = Math.min(this.drag.sx, this.drag.cx) * rendered.width;
      const y = Math.min(this.drag.sy, this.drag.cy) * rendered.height;
      const w = Math.abs(this.drag.cx - this.drag.sx) * rendered.width;
      const h = Math.abs(this.drag.cy - this.drag.sy) * rendered.height;
      ctx.save();
      ctx.fillStyle =
        this.activeMode === 'blackout' ? 'rgba(0, 0, 0, 0.85)' : 'rgba(217, 65, 30, 0.18)';
      ctx.strokeStyle = '#d9411e';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }
  }
}
