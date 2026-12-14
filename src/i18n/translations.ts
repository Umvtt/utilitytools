export type Locale = 'en' | 'tr';

export interface Translations {
  appName: string;
  appTagline: string;
  privacyBadge: string;
  privacyTooltip: string;
  toolImageTitle: string;
  toolImageSubtitle: string;
  langSwitchLabel: string;
  themeToDark: string;
  themeToLight: string;
  dropTitle: string;
  dropSubtitle: string;
  dropActiveTitle: string;
  dropCompactTitle: string;
  dropButton: string;
  dropFormats: string;
  settingsTitle: string;
  modeTargetSize: string;
  modeResize: string;
  modeTargetTooltip: string;
  modeResizeTooltip: string;
  formatLabel: string;
  formatTooltip: string;
  formatKeep: string;
  formatJpeg: string;
  formatPng: string;
  formatWebp: string;
  targetSizeLabel: string;
  targetSizeDisabledHint: string;
  targetSizeOff: string;
  targetSizeExactLabel: string;
  targetSizeUnitKB: string;
  targetSizeUnitMB: string;
  targetSizeHint: string;
  targetSizeBatchNote: string;
  resizeWidthLabel: string;
  resizeDisabledHint: string;
  resizeOriginalBtn: string;
  resizeHint: string;
  resizeExactLabel: string;
  estimateTag: string;
  estimateSizeLabel: string;
  estimateSavingLabel: string;
  estimateDimsLabel: string;
  estimateNoChange: string;
  qualityLabel: string;
  qualityTooltip: string;
  metadataLabel: string;
  metadataAlwaysOn: string;
  metadataHint: string;
  actionProcess: string;
  actionProcessing: string;
  actionCancel: string;
  actionDownloadZip: string;
  actionDownloadOne: string;
  actionClearAll: string;
  actionAddMore: string;
  actionRetryFailed: string;
  actionUndo: string;
  undoRemovedOne: string;
  undoClearedAll: string;
  queueTitle: string;
  queueEmpty: string;
  statusQueued: string;
  statusDecodingHeic: string;
  statusProcessing: string;
  statusDone: string;
  statusTargetMissed: string;
  statusError: string;
  statusCancelled: string;
  badgeMetadataStripped: string;
  badgeResized: string;
  badgeHeicConverted: string;
  badgeUnderTarget: string;
  summaryFiles: string;
  summarySaved: string;
  summaryDoneBanner: string;
  summaryPartialBanner: string;
  summaryCancelledBanner: string;
  removeFileLabel: string;
  downloadFileLabel: string;
  errUnsupportedType: string;
  errSvgRejected: string;
  errFileTooLarge: string;
  errBatchTooMany: string;
  errBatchTooLarge: string;
  errDimensionsTooLarge: string;
  errCorruptImage: string;
  errHeicFailed: string;
  errTargetUnreachable: string;
  errCancelled: string;
  errUnknown: string;
  largeBatchNotice: string;
  footerNote: string;
  skipToContent: string;
  editFileLabel: string;
  compareFileLabel: string;
  badgeEdited: string;
  editorTitle: string;
  editorTabCrop: string;
  editorTabRotate: string;
  editorTabBlur: string;
  editorTabCompare: string;
  editorApply: string;
  editorResetAll: string;
  editorClose: string;
  editorLoading: string;
  cropFree: string;
  cropReset: string;
  cropHint: string;
  rotateLeft: string;
  rotateRight: string;
  flipHorizontal: string;
  flipVertical: string;
  rotateHint: string;
  privacyModeBlackout: string;
  privacyModeBlur: string;
  blackoutHint: string;
  blurWarning: string;
  blurHint: string;
  blurStrength: string;
  blurUndo: string;
  blurClear: string;
  blurCount: string;
  compareBefore: string;
  compareAfter: string;
  compareSliderLabel: string;
  compareHintProcessed: string;
  compareHintPreview: string;
}

