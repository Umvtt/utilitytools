import './styles/tokens.css';
import './styles/animations.css';
import './styles/layout.css';

import {
  detectInitialLocale,
  saveLocale,
  translations,
  type Locale,
} from './i18n/translations';
import { ImageStudioView } from './tools/image-studio/ImageStudioView';
import type { ToolboxTool } from './tools/registry';
import { createIcon } from './ui/icons';
import { ToastManager } from './ui/toast';

type Theme = 'light' | 'dark';

function detectInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem('ft-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem('ft-theme', theme);
  } catch {
    // ignore storage errors
  }
}

function triggerPopAnimation(el: HTMLElement): void {
  el.classList.remove('is-popping');
  // Force reflow so rapid toggles still animate smoothly
  void el.offsetWidth;
  el.classList.add('is-popping');
}

function mountApp(): void {
  const root = document.getElementById('app');
  if (!root) return;

  let locale: Locale = detectInitialLocale();
  let theme: Theme = detectInitialTheme();

  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.lang = locale;

  const toast = new ToastManager();

  // Subtle moving background
  const ambientBg = document.createElement('div');
  ambientBg.className = 'ambient-bg';
  ambientBg.setAttribute('aria-hidden', 'true');
  for (let i = 1; i <= 3; i++) {
    const orb = document.createElement('div');
    orb.className = `ambient-orb ambient-orb--${i}`;
    ambientBg.appendChild(orb);
  }
  root.appendChild(ambientBg);

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  // Skip to main content link for keyboard users
  const skipLink = document.createElement('a');
  skipLink.href = '#main-content';
  skipLink.className = 'skip-link';
  shell.appendChild(skipLink);

  // Sticky topbar
  const header = document.createElement('header');
  header.className = 'topbar';

  const topbarInner = document.createElement('div');
  topbarInner.className = 'topbar__inner';

  const brand = document.createElement('div');
  brand.className = 'brand';

  const brandLogo = document.createElement('div');
  brandLogo.className = 'brand__logo';
  brandLogo.appendChild(createIcon('toolbox', 20));

  const brandText = document.createElement('div');
  brandText.className = 'brand__text';

  const brandTitle = document.createElement('h1');
  brandTitle.className = 'brand__title';

  const brandTagline = document.createElement('p');
  brandTagline.className = 'brand__tagline';

  brandText.append(brandTitle, brandTagline);
  brand.append(brandLogo, brandText);

  const controls = document.createElement('div');
  controls.className = 'topbar__controls';

  const privacyPill = document.createElement('span');
  privacyPill.className = 'privacy-pill';
  const privacyIcon = createIcon('shield', 15);
  const privacyLabel = document.createElement('span');
  privacyPill.append(privacyIcon, privacyLabel);

  const langBtn = document.createElement('button');
  langBtn.type = 'button';
  langBtn.className = 'icon-btn';
  const langIcon = createIcon('globe', 16);
  const langText = document.createElement('span');
  langBtn.append(langIcon, langText);

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'icon-btn';
  const themeIconSlot = document.createElement('span');
  themeBtn.appendChild(themeIconSlot);

  controls.append(privacyPill, langBtn, themeBtn);
  topbarInner.append(brand, controls);
  header.appendChild(topbarInner);

  const main = document.createElement('main');
  main.id = 'main-content';
  main.className = 'main-container';

  const footer = document.createElement('footer');
  footer.className = 'footer';

  shell.append(header, main, footer);
  root.appendChild(shell);

  // Active tool (V1: Image Studio; extensible via ToolboxTool registry)
  const activeTool: ToolboxTool = new ImageStudioView(locale, toast);
  activeTool.mount(main);

  const renderShellText = () => {
    const t = translations[locale];
    document.documentElement.lang = locale;
    document.title = `${t.appName} — ${t.toolImageTitle}`;
    skipLink.textContent = t.skipToContent;
    brandTitle.textContent = t.appName;
    brandTagline.textContent = t.appTagline;
    privacyLabel.textContent = t.privacyBadge;
    privacyPill.title = t.privacyTooltip;
    langText.textContent = locale === 'en' ? 'TR' : 'EN';
    langBtn.setAttribute('aria-label', t.langSwitchLabel);
    langBtn.title = t.langSwitchLabel;

    themeIconSlot.replaceChildren(createIcon(theme === 'light' ? 'moon' : 'sun', 16));
    const themeLabel = theme === 'light' ? t.themeToDark : t.themeToLight;
    themeBtn.setAttribute('aria-label', themeLabel);
    themeBtn.title = themeLabel;

    footer.textContent = t.footerNote;
  };

  langBtn.addEventListener('click', () => {
    locale = locale === 'en' ? 'tr' : 'en';
    saveLocale(locale);
    triggerPopAnimation(langBtn);
    renderShellText();
    activeTool.setLocale(locale);
  });

  themeBtn.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
    triggerPopAnimation(themeBtn);
    renderShellText();
  });

  renderShellText();
}

mountApp();
