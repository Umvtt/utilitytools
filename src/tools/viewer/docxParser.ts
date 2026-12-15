/**
 * Zero-dependency DOCX preview parser & basic DOCX -> PDF converter.
 * Uses existing `fflate` (via safeUnzip with ZIP-bomb limits) and strict XML parsing.
 * - Never executes macros or loads external images/fonts/links.
 * - Extracts headings, paragraphs, bold/italic/underline runs, lists, tables,
 *   and embedded local PNG/JPG images.
 * - DOCX -> PDF renders crisp high-DPI A4 pages via Canvas using self-hosted IBM Plex Sans
 *   (full English + Turkish glyph support) and embeds into a clean metadata-stripped PDF.
 */

import { safeUnzip } from './safeZip';
import { imagesToPdf } from '../pdf/pdfOps';

export interface DocxRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
}

export type DocxBlock =
  | { type: 'heading'; level: 1 | 2 | 3; runs: DocxRun[] }
  | { type: 'paragraph'; runs: DocxRun[]; isListItem?: boolean }
  | { type: 'table'; rows: string[][] }
  | { type: 'image'; mime: 'image/png' | 'image/jpeg'; bytes: Uint8Array };

export interface ParsedDocx {
  blocks: DocxBlock[];
  hasExternalLinks: boolean;
}

function getLocalName(el: Element): string {
  const idx = el.tagName.indexOf(':');
  return idx >= 0 ? el.tagName.slice(idx + 1) : el.tagName;
}

function childElements(parent: Element, localName?: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const ch = parent.children[i]!;
    if (!localName || getLocalName(ch) === localName) {
      out.push(ch);
    }
  }
  return out;
}

function findFirstDescendant(parent: Element, localName: string): Element | null {
  const stack: Element[] = [parent];
  while (stack.length > 0) {
    const cur = stack.shift()!;
    for (let i = 0; i < cur.children.length; i++) {
      const ch = cur.children[i]!;
      if (getLocalName(ch) === localName) return ch;
      stack.push(ch);
    }
  }
  return null;
}

function getAttrLocal(el: Element, localName: string): string | null {
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes[i]!;
    const idx = a.name.indexOf(':');
    const nm = idx >= 0 ? a.name.slice(idx + 1) : a.name;
    if (nm === localName) return a.value;
  }
  return null;
}

