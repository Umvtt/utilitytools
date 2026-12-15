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
  errNotPdf: string;
  errPdfEncrypted: string;

  // Tool groups
  groupImages: string;
  groupPdf: string;
  homeChooseBtn: string;

  // Stage 1 PDF Tools
  toolPdfViewName: string;
  toolPdfViewDesc: string;
  toolPdfMergeName: string;
  toolPdfMergeDesc: string;
  toolPdfSplitName: string;
  toolPdfSplitDesc: string;
  toolPdfOrganizeName: string;
  toolPdfOrganizeDesc: string;
  toolImagesToPdfName: string;
  toolImagesToPdfDesc: string;
  toolPdfToImagesName: string;
  toolPdfToImagesDesc: string;
  toolPdfCompressName: string;
  toolPdfCompressDesc: string;
  toolPdfRedactName: string;
  toolPdfRedactDesc: string;
  toolPdfSignName: string;
  toolPdfSignDesc: string;
  toolScanToPdfName: string;
  toolScanToPdfDesc: string;

  // PDF Workspace UI
  pdfPageWord: string;
  pdfPagesWord: string;
  pdfPrevPage: string;
  pdfNextPage: string;
  pdfDownloadBtn: string;
  pdfDropTitle: string;
  pdfAddMore: string;
  pdfDropSub: string;
  pdfChooseBtn: string;
  pdfEmptyHint: string;
  pdfViewSafeNote: string;
  pdfSearchPlaceholder: string;
  pdfSearchNext: string;
  pdfMergeBtn: string;
  pdfMergeNeedTwo: string;
  pdfMergedDone: string;
  pdfSplitRangeLabel: string;
  pdfSplitExtractBtn: string;
  pdfSplitInvalidRange: string;
  pdfSplitEveryLabel: string;
  pdfSplitZipBtn: string;
  pdfSplitDone: string;
  pdfOrganizeApply: string;
  pdfUpdatedDone: string;
  pdfUseLoadedImages: string;
  pdfSizeFit: string;
  pdfMarginNone: string;
  pdfMarginSmall: string;
  pdfMarginNormal: string;
  pdfCreateBtn: string;
  pdfCreatedDone: string;
  pdfAllPages: string;
  pdfExportImagesBtn: string;
  pdfSendToImageTools: string;
  pdfCompressBalanced: string;
  pdfCompressSmall: string;
  pdfCompressSmallest: string;
  pdfCompressHint: string;
  pdfCompressBtn: string;
  pdfCompressAlreadySmall: string;
  pdfCompressedDone: string;
  pdfRedactNotice: string;
  pdfRedactFlattenAll: string;
  pdfRedactHint: string;
  pdfRedactApply: string;
  pdfRedactedDone: string;
  pdfSignDraw: string;
  pdfSignType: string;
  pdfSignUpload: string;
  pdfSignInkBlack: string;
  pdfSignInkBlue: string;
  pdfSignInkRed: string;
  pdfSignClearPad: string;
  pdfSignTypePlaceholder: string;
  pdfSignPlaceBtn: string;
  pdfSignSize: string;
  pdfSignHint: string;
  pdfSignApply: string;
  pdfSignedDone: string;
  scanAddPhotos: string;
  scanFilterClean: string;
  scanFilterBw: string;
  scanFilterGray: string;
  scanFilterOriginal: string;
  scanPreviewBtn: string;
  scanResetCorners: string;
  scanHint: string;
  scanBuildPdf: string;

  // Stage 2 Media & Documents
  groupMediaDocs: string;
  toolFileViewerName: string;
  toolFileViewerDesc: string;
  toolDocxToPdfName: string;
  toolDocxToPdfDesc: string;
  viewerDropTitle: string;
  viewerDropSub: string;
  viewerEmptyHint: string;
  viewerProgramBlocked: string;
  viewerFieldName: string;
  viewerFieldSize: string;
  viewerFieldType: string;
  viewerSpeedLabel: string;
  viewerFullscreen: string;
  viewerLoadSubtitles: string;
  viewerMediaUnsupported: string;
  viewerPlainTextNote: string;
  viewerTruncatedNote: string;
  viewerDocxCaveat: string;
  viewerXlsxCaveat: string;
  viewerSheetLabel: string;
  viewerDocParseError: string;
  viewerZipEmpty: string;
  viewerZipBombBlocked: string;
  viewerUnsupportedFormat: string;
  viewerLinkConfirmTitle: string;
  viewerLinkConfirmBody: string;
  viewerLinkOpenBtn: string;
  docxDropTitle: string;
  docxDropSub: string;
  docxEmptyHint: string;
  docxConvertBtn: string;
  docxToPdfLimitsNotice: string;
}

