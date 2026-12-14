export type Locale = 'en' | 'tr';

export interface Translations {
  appName: string;
  skipToContent: string;
  langSwitchLabel: string;
  themeDark: string;
  themeLight: string;
  footerNote: string;

  // Home
  homeTitle: string;
  homeSub: string;
  homeSearchPlaceholder: string;
  homeNoMatch: string;
  homeDropTitle: string;
  homeDropSub: string;
  homeDropLoaded: string;
  homeDropButton: string;
  homeSuggestedNote: string;

  // 6 tools
  toolCompressName: string;
  toolCompressDesc: string;
  toolConvertName: string;
  toolConvertDesc: string;
  toolResizeName: string;
  toolResizeDesc: string;
  toolCropName: string;
  toolCropDesc: string;
  toolRedactName: string;
  toolRedactDesc: string;
  toolMetadataName: string;
  toolMetadataDesc: string;

  // Navigation & Connected Pipeline
  backToTools: string;
  pipelineTitle: string;
  pipelineOriginal: string;
  pipelineUndo: string;
  pipelineRedo: string;
  pipelineNext: string;
  pipelineRemoveStep: string;
  pipelineRun: string;
  pipelineRunning: string;
  pipelineCancel: string;
  pipelineDownloadOne: string;
  pipelineDownloadZip: string;
  pipelineAddFiles: string;
  pipelineClearFiles: string;
  pipelineDropHere: string;
  pipelineDropFormats: string;

  // Compress tool
  targetSizeLabel: string;
  targetSizeDisabledHint: string;
  targetSizeOff: string;
  targetSizeHint: string;
  qualityLabel: string;
  estSize: string;
  estSaved: string;
  estDims: string;

  // Convert tool
  formatLabel: string;
  formatKeep: string;
  formatJpeg: string;
  formatPng: string;
  formatWebp: string;
  convertHint: string;

  // Resize tool
  resizeWidthLabel: string;
  resizeDisabledHint: string;
  resizeOriginal: string;
  resizeHint: string;

  // Crop & Rotate tool
  cropFull: string;
  cropHint: string;
  rotateLeft: string;
  rotateRight: string;
  flipHorizontal: string;
  flipVertical: string;
  cropApplyAll: string;

  // Hide private areas (Redact / Blur)
  redactModeRedact: string;
  redactModeBlur: string;
  redactLabelToggle: string;
  redactHint: string;
  blurWarning: string;
  blurStrength: string;
  redactDeleteArea: string;
  redactUndoArea: string;
  redactClearAreas: string;
  redactAreaSingle: string;
  redactAreasCount: string;
  redactSelectHint: string;

  // Remove hidden details (Metadata)
  metadataIntro: string;
  metadataButton: string;

  // Compare & Queue
  compareTitle: string;
  compareBefore: string;
  compareAfter: string;
  compareSliderLabel: string;
  compareBtnLabel: string;
  downloadBtnLabel: string;
  removeBtnLabel: string;
  statusReady: string;
  statusProcessing: string;
  statusDecodingHeic: string;
  statusDone: string;
  statusAboveTarget: string;
  statusError: string;
  statusCancelled: string;
  summaryDone: string;
  summaryPartial: string;
  summaryCancelled: string;
  undoLabel: string;
  undoRemoved: string;
  undoCleared: string;
  savedWord: string;
  fileWord: string;
  filesWord: string;
  closeLabel: string;

  // Errors
  errUnsupportedType: string;
  errSvgRejected: string;
  errFileTooLarge: string;
  errBatchTooMany: string;
  errBatchTooLarge: string;
  errDimensionsTooLarge: string;
  errCorruptImage: string;
  errHeicFailed: string;
  errTargetUnreachable: string;
  errUnknown: string;
}