export function parseDocxBytes(bytes: Uint8Array): ParsedDocx {
  const { entries } = safeUnzip(bytes);
  const byPath = new Map<string, Uint8Array>();
  for (const e of entries) byPath.set(e.path, e.data);

  const docXmlBytes = byPath.get('word/document.xml');
  if (!docXmlBytes) {
    throw new Error('DOCX_INVALID');
  }

  const decoder = new TextDecoder('utf-8', { fatal: false });
  const parser = new DOMParser();

  // Parse relationships (for hyperlinks and local embedded images only)
  const relTargets = new Map<string, { target: string; external: boolean }>();
  const relsBytes = byPath.get('word/_rels/document.xml.rels');
  if (relsBytes) {
    const relsDoc = parser.parseFromString(decoder.decode(relsBytes), 'application/xml');
    const relEls = Array.from(relsDoc.getElementsByTagName('*')).filter(
      (el) => getLocalName(el) === 'Relationship'
    );
    for (const rel of relEls) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target') ?? '';
      const mode = rel.getAttribute('TargetMode') ?? '';
      if (id && target) {
        relTargets.set(id, {
          target,
          external: mode.toLowerCase() === 'external' || /^https?:/i.test(target),
        });
      }
    }
  }

  const xmlDoc = parser.parseFromString(decoder.decode(docXmlBytes), 'application/xml');
  const body = findFirstDescendant(xmlDoc.documentElement, 'body');
  if (!body) throw new Error('DOCX_INVALID');

  const blocks: DocxBlock[] = [];
  let hasExternalLinks = false;

  const extractRunsFromNode = (node: Element, inheritedHref?: string): DocxRun[] => {
    const runs: DocxRun[] = [];
    for (let i = 0; i < node.children.length; i++) {
      const ch = node.children[i]!;
      const ln = getLocalName(ch);

      if (ln === 'hyperlink') {
        const rid = getAttrLocal(ch, 'id');
        const rel = rid ? relTargets.get(rid) : undefined;
        let safeHref: string | undefined;
        if (rel?.external && /^(https?:|mailto:)/i.test(rel.target)) {
          safeHref = rel.target;
          hasExternalLinks = true;
        }
        runs.push(...extractRunsFromNode(ch, safeHref));
      } else if (ln === 'r') {
        const rPr = childElements(ch, 'rPr')[0];
        const bold = Boolean(rPr && childElements(rPr, 'b').length > 0);
        const italic = Boolean(rPr && childElements(rPr, 'i').length > 0);
        const underline = Boolean(rPr && childElements(rPr, 'u').length > 0);

        // Check for embedded drawing image (local word/media/* only, never external)
        const blip = findFirstDescendant(ch, 'blip');
        if (blip) {
          const embedId = getAttrLocal(blip, 'embed');
          const rel = embedId ? relTargets.get(embedId) : undefined;
          if (rel && !rel.external) {
            const mediaPath = rel.target.startsWith('word/')
              ? rel.target
              : `word/${rel.target.replace(/^\/+/, '')}`;
            const imgData = byPath.get(mediaPath);
            if (imgData && imgData.byteLength > 8) {
              const isPng = imgData[0] === 0x89 && imgData[1] === 0x50;
              const isJpg = imgData[0] === 0xff && imgData[1] === 0xd8;
              if (isPng || isJpg) {
                blocks.push({
                  type: 'image',
                  mime: isPng ? 'image/png' : 'image/jpeg',
                  bytes: imgData,
                });
              }
            }
          }
        }

        let txt = '';
        for (const sub of childElements(ch)) {
          const sln = getLocalName(sub);
          if (sln === 't') txt += sub.textContent ?? '';
          else if (sln === 'tab') txt += '    ';
          else if (sln === 'br') txt += '\n';
        }
        if (txt) {
          runs.push({ text: txt, bold, italic, underline, href: inheritedHref });
        }
      }
    }
    return runs;
  };

  for (const child of childElements(body)) {
    const ln = getLocalName(child);
    if (ln === 'p') {
      const pPr = childElements(child, 'pPr')[0];
      const pStyle = pPr ? childElements(pPr, 'pStyle')[0] : undefined;
      const styleVal = (pStyle ? getAttrLocal(pStyle, 'val') : '') ?? '';
      const isListItem = Boolean(pPr && childElements(pPr, 'numPr').length > 0);

      const runs = extractRunsFromNode(child);
      if (runs.length === 0) continue;

      if (/^heading1$/i.test(styleVal) || /^title$/i.test(styleVal)) {
        blocks.push({ type: 'heading', level: 1, runs });
      } else if (/^heading2$/i.test(styleVal) || /^subtitle$/i.test(styleVal)) {
        blocks.push({ type: 'heading', level: 2, runs });
      } else if (/^heading[3-6]$/i.test(styleVal)) {
        blocks.push({ type: 'heading', level: 3, runs });
      } else {
        blocks.push({ type: 'paragraph', runs, isListItem });
      }
    } else if (ln === 'tbl') {
      const rows: string[][] = [];
      for (const tr of childElements(child, 'tr')) {
        const cells: string[] = [];
        for (const tc of childElements(tr, 'tc')) {
          const cellParts: string[] = [];
          for (const p of childElements(tc, 'p')) {
            const runs = extractRunsFromNode(p);
            const t = runs.map((r) => r.text).join('').trim();
            if (t) cellParts.push(t);
          }
          cells.push(cellParts.join(' '));
        }
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
    }
  }

  return { blocks, hasExternalLinks };
}

/**
 * Converts a parsed DOCX into a clean A4 PDF by rendering each page onto a high-DPI
 * canvas using the self-hosted IBM Plex Sans font (full Turkish/Unicode support)
 * and packaging with pdf-lib.
 */
