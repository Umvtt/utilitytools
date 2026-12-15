/**
 * Safe plain-text formatters for CSV, JSON, and Markdown.
 * Never produces or injects HTML; returns structured data rendered via textContent.
 */

export const MAX_TEXT_PREVIEW_BYTES = 5 * 1024 * 1024; // 5 MB text cap
export const MAX_CSV_ROWS = 2000;
export const MAX_CSV_COLS = 100;

/**
 * RFC-4180 compliant CSV parser (handles quoted fields, escaped quotes, newlines).
 */
export function parseCsv(text: string, delimiter = ','): { rows: string[][]; truncated: boolean } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let truncated = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      if (row.length < MAX_CSV_COLS) row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      if (row.length < MAX_CSV_COLS) row.push(field);
      field = '';
      if (row.length > 1 || (row[0] ?? '') !== '') {
        rows.push(row);
      }
      row = [];
      if (rows.length >= MAX_CSV_ROWS) {
        truncated = true;
        break;
      }
    } else {
      field += ch;
    }
  }

  if (!truncated && (field.length > 0 || row.length > 0)) {
    if (row.length < MAX_CSV_COLS) row.push(field);
    rows.push(row);
  }

  return { rows, truncated };
}

export function formatJsonSafe(text: string): { formatted: string; valid: boolean } {
  try {
    const parsed: unknown = JSON.parse(text);
    return { formatted: JSON.stringify(parsed, null, 2), valid: true };
  } catch {
    return { formatted: text, valid: false };
  }
}

export type MarkdownBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'code'; lang: string; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'paragraph'; parts: Array<{ text: string; href?: string }> };

/**
 * Parses inline markdown links `[label](https://...)` into safe text + href tokens.
 * Only allows http:/https:/mailto: URLs; never emits raw HTML.
 */
function parseInlineLinks(line: string): Array<{ text: string; href?: string }> {
  const parts: Array<{ text: string; href?: string }> = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) {
      parts.push({ text: line.slice(last, m.index) });
    }
    const label = m[1] ?? '';
    const url = m[2] ?? '';
    if (/^(https?:|mailto:)/i.test(url)) {
      parts.push({ text: label, href: url });
    } else {
      parts.push({ text: m[0] });
    }
    last = re.lastIndex;
  }
  if (last < line.length) {
    parts.push({ text: line.slice(last) });
  }
  return parts.length > 0 ? parts : [{ text: line }];
}

export function parseSafeMarkdown(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i++;
      }
      i++; // skip closing ```
      blocks.push({ type: 'code', lang, text: codeLines.join('\n') });
      continue;
    }

    const hMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (hMatch) {
      blocks.push({
        type: 'heading',
        level: hMatch[1]!.length,
        text: hMatch[2] ?? '',
      });
      i++;
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !(lines[i] ?? '').trim().startsWith('```') &&
      !/^#{1,6}\s+/.test((lines[i] ?? '').trim()) &&
      !/^[-*+]\s+/.test((lines[i] ?? '').trim())
    ) {
      paraLines.push(lines[i] ?? '');
      i++;
    }
    blocks.push({ type: 'paragraph', parts: parseInlineLinks(paraLines.join(' ')) });
  }

  return blocks;
}
