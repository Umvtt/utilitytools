/**
 * Pure TypeScript SRT -> WebVTT converter and subtitle sanitizer.
 * Strips any HTML tags from cue text so untrusted subtitle files cannot inject markup.
 */

function stripHtmlTags(line: string): string {
  return line.replace(/<[^>]*>/g, '');
}

/**
 * Converts SubRip (.srt) or WebVTT (.vtt) text into clean WebVTT text.
 */
export function convertSubtitleToVtt(rawText: string): string {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return 'WEBVTT\n\n';

  const lines = normalized.split('\n');
  const out: string[] = ['WEBVTT', ''];

  let i = 0;
  if (lines[0]?.trim().toUpperCase().startsWith('WEBVTT')) {
    i = 1;
  }

  for (; i < lines.length; i++) {
    const line = lines[i] ?? '';
    // Convert SRT timestamp commas (00:00:01,500 --> 00:00:04,000) to VTT dots
    if (line.includes('-->')) {
      const converted = line.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
      out.push(converted);
    } else if (/^\d+$/.test(line.trim()) && (lines[i + 1] ?? '').includes('-->')) {
      // Skip numeric SRT cue index line right before timestamp
      continue;
    } else {
      out.push(stripHtmlTags(line));
    }
  }

  return `${out.join('\n')}\n`;
}
