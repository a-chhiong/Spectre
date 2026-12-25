import { describe, expect, it } from 'vitest';
import { classifyDiffLine, renderDiffBlock } from '../packages/core/src/domain/shared/diff-plugin';
import { renderMarkdownToHtml } from '../packages/core/src/domain/markdown/markdown-render';

describe('diff fence rendering', () => {
  it('marks added, removed, hunk, and context lines', () => {
    const html = renderMarkdownToHtml(
      ['```diff', '- old', '+ new', '@@ -1 +1 @@', ' unchanged', '```'].join('\n')
    );

    expect(html).toContain('<pre class="spectre-diff">');
    expect(html).toContain('<code class="language-diff">');
    expect(html).toContain('<span class="spectre-diff-del">- old</span>');
    expect(html).toContain('<span class="spectre-diff-add">+ new</span>');
    expect(html).toContain('<span class="spectre-diff-hunk">@@ -1 +1 @@</span>');
    expect(html).toContain('<span class="spectre-diff-context"> unchanged</span>');
    expect(html).not.toContain('</span>\n');
  });

  it('escapes HTML in diff lines', () => {
    const html = renderMarkdownToHtml('```diff\n+ <script>alert(1)</script>\n```');

    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('leaves non-diff fences to the regular renderer', () => {
    const html = renderMarkdownToHtml('```typescript\nconst x = 1;\n```');

    expect(html).toContain('language-typescript');
    expect(html).not.toContain('spectre-diff');
  });

  it('normalizes CRLF input and classifies line prefixes directly', () => {
    expect(renderDiffBlock('+ added\r\n- removed\r\n@@ hunk @@\r\n context\r\n')).toBe(
      '<pre class="spectre-diff"><code class="language-diff">' +
        '<span class="spectre-diff-add">+ added</span>' +
        '<span class="spectre-diff-del">- removed</span>' +
        '<span class="spectre-diff-hunk">@@ hunk @@</span>' +
        '<span class="spectre-diff-context"> context</span>' +
        '</code></pre>\n'
    );
    expect(classifyDiffLine('--- a/file')).toBe('del');
    expect(classifyDiffLine('+++ b/file')).toBe('add');
    expect(classifyDiffLine('diff --git a/file b/file')).toBe('context');
  });
});
