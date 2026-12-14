# File Toolbox

Everyday file tools that run **100% inside your browser** — built for students and everyday users who don't want ad-filled converter websites touching their files.

## What Version 1 Does (Image Studio)

Drop in one photo or hundreds at once, choose your settings, and download the results:

- **Compress to a target size** (for example, under 2 MB or 500 KB). It lowers quality first, then gently reduces dimensions if needed — and tells you clearly if a target can't be reached.
- **Convert formats** between **JPG**, **PNG**, and **WebP**, and accept **HEIC** (iPhone photos) as input.
- **Remove hidden details (metadata)** such as GPS location, camera model, and dates while keeping photos right-side up.
- **Batch friendly:** Processes images in background browser workers with progress, cancel, per-file error handling (one bad file won't stop the rest), and one-click **Download All as ZIP**.
- **English & Turkish**, light and dark mode, keyboard accessible, and smooth animations that respect your device's reduced-motion setting.

## Privacy & Safety

- **Zero uploads:** Your files never leave your computer or phone.
- **No accounts, ads, analytics, or external requests:** Once loaded, the site makes zero network calls.
- **Your originals are never modified.**
- **Strict security defaults:** Strict Content Security Policy (no `unsafe-eval`, no inline scripts, no outside connections), real file-type verification (SVG and fake files are rejected), safe size/dimension limits, and sanitized unique filenames inside ZIP downloads.

See [SECURITY.md](./SECURITY.md) for how to report security issues and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for open-source licenses.

## Local Development

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run automated tests
npm run build    # Type-check and build static site for /utilitytools/
npm run preview  # Preview the production build locally
```

## License

MIT License — see [LICENSE](./LICENSE). Third-party libraries are listed in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
