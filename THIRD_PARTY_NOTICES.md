# Third-Party Notices

File Toolbox itself is licensed under the [MIT License](./LICENSE).
The built web application bundles the following third-party open-source packages, each under its own license:

---

## 1. heic-to (v1.6.7)

- **License:** GNU Lesser General Public License v3.0 or later (LGPL-3.0-or-later)
- **Author:** Hopper Gee
- **Source Code:** https://github.com/hoppergee/heic-to
- **Upstream Libraries Bundled Inside `heic-to`:**
  - `libheif` (LGPL-3.0): https://github.com/strukturag/libheif
  - `libde265` (LGPL-3.0): https://github.com/strukturag/libde265
- **Full License Text:** See [LICENSES/LGPL-3.0.txt](./LICENSES/LGPL-3.0.txt)

### LGPL-3.0 Compliance Notes
- File Toolbox uses `heic-to/csp` (the CSP-safe JavaScript build of `libheif` compiled without `unsafe-eval`) solely as a lazy-loaded decoder chunk (`heic-decoder-*.js`) when a user drops an iPhone HEIC/HEIF photo.
- In accordance with Section 4 of the LGPL-3.0, this repository includes the full MIT-licensed application source code and build configuration (`package.json`, `vite.config.ts`) so any user can replace `heic-to` with a modified LGPL-3.0 version and rebuild the site with `npm install && npm run build`.
- No warranties are provided for `heic-to`, `libheif`, or `libde265`.

### Patent Notice for HEIC / HEVC
HEIC images typically use HEVC (H.265) compression, which is covered by third-party software patents in some jurisdictions. Open-source licenses like MIT and LGPL-3.0 do **not** grant third-party HEVC patent licenses. If you host or distribute a commercial product using software HEVC decoding, consult a qualified legal advisor regarding patent licensing in your jurisdiction.

---

## 2. fflate (v0.8.4)

- **License:** MIT License
- **Copyright:** Copyright (c) 2026 Arjun Barrett
- **Source Code:** https://github.com/101arrowz/fflate

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

---

## 3. IBM Plex Sans & IBM Plex Mono

- **License:** SIL Open Font License 1.1 (OFL-1.1)
- **Copyright:** Copyright © 2017–2026 IBM Corp.
- **Source Code:** https://github.com/IBM/plex
- Self-hosted in `src/assets/fonts/` so the site loads zero external font resources.

---

## 4. pdf-lib (v1.17.1)

- **License:** MIT License
- **Copyright:** Copyright (c) 2019 Andrew Dillon
- **Source Code:** https://github.com/Hopding/pdf-lib

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

---

## 5. pdfjs-dist (v6.5.438)

- **License:** Apache License, Version 2.0 (Apache-2.0)
- **Copyright:** Copyright 2012–2026 Mozilla Foundation
- **Source Code:** https://github.com/mozilla/pdf.js
- **Notes:** Lazy-loaded only when a PDF tool is opened. Configured with `isEvalSupported: false` and `enableScripting: false` (JavaScript inside PDFs is disabled), using a self-hosted worker bundled with the application.
- **Full License Text:** http://www.apache.org/licenses/LICENSE-2.0

---

## Development & Build Tools (Not Bundled in Output)

- `vite` (v8.4.3) — MIT License
- `typescript` (v7.0.2) — Apache-2.0 License
- `vitest` (v5.1.2) — MIT License
