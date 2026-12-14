import { translations, type Locale } from '../i18n/translations';
import type { WorkspaceFile } from '../state/workspace';
import { decodeHeicToBitmap } from '../tools/image-studio/heic';
import {
  clampNormalizedRect,
  computeAspectCrop,
  createEmptyEdits,
  getFinalEditedDimensions,
  getOrientedDimensions,
  renderEditedCanvas,
  rotateDegrees,
} from '../tools/image-studio/transforms';
import type { NormalizedRect, RotationDegrees } from '../tools/image-studio/types';
import { createIcon } from '../ui/icons';

export interface CropState {
  rotation: RotationDegrees;
  flipH: boolean;
  flipV: boolean;
  crop: NormalizedRect | null;
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'move'; sx: number; sy: number; orig: NormalizedRect }
  | { kind: 'corner'; corner: 'nw' | 'ne' | 'sw' | 'se'; orig: NormalizedRect };

export class CropCanvasEditor {
  private container: HTMLElement;
  private locale: Locale;
  private item: WorkspaceFile;
  private state: CropState;
  private onChange: (state: CropState) => void;

  private canvas!: HTMLCanvasElement;
  private dimsEl!: HTMLSpanElement;
  private sourceCanvas: HTMLCanvasElement | null = null;
  private origW = 1;
  private origH = 1;
  private drag: DragMode = { kind: 'none' };

  constructor(params: {
    container: HTMLElement;
    locale: Locale;
    item: WorkspaceFile;
    initial: CropState;
    onChange: (state: CropState) => void;
  }) {
    this.container = params.container;
    this.locale = params.locale;
    this.item = params.item;
    this.state = {
      rotation: params.initial.rotation,
      flipH: params.initial.flipH,
      flipV: params.initial.flipV,
      crop: params.initial.crop ? { ...params.initial.crop } : null,
    };
    this.onChange = params.onChange;
  }

  public async mount(): Promise<void> {
    const t = translations[this.locale];
    this.container.replaceChildren();

    // Rotate / Flip + Aspect Presets toolbar
    const topBar = document.createElement('div');
    topBar.className = 'setting-row';

    const rotGroup = document.createElement('div');
    rotGroup.className = 'btn-group';

    const makeRotBtn = (
      iconName: 'rotateLeft' | 'rotateRight' | 'flipH' | 'flipV',
      label: string,
      fn: () => void
    ) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--ghost btn--sm';
      btn.append(createIcon(iconName, 15), document.createTextNode(label));
      btn.addEventListener('click', () => {
        fn();
        this.emit();
        this.redraw();
      });
      return btn;
    };

    rotGroup.append(
      makeRotBtn('rotateLeft', t.rotateLeft, () => {
        this.state.rotation = rotateDegrees(this.state.rotation, -90);
      }),
      makeRotBtn('rotateRight', t.rotateRight, () => {
        this.state.rotation = rotateDegrees(this.state.rotation, 90);
      }),
      makeRotBtn('flipH', t.flipHorizontal, () => {
        this.state.flipH = !this.state.flipH;
      }),
      makeRotBtn('flipV', t.flipVertical, () => {
        this.state.flipV = !this.state.flipV;
      })
    );

    this.dimsEl = document.createElement('span');
    this.dimsEl.className = 'setting-hint';
    this.dimsEl.style.fontFamily = 'var(--font-mono)';

    topBar.append(rotGroup, this.dimsEl);

    const ratioGroup = document.createElement('div');
    ratioGroup.className = 'btn-group';
    const presets: Array<{ label: string; ratio: number | null }> = [
      { label: t.cropFull, ratio: null },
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
        if (p.ratio === null) {
          this.state.crop = null;
        } else {
          const o = getOrientedDimensions(this.origW, this.origH, this.state.rotation);
          this.state.crop = computeAspectCrop(o.width, o.height, p.ratio);
        }
        this.emit();
        this.redraw();
      });
      ratioGroup.appendChild(chip);
    }

    const stage = document.createElement('div');
    stage.className = 'canvas-stage';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'interactive-canvas';
    stage.appendChild(this.canvas);

    const hint = document.createElement('p');
    hint.className = 'setting-hint';
    hint.textContent = t.cropHint;

    this.container.append(topBar, ratioGroup, stage, hint);
    this.bindPointerEvents();

    try {
      const bm =
        this.item.detectedType === 'image/heic'
          ? await decodeHeicToBitmap(this.item.file)
          : await createImageBitmap(this.item.file, { imageOrientation: 'from-image' });
      this.origW = bm.width;
      this.origH = bm.height;
      const scale = Math.min(1, 1000 / Math.max(bm.width, bm.height));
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

  private emit(): void {
    this.onChange({
      rotation: this.state.rotation,
      flipH: this.state.flipH,
      flipV: this.state.flipV,
      crop: this.state.crop ? { ...this.state.crop } : null,
    });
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
      const cur = this.state.crop ?? { x: 0, y: 0, w: 1, h: 1 };
      for (const [corner, cx, cy] of [
        ['nw', cur.x, cur.y],
        ['ne', cur.x + cur.w, cur.y],
        ['sw', cur.x, cur.y + cur.h],
        ['se', cur.x + cur.w, cur.y + cur.h],
      ] as const) {
        if (Math.hypot(pt.x - cx, pt.y - cy) <= 0.08) {
          this.drag = { kind: 'corner', corner, orig: { ...cur } };
          return;
        }
      }
      if (pt.x >= cur.x && pt.x <= cur.x + cur.w && pt.y >= cur.y && pt.y <= cur.y + cur.h) {
        this.drag = { kind: 'move', sx: pt.x, sy: pt.y, orig: { ...cur } };
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.drag.kind === 'none') return;
      const pt = this.normPointer(e);
      if (this.drag.kind === 'move') {
        this.state.crop = clampNormalizedRect({
          x: this.drag.orig.x + (pt.x - this.drag.sx),
          y: this.drag.orig.y + (pt.y - this.drag.sy),
          w: this.drag.orig.w,
          h: this.drag.orig.h,
        });
      } else {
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
        } else {
          x2 = Math.max(x1 + minS, pt.x);
          y2 = Math.max(y1 + minS, pt.y);
        }
        this.state.crop = clampNormalizedRect({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, minS);
      }
      this.redraw();
    });

    const end = () => {
      if (this.drag.kind !== 'none') {
        this.drag = { kind: 'none' };
        this.emit();
      }
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  private redraw(): void {
    if (!this.sourceCanvas) return;
    const edits = createEmptyEdits();
    edits.rotation = this.state.rotation;
    edits.flipH = this.state.flipH;
    edits.flipV = this.state.flipV;
    // Keep existing redactions visible while cropping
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

    const rect = this.state.crop ?? { x: 0, y: 0, w: 1, h: 1 };
    const rx = rect.x * rendered.width;
    const ry = rect.y * rendered.height;
    const rw = rect.w * rendered.width;
    const rh = rect.h * rendered.height;

    ctx.save();
    ctx.fillStyle = 'rgba(18, 18, 16, 0.54)';
    ctx.fillRect(0, 0, rendered.width, ry);
    ctx.fillRect(0, ry + rh, rendered.width, rendered.height - (ry + rh));
    ctx.fillRect(0, ry, rx, rh);
    ctx.fillRect(rx + rw, ry, rendered.width - (rx + rw), rh);

    ctx.strokeStyle = '#ffffff';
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

    const finalDims = getFinalEditedDimensions(this.origW, this.origH, {
      ...edits,
      crop: this.state.crop,
    });
    this.dimsEl.textContent = `${finalDims.width} × ${finalDims.height} px`;
  }
}
