import { Marked, type Token, type Tokens } from 'marked';
import markedFootnote from 'marked-footnote';
import emojiMap from 'markdown-it-emoji/lib/data/full.mjs';
import { replaceTocMarker, slugifyHeading, stripInlineMarkdown } from './markdown-toc';

export type TableStyle = 'unified' | 'github' | 'striped' | 'bordered' | 'minimal';
export const TABLE_STYLES: TableStyle[] = ['unified', 'github', 'striped', 'bordered', 'minimal'];

export interface MarkdownRenderOptions {
  tableStyle?: TableStyle;
  breaks?: boolean;
}

export const MARKDOWN_ADD_ATTR = [
  'target',
  'rel',
  'data-href',
  'data-footnote-ref',
  'data-footnote-backref',
  'data-footnotes',
  'aria-describedby',
  'aria-label',
  'id',
  'class',
  'tabindex',
  'checked',
  'disabled',
  'type'
];

export const ALERT_META = {
  note: {
    label: 'Note',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6.25"/><line x1="8" y1="7.2" x2="8" y2="11.2"/><circle cx="8" cy="4.9" r="0.6" fill="currentColor" stroke="none"/></svg>`
  },
  tip: {
    label: 'Tip',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.75 11.5h4.5M6.5 13.5h3M8 2a4.25 4.25 0 0 0-2.45 7.72c.48.35.75.87.75 1.44v.34h3.4v-.34c0-.57.27-1.09.75-1.44A4.25 4.25 0 0 0 8 2Z"/></svg>`
  },
  important: {
    label: 'Important',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.25A1.25 1.25 0 0 1 3.75 2h8.5a1.25 1.25 0 0 1 1.25 1.25v7.5A1.25 1.25 0 0 1 12.25 12H6.5l-2.75 2.25V12h-.01A1.25 1.25 0 0 1 2.5 10.75v-7.5Z"/><line x1="8" y1="4.7" x2="8" y2="8.1"/><circle cx="8" cy="10" r="0.6" fill="currentColor" stroke="none"/></svg>`
  },
  warning: {
    label: 'Warning',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.15 2.55a1 1 0 0 1 1.7 0l5.4 9.35A1 1 0 0 1 13.4 13.4H2.6a1 1 0 0 1-.85-1.5l5.4-9.35Z"/><line x1="8" y1="6" x2="8" y2="9.1"/><circle cx="8" cy="11.1" r="0.6" fill="currentColor" stroke="none"/></svg>`
  },
  caution: {
    label: 'Caution',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5.4 2 10.6 2 14 5.4 14 10.6 10.6 14 5.4 14 2 10.6 2 5.4"/><line x1="8" y1="5" x2="8" y2="8.7"/><circle cx="8" cy="10.9" r="0.6" fill="currentColor" stroke="none"/></svg>`
  }
} as const;

function escapeAttr(value: string): string {
  return String(value || '').replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    return map[ch] || ch;
  });
}

function isUnsafeProtocol(url: string): boolean {
  const normalized = url.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
  return /^(javascript|vbscript|data):/i.test(normalized);
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

const emojiExtension = {
  name: 'emoji',
  level: 'inline' as const,
  start(src: string) {
    const idx = src.indexOf(':');
    return idx === -1 ? undefined : idx;
  },
  tokenizer(src: string) {
    const m = /^:([a-zA-Z0-9_+-]+):/.exec(src);
    if (!m) return undefined;
    const key = m[1].toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(emojiMap, key)) return undefined;
    return {
      type: 'emoji',
      raw: m[0],
      text: key
    };
  },
  renderer(token: Tokens.Generic) {
    return (emojiMap as Record<string, string>)[String(token.text).toLowerCase()] || token.raw;
  }
};

export function renderMarkdownToHtml(markdown: string, options: MarkdownRenderOptions = {}): string {
  const tableStyle: TableStyle = options.tableStyle || 'unified';
  const source = replaceTocMarker(markdown || '');
  const processor = new Marked({
    gfm: true,
    breaks: options.breaks !== false,
    pedantic: false
  });

  processor.use(markedFootnote());

  const usedHeadingSlugs = new Map<string, number>();
  const renderer = {
    heading(this: unknown, content: string, level: number, raw?: string) {
      const plain = stripInlineMarkdown(raw && typeof raw === 'string' ? raw : stripTags(content));
      const base = slugifyHeading(plain);
      let id = '';
      if (base) {
        const seen = usedHeadingSlugs.get(base) ?? 0;
        id = seen === 0 ? base : `${base}-${seen}`;
        usedHeadingSlugs.set(base, seen + 1);
      }
      const idAttr = id ? ` id="${escapeAttr(id)}"` : '';
      return `<h${level}${idAttr}>${content}</h${level}>\n`;
    },
    link(href: string, title: string | null | undefined, text: string): string {
      const rawHref = typeof href === 'string' ? href.trim() : '';
      if (!rawHref || isUnsafeProtocol(rawHref)) {
        return `<span>${text}</span>`;
      }
      const safeHref = escapeAttr(rawHref);
      const titleAttr = title ? ` title="${escapeAttr(title)}"` : '';
      if (rawHref.startsWith('#')) {
        return `<a href="${safeHref}"${titleAttr}>${text}</a>`;
      }
      if (!/^https?:\/\//i.test(rawHref) && !/^mailto:/i.test(rawHref)) {
        return `<a href="${safeHref}" class="workspace-link" data-href="${safeHref}"${titleAttr}>${text}</a>`;
      }
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer"${titleAttr}>${text}</a>`;
    },
    blockquote(quote: string): string {
      const alertRegex = /^\s*<p>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s*<br\s*\/?>|\s*\n|\s+)?([\s\S]*?)<\/p>([\s\S]*)$/i;
      const match = quote.match(alertRegex);
      if (match) {
        const kind = match[1].toLowerCase() as keyof typeof ALERT_META;
        const meta = ALERT_META[kind];
        const firstPara = match[2].trim() ? `<p>${match[2].trim()}</p>` : '';
        const body = `${firstPara}${match[3] || ''}`;
        return `<div class="alert-callout alert-${kind}"><div class="alert-title">${meta.icon}<span>${meta.label}</span></div><div class="alert-body">${body}</div></div>\n`;
      }
      return `<blockquote>\n${quote}</blockquote>\n`;
    },
    listitem(text: string, task: boolean, checked: boolean | undefined): string {
      void checked;
      if (task) {
        return `<li class="task-list-item">${text}</li>\n`;
      }
      return `<li>${text}</li>\n`;
    },
    checkbox(checked: boolean): string {
      return `<input class="task-list-item-checkbox" type="checkbox" ${checked ? 'checked="" ' : ''}disabled="">`;
    },
    table(this: unknown, header: string, body: string): string {
      const columnCount = (header.match(/<th\b/g) || []).length;
      const wide = columnCount > 4;
      const classes = ['md-table-frame'];
      if (tableStyle !== 'unified') classes.push(`md-table-style-${tableStyle}`);
      if (wide) classes.push('md-table-wide');
      const tableBody = body ? `<tbody>${body}</tbody>` : '';
      const styleAttr = tableStyle !== 'unified' ? ` data-table-style="${tableStyle}"` : '';
      return (
        `<div class="${classes.join(' ')}"${styleAttr}>\n` +
        `<div class="md-table-scroll" role="region" aria-label="Table" tabindex="0">\n` +
        `<table>\n<thead>\n${header}</thead>\n${tableBody}</table>\n` +
        `</div>\n</div>\n`
      );
    }
  };

  processor.use({ renderer, extensions: [emojiExtension as never] });
  return processor.parse(source) as string;
}
