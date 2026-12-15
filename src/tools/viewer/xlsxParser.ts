/**
 * Zero-dependency XLSX preview parser using existing `fflate` (via safeUnzip)
 * and strict browser XML parsing (`DOMParser('application/xml')`).
 *
 * Security:
 * - Never executes macros or evaluates spreadsheet formulas.
 * - Shows cached cell values (or formula string prefixed with `=` if uncached).
 * - Enforces row/column caps so huge spreadsheets cannot freeze the page.
 */

import { safeUnzip } from './safeZip';

export const MAX_XLSX_ROWS = 2000;
export const MAX_XLSX_COLS = 80;

export interface ParsedSheet {
  name: string;
  rows: string[][];
  truncated: boolean;
}

export interface ParsedXlsx {
  sheets: ParsedSheet[];
}

function getLocalName(el: Element): string {
  const idx = el.tagName.indexOf(':');
  return idx >= 0 ? el.tagName.slice(idx + 1) : el.tagName;
}

function colRefToIndex(cellRef: string): number {
  const letters = cellRef.replace(/[^A-Za-z]/g, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

export function parseXlsxBytes(bytes: Uint8Array): ParsedXlsx {
  const { entries } = safeUnzip(bytes);
  const byPath = new Map<string, Uint8Array>();
  for (const e of entries) byPath.set(e.path, e.data);

  const wbBytes = byPath.get('xl/workbook.xml');
  if (!wbBytes) throw new Error('XLSX_INVALID');

  const decoder = new TextDecoder('utf-8', { fatal: false });
  const parser = new DOMParser();

  // 1. Parse shared strings table (optional)
  const sharedStrings: string[] = [];
  const ssBytes = byPath.get('xl/sharedStrings.xml');
  if (ssBytes) {
    const ssDoc = parser.parseFromString(decoder.decode(ssBytes), 'application/xml');
    const siList = Array.from(ssDoc.getElementsByTagName('*')).filter(
      (el) => getLocalName(el) === 'si'
    );
    for (const si of siList) {
      const tList = Array.from(si.getElementsByTagName('*')).filter(
        (el) => getLocalName(el) === 't'
      );
      sharedStrings.push(tList.map((t) => t.textContent ?? '').join(''));
    }
  }

  // 2. Map relationship IDs -> worksheet paths
  const relMap = new Map<string, string>();
  const relsBytes = byPath.get('xl/_rels/workbook.xml.rels');
  if (relsBytes) {
    const relsDoc = parser.parseFromString(decoder.decode(relsBytes), 'application/xml');
    const rels = Array.from(relsDoc.getElementsByTagName('*')).filter(
      (el) => getLocalName(el) === 'Relationship'
    );
    for (const r of rels) {
      const id = r.getAttribute('Id');
      const target = r.getAttribute('Target');
      if (id && target) {
        const clean = target.replace(/^\/+/, '');
        relMap.set(id, clean.startsWith('xl/') ? clean : `xl/${clean}`);
      }
    }
  }

  // 3. Parse workbook sheet list
  const wbDoc = parser.parseFromString(decoder.decode(wbBytes), 'application/xml');
  const sheetEls = Array.from(wbDoc.getElementsByTagName('*')).filter(
    (el) => getLocalName(el) === 'sheet'
  );

  const sheets: ParsedSheet[] = [];

  for (let sIdx = 0; sIdx < sheetEls.length; sIdx++) {
    const sEl = sheetEls[sIdx]!;
    const sheetName = sEl.getAttribute('name') || `Sheet ${sIdx + 1}`;
    let rid: string | null = null;
    for (let a = 0; a < sEl.attributes.length; a++) {
      const attr = sEl.attributes[a]!;
      if (attr.name === 'r:id' || attr.name === 'id') {
        rid = attr.value;
        break;
      }
    }

    const targetPath =
      (rid ? relMap.get(rid) : undefined) ?? `xl/worksheets/sheet${sIdx + 1}.xml`;
    const sheetBytes = byPath.get(targetPath);
    if (!sheetBytes) continue;

    const sDoc = parser.parseFromString(decoder.decode(sheetBytes), 'application/xml');
    const rowEls = Array.from(sDoc.getElementsByTagName('*')).filter(
      (el) => getLocalName(el) === 'row'
    );

    const rows: string[][] = [];
    let truncated = false;
    let maxCol = 0;

    for (const rowEl of rowEls) {
      if (rows.length >= MAX_XLSX_ROWS) {
        truncated = true;
        break;
      }
      const cells: string[] = [];
      const cEls = Array.from(rowEl.children).filter((ch) => getLocalName(ch) === 'c');
      for (const cEl of cEls) {
        const ref = cEl.getAttribute('r') ?? '';
        const colIdx = ref ? colRefToIndex(ref) : cells.length;
        if (colIdx >= MAX_XLSX_COLS) continue;

        const type = cEl.getAttribute('t') ?? '';
        let val = '';

        const vEl = Array.from(cEl.children).find((ch) => getLocalName(ch) === 'v');
        const isEl = Array.from(cEl.children).find((ch) => getLocalName(ch) === 'is');
        const fEl = Array.from(cEl.children).find((ch) => getLocalName(ch) === 'f');

        if (type === 's' && vEl) {
          const idx = Number.parseInt(vEl.textContent ?? '', 10);
          val = sharedStrings[idx] ?? '';
        } else if (type === 'inlineStr' && isEl) {
          val = isEl.textContent ?? '';
        } else if (type === 'b' && vEl) {
          val = vEl.textContent === '1' ? 'TRUE' : 'FALSE';
        } else if (vEl && (vEl.textContent ?? '') !== '') {
          val = vEl.textContent ?? '';
        } else if (fEl && (fEl.textContent ?? '') !== '') {
          // Never evaluate formulas; display as plain text when no cached value exists
          val = `=${fEl.textContent}`;
        }

        while (cells.length <= colIdx) cells.push('');
        cells[colIdx] = val;
        if (colIdx + 1 > maxCol) maxCol = colIdx + 1;
      }
      rows.push(cells);
    }

    // Pad rows to uniform width
    for (const r of rows) {
      while (r.length < maxCol) r.push('');
    }

    sheets.push({ name: sheetName, rows, truncated });
  }

  return { sheets };
}
