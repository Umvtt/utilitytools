export class ToastManager {
  private container: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
    this.container.className = 'toast-container';
    this.container.setAttribute('role', 'status');
    this.container.setAttribute('aria-live', 'polite');
    document.body.appendChild(this.container);
  }

  public show(message: string, variant: 'info' | 'error' = 'info', durationMs = 4200): void {
    const toast = document.createElement('div');
    toast.className = variant === 'error' ? 'toast toast--error' : 'toast';
    toast.textContent = message;
    this.container.appendChild(toast);

    window.setTimeout(() => {
      toast.remove();
    }, durationMs);
  }
}
