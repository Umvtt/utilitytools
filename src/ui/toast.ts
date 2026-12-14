import { createIcon } from './icons';

export interface ToastOptions {
  variant?: 'info' | 'error';
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
  onExpire?: () => void;
}

export class ToastManager {
  private container: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
    this.container.className = 'toast-container';
    this.container.setAttribute('role', 'status');
    this.container.setAttribute('aria-live', 'polite');
    document.body.appendChild(this.container);
  }

  public show(
    message: string,
    variantOrOptions: 'info' | 'error' | ToastOptions = 'info',
    durationMs = 4500
  ): void {
    const opts: ToastOptions =
      typeof variantOrOptions === 'string'
        ? { variant: variantOrOptions, durationMs }
        : variantOrOptions;

    const variant = opts.variant ?? 'info';
    const timeout = opts.durationMs ?? (opts.onAction ? 6000 : 4500);

    const toast = document.createElement('div');
    toast.className = variant === 'error' ? 'toast toast--error' : 'toast';

    const text = document.createElement('span');
    text.className = 'toast__text';
    text.textContent = message;
    toast.appendChild(text);

    let actionTaken = false;
    let timerId = 0;

    const dismiss = () => {
      window.clearTimeout(timerId);
      toast.remove();
      if (!actionTaken) {
        opts.onExpire?.();
      }
    };

    if (opts.actionLabel && opts.onAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast__action';
      btn.appendChild(createIcon('undo', 14));
      const label = document.createElement('span');
      label.textContent = opts.actionLabel;
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        actionTaken = true;
        opts.onAction?.();
        dismiss();
      });
      toast.appendChild(btn);
    }

    this.container.appendChild(toast);
    timerId = window.setTimeout(dismiss, timeout);
  }
}
