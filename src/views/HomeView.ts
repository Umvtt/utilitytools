import { translations, type Locale } from '../i18n/translations';
import type { ToolRouteId } from '../router';
import type { WorkspaceStore } from '../state/workspace';
import { createIcon, type IconName } from '../ui/icons';
import type { ToastManager } from '../ui/toast';

export interface ToolDef {
  id: Exclude<ToolRouteId, 'home'>;
  num: string;
  icon: IconName;
  nameKey: keyof typeof translations.en;
  descKey: keyof typeof translations.en;
  keywords: string;
}

export const TOOL_CATALOG: ToolDef[] = [
  {
    id: 'compress',
    num: '01',
    icon: 'compress',
    nameKey: 'toolCompressName',
    descKey: 'toolCompressDesc',
    keywords: 'compress size kb mb shrink smaller target sıkıştır boyut küçült',
  },
  {
    id: 'convert',
    num: '02',
    icon: 'convert',
    nameKey: 'toolConvertName',
    descKey: 'toolConvertDesc',
    keywords: 'convert jpg jpeg png webp heic iphone format dönüştür çevir biçim',
  },
  {
    id: 'resize',
    num: '03',
    icon: 'resize',
    nameKey: 'toolResizeName',
    descKey: 'toolResizeDesc',
    keywords: 'resize width pixels scale dimensions boyutlandır genişlik piksel',
  },
  {
    id: 'crop',
    num: '04',
    icon: 'crop',
    nameKey: 'toolCropName',
    descKey: 'toolCropDesc',
    keywords: 'crop rotate flip trim turn 90 kırp döndür çevir',
  },
  {
    id: 'redact',
    num: '05',
    icon: 'redact',
    nameKey: 'toolRedactName',
    descKey: 'toolRedactDesc',
    keywords: 'redact blur hide private blackout face text id gizle karart bulanıklaştır',
  },
  {
    id: 'metadata',
    num: '06',
    icon: 'metadataOff',
    nameKey: 'toolMetadataName',
    descKey: 'toolMetadataDesc',
    keywords: 'metadata exif gps location camera date strip remove gizli bilgi konum sil',
  },
];

