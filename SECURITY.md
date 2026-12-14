# Security Policy

## How File Toolbox Protects Your Files

File Toolbox is designed so your files never leave your device:

- **100% in-browser processing:** Images are decoded, converted, compressed, and zipped locally inside your browser. No files or metadata are uploaded to any server.
- **No external runtime requests:** The site does not load external scripts, fonts, ads, or analytics while running.
- **Strict Content Security Policy (CSP):** Blocks external scripts, external network connections, inline scripts, and `eval`.
- **Untrusted input handling:** File names and contents are treated as untrusted, rendered as plain text (never as HTML), checked by real file headers (not just file extensions), and bounded by file size, pixel dimension, and batch size limits. SVG files are rejected.
- **Safe ZIP output:** Output filenames inside generated ZIP archives are sanitized to remove paths, control characters, and duplicate overwrites.

> **Important note:** No software can be guaranteed completely secure. Browser image decoders, WebAssembly libraries, and operating systems can still contain bugs. Keep your browser updated and avoid opening files from untrusted sources if you suspect they are malicious.

## Supported Versions

Only the latest version deployed from the `main` branch is supported with security updates.

## Reporting a Vulnerability

If you discover a security issue, please report it responsibly:

1. **Do not** open a public issue with exploit details before a fix is available.
2. Use GitHub's **Private Vulnerability Reporting** feature on this repository (`Security` tab -> `Report a vulnerability`), if enabled, or contact the repository maintainer (`@Umvtt`) via GitHub.
3. Include:
   - A clear description of the problem and its potential impact.
   - Steps to reproduce (and a small non-sensitive sample file if relevant).
   - Browser name, version, and operating system.

We will acknowledge reports as soon as possible and work to verify and fix confirmed issues promptly.
