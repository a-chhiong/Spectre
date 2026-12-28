// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../packages/ui/git/git-dialogs';
import type { GitDialogState, SpectreGitDialogs } from '../packages/ui/git/git-dialogs';
import type { GitBranch } from '../packages/core/git/types';
import { DEFAULT_COMMITS, DEFAULT_REMOTES } from './helpers/fake-git-provider';

const BRANCHES: GitBranch[] = [
  {
    name: 'main',
    sha: DEFAULT_COMMITS[0].sha,
    shortSha: DEFAULT_COMMITS[0].shortSha,
    subject: DEFAULT_COMMITS[0].subject,
    isCurrent: true,
    isRemote: false,
    ahead: 0,
    behind: 0,
    diverged: false
  },
  {
    name: 'feat/ui',
    sha: DEFAULT_COMMITS[2].sha,
    shortSha: DEFAULT_COMMITS[2].shortSha,
    subject: DEFAULT_COMMITS[2].subject,
    isCurrent: false,
    isRemote: false,
    ahead: 0,
    behind: 0,
    diverged: false
  }
];

function baseState(overrides: Partial<GitDialogState> = {}): GitDialogState {
  return {
    kind: null,
    currentBranch: 'main',
    branches: BRANCHES,
    commits: DEFAULT_COMMITS,
    remotes: DEFAULT_REMOTES,
    ...overrides
  };
}

