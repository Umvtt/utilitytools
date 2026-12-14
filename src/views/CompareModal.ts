import { translations, type Locale } from '../i18n/translations';
import type { WorkspaceFile } from '../state/workspace';
import { decodeHeicToBitmap } from '../tools/image-studio/heic';
import { formatBytes } from '../ui/formatBytes';
import { createIcon } from '../ui/icons';

export async function openCompareModal(item: WorkspaceFile, locale: Locale): Promise<void> {
  if (!item.result) return;
  const t = translations[locale];

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', t.compareTitle);

  const dialog = document.createElement('div');
  dialog.className = 'modal-dialog';

  const header = document.createElement('div');
  header.className = 'modal-header';

  const title = document.createElement('strong');
  title.textContent = `${t.compareTitle} — ${item.displayName}`;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'mini-btn';
  closeBtn.setAttribute('aria-label', t.closeLabel);
  closeBtn.appendChild(createIcon('close', 16));

  header.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'modal-body';

  dialog.append(header, body);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);

  let origBm: ImageBitmap | null = null;
  let outBm: ImageBitmap | null = null;

  const cleanup = () => {
    window.removeEventListener('keydown', onKey);
    origBm?.close();
    outBm?.close();
    backdrop.remove();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cleanup();
  };

  window.addEventListener('keydown', onKey);
  closeBtn.addEventListener('click', cleanup);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) cleanup();
  });

  try {
    origBm =
      item.detectedType === 'image/heic'
        ? await decodeHeicToBitmap(item.file)
        : await createImageBitmap(item.file, { imageOrientation: 'from-image' });
    outBm = await createImageBitmap(item.result.blob);

    const w = outBm.width;
    const h = outBm.height;

    const beforeCanvas = document.createElement('canvas');
    beforeCanvas.className = 'compare-canvas';
    beforeCanvas.width = w;
    beforeCanvas.height = h;
    beforeCanvas.getContext('2d')?.drawImage(origBm, 0, 0, w, h);

    const afterCanvas = document.createElement('canvas');
    afterCanvas.className = 'compare-canvas';
    afterCanvas.width = w;
    afterCanvas.height = h;
    afterCanvas.getContext('2d')?.drawImage(outBm, 0, 0, w, h);

    const wrap = document.createElement('div');
    wrap.className = 'compare-wrap';

    const afterLayer = document.createElement('div');
    afterLayer.className = 'compare-after-layer';
    afterLayer.appendChild(afterCanvas);

    const divider = document.createElement('div');
    divider.className = 'compare-divider';
    const handle = document.createElement('div');
    handle.className = 'compare-handle';
    handle.appendChild(createIcon('compare', 15));
    divider.appendChild(handle);

    const beforeTag = document.createElement('span');
    beforeTag.className = 'compare-tag compare-tag--before';
    beforeTag.textContent = `${t.compareBefore} · ${formatBytes(item.originalBytes)}`;

    const afterTag = document.createElement('span');
    afterTag.className = 'compare-tag compare-tag--after';
    afterTag.textContent = `${t.compareAfter} · ${formatBytes(item.result.outputBytes)}`;

    wrap.append(beforeCanvas, afterLayer, divider, beforeTag, afterTag);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = '50';
    slider.className = 'ft-slider';
    slider.setAttribute('aria-label', t.compareSliderLabel);

    const setSplit = (pct: number) => {
      const clamped = Math.min(100, Math.max(0, pct));
      afterLayer.style.clipPath = `inset(0 0 0 ${clamped}%)`;
      divider.style.left = `${clamped}%`;
      slider.value = String(Math.round(clamped));
      slider.style.setProperty('--slider-pct', `${clamped}%`);
    };

    setSplit(50);
    slider.addEventListener('input', () => setSplit(Number(slider.value)));

    let dragging = false;
    const onPointer = (e: PointerEvent) => {
      const r = wrap.getBoundingClientRect();
      setSplit(((e.clientX - r.left) / Math.max(1, r.width)) * 100);
    };
    wrap.addEventListener('pointerdown', (e) => {
      dragging = true;
      wrap.setPointerCapture(e.pointerId);
      onPointer(e);
    });
    wrap.addEventListener('pointermove', (e) => {
      if (dragging) onPointer(e);
    });
    wrap.addEventListener('pointerup', () => {
      dragging = false;
    });
    wrap.addEventListener('pointercancel', () => {
      dragging = false;
    });

    body.append(wrap, slider);
  } catch {
    const err = document.createElement('p');
    err.className = 'setting-hint';
    err.textContent = t.errCorruptImage;
    body.appendChild(err);
  }
}
