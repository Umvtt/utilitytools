import { translations, type Locale } from '../i18n/translations';
import type { ToolRouteId } from '../router';
import type { WorkspaceStore } from '../state/workspace';
import { pdfStore } from '../state/pdfWorkspace';
import { viewerStore } from '../state/viewerWorkspace';
import { classifyFileBytes } from '../tools/viewer/fileClassifier';
import { createIcon, type IconName } from '../ui/icons';
import type { ToastManager } from '../ui/toast';

export type ToolGroupId = 'images' | 'pdf' | 'media';

export interface ToolDef {
  id: Exclude<ToolRouteId, 'home'>;
  group: ToolGroupId;
  num: string;
  icon: IconName;
  nameKey: keyof typeof translations.en;
  descKey: keyof typeof translations.en;
  keywords: string;
}

export const TOOL_GROUPS: Array<{ id: ToolGroupId; labelKey: keyof typeof translations.en }> = [
  { id: 'images', labelKey: 'groupImages' },
  { id: 'pdf', labelKey: 'groupPdf' },
  { id: 'media', labelKey: 'groupMediaDocs' },
];

export const TOOL_CATALOG: ToolDef[] = [
  // Images
  {
    id: 'compress',
    group: 'images',
    num: '01',
    icon: 'compress',
    nameKey: 'toolCompressName',
    descKey: 'toolCompressDesc',
    keywords: 'compress size kb mb shrink smaller target sıkıştır boyut küçült image',
  },
  {
    id: 'convert',
    group: 'images',
    num: '02',
    icon: 'convert',
    nameKey: 'toolConvertName',
    descKey: 'toolConvertDesc',
    keywords: 'convert jpg jpeg png webp heic iphone format dönüştür çevir biçim image',
  },
  {
    id: 'resize',
    group: 'images',
    num: '03',
    icon: 'resize',
    nameKey: 'toolResizeName',
    descKey: 'toolResizeDesc',
    keywords: 'resize width pixels scale dimensions boyutlandır genişlik piksel image',
  },
  {
    id: 'crop',
    group: 'images',
    num: '04',
    icon: 'crop',
    nameKey: 'toolCropName',
    descKey: 'toolCropDesc',
    keywords: 'crop rotate flip trim turn 90 kırp döndür çevir image',
  },
  {
    id: 'redact',
    group: 'images',
    num: '05',
    icon: 'redact',
    nameKey: 'toolRedactName',
    descKey: 'toolRedactDesc',
    keywords: 'redact blur hide private blackout face text id gizle karart bulanıklaştır image',
  },
  {
    id: 'metadata',
    group: 'images',
    num: '06',
    icon: 'metadataOff',
    nameKey: 'toolMetadataName',
    descKey: 'toolMetadataDesc',
    keywords: 'metadata exif gps location camera date strip remove gizli bilgi konum sil image',
  },

  // PDF
  {
    id: 'pdf-view',
    group: 'pdf',
    num: '07',
    icon: 'eye',
    nameKey: 'toolPdfViewName',
    descKey: 'toolPdfViewDesc',
    keywords: 'pdf view read open search zoom thumbnails görüntüle oku ara yakınlaştır',
  },
  {
    id: 'pdf-merge',
    group: 'pdf',
    num: '08',
    icon: 'merge',
    nameKey: 'toolPdfMergeName',
    descKey: 'toolPdfMergeDesc',
    keywords: 'pdf merge combine join birleştir',
  },
  {
    id: 'pdf-split',
    group: 'pdf',
    num: '09',
    icon: 'split',
    nameKey: 'toolPdfSplitName',
    descKey: 'toolPdfSplitDesc',
    keywords: 'pdf split extract pages range böl ayır çıkar sayfa',
  },
  {
    id: 'pdf-organize',
    group: 'pdf',
    num: '10',
    icon: 'layers',
    nameKey: 'toolPdfOrganizeName',
    descKey: 'toolPdfOrganizeDesc',
    keywords: 'pdf reorder rotate delete pages organize sırala döndür sil düzenle',
  },
  {
    id: 'images-to-pdf',
    group: 'pdf',
    num: '11',
    icon: 'filePdf',
    nameKey: 'toolImagesToPdfName',
    descKey: 'toolImagesToPdfDesc',
    keywords: 'images to pdf jpg png webp heic convert görselleri pdf yap',
  },
  {
    id: 'pdf-to-images',
    group: 'pdf',
    num: '12',
    icon: 'image',
    nameKey: 'toolPdfToImagesName',
    descKey: 'toolPdfToImagesDesc',
    keywords: 'pdf to images jpg png webp export pdf görsele çevir',
  },
  {
    id: 'pdf-compress',
    group: 'pdf',
    num: '13',
    icon: 'compress',
    nameKey: 'toolPdfCompressName',
    descKey: 'toolPdfCompressDesc',
    keywords: 'pdf compress shrink smaller size pdf sıkıştır küçült',
  },
  {
    id: 'pdf-redact',
    group: 'pdf',
    num: '14',
    icon: 'redact',
    nameKey: 'toolPdfRedactName',
    descKey: 'toolPdfRedactDesc',
    keywords: 'pdf redact blackout hide private permanent karart gizle sil',
  },
  {
    id: 'pdf-sign',
    group: 'pdf',
    num: '15',
    icon: 'pen',
    nameKey: 'toolPdfSignName',
    descKey: 'toolPdfSignDesc',
    keywords: 'pdf sign signature draw type imzala imza',
  },
  {
    id: 'scan-to-pdf',
    group: 'pdf',
    num: '16',
    icon: 'scan',
    nameKey: 'toolScanToPdfName',
    descKey: 'toolScanToPdfDesc',
    keywords: 'scan document photo straighten perspective clean pdf tara belge düzleştir',
  },

  // Media & Documents
  {
    id: 'file-viewer',
    group: 'media',
    num: '17',
    icon: 'fileText',
    nameKey: 'toolFileViewerName',
    descKey: 'toolFileViewerDesc',
    keywords:
      'view open play audio video mp3 wav ogg m4a aac flac mp4 webm mov mkv docx xlsx zip text code json csv markdown gif bmp avif görüntüle oynat aç',
  },
  {
    id: 'docx-to-pdf',
    group: 'media',
    num: '18',
    icon: 'filePdf',
    nameKey: 'toolDocxToPdfName',
    descKey: 'toolDocxToPdfDesc',
    keywords: 'word docx to pdf convert belge pdf çevir dönüştür',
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

  // Grouped Swiss hairline grids
  const groupsWrap = document.createElement('div');
  groupsWrap.className = 'tool-groups';

  const getSuggestedSet = (): Set<ToolRouteId> => {
    const out = new Set<ToolRouteId>();
    const imgValid = store.getValidFiles().length;
    if (imgValid > 0) {
      for (const id of store.getSuggestedTools()) out.add(id);
      out.add('images-to-pdf');
      out.add('scan-to-pdf');
      out.add('file-viewer');
    }
    for (const id of pdfStore.getSuggestedTools()) out.add(id);
    if (pdfStore.files.length > 0) out.add('file-viewer');
    for (const id of viewerStore.getSuggestedTools()) out.add(id);
    return out;
  };

  const renderGroups = () => {
    const query = searchInput.value.trim().toLowerCase();
    const suggested = getSuggestedSet();

    const filtered = TOOL_CATALOG.filter((tool) => {
      if (!query) return true;
      const name = t[tool.nameKey].toLowerCase();
      const desc = t[tool.descKey].toLowerCase();
      return name.includes(query) || desc.includes(query) || tool.keywords.includes(query);
    });

    groupsWrap.replaceChildren();
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'tool-empty';
      empty.textContent = t.homeNoMatch;
      groupsWrap.appendChild(empty);
      return;
    }

    for (const group of TOOL_GROUPS) {
      const items = filtered.filter((tool) => tool.group === group.id);
      if (items.length === 0) continue;

      const sec = document.createElement('section');
      sec.className = 'tool-group';
      sec.setAttribute('aria-label', t[group.labelKey]);

      const headRow = document.createElement('div');
      headRow.className = 'tool-group__head';
      const titleEl = document.createElement('h2');
      titleEl.className = 'tool-group__title';
      titleEl.textContent = t[group.labelKey];
      const countEl = document.createElement('span');
      countEl.className = 'tool-group__count';
      countEl.textContent = String(items.length).padStart(2, '0');
      headRow.append(titleEl, countEl);

      const grid = document.createElement('div');
      grid.className = 'tool-grid';

      for (const tool of items) {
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
        num.textContent = suggested.has(tool.id)
          ? `${tool.num} · ${t.homeSuggestedNote}`
          : tool.num;
        head.append(iconWrap, num);

        const body = document.createElement('div');
        const title = document.createElement('h3');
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

      sec.append(headRow, grid);
      groupsWrap.appendChild(sec);
    }
  };

  searchInput.addEventListener('input', renderGroups);

  // Drop files first strip (accepts any file type)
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
  fileInput.className = 'sr-only-input';
  fileInput.tabIndex = -1;

  dropzone.append(dropIcon, dropText, pickBtn, fileInput);

  const updateDropText = () => {
    const total = viewerStore.items.length || store.getValidFiles().length + pdfStore.files.length;
    if (total > 0) {
      dropTitle.textContent = `${total} ${total === 1 ? t.fileWord : t.filesWord} ${t.homeDropLoaded}`;
      dropSub.textContent = t.homeDropSub;
    } else {
      dropTitle.textContent = t.homeDropTitle;
      dropSub.textContent = t.homeDropSub;
    }
  };

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const pdfs: File[] = [];
    const editableImages: File[] = [];

    for (const f of files) {
      const head = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
      const info = classifyFileBytes(f.name, head);
      if (info.kind === 'pdf') {
        pdfs.push(f);
      } else if (
        info.kind === 'image' &&
        ['jpeg', 'png', 'webp', 'heic'].includes(info.subKind ?? '')
      ) {
        editableImages.push(f);
      }
    }

    // Always register in File Viewer so any file can be opened immediately
    await viewerStore.addFiles(files);

    if (pdfs.length > 0) {
      const pdfRes = await pdfStore.addFiles(pdfs);
      const firstPdfErr = pdfRes.rejected[0];
      if (firstPdfErr) {
        const msg = firstPdfErr.error === 'PDF_ENCRYPTED' ? t.errPdfEncrypted : t.errNotPdf;
        toast.show(`${firstPdfErr.name}: ${msg}`, 'error');
      }
    }
    if (editableImages.length > 0) {
      const imgRes = await store.addFiles(editableImages);
      if (imgRes.batchError) {
        toast.show(
          imgRes.batchError === 'batch_too_many' ? t.errBatchTooMany : t.errBatchTooLarge,
          'error'
        );
      }
    }

    updateDropText();
    renderGroups();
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

  wrap.append(hero, searchWrap, groupsWrap, dropzone);
  container.appendChild(wrap);

  updateDropText();
  renderGroups();

  const unsubImg = store.subscribe(() => {
    updateDropText();
    renderGroups();
  });
  const unsubPdf = pdfStore.subscribe(() => {
    updateDropText();
    renderGroups();
  });
  const unsubViewer = viewerStore.subscribe(() => {
    updateDropText();
    renderGroups();
  });

  return () => {
    unsubImg();
    unsubPdf();
    unsubViewer();
    window.removeEventListener('keydown', onKeyDown);
  };
}