export type Language = Locale;

export const translations: Record<Locale, Translations> = {
  en: {
    appName: 'File Toolbox',
    skipToContent: 'Skip to content',
    langSwitchLabel: 'Switch to Turkish',
    themeDark: 'Dark',
    themeLight: 'Light',
    footerNote: 'Runs in your browser. Files stay on your device.',

    homeTitle: 'What do you need to do?',
    homeSub: 'Pick a tool below, or drop images or PDFs first to see what fits.',
    homeSearchPlaceholder: 'Search tools (compress, PDF, redact, sign…)',
    homeNoMatch: 'No tools match that search.',
    homeDropTitle: 'Drop images or PDFs here',
    homeDropSub: 'JPG, PNG, WebP, HEIC (up to 50 MB) or PDF (up to 100 MB).',
    homeDropLoaded: 'loaded — pick a highlighted tool above.',
    homeDropButton: 'Choose files',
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
    errNotPdf: 'Not a valid PDF file (or over the 100 MB / 500 page limit).',
    errPdfEncrypted: 'This PDF is password-protected. Unlock it before opening.',

    groupImages: 'Images',
    groupPdf: 'PDF',
    homeChooseBtn: 'Choose images',

    toolPdfViewName: 'View PDF',
    toolPdfViewDesc: 'Read pages with zoom, search, and thumbnails. Scripts disabled.',
    toolPdfMergeName: 'Merge PDFs',
    toolPdfMergeDesc: 'Combine several PDF files into one in any order.',
    toolPdfSplitName: 'Split PDF',
    toolPdfSplitDesc: 'Extract page ranges or split pages into separate PDFs.',
    toolPdfOrganizeName: 'Organize pages',
    toolPdfOrganizeDesc: 'Reorder, rotate 90°, or delete pages.',
    toolImagesToPdfName: 'Images to PDF',
    toolImagesToPdfDesc: 'Combine JPG, PNG, WebP, or HEIC images into a PDF.',
    toolPdfToImagesName: 'PDF to images',
    toolPdfToImagesDesc: 'Export PDF pages as JPG, PNG, or WebP.',
    toolPdfCompressName: 'Compress PDF',
    toolPdfCompressDesc: 'Shrink PDF file size by lowering page resolution.',
    toolPdfRedactName: 'Redact PDF',
    toolPdfRedactDesc: 'Permanently remove hidden text and areas under black boxes.',
    toolPdfSignName: 'Sign PDF',
    toolPdfSignDesc: 'Draw, type, or upload a signature and place it on any page.',
    toolScanToPdfName: 'Scan to PDF',
    toolScanToPdfDesc: 'Straighten and clean up photos of pages into a crisp PDF.',

    pdfPageWord: 'Page',
    pdfPagesWord: 'pages',
    pdfPrevPage: 'Previous page',
    pdfNextPage: 'Next page',
    pdfDownloadBtn: 'Download PDF',
    pdfDropTitle: 'Drop PDF files here',
    pdfAddMore: 'Add more PDFs',
    pdfDropSub: 'Up to 100 MB and 500 pages per PDF. Runs in your browser.',
    pdfChooseBtn: 'Choose PDF',
    pdfEmptyHint: 'Drop a PDF below to get started.',
    pdfViewSafeNote: 'PDF scripts and external links are turned off for safety.',
    pdfSearchPlaceholder: 'Search text…',
    pdfSearchNext: 'Next match',
    pdfMergeBtn: 'Merge PDFs',
    pdfMergeNeedTwo: 'Add at least 2 PDF files to merge.',
    pdfMergedDone: 'PDFs merged. Ready to download or continue.',
    pdfSplitRangeLabel: 'Pages to extract (e.g. 1-3, 5)',
    pdfSplitExtractBtn: 'Extract pages',
    pdfSplitInvalidRange: 'Enter valid page numbers within range.',
    pdfSplitEveryLabel: 'Split every N pages into ZIP:',
    pdfSplitZipBtn: 'Split & download ZIP',
    pdfSplitDone: 'Pages extracted into a new PDF.',
    pdfOrganizeApply: 'Apply page changes',
    pdfUpdatedDone: 'PDF updated. Ready to download or continue.',
    pdfUseLoadedImages: 'Use loaded images',
    pdfSizeFit: 'Fit to image',
    pdfMarginNone: 'No margin',
    pdfMarginSmall: 'Small margin',
    pdfMarginNormal: 'Normal margin',
    pdfCreateBtn: 'Create PDF',
    pdfCreatedDone: 'PDF created. Ready to download or open in another PDF tool.',
    pdfAllPages: 'All pages',
    pdfExportImagesBtn: 'Export images',
    pdfSendToImageTools: 'Send to Image tools',
    pdfCompressBalanced: 'Balanced (150 DPI)',
    pdfCompressSmall: 'Small (120 DPI)',
    pdfCompressSmallest: 'Smallest (96 DPI)',
    pdfCompressHint: 'Re-encodes pages at lower resolution and strips metadata.',
    pdfCompressBtn: 'Compress PDF',
    pdfCompressAlreadySmall: 'Output was not smaller — kept original PDF',
    pdfCompressedDone: 'PDF compressed. Ready to download.',
    pdfRedactNotice:
      'Redacted pages become images, so their text can no longer be searched or copied. This guarantees no hidden text remains under the black boxes. Metadata is also stripped.',
    pdfRedactFlattenAll: 'Convert unredacted pages to images too',
    pdfRedactHint: 'Drag to draw a black redaction box. Click a box to move, resize, or press Delete to remove.',
    pdfRedactApply: 'Apply permanent redaction',
    pdfRedactedDone: 'PDF redacted and metadata stripped. Ready to download.',
    pdfSignDraw: 'Draw',
    pdfSignType: 'Type',
    pdfSignUpload: 'Upload',
    pdfSignInkBlack: 'Black',
    pdfSignInkBlue: 'Navy',
    pdfSignInkRed: 'Red',
    pdfSignClearPad: 'Clear pad',
    pdfSignTypePlaceholder: 'Type your name…',
    pdfSignPlaceBtn: 'Place on page',
    pdfSignSize: 'Signature size',
    pdfSignHint: 'Create a signature above, click "Place on page", then drag it into position.',
    pdfSignApply: 'Apply signature',
    pdfSignedDone: 'Signature applied. Ready to download.',
    scanAddPhotos: 'Add page photos',
    scanFilterClean: 'Clean document',
    scanFilterBw: 'Black & white',
    scanFilterGray: 'Grayscale',
    scanFilterOriginal: 'Original',
    scanPreviewBtn: 'Preview',
    scanResetCorners: 'Reset corners',
    scanHint: 'Drag the 4 orange corner handles to the page edges, pick a filter, then build the PDF.',
    scanBuildPdf: 'Build scanned PDF',

    groupMediaDocs: 'Media and documents',
    toolFileViewerName: 'File viewer',
    toolFileViewerDesc: 'View PDFs, audio, video, images, text, code, DOCX, XLSX, and ZIP safely.',
    toolDocxToPdfName: 'Word to PDF',
    toolDocxToPdfDesc: 'Convert a DOCX document to PDF in your browser (basic layout).',
    viewerDropTitle: 'Drop any supported file here',
    viewerDropSub: 'PDF, audio, video, images, text/code, DOCX, XLSX, or ZIP. Never runs scripts.',
    viewerEmptyHint: 'Drop a file below to view or play it safely inside the browser.',
    viewerProgramBlocked: 'Programs cannot be run or previewed here for safety. Only basic file details are shown.',
    viewerFieldName: 'Name',
    viewerFieldSize: 'Size',
    viewerFieldType: 'Type',
    viewerSpeedLabel: 'Playback speed',
    viewerFullscreen: 'Full screen',
    viewerLoadSubtitles: 'Load subtitles (.srt / .vtt)',
    viewerMediaUnsupported:
      'Your browser could not play this file. Playback depends on the browser and how the media was encoded, not just its extension.',
    viewerPlainTextNote: 'Shown as plain text only. Scripts and HTML are never executed.',
    viewerTruncatedNote: 'Large file truncated for fast viewing.',
    viewerDocxCaveat:
      'Preview layout may differ from Microsoft Word. Macros and external links/images are never loaded automatically.',
    viewerXlsxCaveat:
      'Preview layout may differ from Excel. Formulas and macros are never run; cached values are shown.',
    viewerSheetLabel: 'Sheet',
    viewerDocParseError: 'Could not read this file. It may be corrupted or use an unsupported format.',
    viewerZipEmpty: 'This ZIP archive has no files.',
    viewerZipBombBlocked: 'Blocked: this ZIP archive exceeds safety limits (too many files or extreme compression ratio).',
    viewerUnsupportedFormat: 'This binary format cannot be previewed directly in the browser.',
    viewerLinkConfirmTitle: 'Open outside link?',
    viewerLinkConfirmBody: 'This link came from inside the file. Check the address before opening it:',
    viewerLinkOpenBtn: 'Open link',
    docxDropTitle: 'Drop a Word (.docx) file here',
    docxDropSub: 'Runs in your browser. Best for text, headings, lists, simple tables, and embedded images.',
    docxEmptyHint: 'Drop a .docx file below to convert it to PDF.',
    docxConvertBtn: 'Convert to PDF',
    docxToPdfLimitsNotice:
      'Layout limits: works well for text, headings, lists, simple tables, and embedded JPG/PNG images. Complex Word layouts, custom fonts, columns, headers/footers, and equations will differ from Microsoft Word.',
  },
  tr: {
    appName: 'File Toolbox',
    skipToContent: 'İçeriğe geç',
    langSwitchLabel: 'İngilizceye geç',
    themeDark: 'Karanlık',
    themeLight: 'Aydınlık',
    footerNote: 'Tarayıcınızda çalışır. Dosyalar cihazınızdan çıkmaz.',

    homeTitle: 'Ne yapmak istiyorsunuz?',
    homeSub: 'Aşağıdan bir araç seçin veya önce görsel ya da PDF bırakın.',
    homeSearchPlaceholder: 'Araç ara (sıkıştır, PDF, karart, imzala…)',
    homeNoMatch: 'Eşleşen araç yok.',
    homeDropTitle: 'Görsel veya PDF bırakın',
    homeDropSub: 'JPG, PNG, WebP, HEIC (50 MB) veya PDF (100 MB).',
    homeDropLoaded: 'yüklendi — yukarıdan vurgulanan bir araç seçin.',
    homeDropButton: 'Dosya seç',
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
    errNotPdf: 'Geçerli bir PDF değil (veya 100 MB / 500 sayfa sınırını aşıyor).',
    errPdfEncrypted: 'Bu PDF şifre korumalı. Açmadan önce şifresini kaldırın.',

    groupImages: 'Görseller',
    groupPdf: 'PDF',
    homeChooseBtn: 'Görsel seç',

    toolPdfViewName: 'PDF görüntüle',
    toolPdfViewDesc: 'Yakınlaştırma, arama ve küçük resimlerle okuyun. Betikler kapalı.',
    toolPdfMergeName: 'PDF birleştir',
    toolPdfMergeDesc: 'Birden fazla PDF dosyasını istediğiniz sırada birleştirin.',
    toolPdfSplitName: 'PDF böl',
    toolPdfSplitDesc: 'Sayfa aralıklarını çıkarın veya ayrı PDF’lere bölün.',
    toolPdfOrganizeName: 'Sayfaları düzenle',
    toolPdfOrganizeDesc: 'Sayfaları sıralayın, 90° döndürün veya silin.',
    toolImagesToPdfName: 'Görsellerden PDF',
    toolImagesToPdfDesc: 'JPG, PNG, WebP veya HEIC görsellerini PDF yapın.',
    toolPdfToImagesName: 'PDF’den görsele',
    toolPdfToImagesDesc: 'PDF sayfalarını JPG, PNG veya WebP olarak dışa aktarın.',
    toolPdfCompressName: 'PDF sıkıştır',
    toolPdfCompressDesc: 'Sayfa çözünürlüğünü düşürerek PDF boyutunu küçültün.',
    toolPdfRedactName: 'PDF karart',
    toolPdfRedactDesc: 'Siyah kutuların altındaki metin ve içeriği kalıcı olarak silin.',
    toolPdfSignName: 'PDF imzala',
    toolPdfSignDesc: 'İmza çizin, yazın veya yükleyin ve sayfaya yerleştirin.',
    toolScanToPdfName: 'Belge tara (PDF)',
    toolScanToPdfDesc: 'Sayfa fotoğraflarını düzleştirip temiz bir PDF yapın.',

    pdfPageWord: 'Sayfa',
    pdfPagesWord: 'sayfa',
    pdfPrevPage: 'Önceki sayfa',
    pdfNextPage: 'Sonraki sayfa',
    pdfDownloadBtn: 'PDF indir',
    pdfDropTitle: 'PDF dosyalarını buraya bırakın',
    pdfAddMore: 'Daha fazla PDF ekle',
    pdfDropSub: 'PDF başı en fazla 100 MB ve 500 sayfa. Tarayıcınızda çalışır.',
    pdfChooseBtn: 'PDF seç',
    pdfEmptyHint: 'Başlamak için aşağıya bir PDF bırakın.',
    pdfViewSafeNote: 'Güvenlik için PDF içi betikler ve dış bağlantılar kapalıdır.',
    pdfSearchPlaceholder: 'Metin ara…',
    pdfSearchNext: 'Sonraki',
    pdfMergeBtn: 'PDF’leri birleştir',
    pdfMergeNeedTwo: 'Birleştirmek için en az 2 PDF ekleyin.',
    pdfMergedDone: 'PDF’ler birleştirildi. İndirebilir veya devam edebilirsiniz.',
    pdfSplitRangeLabel: 'Çıkarılacak sayfalar (örn. 1-3, 5)',
    pdfSplitExtractBtn: 'Sayfaları çıkar',
    pdfSplitInvalidRange: 'Geçerli sayfa numaraları girin.',
    pdfSplitEveryLabel: 'Her N sayfada bir ZIP olarak böl:',
    pdfSplitZipBtn: 'Böl ve ZIP indir',
    pdfSplitDone: 'Seçilen sayfalar yeni PDF olarak çıkarıldı.',
    pdfOrganizeApply: 'Değişiklikleri uygula',
    pdfUpdatedDone: 'PDF güncellendi. İndirebilir veya devam edebilirsiniz.',
    pdfUseLoadedImages: 'Yüklü görselleri kullan',
    pdfSizeFit: 'Görsele sığdır',
    pdfMarginNone: 'Kenar boşluğu yok',
    pdfMarginSmall: 'Küçük boşluk',
    pdfMarginNormal: 'Normal boşluk',
    pdfCreateBtn: 'PDF oluştur',
    pdfCreatedDone: 'PDF oluşturuldu. İndirebilir veya başka bir PDF aracında açabilirsiniz.',
    pdfAllPages: 'Tüm sayfalar',
    pdfExportImagesBtn: 'Görselleri dışa aktar',
    pdfSendToImageTools: 'Görsel araçlarına gönder',
    pdfCompressBalanced: 'Dengeli (150 DPI)',
    pdfCompressSmall: 'Küçük (120 DPI)',
    pdfCompressSmallest: 'En küçük (96 DPI)',
    pdfCompressHint: 'Sayfaları daha düşük çözünürlükte yeniden kodlar ve üst verileri siler.',
    pdfCompressBtn: 'PDF sıkıştır',
    pdfCompressAlreadySmall: 'Çıktı daha küçük olmadı — orijinal PDF korundu',
    pdfCompressedDone: 'PDF sıkıştırıldı. İndirmeye hazır.',
    pdfRedactNotice:
      'Karartılan sayfalar görsele dönüştürülür; bu yüzden bu sayfalardaki metinler artık aranamaz veya kopyalanamaz. Böylece siyah kutuların altında gizli metin kalmadığı garanti edilir. Üst veriler de silinir.',
    pdfRedactFlattenAll: 'Karartılmayan sayfaları da görsele dönüştür',
    pdfRedactHint: 'Siyah karartma kutusu çizmek için sürükleyin. Taşımak, boyutlandırmak veya Delete ile silmek için kutuya tıklayın.',
    pdfRedactApply: 'Kalıcı karartmayı uygula',
    pdfRedactedDone: 'PDF karartıldı ve üst veriler silindi. İndirmeye hazır.',
    pdfSignDraw: 'Çiz',
    pdfSignType: 'Yaz',
    pdfSignUpload: 'Yükle',
    pdfSignInkBlack: 'Siyah',
    pdfSignInkBlue: 'Lacivert',
    pdfSignInkRed: 'Kırmızı',
    pdfSignClearPad: 'Temizle',
    pdfSignTypePlaceholder: 'Adınızı yazın…',
    pdfSignPlaceBtn: 'Sayfaya ekle',
    pdfSignSize: 'İmza boyutu',
    pdfSignHint: 'Yukarıda imza oluşturun, "Sayfaya ekle"ye basın ve konuma sürükleyin.',
    pdfSignApply: 'İmzayı uygula',
    pdfSignedDone: 'İmza uygulandı. İndirmeye hazır.',
    scanAddPhotos: 'Sayfa fotoğrafı ekle',
    scanFilterClean: 'Temiz belge',
    scanFilterBw: 'Siyah beyaz',
    scanFilterGray: 'Gri tonlama',
    scanFilterOriginal: 'Orijinal',
    scanPreviewBtn: 'Önizle',
    scanResetCorners: 'Köşeleri sıfırla',
    scanHint: '4 turuncu köşe tutamacını sayfa kenarlarına sürükleyin, filtre seçin ve PDF oluşturun.',
    scanBuildPdf: 'Taranmış PDF oluştur',

    groupMediaDocs: 'Medya ve belgeler',
    toolFileViewerName: 'Dosya görüntüleyici',
    toolFileViewerDesc: 'PDF, ses, video, görsel, metin, kod, DOCX, XLSX ve ZIP dosyalarını güvenle açın.',
    toolDocxToPdfName: 'Word’den PDF’ye',
    toolDocxToPdfDesc: 'DOCX belgesini tarayıcıda PDF’ye çevirin (temel düzen).',
    viewerDropTitle: 'Desteklenen herhangi bir dosyayı bırakın',
    viewerDropSub: 'PDF, ses, video, görsel, metin/kod, DOCX, XLSX veya ZIP. Betik çalıştırmaz.',
    viewerEmptyHint: 'Tarayıcı içinde güvenle görüntülemek veya oynatmak için aşağıya bir dosya bırakın.',
    viewerProgramBlocked: 'Güvenlik nedeniyle program dosyaları çalıştırılmaz ve önizlenmez. Yalnızca temel bilgiler gösterilir.',
    viewerFieldName: 'Ad',
    viewerFieldSize: 'Boyut',
    viewerFieldType: 'Tür',
    viewerSpeedLabel: 'Oynatma hızı',
    viewerFullscreen: 'Tam ekran',
    viewerLoadSubtitles: 'Altyazı yükle (.srt / .vtt)',
    viewerMediaUnsupported:
      'Tarayıcınız bu dosyayı oynatamadı. Oynatma yalnızca uzantıya değil, tarayıcıya ve dosyanın kodlanmasına bağlıdır.',
    viewerPlainTextNote: 'Yalnızca düz metin olarak gösterilir. Betikler ve HTML kesinlikle çalıştırılmaz.',
    viewerTruncatedNote: 'Hızlı görüntüleme için büyük dosya kısaltıldı.',
    viewerDocxCaveat:
      'Önizleme düzeni Microsoft Word’den farklı olabilir. Makrolar ve dış bağlantılar/görseller otomatik yüklenmez.',
    viewerXlsxCaveat:
      'Önizleme düzeni Excel’den farklı olabilir. Formüller ve makrolar çalıştırılmaz; kayıtlı değerler gösterilir.',
    viewerSheetLabel: 'Sayfa',
    viewerDocParseError: 'Bu dosya okunamadı. Bozuk veya desteklenmeyen bir biçimde olabilir.',
    viewerZipEmpty: 'Bu ZIP arşivinde dosya yok.',
    viewerZipBombBlocked: 'Engellendi: bu ZIP arşivi güvenlik sınırlarını aşıyor (çok fazla dosya veya aşırı sıkıştırma oranı).',
    viewerUnsupportedFormat: 'Bu ikili dosya biçimi tarayıcıda doğrudan önizlenemiyor.',
    viewerLinkConfirmTitle: 'Dış bağlantı açılsın mı?',
    viewerLinkConfirmBody: 'Bu bağlantı dosyanın içinden geldi. Açmadan önce adresi kontrol edin:',
    viewerLinkOpenBtn: 'Bağlantıyı aç',
    docxDropTitle: 'Bir Word (.docx) dosyası bırakın',
    docxDropSub: 'Tarayıcınızda çalışır. Metin, başlık, liste, basit tablo ve gömülü görseller için uygundur.',
    docxEmptyHint: 'PDF’ye çevirmek için aşağıya bir .docx dosyası bırakın.',
    docxConvertBtn: 'PDF’ye çevir',
    docxToPdfLimitsNotice:
      'Düzen sınırları: metin, başlık, liste, basit tablo ve gömülü JPG/PNG görseller için iyi çalışır. Karmaşık Word düzenleri, özel yazı tipleri, sütunlar, üst/alt bilgiler ve denklemler Microsoft Word’den farklı görünür.',
  },
};

export function getTranslations(locale: Locale): Translations {
  return translations[locale];
}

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