export const translations: Record<Locale, Translations> = {
  en: {
    appName: 'File Toolbox',
    appTagline: 'Everyday file tools that stay on your device.',
    privacyBadge: '100% Local · Zero Uploads',
    privacyTooltip: 'Everything runs inside your browser. No files are ever sent over the internet.',
    toolImageTitle: 'Image Studio',
    toolImageSubtitle: 'Compress to an exact target size, resize cleanly, convert formats (JPG, PNG, WebP, HEIC), and strip hidden GPS metadata.',
    langSwitchLabel: 'Switch language to Turkish',
    themeToDark: 'Switch to dark mode',
    themeToLight: 'Switch to light mode',
    dropTitle: 'Drop your images here',
    dropSubtitle: 'Pick one photo or a whole batch — your originals are never modified.',
    dropActiveTitle: 'Let go to add images',
    dropCompactTitle: 'Drop more images or click to add',
    dropButton: 'Choose Images',
    dropFormats: 'JPG, PNG, WebP, and iPhone HEIC · Up to 50 MB each',
    settingsTitle: 'Output Settings',
    modeTargetSize: 'Target Size',
    modeResize: 'Resize Width',
    modeTargetTooltip: 'Aim for a maximum file size by lowering quality first, then dimensions if needed.',
    modeResizeTooltip: 'Set a maximum pixel width while keeping original proportions.',
    formatLabel: 'Output Format',
    formatTooltip: 'Choose a new image format or keep each photo as-is (HEIC becomes JPG).',
    formatKeep: 'Keep original',
    formatJpeg: 'JPG',
    formatPng: 'PNG',
    formatWebp: 'WebP',
    targetSizeLabel: 'Target File Size',
    targetSizeDisabledHint: 'Add an image first to unlock the custom size slider.',
    targetSizeOff: 'No limit',
    targetSizeExactLabel: 'Exact target size',
    targetSizeUnitKB: 'KB',
    targetSizeUnitMB: 'MB',
    targetSizeHint: 'Lowers quality first, then gently scales dimensions if needed.',
    targetSizeBatchNote: 'Files already under the target are never enlarged.',
    resizeWidthLabel: 'Max Width (px)',
    resizeDisabledHint: 'Add an image first to unlock the width slider.',
    resizeOriginalBtn: 'Original',
    resizeHint: 'Keeps original proportions and never enlarges smaller images.',
    resizeExactLabel: 'Exact width in pixels',
    estimateTag: 'Estimate',
    estimateSizeLabel: 'Est. size',
    estimateSavingLabel: 'Est. saved',
    estimateDimsLabel: 'Est. dimensions',
    estimateNoChange: 'Already under target',
    qualityLabel: 'Starting Quality',
    qualityTooltip: 'Higher quality keeps more detail; lower quality makes smaller files.',
    metadataLabel: 'Hidden Details (Metadata)',
    metadataAlwaysOn: 'Always removed',
    metadataHint: 'Strips GPS location, camera model, and dates while keeping photos right-side up.',
    actionProcess: 'Process Images',
    actionProcessing: 'Processing…',
    actionCancel: 'Cancel',
    actionDownloadZip: 'Download ZIP',
    actionDownloadOne: 'Download Image',
    actionClearAll: 'Clear List',
    actionAddMore: 'Add More',
    actionRetryFailed: 'Retry Failed',
    actionUndo: 'Undo',
    undoRemovedOne: 'Image removed.',
    undoClearedAll: 'List cleared.',
    queueTitle: 'Image Queue',
    queueEmpty: 'No images added yet.',
    statusQueued: 'Ready',
    statusDecodingHeic: 'Decoding HEIC…',
    statusProcessing: 'Optimizing…',
    statusDone: 'Done',
    statusTargetMissed: 'Saved (above target)',
    statusError: 'Failed',
    statusCancelled: 'Cancelled',
    badgeMetadataStripped: 'Metadata removed',
    badgeResized: 'Resized',
    badgeHeicConverted: 'From HEIC',
    badgeUnderTarget: 'Already under target',
    summaryFiles: 'files',
    summarySaved: 'saved',
    summaryDoneBanner: 'All done! Your images are ready to download.',
    summaryPartialBanner: 'Finished with some skipped files. Working results are ready to download.',
    summaryCancelledBanner: 'Batch cancelled. Completed images can still be downloaded.',
    removeFileLabel: 'Remove file',
    downloadFileLabel: 'Download processed file',
    errUnsupportedType: 'Unsupported or fake file type. Try a real JPG, PNG, WebP, or HEIC photo instead.',
    errSvgRejected: 'SVG files are blocked for safety. Export it as PNG or JPG first.',
    errFileTooLarge: 'File is over 50 MB. Try a smaller photo.',
    errBatchTooMany: 'Batch limit reached (max 500 images at once). Process these first, then add more.',
    errBatchTooLarge: 'Total batch limit reached (max 1 GB). Split your batch into smaller groups.',
    errDimensionsTooLarge: 'Image dimensions exceed safe limits (max 16,384 px or 100 MP).',
    errCorruptImage: 'Could not read this image. The file may be damaged or incomplete.',
    errHeicFailed: 'Could not decode this HEIC photo in your browser. Try converting it on your phone first.',
    errTargetUnreachable: 'Could not fit under the target size cleanly. Best result kept — try raising the target or choosing WebP.',
    errCancelled: 'Cancelled by user.',
    errUnknown: 'Something went wrong while processing this image. Try again or pick another format.',
    largeBatchNotice: 'Large batch detected — animations simplified for smooth speed.',
    footerNote: 'Open source · No ads, no tracking, no uploads · Runs offline once loaded.',
    skipToContent: 'Skip to main content',
    editFileLabel: 'Edit image (crop, rotate, blur)',
    compareFileLabel: 'Compare before and after',
    badgeEdited: 'Edited',
    editorTitle: 'Edit & Compare',
    editorTabCrop: 'Crop',
    editorTabRotate: 'Rotate & Flip',
    editorTabBlur: 'Hide Private Info',
    editorTabCompare: 'Before / After',
    editorApply: 'Apply Edits',
    editorResetAll: 'Reset All',
    editorClose: 'Close',
    editorLoading: 'Loading image…',
    cropFree: 'Free',
    cropReset: 'Full image',
    cropHint: 'Drag corners to resize or drag inside the box to move.',
    rotateLeft: 'Rotate Left',
    rotateRight: 'Rotate Right',
    flipHorizontal: 'Flip Horizontal',
    flipVertical: 'Flip Vertical',
    rotateHint: 'Rotation and flips are permanently applied when saved.',
    privacyModeBlackout: 'Black out (Recommended)',
    privacyModeBlur: 'Blur (Visual only)',
    blackoutHint: 'Drag across private areas (IDs, text, numbers, faces). Solid black permanently replaces those pixels in the saved copy.',
    blurWarning: 'Warning: Blur is for visual softening only and is NOT safe for text, numbers, or IDs. Use Black out to completely erase private pixels.',
    blurHint: 'Drag across areas to soften visually. Minimum strength is 50%.',
    blurStrength: 'Blur Strength',
    blurUndo: 'Undo Last',
    blurClear: 'Clear All',
    blurCount: 'hidden areas',
    compareBefore: 'Before',
    compareAfter: 'After',
    compareSliderLabel: 'Before and after comparison position',
    compareHintProcessed: 'Comparing your original photo against the processed result.',
    compareHintPreview: 'Live preview of your edits. Process the image to compare final compression.',
  },
  tr: {
    appName: 'File Toolbox',
    appTagline: 'Dosyalarınız cihazınızdan çıkmadan çalışan günlük araçlar.',
    privacyBadge: '%100 Yerel · Yükleme Yok',
    privacyTooltip: 'Tüm işlemler tarayıcınızda yapılır. Dosyalarınız asla internete gönderilmez.',
    toolImageTitle: 'Görsel Stüdyosu',
    toolImageSubtitle: 'Tam hedef boyuta sıkıştırın, orantılı boyutlandırın, biçim dönüştürün (JPG, PNG, WebP, HEIC) ve GPS konumunu temizleyin.',
    langSwitchLabel: 'Dili İngilizceye çevir',
    themeToDark: 'Karanlık temaya geç',
    themeToLight: 'Aydınlık temaya geç',
    dropTitle: 'Görsellerinizi buraya bırakın',
    dropSubtitle: 'Bir fotoğraf ya da toplu klasör seçin — orijinalleriniz asla değişmez.',
    dropActiveTitle: 'Eklemek için bırakın',
    dropCompactTitle: 'Daha fazla görsel bırakın veya tıklayın',
    dropButton: 'Görsel Seç',
    dropFormats: 'JPG, PNG, WebP ve iPhone HEIC · Dosya başı en fazla 50 MB',
    settingsTitle: 'Çıktı Ayarları',
    modeTargetSize: 'Hedef Boyut',
    modeResize: 'Genişlik',
    modeTargetTooltip: 'Önce kaliteyi, gerekirse boyutları azaltarak hedef dosya boyutuna ulaşır.',
    modeResizeTooltip: 'Oranı koruyarak görselleri seçtiğiniz piksel genişliğine indirir.',
    formatLabel: 'Çıktı Biçimi',
    formatTooltip: 'Yeni bir biçim seçin veya orijinali koruyun (HEIC, JPG olur).',
    formatKeep: 'Orijinali koru',
    formatJpeg: 'JPG',
    formatPng: 'PNG',
    formatWebp: 'WebP',
    targetSizeLabel: 'Hedef Dosya Boyutu',
    targetSizeDisabledHint: 'Özel boyut kaydırıcısını açmak için önce bir görsel ekleyin.',
    targetSizeOff: 'Sınır yok',
    targetSizeExactLabel: 'Tam hedef boyut',
    targetSizeUnitKB: 'KB',
    targetSizeUnitMB: 'MB',
    targetSizeHint: 'Önce kaliteyi düşürür, gerekirse boyutları nazikçe küçültür.',
    targetSizeBatchNote: 'Hedefin altındaki dosyalar büyütülmez.',
    resizeWidthLabel: 'En Fazla Genişlik (px)',
    resizeDisabledHint: 'Genişlik kaydırıcısını açmak için önce bir görsel ekleyin.',
    resizeOriginalBtn: 'Orijinal',
    resizeHint: 'Oranları korur ve daha küçük görselleri asla büyütmez.',
    resizeExactLabel: 'Piksel cinsinden genişlik',
    estimateTag: 'Tahmin',
    estimateSizeLabel: 'Tahmini boyut',
    estimateSavingLabel: 'Tahmini kazanç',
    estimateDimsLabel: 'Tahmini boyutlar',
    estimateNoChange: 'Zaten hedefin altında',
    qualityLabel: 'Başlangıç Kalitesi',
    qualityTooltip: 'Yüksek kalite daha çok ayrıntı korur; düşük kalite daha küçük dosya üretir.',
    metadataLabel: 'Gizli Bilgiler (Üst Veri)',
    metadataAlwaysOn: 'Her zaman silinir',
    metadataHint: 'Fotoğrafları düz tutarken GPS konumu, kamera modeli ve tarihleri temizler.',
    actionProcess: 'Görselleri İşle',
    actionProcessing: 'İşleniyor…',
    actionCancel: 'İptal',
    actionDownloadZip: 'ZIP İndir',
    actionDownloadOne: 'Görseli İndir',
    actionClearAll: 'Temizle',
    actionAddMore: 'Ekle',
    actionRetryFailed: 'Hatalıları Dene',
    actionUndo: 'Geri Al',
    undoRemovedOne: 'Görsel kaldırıldı.',
    undoClearedAll: 'Liste temizlendi.',
    queueTitle: 'Görsel Sırası',
    queueEmpty: 'Henüz görsel eklenmedi.',
    statusQueued: 'Hazır',
    statusDecodingHeic: 'HEIC çözülüyor…',
    statusProcessing: 'Optimize ediliyor…',
    statusDone: 'Tamamlandı',
    statusTargetMissed: 'Kaydedildi (hedef üstü)',
    statusError: 'Başarısız',
    statusCancelled: 'İptal edildi',
    badgeMetadataStripped: 'Üst veri silindi',
    badgeResized: 'Yeniden boyutlandı',
    badgeHeicConverted: 'HEIC’ten çevrildi',
    badgeUnderTarget: 'Zaten hedefin altında',
    summaryFiles: 'dosya',
    summarySaved: 'kazanç',
    summaryDoneBanner: 'Hepsi tamam! Görselleriniz indirmeye hazır.',
    summaryPartialBanner: 'Bazı dosyalar atlandı. Başarılı sonuçlar indirmeye hazır.',
    summaryCancelledBanner: 'İşlem iptal edildi. Tamamlanan görselleri yine de indirebilirsiniz.',
    removeFileLabel: 'Dosyayı kaldır',
    downloadFileLabel: 'İşlenmiş dosyayı indir',
    errUnsupportedType: 'Desteklenmeyen veya sahte dosya türü. Gerçek bir JPG, PNG, WebP veya HEIC seçin.',
    errSvgRejected: 'Güvenlik nedeniyle SVG engellenir. Önce PNG veya JPG olarak dışa aktarın.',
    errFileTooLarge: 'Dosya 50 MB sınırını aşıyor. Daha küçük bir fotoğraf deneyin.',
    errBatchTooMany: 'Toplu sınırına ulaşıldı (en fazla 500 görsel). Önce bunları işleyin.',
    errBatchTooLarge: 'Toplam 1 GB sınırına ulaşıldı. Görselleri daha küçük gruplara bölün.',
    errDimensionsTooLarge: 'Görsel boyutları güvenli sınırı aşıyor (en fazla 16.384 px veya 100 MP).',
    errCorruptImage: 'Bu görsel okunamadı. Dosya bozuk veya eksik olabilir.',
    errHeicFailed: 'Bu HEIC fotoğrafı tarayıcıda çözülemedi. Önce telefonunuzda dönüştürmeyi deneyin.',
    errTargetUnreachable: 'Hedef boyutun altına inilemedi. En iyi sonuç korundu — hedefi artırın veya WebP deneyin.',
    errCancelled: 'Kullanıcı tarafından iptal edildi.',
    errUnknown: 'Bu görsel işlenirken bir sorun oluştu. Tekrar deneyin veya başka biçim seçin.',
    largeBatchNotice: 'Büyük toplu işlem algılandı — akıcı hız için animasyonlar sadeleştirildi.',
    footerNote: 'Açık kaynak · Reklam, izleme ve yükleme yok · Yüklendikten sonra çevrimdışı çalışır.',
    skipToContent: 'Ana içeriğe geç',
    editFileLabel: 'Görseli düzenle (kırp, döndür, bulanıklaştır)',
    compareFileLabel: 'Önce ve sonra karşılaştır',
    badgeEdited: 'Düzenlendi',
    editorTitle: 'Düzenle ve Karşılaştır',
    editorTabCrop: 'Kırp',
    editorTabRotate: 'Döndür ve Çevir',
    editorTabBlur: 'Gizli Bilgiyi Gizle',
    editorTabCompare: 'Önce / Sonra',
    editorApply: 'Düzenlemeyi Uygula',
    editorResetAll: 'Sıfırla',
    editorClose: 'Kapat',
    editorLoading: 'Görsel yükleniyor…',
    cropFree: 'Serbest',
    cropReset: 'Tam görsel',
    cropHint: 'Boyutlandırmak için köşeleri, taşımak için kutunun içini sürükleyin.',
    rotateLeft: 'Sola Döndür',
    rotateRight: 'Sağa Döndür',
    flipHorizontal: 'Yatay Çevir',
    flipVertical: 'Dikey Çevir',
    rotateHint: 'Döndürme ve çevirmeler kaydedilen kopyaya kalıcı olarak uygulanır.',
    privacyModeBlackout: 'Karart (Önerilen)',
    privacyModeBlur: 'Bulanıklaştır (Görsel)',
    blackoutHint: 'Gizli alanların (kimlik, metin, sayı, yüz) üzerine sürükleyin. Düz siyah, kaydedilen kopyada o pikselleri tamamen siler.',
    blurWarning: 'Uyarı: Bulanıklaştırma yalnızca görsel yumuşatma içindir; metin, sayı veya kimlik bilgileri için güvenli DEĞİLDİR. Pikselleri tamamen silmek için Karart kullanın.',
    blurHint: 'Görsel olarak yumuşatmak istediğiniz alanların üzerine sürükleyin. En düşük güç %50’dir.',
    blurStrength: 'Bulanıklık Gücü',
    blurUndo: 'Sonuncuyu Geri Al',
    blurClear: 'Tümünü Temizle',
    blurCount: 'gizli alan',
    compareBefore: 'Önce',
    compareAfter: 'Sonra',
    compareSliderLabel: 'Önce ve sonra karşılaştırma konumu',
    compareHintProcessed: 'Orijinal fotoğrafınız ile işlenmiş sonuç karşılaştırılıyor.',
    compareHintPreview: 'Düzenlemelerinizin canlı önizlemesi. Son sıkıştırmayı görmek için görseli işleyin.',
  },
};

export function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem('ft-locale');
    if (saved === 'en' || saved === 'tr') return saved;
  } catch {
    // ignore storage errors
  }
  const navLang = (navigator.language || 'en').toLowerCase();
  return navLang.startsWith('tr') ? 'tr' : 'en';
}

export function saveLocale(locale: Locale): void {
  try {
    localStorage.setItem('ft-locale', locale);
  } catch {
    // ignore storage errors
  }
}
