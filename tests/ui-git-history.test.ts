// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../packages/ui/git/git-history-view';
import type { SpectreGitHistory } from '../packages/ui/git/git-history-view';
import { DEFAULT_COMMITS, makeBlame } from './helpers/fake-git-provider';

async function mount(
  props: Partial<Pick<SpectreGitHistory, 'path' | 'history' | 'blame' | 'mode'>> = {}
): Promise<SpectreGitHistory> {
  const el = document.createElement('spectre-git-history') as SpectreGitHistory;
  el.path = props.path ?? 'src/app.ts';
  el.history = props.history ?? DEFAULT_COMMITS.slice(0, 2);
  el.blame = props.blame ?? makeBlame();
  el.mode = props.mode ?? 'history';
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

describe('Git history & blame view', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders file history rows, emits commit selection, and emits history-back', async () => {
    const el = await mount();
    expect(el.renderRoot.querySelector('.strip .mono')?.textContent?.trim()).toBe('src/app.ts');
    const rows = el.renderRoot.querySelectorAll<HTMLElement>('.hist-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain(DEFAULT_COMMITS[0].shortSha);
    expect(rows[0].textContent).toContain('feat: latest work');
    expect(rows[0].textContent).toContain('Alice Dev');

    let opened: string | null = null;
    el.addEventListener('history-open-commit', (e) => {
      opened = (e as CustomEvent<{ sha: string }>).detail.sha;
    });
    rows[1].click();
    expect(opened).toBe(DEFAULT_COMMITS[1].sha);

    let backs = 0;
    el.addEventListener('history-back', () => { backs++; });
    (el.renderRoot.querySelector('button[aria-label="Back to Local Changes"]') as HTMLButtonElement).click();
    expect(backs).toBe(1);
  });

  it('shows empty history state when no commits exist', async () => {
    const el = await mount({ history: [] });
    expect(el.renderRoot.querySelectorAll('.hist-row')).toHaveLength(0);
    expect(el.renderRoot.textContent).toContain('No commit history found for this file.');
    expect(el.renderRoot.querySelector('[role="tab"]')?.textContent).toContain('History (0)');
  });

  it('switches to blame tab, renders grouped gutter labels, and emits commit on gutter click', async () => {
    const el = await mount({ mode: 'history' });
    const tabs = el.renderRoot.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');

    tabs[1].click();
    await el.updateComplete;
    expect(tabs[0].getAttribute('aria-selected')).toBe('false');
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');

    const rows = el.renderRoot.querySelectorAll<HTMLElement>('.blame-row');
    expect(rows).toHaveLength(2);
    const gutters = el.renderRoot.querySelectorAll<HTMLButtonElement>('.blame-gutter');
    expect(gutters[0].classList.contains('group-start')).toBe(true);
    expect(gutters[0].textContent).toContain(DEFAULT_COMMITS[1].shortSha);
    expect(gutters[0].textContent).toContain('Bob Ops');
    expect(gutters[1].classList.contains('group-start')).toBe(false);
    expect(rows[0].querySelector('.blame-code')?.textContent).toBe('line one');
    expect(rows[1].querySelector('.blame-ln')?.textContent).toBe('2');

    let opened: string | null = null;
    el.addEventListener('history-open-commit', (e) => {
      opened = (e as CustomEvent<{ sha: string }>).detail.sha;
    });
    gutters[0].click();
    expect(opened).toBe(DEFAULT_COMMITS[1].sha);
  });

  it('shows empty blame state and honors initial mode prop', async () => {
    const el = await mount({ mode: 'blame', blame: [] });
    expect(el.renderRoot.textContent).toContain('Blame data unavailable for this file.');
    el.mode = 'history';
    await el.updateComplete;
    expect(el.renderRoot.textContent).toContain('History (2)');
  });
});
