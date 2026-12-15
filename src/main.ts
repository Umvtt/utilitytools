import './styles/fonts.css';
import './styles/tokens.css';
import './styles/animations.css';
import './styles/layout.css';

import {
  detectInitialLocale,
  saveLocale,
  translations,
  type Locale,
} from './i18n/translations';
import {
  HashRouter,
  PDF_TOOL_ROUTES,
  VIEWER_TOOL_ROUTES,
  type PdfToolRouteId,
  type ToolRouteId,
  type ViewerToolRouteId,
} from './router';
import { store } from './state/workspace';
import { pdfStore } from './state/pdfWorkspace';
import { createIcon } from './ui/icons';
import { ToastManager } from './ui/toast';
import { mountHomeView } from './views/HomeView';
import { mountToolWorkspaceView } from './views/ToolWorkspaceView';

type Theme = 'light' | 'dark';

function detectInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem('ft-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem('ft-theme', theme);
  } catch {
    // ignore
  }
}

function mountApp(): void {
  const root = document.getElementById('app');
  if (!root) return;

  let locale: Locale = detectInitialLocale();
  let theme: Theme = detectInitialTheme();

  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.lang = locale;

  const router = new HashRouter();
  const toast = new ToastManager();

  window.addEventListener('beforeunload', (e) => {
    if (pdfStore.hasUnsavedWork) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const skipLink = document.createElement('a');
  skipLink.href = '#main-content';
  skipLink.className = 'skip-link';
  shell.appendChild(skipLink);

  // Flat hairline topbar
  const header = document.createElement('header');
  header.className = 'topbar';
  const topbarInner = document.createElement('div');
  topbarInner.className = 'topbar__inner';

  const brandBtn = document.createElement('button');
  brandBtn.type = 'button';
  brandBtn.className = 'brand-link';
  const brandMark = document.createElement('span');
  brandMark.className = 'brand__mark';
  brandMark.appendChild(createIcon('toolbox', 15));
  const brandName = document.createElement('span');
  brandBtn.append(brandMark, brandName);
  brandBtn.addEventListener('click', () => router.navigate('home'));

  const controls = document.createElement('div');
  controls.className = 'topbar__controls';

  const langBtn = document.createElement('button');
  langBtn.type = 'button';
  langBtn.className = 'icon-btn';
  const langIcon = createIcon('globe', 15);
  const langLabel = document.createElement('span');
  langBtn.append(langIcon, langLabel);

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'icon-btn';
  const themeSlot = document.createElement('span');
  const themeLabel = document.createElement('span');
  themeBtn.append(themeSlot, themeLabel);

  controls.append(langBtn, themeBtn);
  topbarInner.append(brandBtn, controls);
  header.appendChild(topbarInner);

  const main = document.createElement('main');
  main.id = 'main-content';
  main.className = 'main-container';

  const footer = document.createElement('footer');
  footer.className = 'footer';

  shell.append(header, main, footer);
  root.appendChild(shell);

  let unmountView: (() => void) | null = null;
  let routeToken = 0;

  const renderRoute = (route: ToolRouteId) => {
    unmountView?.();
    unmountView = null;
    const myToken = ++routeToken;

    if (route === 'home') {
      unmountView = mountHomeView({
        container: main,
        locale,
        store,
        toast,
        onSelectTool: (r) => router.navigate(r),
      });
    } else if (PDF_TOOL_ROUTES.has(route)) {
      const loading = document.createElement('p');
      loading.className = 'field-hint';
      loading.textContent = translations[locale].statusProcessing;
      main.replaceChildren(loading);

      void import('./views/pdf/PdfWorkspaceView').then(({ mountPdfWorkspaceView }) => {
        if (myToken !== routeToken) return;
        unmountView = mountPdfWorkspaceView(
          main,
          route as PdfToolRouteId,
          locale,
          (r) => router.navigate(r)
        );
      });
    } else if (VIEWER_TOOL_ROUTES.has(route)) {
      const loading = document.createElement('p');
      loading.className = 'field-hint';
      loading.textContent = translations[locale].statusProcessing;
      main.replaceChildren(loading);

      void import('./views/viewer/FileViewerView').then(({ mountViewerWorkspaceView }) => {
        if (myToken !== routeToken) return;
        unmountView = mountViewerWorkspaceView(
          main,
          route as ViewerToolRouteId,
          locale,
          (r) => router.navigate(r)
        );
      });
    } else {
      unmountView = mountToolWorkspaceView({
        container: main,
        toolId: route as import('./router').ImageToolRouteId,
        locale,
        store,
        toast,
        onNavigate: (r) => router.navigate(r),
      });
    }
  };

  const renderShellText = () => {
    const t = translations[locale];
    document.documentElement.lang = locale;
    document.title = t.appName;
    skipLink.textContent = t.skipToContent;
    brandName.textContent = t.appName;
    langLabel.textContent = locale === 'en' ? 'TR' : 'EN';
    langBtn.setAttribute('aria-label', t.langSwitchLabel);

    themeSlot.replaceChildren(createIcon(theme === 'light' ? 'moon' : 'sun', 15));
    themeLabel.textContent = theme === 'light' ? t.themeDark : t.themeLight;
    footer.textContent = t.footerNote;
  };

  langBtn.addEventListener('click', () => {
    locale = locale === 'en' ? 'tr' : 'en';
    saveLocale(locale);
    renderShellText();
    renderRoute(router.route);
  });

  themeBtn.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
    renderShellText();
  });

  router.subscribe((route) => {
    renderRoute(route);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  });

  renderShellText();
  renderRoute(router.route);
}

mountApp();
