# File Toolbox — Feature Checklist

Tracks every planned feature across stages. Kept up to date as each stage is built and verified.

## Core & Images (Shipped)
- [x] Swiss Workshop design system (light/dark themes, self-hosted IBM Plex fonts, EN/TR language switch)
- [x] Centered Home tool menu with search, keyboard navigation, and drop-files-first suggestions
- [x] Connected tool pipeline (upload once, `Next:` handoffs, step chain, undo/redo/remove, single-pass processing, `beforeunload` warning, GitHub Pages hash routes)
- [x] Image Compress (custom target KB/MB slider, shortcuts, never enlarges smaller files)
- [x] Image Convert (JPG, PNG, WebP + HEIC input via CSP-safe worker)
- [x] Image Resize (pixel width slider, keeps proportions)
- [x] Image Crop and rotate (freeform & aspect ratios, 90° rotate, flip)
- [x] Image Hide private areas (permanent solid black `#000000` redact default + optional `REDACTED FOR PRIVACY` text + smooth Gaussian blur with warning)
- [x] Image Remove hidden details (strip GPS/camera/date/thumbnail EXIF, preserve orientation)
- [x] Batch processing (progress, cancel, ZIP download, safe filenames, file/dimension/batch limits, SVG blocked)
- [x] Before / After comparison viewer
- [x] Fix `"1 files loaded"` singular wording on Home screen

## Stage 1 — PDF Tools (`feat/stage-1-pdf-tools`)
- [x] Grouped Home menu (**Images**, **PDF**, **Media and documents**, **Text and files**) showing only working tools and suggesting tools for any dropped file
- [x] PDF View (pages, zoom, text search, page thumbnails, PDF scripts/JS disabled)
- [x] PDF Merge (combine multiple PDFs in chosen order)
- [x] PDF Split (extract page ranges or split into separate PDFs / ZIP)
- [x] PDF Reorder, Rotate, and Delete pages
- [x] Images to PDF (combine JPG/PNG/WebP/HEIC into one PDF)
- [x] PDF to Images (export pages as JPG/PNG/WebP, single or ZIP)
- [x] PDF Compress (reduce PDF file size)
- [x] PDF True Redaction (permanently remove underlying content on redacted pages, never just a box drawn on top; optional `REDACTED FOR PRIVACY` label)
- [x] Sign PDFs (draw/type/upload signature, place/resize on page, flatten permanently)
- [x] Scan to PDF (straighten/perspective-correct and clean up photos of pages into a crisp PDF)

## Stage 2 — File Viewer & Document Previews (`feat/stage-2-file-viewer`)
- [x] Custom accessible Swiss Workshop checkboxes and dropdown menus (keyboard, search, phone bottom sheet) across the entire app
- [x] Audio player (MP3, WAV, OGG, M4A, AAC, FLAC — honest browser-support messages)
- [x] Video player (MP4, WebM, MOV, MKV where supported, speed, fullscreen, SRT/VTT subtitles)
- [x] Image viewer (JPG, PNG, WebP, GIF, BMP, AVIF, HEIC)
- [x] Text & code viewer (TXT, Markdown, CSV, JSON, HTML/SVG/JS/code shown strictly as plain text)
- [x] Safe program inspection (EXE, APK, BAT, etc. show name, size, and type only)
- [x] Document previews: DOCX and XLSX (layout caveat, no macros/formulas executed, no external images/fonts/links loaded, links ask before opening)
- [x] Word (DOCX) to PDF conversion in the browser (clearly labelled with layout limits)
- [x] ZIP viewer (list contents and preview supported files safely with ZIP-bomb limits)

## Stage 3 — Text Redactor & Batch File Renamer
- [ ] Text redactor (auto-detect names, phone numbers, emails, ID/card numbers, and addresses; manual marking for missed items; clear review warning)
- [ ] Batch file renamer (handle thousands of files smoothly, live preview before renaming, safe filename checks, ZIP download)

## Stage 4 — Screenshot Inbox & Screenshot Tidy-Up
- [ ] Screenshot inbox (searchable text/OCR, stored locally on device only, one-click Delete All)
- [ ] Screenshot tidy-up (clean frames/backgrounds, arrows, annotations, redaction, one-click copy to clipboard)

## Stage 4.5 — Image Extras
- [ ] Watermark (text/image watermark with position, opacity, and tiling)
- [ ] Paste from clipboard (`Ctrl+V` / button directly into workspace)
- [ ] Ready-made presets (e.g., email, web, ID photo, social sizes)
- [ ] Separate settings per image (per-file overrides inside a batch)

## Stage 5 — Planning Only (Needs External Servers)
- [ ] Quick Share design & privacy/cost/server options proposal *(wait for user decision)*
- [ ] Internet speed log design & privacy/cost/server options proposal *(wait for user decision)*
