/**
 * Pure Markdown editing helpers used by the formatting toolbar, keyboard
 * shortcuts, command palette, and tests. Each helper returns the full updated
 * document plus selection offsets in the new document.
 */
export interface FormatResult {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

function normalizeRange(doc: string, from: number, to: number): [number, number] {
  const max = doc.length;
  let start = Math.max(0, Math.min(from, to, max));
  let end = Math.min(max, Math.max(from, to));
  if (start > end) [start, end] = [end, start];
  return [start, end];
}

function lineRangeAt(doc: string, from: number, to: number): { start: number; end: number } {
  let start = from;
  while (start > 0 && doc[start - 1] !== '\n') start--;
  let end = to;
  // If selection ends exactly at the start of the next line, do not include that line.
  if (end > start && doc[end - 1] === '\n') end--;
  while (end < doc.length && doc[end] !== '\n') end++;
  return { start, end };
}

export function wrapSelection(
  doc: string,
  from: number,
  to: number,
  marker: string,
  placeholder = 'text'
): FormatResult {
  const [start, end] = normalizeRange(doc, from, to);
  const selected = doc.slice(start, end);
  const m = marker.length;

  // Unwrap if selection itself or the surrounding text has the markers.
  if (selected.length >= m * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(m, selected.length - m);
    const text = doc.slice(0, start) + inner + doc.slice(end);
    return { text, selectionStart: start, selectionEnd: start + inner.length };
  }
  if (doc.slice(start - m, start) === marker && doc.slice(end, end + m) === marker) {
    const inner = selected;
    const text = doc.slice(0, start - m) + inner + doc.slice(end + m);
    return { text, selectionStart: start - m, selectionEnd: start - m + inner.length };
  }

  const content = selected || placeholder;
  const inserted = marker + content + marker;
  const text = doc.slice(0, start) + inserted + doc.slice(end);
  if (!selected) {
    return {
      text,
      selectionStart: start + m,
      selectionEnd: start + m + content.length
    };
  }
  return { text, selectionStart: start + m, selectionEnd: start + m + content.length };
}

function transformSelectedLines(
  doc: string,
  from: number,
  to: number,
  transform: (lines: string[]) => string[]
): FormatResult {
  const [start, end] = normalizeRange(doc, from, to);
  const { start: blockStart, end: blockEnd } = lineRangeAt(doc, start, end);
  const block = doc.slice(blockStart, blockEnd);
  const lines = block.split('\n');
  const nextLines = transform(lines);
  const nextBlock = nextLines.join('\n');
  const text = doc.slice(0, blockStart) + nextBlock + doc.slice(blockEnd);
  const delta = nextBlock.length - block.length;
  return {
    text,
    selectionStart: Math.min(blockStart, Math.max(0, start + (start > blockStart ? 0 : 0))),
    selectionEnd: Math.max(blockStart, end + delta)
  };
}

export function toggleLinePrefix(
  doc: string,
  from: number,
  to: number,
  prefix: string
): FormatResult {
  return transformSelectedLines(doc, from, to, (lines) => {
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allHave = nonEmpty.length > 0 && nonEmpty.every((l) => l.startsWith(prefix));
    return lines.map((line) => {
      if (!line.trim()) return line;
      return allHave ? line.slice(prefix.length) : prefix + line;
    });
  });
}

export function toggleHeading(doc: string, from: number, to: number, level: number): FormatResult {
  const clampedLevel = Math.min(6, Math.max(1, level));
  const targetPrefix = '#'.repeat(clampedLevel) + ' ';
  return transformSelectedLines(doc, from, to, (lines) => {
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allTarget = nonEmpty.length > 0 && nonEmpty.every((l) => l.startsWith(targetPrefix));
    return lines.map((line) => {
      if (!line.trim()) return line;
      const withoutHeading = line.replace(/^#{1,6}\s+/, '');
      return allTarget ? withoutHeading : targetPrefix + withoutHeading;
    });
  });
}

function toggleNumberedList(lines: string[]): string[] {
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const allNumbered = nonEmpty.length > 0 && nonEmpty.every((l) => /^\d+\.\s/.test(l));
  let n = 1;
  return lines.map((line) => {
    if (!line.trim()) return line;
    if (allNumbered) return line.replace(/^\d+\.\s/, '');
    return line.replace(/^(?:[-*+]\s+|\d+\.\s+)/, '') === line
      ? `${n++}. ${line}`
      : `${n++}. ${line.replace(/^(?:[-*+]\s+|\d+\.\s+)/, '')}`;
  });
}

function toggleBulletList(lines: string[]): string[] {
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const allBulleted = nonEmpty.length > 0 && nonEmpty.every((l) => /^[-*+]\s/.test(l));
  return lines.map((line) => {
    if (!line.trim()) return line;
    if (allBulleted) return line.replace(/^[-*+]\s/, '');
    const withoutPrefix = line.replace(/^(?:[-*+]\s+|\d+\.\s+)/, '');
    return `- ${withoutPrefix}`;
  });
}

export function setParagraph(doc: string, from: number, to: number): FormatResult {
  return transformSelectedLines(doc, from, to, (lines) =>
    lines.map((line) => (line.trim() ? line.replace(/^#{1,6}\s+/, '') : line))
  );
}

export function toggleBullet(doc: string, from: number, to: number): FormatResult {
  return transformSelectedLines(doc, from, to, toggleBulletList);
}

export function toggleNumbered(doc: string, from: number, to: number): FormatResult {
  return transformSelectedLines(doc, from, to, toggleNumberedList);
}

export function toggleTaskList(doc: string, from: number, to: number): FormatResult {
  return transformSelectedLines(doc, from, to, (lines) => {
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allTask = nonEmpty.length > 0 && nonEmpty.every((l) => /^[-*+]\s\[[ xX]\]\s/.test(l));
    return lines.map((line) => {
      if (!line.trim()) return line;
      if (allTask) return line.replace(/^[-*+]\s\[[ xX]\]\s/, '');
      const body = line.replace(/^(?:[-*+]\s+|\d+\.\s+)/, '');
      return `- [ ] ${body}`;
    });
  });
}

export function wrapCodeBlock(doc: string, from: number, to: number, lang = ''): FormatResult {
  const [start, end] = normalizeRange(doc, from, to);
  const selected = doc.slice(start, end) || 'code';
  const fence = '```';
  const body = selected.replace(/\n$/, '');
  const insert = `${fence}${lang}\n${body}\n${fence}`;
  const text = doc.slice(0, start) + insert + doc.slice(end);
  const codeStart = start + fence.length + lang.length + 1;
  return { text, selectionStart: codeStart, selectionEnd: codeStart + body.length };
}

export function insertLink(doc: string, from: number, to: number, url = 'https://'): FormatResult {
  const [start, end] = normalizeRange(doc, from, to);
  const selected = doc.slice(start, end) || 'link text';
  const insert = `[${selected}](${url})`;
  const text = doc.slice(0, start) + insert + doc.slice(end);
  const urlStart = start + selected.length + 3;
  return { text, selectionStart: urlStart, selectionEnd: urlStart + url.length };
}

export function insertAtCursor(
  doc: string,
  from: number,
  to: number,
  insert: string,
  selectOffset?: [number, number]
): FormatResult {
  const [start, end] = normalizeRange(doc, from, to);
  const text = doc.slice(0, start) + insert + doc.slice(end);
  const selStart = selectOffset ? start + selectOffset[0] : start + insert.length;
  const selEnd = selectOffset ? start + selectOffset[1] : start + insert.length;
  return { text, selectionStart: selStart, selectionEnd: selEnd };
}

export function insertBlock(
  doc: string,
  from: number,
  to: number,
  block: string,
  selectText?: string
): FormatResult {
  const [start, end] = normalizeRange(doc, from, to);
  const before = doc.slice(0, start);
  const after = doc.slice(end);
  const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
  const prefix = needsLeadingNewline ? '\n\n' : before.endsWith('\n\n') || before.length === 0 ? '' : '\n';
  const suffix = after.startsWith('\n') || after.length === 0 ? '' : '\n';
  const inserted = prefix + block + suffix;
  const text = before + inserted + after;
  const blockStart = start + prefix.length;
  if (selectText) {
    const rel = block.indexOf(selectText);
    if (rel >= 0) {
      return {
        text,
        selectionStart: blockStart + rel,
        selectionEnd: blockStart + rel + selectText.length
      };
    }
  }
  return {
    text,
    selectionStart: blockStart + block.length,
    selectionEnd: blockStart + block.length
  };
}

export function insertTable(doc: string, from: number, to: number, rows = 3, cols = 3): FormatResult {
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);
  const header = `| ${Array.from({ length: safeCols }, (_, i) => `Column ${i + 1}`).join(' | ')} |`;
  const separator = `| ${Array.from({ length: safeCols }, () => '---').join(' | ')} |`;
  const body = Array.from({ length: safeRows }, () =>
    `| ${Array.from({ length: safeCols }, () => '').join(' | ')} |`
  ).join('\n');
  const block = `${header}\n${separator}\n${body}`;
  const firstCell = 'Column 1';
  return insertBlock(doc, from, to, block, firstCell);
}

export function insertCallout(
  doc: string,
  from: number,
  to: number,
  kind: 'NOTE' | 'TIP' | 'IMPORTANT' | 'WARNING' | 'CAUTION' = 'NOTE'
): FormatResult {
  const block = `> [!${kind}]\n> Write note here`;
  return insertBlock(doc, from, to, block, 'Write note here');
}

export function insertHorizontalRule(doc: string, from: number, to: number): FormatResult {
  return insertBlock(doc, from, to, '---');
}

export function insertImage(
  doc: string,
  from: number,
  to: number,
  url: string,
  alt = 'image'
): FormatResult {
  const block = `![${alt}](${url})`;
  return insertBlock(doc, from, to, block);
}

// ── Table operations ────────────────────────────────────────────────────────

interface TableBlock {
  lines: string[];
  startLineIndex: number;
  endLineIndex: number;
  startOffset: number;
  endOffset: number;
  currentRow: number;
  columns: number;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim();
  const withoutEdges = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  return withoutEdges.split('|').map((c) => c.trim());
}

function isSeparatorRow(line: string): boolean {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
}

export function findTableAt(doc: string, pos: number): TableBlock | null {
  const offsets: number[] = [];
  let offset = 0;
  for (const line of doc.split('\n')) {
    offsets.push(offset);
    offset += line.length + 1;
  }
  const lines = doc.split('\n');
  const posLine = doc.slice(0, pos).split('\n').length - 1;

  // Expand from the line nearest the cursor to find a table block.
  let probe = lines[posLine] && lines[posLine].includes('|') ? posLine : -1;
  if (probe === -1) {
    const above = lines[posLine - 1]?.includes('|') ? posLine - 1 : -1;
    const below = lines[posLine + 1]?.includes('|') ? posLine + 1 : -1;
    probe = above !== -1 ? above : below;
  }
  if (probe === -1) return null;

  let start = probe;
  while (start > 0 && lines[start - 1].includes('|')) start--;
  let end = probe;
  while (end + 1 < lines.length && lines[end + 1].includes('|')) end++;
  if (end - start < 1 || !isSeparatorRow(lines[start + 1])) return null;

  const columns = splitTableRow(lines[start]).length;
  const startOffset = offsets[start];
  const endOffset = offsets[end] + lines[end].length;
  return {
    lines: lines.slice(start, end + 1),
    startLineIndex: start,
    endLineIndex: end,
    startOffset,
    endOffset,
    currentRow: Math.max(0, Math.min(posLine - start, end - start)),
    columns
  };
}

function rebuildTable(doc: string, table: TableBlock, nextLines: string[]): FormatResult {
  const next = nextLines.join('\n');
  const text = doc.slice(0, table.startOffset) + next + doc.slice(table.endOffset);
  return { text, selectionStart: table.startOffset, selectionEnd: table.startOffset + next.length };
}

export function addTableRow(doc: string, pos: number): FormatResult | null {
  const table = findTableAt(doc, pos);
  if (!table) return null;
  const insertAt = Math.max(2, table.currentRow + 1);
  const row = `| ${Array.from({ length: table.columns }, () => '').join(' | ')} |`;
  const lines = [...table.lines];
  lines.splice(insertAt, 0, row);
  return rebuildTable(doc, table, lines);
}

export function deleteTableRow(doc: string, pos: number): FormatResult | null {
  const table = findTableAt(doc, pos);
  if (!table) return null;
  const bodyRows = table.lines.length - 2;
  if (bodyRows <= 1 || table.currentRow < 2) return null;
  const lines = [...table.lines];
  lines.splice(table.currentRow, 1);
  return rebuildTable(doc, table, lines);
}

export function addTableColumn(doc: string, pos: number): FormatResult | null {
  const table = findTableAt(doc, pos);
  if (!table) return null;
  const lines = table.lines.map((line, idx) => {
    const cells = splitTableRow(line);
    while (cells.length < table.columns) cells.push('');
    const value = idx === 1 ? '---' : `Column ${table.columns + 1}`;
    cells.push(value);
    return `| ${cells.join(' | ')} |`;
  });
  return rebuildTable(doc, table, lines);
}

export function deleteTableColumn(doc: string, pos: number): FormatResult | null {
  const table = findTableAt(doc, pos);
  if (!table || table.columns <= 1) return null;
  const lines = table.lines.map((line) => {
    const cells = splitTableRow(line);
    if (cells.length > 1) cells.pop();
    return `| ${cells.join(' | ')} |`;
  });
  return rebuildTable(doc, table, lines);
}

export function insertTocMarker(doc: string, from: number, to: number): FormatResult {
  return insertBlock(doc, from, to, '[TOC]');
}