async function mountDialog(state: Partial<GitDialogState>): Promise<SpectreGitDialogs> {
  const el = document.createElement('spectre-git-dialogs') as SpectreGitDialogs;
  el.state = baseState(state);
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

function submitForm(el: SpectreGitDialogs): void {
  const form = el.renderRoot.querySelector('form')!;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function setInput(el: SpectreGitDialogs, selector: string, value: string): HTMLInputElement {
  const input = el.renderRoot.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input;
}

function setCheckbox(el: SpectreGitDialogs, index: number, checked: boolean): void {
  const boxes = el.renderRoot.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  const box = boxes[index];
  box.checked = checked;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}

function pressSubmit(el: SpectreGitDialogs): void {
  const btn = el.renderRoot.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  btn.click();
}

describe('Git dialogs', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('opens the native dialog when kind is set, applies error callout, and closes via cancel/backdrop/close button', async () => {
    const el = await mountDialog({ kind: 'tag', error: 'boom failure' });
    const dlg = el.renderRoot.querySelector<HTMLDialogElement>('dialog.git-dlg')!;
    expect(dlg.hasAttribute('open')).toBe(true);
    expect(el.renderRoot.querySelector('.callout')?.textContent).toContain('boom failure');

    let closes = 0;
    el.addEventListener('dialog-close', () => { closes++; });
    (el.renderRoot.querySelector('button[aria-label="Close dialog"]') as HTMLButtonElement).click();
    expect(closes).toBe(1);
    (Array.from(el.renderRoot.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cancel') as HTMLButtonElement).click();
    expect(closes).toBe(2);
    dlg.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(closes).toBe(3);
    dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(closes).toBe(4);

    el.state = baseState({ kind: null });
    await el.updateComplete;
    expect(dlg.hasAttribute('open')).toBe(false);
  });

  it('branch dialog seeds checkout, updates command/label, and submits chosen start ref', async () => {
    const el = await mountDialog({ kind: 'branch', targetSha: DEFAULT_COMMITS[1].sha });
    expect(el.renderRoot.querySelector('.dlg-title')?.textContent).toBe('New Branch');
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git switch -c <name>');
    const submit = el.renderRoot.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.textContent?.trim()).toBe('Create & Checkout');

    setInput(el, '#dlg-branch-name', 'feat/new');
    const select = el.renderRoot.querySelector<HTMLSelectElement>('#dlg-branch-start')!;
    expect(select.value).toBe(DEFAULT_COMMITS[1].sha);
    select.value = DEFAULT_COMMITS[0].sha;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    setCheckbox(el, 0, false);
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git branch feat/new');
    expect(submit.textContent?.trim()).toBe('Create Branch');

    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({
      kind: 'branch',
      name: 'feat/new',
      startRef: DEFAULT_COMMITS[0].sha,
      checkout: false
    });
  });

  it('rename dialog pre-fills branch name and submits old/new names', async () => {
    const el = await mountDialog({ kind: 'rename', branchName: 'feat/ui' });
    const input = el.renderRoot.querySelector<HTMLInputElement>('#dlg-rename-name')!;
    expect(input.value).toBe('feat/ui');
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git branch -m feat/ui feat/ui');
    setInput(el, '#dlg-rename-name', 'feat/renamed');
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git branch -m feat/ui feat/renamed');
    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({ kind: 'rename', oldName: 'feat/ui', newName: 'feat/renamed' });
  });

  it('tag dialog switches command preview for annotated tags and submits target/message', async () => {
    const el = await mountDialog({ kind: 'tag' });
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git tag <tag>');
    setInput(el, '#dlg-tag-name', 'v2.0');
    setInput(el, '#dlg-tag-msg', 'Big release');
    const select = el.renderRoot.querySelector<HTMLSelectElement>('#dlg-tag-target')!;
    select.value = DEFAULT_COMMITS[0].sha;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git tag -a v2.0 -m "..."');

    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({
      kind: 'tag',
      name: 'v2.0',
      targetSha: DEFAULT_COMMITS[0].sha,
      message: 'Big release'
    });
  });

  it('stash dialog toggles include-untracked and submits message', async () => {
    const el = await mountDialog({ kind: 'stash' });
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git stash push --include-untracked');
    setInput(el, '#dlg-stash-msg', 'WIP things');
    setCheckbox(el, 0, false);
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git stash push -m "WIP things"');

    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({ kind: 'stash', message: 'WIP things', includeUntracked: false });
  });

  it('reset dialog defaults to mixed, shows hard-reset danger callout and submits mode', async () => {
    const el = await mountDialog({ kind: 'reset', targetSha: DEFAULT_COMMITS[1].sha });
    expect(el.renderRoot.querySelector('.dlg-title')?.textContent).toBe('Reset Current Branch');
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git reset --mixed 2222222');
    expect(el.renderRoot.querySelector('.callout')).toBeNull();
    const submit = el.renderRoot.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.textContent?.trim()).toBe('Reset');

    const hardRadio = Array.from(el.renderRoot.querySelectorAll<HTMLLabelElement>('.radio-card'))
      .find((label) => label.textContent?.includes('Hard (--hard)'))!
      .querySelector<HTMLInputElement>('input[type="radio"]')!;
    hardRadio.click();
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.callout')?.textContent).toContain('Hard reset discards');
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git reset --hard 2222222');
    expect(submit.textContent?.trim()).toBe('Hard Reset');
    expect(submit.classList.contains('danger')).toBe(true);

    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({ kind: 'reset', targetSha: DEFAULT_COMMITS[1].sha, mode: 'hard' });
  });

  it('fetch dialog seeds remote, disables remote input for --all, and submits flags', async () => {
    const el = await mountDialog({ kind: 'fetch' });
    const remote = el.renderRoot.querySelector<HTMLInputElement>('#dlg-fetch-remote')!;
    expect(remote.value).toBe('origin');
    // seedDraft sets checkB (prune) true for fetch
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git fetch origin --prune');
    expect(el.renderRoot.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[0].checked).toBe(false);
    expect(el.renderRoot.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[1].checked).toBe(true);

    setInput(el, '#dlg-fetch-remote', 'upstream');
    setCheckbox(el, 0, true);
    await el.updateComplete;
    expect(el.renderRoot.querySelector<HTMLInputElement>('#dlg-fetch-remote')!.disabled).toBe(true);
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe('git fetch --all --prune');

    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({ kind: 'fetch', remote: 'upstream', all: true, prune: true });
  });

  it('pull dialog submits remote/branch with rebase and autostash options', async () => {
    const el = await mountDialog({ kind: 'pull' });
    expect(el.renderRoot.querySelector<HTMLInputElement>('#dlg-pull-branch')!.value).toBe('main');
    setInput(el, '#dlg-pull-remote', 'upstream');
    setInput(el, '#dlg-pull-branch', 'release');
    setCheckbox(el, 0, true);
    setCheckbox(el, 1, true);
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe(
      'git pull --rebase --autostash upstream'
    );
    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({
      kind: 'pull',
      remote: 'upstream',
      branch: 'release',
      rebase: true,
      autostash: true
    });
  });

  it('push dialog pre-fills current branch, warns on force push, and submits flags', async () => {
    const el = await mountDialog({ kind: 'push' });
    expect(el.renderRoot.querySelector<HTMLInputElement>('#dlg-push-branch')!.value).toBe('main');
    const submit = el.renderRoot.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.textContent?.trim()).toBe('Push');
    expect(el.renderRoot.querySelectorAll('.callout')).toHaveLength(0);

    setInput(el, '#dlg-push-branch', 'release');
    setCheckbox(el, 0, true);
    setCheckbox(el, 1, true);
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.callout.warn')?.textContent).toContain('Force push rewrites');
    expect(submit.textContent?.trim()).toBe('Force Push');
    expect(submit.classList.contains('danger')).toBe(true);
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe(
      'git push --force-with-lease origin release && --tags'
    );

    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({
      kind: 'push',
      remote: 'origin',
      branch: 'release',
      forceWithLease: true,
      pushTags: true
    });
  });

  it('clone dialog defaults submodules on and submits URL/dir/branch/flags', async () => {
    const el = await mountDialog({ kind: 'clone' });
    expect(el.renderRoot.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[0].checked).toBe(false);
    expect(el.renderRoot.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[1].checked).toBe(true);
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe(
      'git clone --recurse-submodules <url> <dir>'
    );
    setInput(el, '#dlg-clone-url', 'https://example.com/x.git');
    setInput(el, '#dlg-clone-dir', 'D:/work/x');
    setInput(el, '#dlg-clone-branch', 'main');
    setCheckbox(el, 0, true);
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.cmd-preview')?.textContent).toBe(
      'git clone --depth 1 --recurse-submodules https://example.com/x.git D:/work/x'
    );
    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail).toEqual({
      kind: 'clone',
      url: 'https://example.com/x.git',
      dir: 'D:/work/x',
      branch: 'main',
      shallow: true,
      submodules: true
    });
  });

  it('rebase dialog seeds commits, reorders rows, edits actions, and submits payload', async () => {
    const el = await mountDialog({ kind: 'rebase' });
    expect(el.renderRoot.querySelector('.dlg-title')?.textContent).toBe('Interactive Rebase');
    expect(el.renderRoot.querySelector('dialog')?.classList.contains('wide')).toBe(true);

    // Commits are reversed: oldest first
    const selects = el.renderRoot.querySelectorAll<HTMLSelectElement>('.rebase-row select');
    expect(selects).toHaveLength(3);
    expect(selects[0].getAttribute('aria-label')).toContain('1111111');

    // Change action on first row to squash and drop on third
    selects[0].value = 'squash';
    selects[0].dispatchEvent(new Event('change', { bubbles: true }));
    const updatedSelects = el.renderRoot.querySelectorAll<HTMLSelectElement>('.rebase-row select');
    updatedSelects[2].value = 'drop';
    updatedSelects[2].dispatchEvent(new Event('change', { bubbles: true }));
    await el.updateComplete;
    const rows = el.renderRoot.querySelectorAll('.rebase-row');
    expect(rows[0].querySelector('select')?.value).toBe('squash');
    expect(rows[2].classList.contains('dropped')).toBe(true);

    // Move first row down => order becomes 222, 111, 333
    (rows[0].querySelector('button[aria-label="Move down"]') as HTMLButtonElement).click();
    await el.updateComplete;
    const moved = el.renderRoot.querySelectorAll<HTMLSelectElement>('.rebase-row select');
    expect(moved[0].getAttribute('aria-label')).toContain('2222222');
    expect(moved[1].value).toBe('squash');

    // First row move-up is a no-op
    (el.renderRoot.querySelector('.rebase-row button[aria-label="Move up"]') as HTMLButtonElement).click();
    setInput(el, '#dlg-rebase-base', 'main');

    let detail: any = null;
    el.addEventListener('dialog-submit', (e) => { detail = (e as CustomEvent).detail; });
    pressSubmit(el);
    expect(detail.kind).toBe('rebase');
    expect(detail.baseRef).toBe('main');
    expect(detail.items.map((i: any) => i.sha.slice(0, 1))).toEqual(['2', '1', '3']);
    expect(detail.items[1].action).toBe('squash');
    expect(detail.items[2].action).toBe('drop');
  });
});
