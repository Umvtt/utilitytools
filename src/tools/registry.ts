import type { Locale } from '../i18n/translations';

export interface ToolboxTool {
  id: string;
  mount(container: HTMLElement): void;
  setLocale(locale: Locale): void;
  destroy(): void;
}
