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
  dropButton: string;
  dropFormats: string;
  settingsTitle: string;
  formatLabel: string;
  formatKeep: string;
  formatJpeg: string;
  formatPng: string;
  formatWebp: string;
  targetSizeLabel: string;
  targetSizeOff: string;
  targetSizeCustom: string;
  targetSizeUnitKB: string;
  targetSizeUnitMB: string;
  targetSizeHint: string;
  qualityLabel: string;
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
  badgeTargetMissed: string;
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
}

export const translations: Record<Locale, Translations> = {
  en: {
    appName: 'File Toolbox',
    appTagline: 'Everyday file tools that stay on your device.',
    privacyBadge: '100% Local · Zero Uploads',
    privacyTooltip: 'Everything runs inside your browser. No files are ever sent over the internet.',
    toolImageTitle: 'Image Studio',
    toolImageSubtitle: 'Compress to a target size, convert formats (JPG, PNG, WebP, HEIC), and strip hidden details like GPS location.',
    langSwitchLabel: 'Switch language to Turkish',
    themeToDark: 'Switch to dark mode',
    themeToLight: 'Switch to light mode',
    dropTitle: 'Drop your images here',
    dropSubtitle: 'or click to pick one or hundreds of photos — your originals are never modified',
    dropActiveTitle: 'Let go to add images!',
    dropButton: 'Choose Images',
    dropFormats: 'Accepts JPG, PNG, WebP, and iPhone HEIC · Up to 50 MB each',
    settingsTitle: 'Output Settings',
    formatLabel: 'Output Format',
    formatKeep: 'Keep original (HEIC → JPG)',
    formatJpeg: 'JPG (small photos)',
    formatPng: 'PNG (lossless)',
    formatWebp: 'WebP (smallest)',
    targetSizeLabel: 'Target File Size',
    targetSizeOff: 'No limit (use quality)',
    targetSizeCustom: 'Custom target',
    targetSizeUnitKB: 'KB',
    targetSizeUnitMB: 'MB',
    targetSizeHint: 'Lowers quality first, then shrinks dimensions if needed.',
    qualityLabel: 'Starting Quality',
    metadataLabel: 'Hidden Details (Metadata)',
    metadataAlwaysOn: 'Always removed',
    metadataHint: 'Strips GPS location, camera model, and dates while keeping photos right-side up.',
    actionProcess: 'Process Images',
    actionProcessing: 'Processing…',
    actionCancel: 'Cancel',
    actionDownloadZip: 'Download All as ZIP',
    actionDownloadOne: 'Download Image',
    actionClearAll: 'Clear List',
    actionAddMore: 'Add More',
    actionRetryFailed: 'Retry Failed',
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
    badgeTargetMissed: 'Target not reached',
    summaryFiles: 'files',
    summarySaved: 'saved',
    summaryDoneBanner: 'All done! Your images are ready to download.',
    summaryPartialBanner: 'Finished with some skipped files. Working results are ready to download.',
    summaryCancelledBanner: 'Batch cancelled. Completed images can still be downloaded.',
    removeFileLabel: 'Remove file',
    downloadFileLabel: 'Download processed file',
    errUnsupportedType: 'Unsupported or fake file type. Only real JPG, PNG, WebP, and HEIC images are allowed.',
    errSvgRejected: 'SVG files are not accepted for safety.',
    errFileTooLarge: 'File is too large (max 50 MB per image).',
    errBatchTooMany: 'Batch limit reached (max 500 images at once).',
    errBatchTooLarge: 'Total batch size limit reached (max 1 GB total).',
    errDimensionsTooLarge: 'Image dimensions are too large to process safely (max 16,384 px or 100 MP).',
    errCorruptImage: 'Could not read this image. The file may be damaged or incomplete.',
    errHeicFailed: 'Could not decode this HEIC image in your browser.',
    errTargetUnreachable: 'Could not get under the target size without making the image unusable. Best result kept.',
    errCancelled: 'Cancelled by user.',
    errUnknown: 'Something went wrong while processing this image.',
    largeBatchNotice: 'Large batch detected — animations simplified for smooth speed.',
    footerNote: 'Open source · No ads, no tracking, no uploads · Runs completely offline once loaded.',
    skipToContent: 'Skip to main content',
  },
  tr: {
    appName: 'File Toolbox',
    appTagline: 'Dosyalarınız cihazınızdan çıkmadan çalışan günlük araçlar.',
    privacyBadge: '%100 Yerel · Yükleme Yok',
    privacyTooltip: 'Tüm işlemler tarayıcınızda yapılır. Dosyalarınız asla internete gönderilmez.',
    toolImageTitle: 'Görsel Stüdyosu',
    toolImageSubtitle: 'Hedef boyuta sıkıştırın, biçim dönüştürün (JPG, PNG, WebP, HEIC) ve GPS konumu gibi gizli bilgileri temizleyin.',
    langSwitchLabel: 'Dili İngilizceye çevir',
    themeToDark: 'Karanlık temaya geç',
    themeToLight: 'Aydınlık temaya geç',
    dropTitle: 'Görsellerinizi buraya bırakın',
    dropSubtitle: 'veya bir ya da yüzlerce fotoğraf seçmek için tıklayın — orijinalleriniz asla değişmez',
    dropActiveTitle: 'Eklemek için bırakın!',
    dropButton: 'Görsel Seç',
    dropFormats: 'JPG, PNG, WebP ve iPhone HEIC desteklenir · Dosya başı en fazla 50 MB',
    settingsTitle: 'Çıktı Ayarları',
    formatLabel: 'Çıktı Biçimi',
    formatKeep: 'Orijinali koru (HEIC → JPG)',
    formatJpeg: 'JPG (küçük fotoğraflar)',
    formatPng: 'PNG (kayıpsız)',
    formatWebp: 'WebP (en küçük)',
    targetSizeLabel: 'Hedef Dosya Boyutu',
    targetSizeOff: 'Sınır yok (kalite kullan)',
    targetSizeCustom: 'Özel hedef',
    targetSizeUnitKB: 'KB',
    targetSizeUnitMB: 'MB',
    targetSizeHint: 'Önce kaliteyi düşürür, gerekirse boyutları küçültür.',
    qualityLabel: 'Başlangıç Kalitesi',
    metadataLabel: 'Gizli Bilgiler (Üst Veri)',
    metadataAlwaysOn: 'Her zaman temizlenir',
    metadataHint: 'Fotoğrafları düz tutarken GPS konumu, kamera modeli ve tarihleri siler.',
    actionProcess: 'Görselleri İşle',
    actionProcessing: 'İşleniyor…',
    actionCancel: 'İptal',
    actionDownloadZip: 'Tümünü ZIP İndir',
    actionDownloadOne: 'Görseli İndir',
    actionClearAll: 'Listeyi Temizle',
    actionAddMore: 'Daha Fazla Ekle',
    actionRetryFailed: 'Hatalıları Dene',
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
    badgeTargetMissed: 'Hedefe ulaşılamadı',
    summaryFiles: 'dosya',
    summarySaved: 'tasarruf',
    summaryDoneBanner: 'Hepsi tamam! Görselleriniz indirmeye hazır.',
    summaryPartialBanner: 'Bazı dosyalar atlanarak tamamlandı. Başarılı sonuçlar indirmeye hazır.',
    summaryCancelledBanner: 'İşlem iptal edildi. Tamamlanan görselleri yine de indirebilirsiniz.',
    removeFileLabel: 'Dosyayı kaldır',
    downloadFileLabel: 'İşlenmiş dosyayı indir',
    errUnsupportedType: 'Desteklenmeyen veya sahte dosya türü. Yalnızca gerçek JPG, PNG, WebP ve HEIC kabul edilir.',
    errSvgRejected: 'Güvenlik nedeniyle SVG dosyaları kabul edilmez.',
    errFileTooLarge: 'Dosya çok büyük (görsel başı en fazla 50 MB).',
    errBatchTooMany: 'Toplu işlem sınırına ulaşıldı (tek seferde en fazla 500 görsel).',
    errBatchTooLarge: 'Toplam boyut sınırına ulaşıldı (en fazla 1 GB).',
    errDimensionsTooLarge: 'Görsel boyutları güvenli işleme sınırını aşıyor (en fazla 16.384 px veya 100 MP).',
    errCorruptImage: 'Bu görsel okunamadı. Dosya bozuk veya eksik olabilir.',
    errHeicFailed: 'Bu HEIC görseli tarayıcınızda çözülemedi.',
    errTargetUnreachable: 'Görseli bozmadan hedef boyutun altına inilemedi. En iyi sonuç korundu.',
    errCancelled: 'Kullanıcı tarafından iptal edildi.',
    errUnknown: 'Bu görsel işlenirken bir sorun oluştu.',
    largeBatchNotice: 'Büyük toplu işlem algılandı — akıcı hız için animasyonlar sadeleştirildi.',
    footerNote: 'Açık kaynak · Reklam, izleme ve yükleme yok · Yüklendikten sonra tamamen çevrimdışı çalışır.',
    skipToContent: 'Ana içeriğe geç',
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
