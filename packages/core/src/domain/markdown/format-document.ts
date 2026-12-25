import { parseDocument } from 'yaml';
import { isDbmlPath, isJsonPath, isMarkdownPath, isYamlPath } from '../workspace/path-utils';

export interface FormatDocumentResult {
  content: string;
  changed: boolean;
  error?: string;
}

function ensureTrailingNewline(text: string): string {
  return text.length === 0 ? '' : text.endsWith('\n') ? text : text + '\n';
}

function formatMarkdown(content: string): string {
  const normalized = content.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n').map((line) => {
    // Preserve Markdown hard line breaks (two+ trailing spaces).
    if (/ {2,}$/.test(line)) return line.replace(/[ \t]+$/, (m) => (m.length >= 2 ? '  ' : ''));
    return line.replace(/[ \t]+$/, '');
  });
  // Normalize ATX heading spacing and collapse 3+ blank lines to one blank line.
  const output: string[] = [];
  let blankCount = 0;
  for (const raw of lines) {
    const line = raw.replace(/^(#{1,6})([^#\s])/, '$1 $2');
    if (line.trim() === '') {
      blankCount++;
      if (blankCount <= 1) output.push('');
    } else {
      blankCount = 0;
      output.push(line);
    }
  }
  while (output.length > 0 && output[output.length - 1] === '') output.pop();
  return ensureTrailingNewline(output.join('\n'));
}

function formatPlain(content: string): string {
  const normalized = content.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n').map((line) => line.replace(/[ \t]+$/, ''));
  return ensureTrailingNewline(lines.join('\n').replace(/\n{3,}/g, '\n\n'));
}

export function formatDocument(path: string, content: string): FormatDocumentResult {
  const before = content;
  let next = content;
  try {
    if (isJsonPath(path)) {
      const parsed = JSON.parse(content);
      next = ensureTrailingNewline(JSON.stringify(parsed, null, 2));
    } else if (isYamlPath(path)) {
      const doc = parseDocument(content);
      if (doc.errors && doc.errors.length > 0) {
        return { content, changed: false, error: doc.errors[0].message };
      }
      next = ensureTrailingNewline(doc.toString({ lineWidth: 0 }));
    } else if (isMarkdownPath(path)) {
      next = formatMarkdown(content);
    } else if (isDbmlPath(path)) {
      next = formatPlain(content);
    } else {
      next = formatPlain(content);
    }
  } catch (err) {
    return { content, changed: false, error: err instanceof Error ? err.message : String(err) };
  }
  return { content: next, changed: next !== before };
}