export function mountHomeView(params: {
  container: HTMLElement;
  locale: Locale;
  store: WorkspaceStore;
  toast: ToastManager;
  onSelectTool: (route: ToolRouteId) => void;
}): () => void {
  const { container, locale, store, toast, onSelectTool } = params;
  const t = translations[locale];
  container.replaceChildren();

  const wrap = document.createElement('div');
  wrap.className = 'view-enter';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '28px';

  // Centered intro
  const hero = document.createElement('section');
  hero.className = 'home-hero';
  const h1 = document.createElement('h1');
  h1.className = 'home-hero__title';
  h1.textContent = t.homeTitle;
  const sub = document.createElement('p');
  sub.className = 'home-hero__sub';
  sub.textContent = t.homeSub;
  hero.append(h1, sub);

  // Quick search
  const searchWrap = document.createElement('div');
  searchWrap.className = 'search-wrap';
  const searchIcon = document.createElement('span');
  searchIcon.className = 'search-icon';
  searchIcon.appendChild(createIcon('search', 16));
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'search-input';
  searchInput.placeholder = t.homeSearchPlaceholder;
  searchInput.setAttribute('aria-label', t.homeSearchPlaceholder);
  const kbd = document.createElement('span');
  kbd.className = 'kbd-hint';
  kbd.textContent = '/';
  searchWrap.append(searchIcon, searchInput, kbd);

  // 6-tool Swiss hairline grid
  const grid = document.createElement('section');
  grid.className = 'tool-grid';
  grid.setAttribute('aria-label', t.appName);

  const renderGrid = () => {
    const query = searchInput.value.trim().toLowerCase();
    const suggested = store.getSuggestedTools();
    const filtered = TOOL_CATALOG.filter((tool) => {
      if (!query) return true;
      const name = t[tool.nameKey].toLowerCase();
      const desc = t[tool.descKey].toLowerCase();
      return name.includes(query) || desc.includes(query) || tool.keywords.includes(query);
    });

    grid.replaceChildren();
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'tool-empty';
      empty.textContent = t.homeNoMatch;
      grid.appendChild(empty);
      return;
    }

    for (const tool of filtered) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = suggested.has(tool.id) ? 'tool-cell is-suggested' : 'tool-cell';
      btn.dataset.tool = tool.id;

      const head = document.createElement('div');
      head.className = 'tool-cell__head';
      const iconWrap = document.createElement('span');
      iconWrap.className = 'tool-cell__icon';
      iconWrap.appendChild(createIcon(tool.icon, 20));
      const num = document.createElement('span');
      num.className = 'tool-cell__num';
      num.textContent = suggested.has(tool.id) ? `${tool.num} · ${t.homeSuggestedNote}` : tool.num;
      head.append(iconWrap, num);

      const body = document.createElement('div');
      const title = document.createElement('h2');
      title.className = 'tool-cell__title';
      title.textContent = t[tool.nameKey];
      const desc = document.createElement('p');
      desc.className = 'tool-cell__desc';
      desc.textContent = t[tool.descKey];
      body.append(title, desc);

      btn.append(head, body);
      btn.addEventListener('click', () => onSelectTool(tool.id));
      grid.appendChild(btn);
    }
  };

  searchInput.addEventListener('input', renderGrid);

  // Drop files first strip
  const dropzone = document.createElement('div');
  dropzone.className = 'dropzone is-compact';
  dropzone.tabIndex = 0;
  dropzone.setAttribute('role', 'button');

  const dropIcon = document.createElement('span');
  dropIcon.className = 'dropzone__icon';
  dropIcon.appendChild(createIcon('upload', 20));

  const dropText = document.createElement('div');
  dropText.className = 'dropzone__text';
  const dropTitle = document.createElement('p');
  dropTitle.className = 'dropzone__title';
  const dropSub = document.createElement('p');
  dropSub.className = 'dropzone__sub';
  dropText.append(dropTitle, dropSub);

  const pickBtn = document.createElement('button');
  pickBtn.type = 'button';
  pickBtn.className = 'btn btn--primary btn--sm';
  pickBtn.textContent = t.homeDropButton;

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.multiple = true;
  fileInput.accept =
    'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,.jpg,.jpeg,.png,.webp';
  fileInput.className = 'sr-only-input';
  fileInput.tabIndex = -1;

  dropzone.append(dropIcon, dropText, pickBtn, fileInput);

  const updateDropText = () => {
    const count = store.getValidFiles().length;
    if (count > 0) {
      dropTitle.textContent = `${count} ${t.filesWord} ${t.homeDropLoaded}`;
      dropSub.textContent = t.homeDropSub;
    } else {
      dropTitle.textContent = t.homeDropTitle;
      dropSub.textContent = t.homeDropSub;
    }
  };

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const res = await store.addFiles(files);
    if (res.batchError) {
      toast.show(
        res.batchError === 'batch_too_many' ? t.errBatchTooMany : t.errBatchTooLarge,
        'error'
      );
    }
    updateDropText();
    renderGrid();
  };

  const openPicker = () => {
    fileInput.value = '';
    fileInput.click();
  };

  dropzone.addEventListener('click', (e) => {
    if (e.target === fileInput) return;
    openPicker();
  });
  pickBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPicker();
  });
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  });
  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length > 0) {
      void handleFiles(Array.from(fileInput.files));
    }
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
    void handleFiles(files);
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === '/' && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  wrap.append(hero, searchWrap, grid, dropzone);
  container.appendChild(wrap);

  updateDropText();
  renderGrid();

  const unsub = store.subscribe(() => {
    updateDropText();
    renderGrid();
  });

  return () => {
    unsub();
    window.removeEventListener('keydown', onKeyDown);
  };
}