export async function convertDocxToPdf(bytes: Uint8Array): Promise<Uint8Array> {
  const parsed = parseDocxBytes(bytes);

  const pageW = 1240; // A4 @ 150 DPI
  const pageH = 1754;
  const margin = 96;
  const maxW = pageW - margin * 2;
  const fontFamily = '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const pages: HTMLCanvasElement[] = [];
  const newPage = () => {
    const c = document.createElement('canvas');
    c.width = pageW;
    c.height = pageH;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    pages.push(c);
    return { c, ctx };
  };

  let cur = newPage();
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - margin) {
      cur = newPage();
      y = margin;
    }
  };

  const drawWrappedText = (text: string, fontSize: number, bold: boolean, indent = 0) => {
    const ctx = cur.ctx;
    ctx.font = `${bold ? '700' : '400'} ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = '#141413';
    ctx.textBaseline = 'top';
    const lineH = Math.round(fontSize * 1.48);
    const words = text.split(/\s+/);
    let line = '';

    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW - indent && line) {
        ensureSpace(lineH);
        cur.ctx.font = `${bold ? '700' : '400'} ${fontSize}px ${fontFamily}`;
        cur.ctx.fillStyle = '#141413';
        cur.ctx.textBaseline = 'top';
        cur.ctx.fillText(line, margin + indent, y);
        y += lineH;
        line = word;
      } else {
        line = test;
      }
    }
    if (line) {
      ensureSpace(lineH);
      cur.ctx.font = `${bold ? '700' : '400'} ${fontSize}px ${fontFamily}`;
      cur.ctx.fillStyle = '#141413';
      cur.ctx.textBaseline = 'top';
      cur.ctx.fillText(line, margin + indent, y);
      y += lineH;
    }
  };

  for (const block of parsed.blocks) {
    if (block.type === 'heading') {
      const size = block.level === 1 ? 34 : block.level === 2 ? 26 : 22;
      y += 10;
      const text = block.runs.map((r) => r.text).join('');
      drawWrappedText(text, size, true);
      y += 10;
    } else if (block.type === 'paragraph') {
      const text = block.runs.map((r) => r.text).join('');
      const prefix = block.isListItem ? '• ' : '';
      drawWrappedText(prefix + text, 20, false, block.isListItem ? 24 : 0);
      y += 10;
    } else if (block.type === 'table') {
      y += 6;
      for (const row of block.rows) {
        const cols = Math.max(1, row.length);
        const colW = maxW / cols;
        const rowH = 38;
        ensureSpace(rowH);
        cur.ctx.strokeStyle = '#d4d0c8';
        cur.ctx.lineWidth = 1;
        cur.ctx.font = `400 17px ${fontFamily}`;
        cur.ctx.fillStyle = '#141413';
        cur.ctx.textBaseline = 'middle';
        for (let ci = 0; ci < cols; ci++) {
          const cx = margin + ci * colW;
          cur.ctx.strokeRect(cx, y, colW, rowH);
          cur.ctx.fillText(row[ci] ?? '', cx + 8, y + rowH / 2, colW - 16);
        }
        y += rowH;
      }
      y += 14;
    } else if (block.type === 'image') {
      try {
        const copy = new Uint8Array(block.bytes.byteLength);
        copy.set(block.bytes);
        const bmp = await createImageBitmap(new Blob([copy], { type: block.mime }));
        const scale = Math.min(1, maxW / bmp.width, 520 / bmp.height);
        const dw = Math.round(bmp.width * scale);
        const dh = Math.round(bmp.height * scale);
        ensureSpace(dh + 16);
        cur.ctx.drawImage(bmp, margin, y, dw, dh);
        bmp.close();
        y += dh + 16;
      } catch {
        // skip unreadable embedded image
      }
    }
  }

  const pageImages: Array<{
    bytes: Uint8Array;
    mime: 'image/jpeg';
    width: number;
    height: number;
  }> = [];

  for (const p of pages) {
    const blob = await new Promise<Blob>((resolve, reject) =>
      p.toBlob((b) => (b ? resolve(b) : reject(new Error('Encode failed'))), 'image/jpeg', 0.9)
    );
    pageImages.push({
      bytes: new Uint8Array(await blob.arrayBuffer()),
      mime: 'image/jpeg',
      width: p.width,
      height: p.height,
    });
  }

  return imagesToPdf(pageImages, { pageSize: 'a4', marginPt: 0 });
}
