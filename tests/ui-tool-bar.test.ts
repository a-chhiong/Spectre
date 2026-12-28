// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ToolBar } from '../packages/ui/tool-bar.js';
import '../packages/ui/tool-bar.js';

async function mountToolbar(
  props: Partial<Pick<ToolBar, 'contentType' | 'viewMode' | 'outlineOpen' | 'filename'>> = {}
): Promise<ToolBar> {
  const el = document.createElement('tool-bar') as ToolBar;
  el.contentType = props.contentType ?? 'markdown';
  el.filename = props.filename ?? 'guide.md';
  el.viewMode = props.viewMode ?? 'document';
  el.outlineOpen = props.outlineOpen ?? false;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

function outlineButton(el: ToolBar): HTMLButtonElement | null {
  return el.shadowRoot!.querySelector<HTMLButtonElement>(
    'button[aria-label="Document outline"], button[aria-label="Table outline"]'
  );
}

describe('tool-bar outline trigger', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('shows an outline toggle for Markdown and dispatches outline-toggle', async () => {
    const el = await mountToolbar({ contentType: 'markdown' });
    const btn = outlineButton(el);
    expect(btn).not.toBeNull();
    expect(btn!.getAttribute('aria-label')).toBe('Document outline');
    expect(btn!.getAttribute('aria-expanded')).toBe('false');
    expect(btn!.classList.contains('active')).toBe(false);

    const toggles = vi.fn();
    el.addEventListener('outline-toggle', toggles);
    btn!.click();
    expect(toggles).toHaveBeenCalledTimes(1);

    el.outlineOpen = true;
    await el.updateComplete;
    expect(outlineButton(el)!.classList.contains('active')).toBe(true);
    expect(outlineButton(el)!.getAttribute('aria-expanded')).toBe('true');
  });

  it('shows a table outline toggle for DBML document view only', async () => {
    const el = await mountToolbar({ contentType: 'dbml', viewMode: 'document' });
    expect(outlineButton(el)?.getAttribute('aria-label')).toBe('Table outline');

    el.viewMode = 'diagram';
    await el.updateComplete;
    expect(outlineButton(el)).toBeNull();

    el.viewMode = 'document';
    await el.updateComplete;
    expect(outlineButton(el)).not.toBeNull();
  });

  it('hides the outline trigger for viewers without document outlines', async () => {
    for (const contentType of ['yaml', 'json', 'html', 'mermaid', 'plantuml', 'swagger']) {
      document.body.innerHTML = '';
      const el = await mountToolbar({ contentType });
      expect(outlineButton(el)).toBeNull();
    }
  });
});
