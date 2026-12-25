import { LitElement, html, type TemplateResult } from 'lit';
import { formatDocument } from '../../../core/src/domain/markdown/format-document';
import { parseStructuredContent, detectStructuredFormat } from '../../../core/src/domain/openapi/structured-document';
import { showToast } from './toast';
import type { WorkspaceFile } from '../../../core/src/types/workspace';
import './yaml-json-viewer.css';

function typeOfValue(value: unknown): 'string' | 'number' | 'boolean' | 'null' | 'object' | 'array' {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  const t = typeof value;
  if (t === 'string' || t === 'number' || t === 'boolean') return t;
  return 'object';
}

function primitiveText(value: unknown): string {
  const type = typeOfValue(value);
  if (type === 'null') return 'null';
  if (type === 'string') return JSON.stringify(value);
  return String(value);
}

function matches(value: unknown, keyLabel: string, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  if (keyLabel.toLowerCase().includes(q)) return true;
  if (value === null || typeof value !== 'object') {
    return String(value ?? 'null').toLowerCase().includes(q);
  }
  if (Array.isArray(value)) return value.some((item, idx) => matches(item, String(idx), q));
  return Object.entries(value as Record<string, unknown>).some(([k, v]) => matches(v, k, q));
}

function filterValue(value: unknown, keyLabel: string, query: string): unknown {
  if (!query) return value;
  const q = query.toLowerCase();
  if (keyLabel.toLowerCase().includes(q)) return value;
  if (value === null || typeof value !== 'object') {
    return String(value ?? 'null').toLowerCase().includes(q) ? value : undefined;
  }
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    value.forEach((item, idx) => {
      const filtered = filterValue(item, String(idx), q);
      if (filtered !== undefined) out.push(filtered);
    });
    return out.length > 0 ? out : undefined;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const filtered = filterValue(v, k, q);
    if (filtered !== undefined) out[k] = filtered;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export class YamlJsonViewer extends LitElement {
  static properties = {
    activeFile: { type: Object },
    files: { type: Array },
    theme: { type: String },
    filter: { type: String }
  };

  activeFile: WorkspaceFile | null;
  files: WorkspaceFile[];
  theme: string;
  filter: string;

  createRenderRoot(): this {
    return this; // Light DOM for shared print/export/scroll-sync hooks
  }

  constructor() {
    super();
    this.activeFile = null;
    this.files = [];
    this.theme = 'light';
    this.filter = '';
  }

  setFilter(query: string): void {
    if (this.filter === query) return;
    this.filter = query;
    this.requestUpdate();
  }

  resetView(): void {
    this.filter = '';
    this.requestUpdate();
  }

  expandAll(): void {
    this.querySelectorAll<HTMLDetailsElement>('details.yjv-node').forEach((d) => {
      d.open = true;
    });
  }

  collapseAll(): void {
    this.querySelectorAll<HTMLDetailsElement>('details.yjv-node').forEach((d) => {
      d.open = false;
    });
  }

  async copyFormatted(): Promise<void> {
    if (!this.activeFile) return;
    const formatted = formatDocument(this.activeFile.path, this.activeFile.content);
    const text = formatted.error ? this.activeFile.content : formatted.content;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied formatted content', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Copy failed', 'error');
    }
  }

  private renderPrimitive(keyLabel: string | null, value: unknown, isIndex = false): TemplateResult {
    const type = typeOfValue(value);
    return html`
      <div class="yjv-row">
        ${keyLabel !== null
          ? html`<span class="${isIndex ? 'yjv-index' : 'yjv-key'}">${keyLabel}</span><span class="yjv-punct">:</span>`
          : ''}
        <span class="yjv-value yjv-${type}">${primitiveText(value)}</span>
      </div>
    `;
  }

  private renderNode(
    value: unknown,
    keyLabel: string | null,
    depth: number,
    isIndex = false
  ): TemplateResult | null {
    const type = typeOfValue(value);
    if (type !== 'object' && type !== 'array') {
      return this.renderPrimitive(keyLabel, value, isIndex);
    }

    const entries: Array<[string, unknown]> = Array.isArray(value)
      ? value.map((item, idx) => [String(idx), item])
      : Object.entries(value as Record<string, unknown>);

    const keyMarkup = keyLabel !== null
      ? html`<span class="${isIndex ? 'yjv-index' : 'yjv-key'}">${keyLabel}</span><span class="yjv-punct">:</span>`
      : '';

    if (entries.length === 0) {
      return html`
        <div class="yjv-row">
          ${keyMarkup}
          <span class="yjv-empty">${type === 'array' ? '[]' : '{}'}</span>
        </div>
      `;
    }

    const summaryLabel = type === 'array'
      ? `[${entries.length} item${entries.length === 1 ? '' : 's'}]`
      : `{${entries.length} key${entries.length === 1 ? '' : 's'}}`;

    return html`
      <details class="yjv-node" open data-depth=${depth}>
        <summary>
          ${keyMarkup}
          <span class="yjv-count">${summaryLabel}</span>
        </summary>
        <div class="yjv-children">
          ${entries.map(([k, v]) => this.renderNode(v, Array.isArray(value) ? k : k, depth + 1, Array.isArray(value)))}
        </div>
      </details>
    `;
  }

  render() {
    if (!this.activeFile) {
      return html`
        <div class="yaml-json-viewer-host">
          <div class="yjv-viewer">
            <div class="yjv-empty-state">No active preview. Select a YAML or JSON file.</div>
          </div>
        </div>
      `;
    }

    const content = this.activeFile.content;
    const format = detectStructuredFormat(this.activeFile.path, content);
    const parsed = parseStructuredContent(this.activeFile.path, content);
    const formatted = formatDocument(this.activeFile.path, content);
    const rawText = formatted.error ? content : formatted.content;
    const query = this.filter.trim();
    const filtered = parsed.ok && query ? filterValue(parsed.data, '', query) : parsed.data;
    return html`
      <div class="yaml-json-viewer-host">
        <div class="yjv-viewer">
          ${!parsed.ok
            ? html`
                <div class="yjv-error">
                  <div class="yjv-error-title">Invalid ${format.toUpperCase()}</div>
                  <div class="yjv-error-message">${parsed.error || 'Unable to parse document.'}</div>
                </div>
              `
            : ''}

          ${!content.trim()
            ? html`<div class="yjv-empty-state">This file is empty.</div>`
            : !parsed.ok
              ? html`<pre class="yjv-raw"><code>${rawText}</code></pre>`
              : html`
                  <div class="yjv-tree yaml-json-content">
                    ${filtered === undefined
                      ? html`<div class="yjv-empty-state">No keys or values match "${query}".</div>`
                      : filtered !== null && typeof filtered === 'object'
                        ? html`<div class="yjv-children yjv-root">${this.renderNode(filtered, null, 0)}</div>`
                        : this.renderPrimitive(null, filtered)
                    }
                  </div>
                `}
        </div>
      </div>
    `;
  }
}

customElements.define('yaml-json-viewer', YamlJsonViewer);
