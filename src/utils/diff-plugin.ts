export type DiffLineKind = 'add' | 'del' | 'hunk' | 'context';

function escapeHtml(value: string): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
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

export function classifyDiffLine(line: string): DiffLineKind {
  if (line.startsWith('+')) return 'add';
  if (line.startsWith('-')) return 'del';
  if (line.startsWith('@@')) return 'hunk';
  return 'context';
}

/**
 * Renders a fenced `diff` block with explicit line-level classes so preview
 * and offline HTML export share the same add/remove/hunk treatment without
 * depending on highlight.js.
 */
export function renderDiffBlock(source: string): string {
  const lines = String(source ?? '').replace(/\r?\n$/, '').split(/\r?\n/);
  const rendered = lines
    .map((line) => {
      const kind = classifyDiffLine(line);
      return `<span class="spectre-diff-${kind}">${escapeHtml(line)}</span>`;
    })
    .join('');

  return `<pre class="spectre-diff"><code class="language-diff">${rendered}</code></pre>\n`;
}
