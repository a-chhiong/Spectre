import { Marked, Renderer, type Token, type Tokens } from 'marked';
import markedFootnote from 'marked-footnote';
import emojiMap from 'markdown-it-emoji/lib/data/full.mjs';
import { replaceTocMarker, slugifyHeading, stripInlineMarkdown } from './markdown-toc';
import { renderDiffBlock } from '../shared/diff-plugin';
import { decodeLocalReferencePath } from '../workspace/path-utils';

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
  'data-diagram-kind',
  'data-source',
  'data-table-style',
  'aria-describedby',
  'aria-label',
  'aria-hidden',
  'id',
  'class',
  'tabindex',
  'checked',
  'disabled',
  'type'
];

const ALERT_ICONS = {
  note: 'M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
  tip: 'M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z',
  important:
    'M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  warning:
    'M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  caution:
    'M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
} as const;

function renderAlertIcon(type: keyof typeof ALERT_ICONS): string {
  return `<svg class="markdown-alert-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="${ALERT_ICONS[type]}"></path></svg>`;
}

export const ALERT_META = {
  note: { label: 'Note', icon: renderAlertIcon('note') },
  tip: { label: 'Tip', icon: renderAlertIcon('tip') },
  important: { label: 'Important', icon: renderAlertIcon('important') },
  warning: { label: 'Warning', icon: renderAlertIcon('warning') },
  caution: { label: 'Caution', icon: renderAlertIcon('caution') }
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

  const defaultRenderer = new Renderer();
  const usedHeadingSlugs = new Map<string, number>();
  const renderer = {
    code(this: unknown, code: string, infostring: string | undefined, escaped: boolean) {
      const lang = (infostring || '').trim().split(/\s+/)[0].toLowerCase();
      const encodedSource = escapeAttr(encodeURIComponent(code));
      if (lang === 'mermaid') {
        return `<div class="mermaid" data-diagram-kind="mermaid" data-source="${encodedSource}">Rendering Mermaid\u2026</div>\n`;
      }
      if (lang === 'plantuml' || lang === 'puml') {
        return `<div class="plantuml-svg-container plantuml puml" data-diagram-kind="plantuml" data-source="${encodedSource}">Rendering PlantUML\u2026</div>\n`;
      }
      if (lang === 'diff') {
        return renderDiffBlock(code);
      }
      return defaultRenderer.code(code, infostring, escaped);
    },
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
        // marked percent-encodes destinations (Windows `\` becomes `%5C`).
        // Store a decoded, slash-normalized path for workspace navigation and
        // use an encoded URL for the real href.
        const localHref = decodeLocalReferencePath(rawHref);
        const localAttr = escapeAttr(localHref);
        let safeLocalUrl = localAttr;
        try {
          safeLocalUrl = escapeAttr(encodeURI(localHref));
        } catch {
          // Keep the escaped literal if the destination is malformed.
        }
        return `<a href="${safeLocalUrl}" class="workspace-link" data-href="${localAttr}"${titleAttr}>${text}</a>`;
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
        return (
          `<div class="markdown-alert markdown-alert-${kind}">\n` +
          `<p class="markdown-alert-title">${meta.icon}<span>${meta.label}</span></p>\n` +
          `${body}</div>\n`
        );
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
    list(this: unknown, body: string, ordered: boolean, start: number | ''): string {
      const cls = body.includes('class="task-list-item"') ? ' class="task-list-container"' : '';
      if (ordered) {
        const startAttr =
          typeof start === 'number' && start !== 1 ? ` start="${start}"` : '';
        return `<ol${cls}${startAttr}>\n${body}</ol>\n`;
      }
      return `<ul${cls}>\n${body}</ul>\n`;
    },
    checkbox(checked: boolean): string {
      return `<input class="task-list-item-checkbox" type="checkbox" ${checked ? 'checked="checked" ' : ''}disabled="">`;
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