export const translations: Record<Locale, Translations> = {
  en: {
    appName: 'File Toolbox',
    skipToContent: 'Skip to content',
    langSwitchLabel: 'Switch to Turkish',
    themeDark: 'Dark',
    themeLight: 'Light',
    footerNote: 'Runs in your browser. Files stay on your device.',

    homeTitle: 'What do you need to do?',
    homeSub: 'Pick a tool below, or drop images first to see what fits.',
    homeSearchPlaceholder: 'Search tools (compress, redact, crop…)',
    homeNoMatch: 'No tools match that search.',
    homeDropTitle: 'Drop images here',
    homeDropSub: 'JPG, PNG, WebP, or iPhone HEIC. Up to 50 MB each.',
    homeDropLoaded: 'loaded — pick a highlighted tool above.',
    homeDropButton: 'Choose images',
    homeSuggestedNote: 'Suggested',

    toolCompressName: 'Compress',
    toolCompressDesc: 'Shrink images to a target KB or MB size.',
    toolConvertName: 'Convert',
    toolConvertDesc: 'Switch between JPG, PNG, WebP, or open HEIC.',
    toolResizeName: 'Resize',
    toolResizeDesc: 'Set a pixel width while keeping proportions.',
    toolCropName: 'Crop and rotate',
    toolCropDesc: 'Trim edges, rotate 90°, or flip.',
    toolRedactName: 'Hide private areas',
    toolRedactDesc: 'Black out IDs and text permanently, or blur.',
    toolMetadataName: 'Remove hidden details',
    toolMetadataDesc: 'Strip GPS location, camera model, and dates.',

    backToTools: 'All tools',
    pipelineTitle: 'Steps',
    pipelineOriginal: 'Original',
    pipelineUndo: 'Undo',
    pipelineRedo: 'Redo',
    pipelineNext: 'Next:',
    pipelineRemoveStep: 'Remove step',
    pipelineRun: 'Apply to files',
    pipelineRunning: 'Working…',
    pipelineCancel: 'Cancel',
    pipelineDownloadOne: 'Download',
    pipelineDownloadZip: 'Download ZIP',
    pipelineAddFiles: 'Add images',
    pipelineClearFiles: 'Clear',
    pipelineDropHere: 'Drop images here or click to pick',
    pipelineDropFormats: 'JPG, PNG, WebP, or HEIC (max 50 MB each)',

    targetSizeLabel: 'Target file size',
    targetSizeDisabledHint: 'Add an image first to set a target size.',
    targetSizeOff: 'No limit',
    targetSizeHint: 'Lowers quality first, then scales dimensions if needed. Smaller files are never enlarged.',
    qualityLabel: 'Starting quality',
    estSize: 'Est. size',
    estSaved: 'Est. saved',
    estDims: 'Est. dimensions',

    formatLabel: 'Output format',
    formatKeep: 'Keep original',
    formatJpeg: 'JPG',
    formatPng: 'PNG',
    formatWebp: 'WebP',
    convertHint: 'HEIC photos convert to JPG when keeping original.',

    resizeWidthLabel: 'Max width (px)',
    resizeDisabledHint: 'Add an image first to set a width.',
    resizeOriginal: 'Original',
    resizeHint: 'Keeps proportions and never enlarges smaller images.',

    cropFull: 'Full image',
    cropHint: 'Drag corners to resize or drag inside to move. Click Apply to save.',
    rotateLeft: 'Rotate left',
    rotateRight: 'Rotate right',
    flipHorizontal: 'Flip horizontal',
    flipVertical: 'Flip vertical',
    cropApplyAll: 'Apply to all files',

    redactModeRedact: 'Redact (solid black)',
    redactModeBlur: 'Blur',
    redactLabelToggle: 'Write "REDACTED FOR PRIVACY" inside boxes',
    redactHint: 'Drag to draw a box. Click any box to move, resize, or delete it. Redacted pixels are permanently replaced with solid black.',
    blurWarning: 'Blur is not safe for text, numbers, or IDs. Use Redact to erase pixels completely.',
    blurStrength: 'Blur strength',
    redactDeleteArea: 'Delete selected',
    redactUndoArea: 'Undo box',
    redactClearAreas: 'Clear boxes',
    redactAreaSingle: 'area',
    redactAreasCount: 'areas',
    redactSelectHint: 'Press Delete to remove a selected box.',

    metadataIntro: 'Removes GPS coordinates, camera make/model, dates, and embedded thumbnails while keeping photos upright.',
    metadataButton: 'Clean metadata',

    compareTitle: 'Before / After',
    compareBefore: 'Before',
    compareAfter: 'After',
    compareSliderLabel: 'Before and after split position',
    compareBtnLabel: 'Compare before and after',
    downloadBtnLabel: 'Download file',
    removeBtnLabel: 'Remove file',
    statusReady: 'Ready',
    statusProcessing: 'Working…',
    statusDecodingHeic: 'Reading HEIC…',
    statusDone: 'Done',
    statusAboveTarget: 'Saved (above target)',
    statusError: 'Failed',
    statusCancelled: 'Cancelled',
    summaryDone: 'Done. Ready to download or send to another tool.',
    summaryPartial: 'Finished with some skipped files.',
    summaryCancelled: 'Cancelled.',
    undoLabel: 'Undo',
    undoRemoved: 'File removed.',
    undoCleared: 'List cleared.',
    savedWord: 'saved',
    fileWord: 'file',
    filesWord: 'files',
    closeLabel: 'Close',

    errUnsupportedType: 'Not a supported image. Use JPG, PNG, WebP, or HEIC.',
    errSvgRejected: 'SVG files are blocked for safety.',
    errFileTooLarge: 'Over 50 MB limit.',
    errBatchTooMany: 'Max 500 images at once.',
    errBatchTooLarge: 'Max 1 GB total batch size.',
    errDimensionsTooLarge: 'Dimensions exceed 16,384 px or 100 MP limit.',
    errCorruptImage: 'Could not read this image.',
    errHeicFailed: 'Could not decode this HEIC photo.',
    errTargetUnreachable: 'Could not reach target size cleanly. Kept smallest usable result.',
    errUnknown: 'Processing failed. Try again.',
  },
  tr: {
    appName: 'File Toolbox',
    skipToContent: 'İçeriğe geç',
    langSwitchLabel: 'İngilizceye geç',
    themeDark: 'Karanlık',
    themeLight: 'Aydınlık',
    footerNote: 'Tarayıcınızda çalışır. Dosyalar cihazınızdan çıkmaz.',

    homeTitle: 'Ne yapmak istiyorsunuz?',
    homeSub: 'Aşağıdan bir araç seçin veya önce görselleri bırakın.',
    homeSearchPlaceholder: 'Araç ara (sıkıştır, kapat, kırp…)',
    homeNoMatch: 'Eşleşen araç yok.',
    homeDropTitle: 'Görselleri buraya bırakın',
    homeDropSub: 'JPG, PNG, WebP veya iPhone HEIC. Dosya başı en fazla 50 MB.',
    homeDropLoaded: 'yüklendi — yukarıdan vurgulanan bir araç seçin.',
    homeDropButton: 'Görsel seç',
    homeSuggestedNote: 'Önerilen',

    toolCompressName: 'Sıkıştır',
    toolCompressDesc: 'Görselleri hedef KB veya MB boyutuna indir.',
    toolConvertName: 'Dönüştür',
    toolConvertDesc: 'JPG, PNG, WebP çevir veya HEIC aç.',
    toolResizeName: 'Boyutlandır',
    toolResizeDesc: 'Oranı koruyarak piksel genişliği belirle.',
    toolCropName: 'Kırp ve döndür',
    toolCropDesc: 'Kenarları kırp, 90° döndür veya çevir.',
    toolRedactName: 'Gizli alanları kapat',
    toolRedactDesc: 'Kimlik ve metinleri siyahla kapat veya bulanıklaştır.',
    toolMetadataName: 'Gizli bilgileri sil',
    toolMetadataDesc: 'GPS konumu, kamera modeli ve tarihleri sil.',

    backToTools: 'Tüm araçlar',
    pipelineTitle: 'Adımlar',
    pipelineOriginal: 'Orijinal',
    pipelineUndo: 'Geri al',
    pipelineRedo: 'İleri al',
    pipelineNext: 'Sonraki:',
    pipelineRemoveStep: 'Adımı kaldır',
    pipelineRun: 'Dosyalara uygula',
    pipelineRunning: 'İşleniyor…',
    pipelineCancel: 'İptal',
    pipelineDownloadOne: 'İndir',
    pipelineDownloadZip: 'ZIP indir',
    pipelineAddFiles: 'Görsel ekle',
    pipelineClearFiles: 'Temizle',
    pipelineDropHere: 'Görselleri bırakın veya seçmek için tıklayın',
    pipelineDropFormats: 'JPG, PNG, WebP veya HEIC (en fazla 50 MB)',

    targetSizeLabel: 'Hedef dosya boyutu',
    targetSizeDisabledHint: 'Hedef boyut belirlemek için önce bir görsel ekleyin.',
    targetSizeOff: 'Sınır yok',
    targetSizeHint: 'Önce kaliteyi düşürür, gerekirse boyutları küçültür. Küçük dosyalar büyütülmez.',
    qualityLabel: 'Başlangıç kalitesi',
    estSize: 'Tahmini boyut',
    estSaved: 'Tahmini kazanç',
    estDims: 'Tahmini boyutlar',

    formatLabel: 'Çıktı biçimi',
    formatKeep: 'Orijinali koru',
    formatJpeg: 'JPG',
    formatPng: 'PNG',
    formatWebp: 'WebP',
    convertHint: 'Orijinali korurken HEIC fotoğraflar JPG olur.',

    resizeWidthLabel: 'En fazla genişlik (px)',
    resizeDisabledHint: 'Genişlik belirlemek için önce bir görsel ekleyin.',
    resizeOriginal: 'Orijinal',
    resizeHint: 'Oranları korur, küçük görselleri büyütmez.',

    cropFull: 'Tam görsel',
    cropHint: 'Köşelerden boyutlandırın veya içinden sürükleyip taşıyın.',
    rotateLeft: 'Sola döndür',
    rotateRight: 'Sağa döndür',
    flipHorizontal: 'Yatay çevir',
    flipVertical: 'Dikey çevir',
    cropApplyAll: 'Tüm dosyalara uygula',

    redactModeRedact: 'Karart (düz siyah)',
    redactModeBlur: 'Bulanıklaştır',
    redactLabelToggle: 'Kutulara "REDACTED FOR PRIVACY" yaz',
    redactHint: 'Kutu çizmek için sürükleyin. Taşımak, boyutlandırmak veya silmek için kutuya tıklayın. Karartılan pikseller kalıcı olarak düz siyah olur.',
    blurWarning: 'Bulanıklaştırma metin, sayı veya kimlikler için güvenli değildir. Pikselleri tamamen silmek için Karart kullanın.',
    blurStrength: 'Bulanıklık gücü',
    redactDeleteArea: 'Seçiliyi sil',
    redactUndoArea: 'Son kutuyu geri al',
    redactClearAreas: 'Kutuları temizle',
    redactAreaSingle: 'alan',
    redactAreasCount: 'alan',
    redactSelectHint: 'Seçili kutuyu silmek için Delete tuşuna basın.',

    metadataIntro: 'Fotoğrafları düz tutarken GPS konumu, kamera modeli, tarihler ve gömülü küçük resimleri siler.',
    metadataButton: 'Üst verileri temizle',

    compareTitle: 'Önce / Sonra',
    compareBefore: 'Önce',
    compareAfter: 'Sonra',
    compareSliderLabel: 'Önce ve sonra konumu',
    compareBtnLabel: 'Önce ve sonra karşılaştır',
    downloadBtnLabel: 'Dosyayı indir',
    removeBtnLabel: 'Dosyayı kaldır',
    statusReady: 'Hazır',
    statusProcessing: 'İşleniyor…',
    statusDecodingHeic: 'HEIC okunuyor…',
    statusDone: 'Tamam',
    statusAboveTarget: 'Kaydedildi (hedef üstü)',
    statusError: 'Hata',
    statusCancelled: 'İptal edildi',
    summaryDone: 'Tamamlandı. İndirebilir veya başka bir araca geçebilirsiniz.',
    summaryPartial: 'Bazı dosyalar atlanarak tamamlandı.',
    summaryCancelled: 'İptal edildi.',
    undoLabel: 'Geri al',
    undoRemoved: 'Dosya kaldırıldı.',
    undoCleared: 'Liste temizlendi.',
    savedWord: 'kazanç',
    fileWord: 'dosya',
    filesWord: 'dosya',
    closeLabel: 'Kapat',

    errUnsupportedType: 'Desteklenen bir görsel değil. JPG, PNG, WebP veya HEIC kullanın.',
    errSvgRejected: 'Güvenlik nedeniyle SVG kabul edilmez.',
    errFileTooLarge: '50 MB sınırını aşıyor.',
    errBatchTooMany: 'Tek seferde en fazla 500 görsel.',
    errBatchTooLarge: 'Toplam 1 GB sınırı aşıldı.',
    errDimensionsTooLarge: 'Boyutlar 16.384 px veya 100 MP sınırını aşıyor.',
    errCorruptImage: 'Bu görsel okunamadı.',
    errHeicFailed: 'Bu HEIC fotoğrafı çözülemedi.',
    errTargetUnreachable: 'Hedef boyuta inilemedi. En küçük kullanılabilir sonuç korundu.',
    errUnknown: 'İşlem başarısız oldu. Tekrar deneyin.',
  },
};

export function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem('ft-locale');
    if (saved === 'en' || saved === 'tr') return saved;
  } catch {
    // ignore
  }
  return (navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export function saveLocale(locale: Locale): void {
  try {
    localStorage.setItem('ft-locale', locale);
  } catch {
    // ignore
  }
}
