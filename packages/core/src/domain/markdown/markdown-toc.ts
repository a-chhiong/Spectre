/**
 * Heading slugging + table-of-contents generation mirrored from
 * Markdown Preview Kit's VS Code-compatible heading anchors.
 */
export interface HeadingInfo {
  level: number;
  text: string;
  plainText: string;
  slug: string;
  line: number;
  offset: number;
}

export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/<[^>]+>/g, '')
    .trim();
}

/**
 * Mirrors Markdown Preview Kit / VS Code's Markdown preview heading slugifier:
 * trim, lowercase, remove emoji, replace whitespace with `-`.
 * Punctuation and CJK characters are preserved.
 */
export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '')
    .replace(/\s+/g, '-');
}

export function collectHeadings(markdown: string): HeadingInfo[] {
  const headings: HeadingInfo[] = [];
  const lines = markdown.split('\n');
  const used = new Map<string, number>();
  let offset = 0;
  let fenceChar: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      if (!fenceChar) fenceChar = ch;
      else if (fenceChar === ch) fenceChar = null;
      offset += line.length + 1;
      continue;
    }
    if (!fenceChar) {
      const m = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (m) {
        const level = m[1].length;
        const raw = m[2].trim();
        const plainText = stripInlineMarkdown(raw);
        const baseSlug = slugifyHeading(plainText);
        const seen = used.get(baseSlug) ?? 0;
        const slug = seen === 0 ? baseSlug : `${baseSlug}-${seen}`;
        used.set(baseSlug, seen + 1);
        headings.push({ level, text: raw, plainText, slug, line: i + 1, offset });
      }
    }
    offset += line.length + 1;
  }
  return headings;
}

interface TocNode {
  heading: HeadingInfo;
  children: TocNode[];
}

export function buildTocHtml(headings: HeadingInfo[]): string {
  if (headings.length === 0) return '';

  const roots: TocNode[] = [];
  const stack: TocNode[] = [];
  for (const heading of headings) {
    const node: TocNode = { heading, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].heading.level >= heading.level) {
      stack.pop();
    }
    if (stack.length === 0) roots.push(node);
    else stack[stack.length - 1].children.push(node);
    stack.push(node);
  }

  const renderNodes = (nodes: TocNode[]): string => {
    const items = nodes
      .map((node) => {
        const item = `<li class="md-toc-item md-toc-level-${node.heading.level}"><a href="#${encodeURIComponent(node.heading.slug)}">${escapeHtml(node.heading.plainText)}</a>`;
        return node.children.length > 0
          ? `${item}\n${renderNodes(node.children)}</li>`
          : `${item}</li>`;
      })
      .join('\n');
    return `<ul class="md-toc-list">\n${items}\n</ul>`;
  };

  return `<nav class="md-toc" aria-label="Table of Contents">\n  <div class="md-toc-title">Table of Contents</div>\n  ${renderNodes(roots)}\n</nav>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Replaces standalone `[TOC]` / `[[toc]]` markers (outside fenced code blocks)
 * with generated TOC HTML. Headings are collected from the same document.
 */
export function replaceTocMarker(markdown: string): string {
  const lines = markdown.split('\n');
  let hasMarker = false;
  let fenceChar: string | null = null;
  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      if (!fenceChar) fenceChar = ch;
      else if (fenceChar === ch) fenceChar = null;
      continue;
    }
    if (!fenceChar && /^\s*\[\[?toc\]\]?\s*$/i.test(line)) {
      hasMarker = true;
      break;
    }
  }
  if (!hasMarker) return markdown;

  const toc = buildTocHtml(collectHeadings(markdown));
  fenceChar = null;
  return lines
    .map((line) => {
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
      if (fenceMatch) {
        const ch = fenceMatch[1][0];
        if (!fenceChar) fenceChar = ch;
        else if (fenceChar === ch) fenceChar = null;
        return line;
      }
      if (!fenceChar && /^\s*\[\[?toc\]\]?\s*$/i.test(line)) return toc;
      return line;
    })
    .join('\n');
}
