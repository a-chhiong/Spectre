import { describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => ({
  window: { activeTextEditor: undefined },
  workspace: {
    getWorkspaceFolder: vi.fn(),
    workspaceFolders: undefined
  }
}));

import {
  getWorkspaceGitSummary,
  parseWorkspaceGitStatus,
  resolveActiveWorkspaceCwd
} from '../src/host/gitStatus';

describe('VS Code workspace Git status summary', () => {
  it('parses porcelain v2 branch, sync counts, and dirty entries', () => {
    const raw = [
      '# branch.oid 1234567',
      '# branch.head main',
      '# branch.ab +2 -1',
      '1 .M N... 100644 100644 100644 abc abc src/app.ts',
      '2 R. N... 100644 100644 100644 abc abc R100 docs/new.md\tdocs/old.md',
      'u UU N... 100644 100644 100644 abc abc def conflict.ts',
      '? temp.txt',
      ''
    ].join('\n');
    expect(parseWorkspaceGitStatus(raw)).toEqual({
      branch: 'main',
      detached: false,
      ahead: 2,
      behind: 1,
      dirtyCount: 4
    });
  });

  it('handles detached HEAD and initial repositories', () => {
    expect(parseWorkspaceGitStatus('# branch.head (detached)\n# branch.ab +0 -0\n')).toEqual({
      branch: '',
      detached: true,
      ahead: 0,
      behind: 0,
      dirtyCount: 0
    });
    expect(parseWorkspaceGitStatus('# branch.head (initial)\n')).toEqual({
      branch: 'main',
      detached: false,
      ahead: 0,
      behind: 0,
      dirtyCount: 0
    });
  });

  it('returns an empty summary when no workspace folder is open', async () => {
    expect(resolveActiveWorkspaceCwd()).toBeNull();
    await expect(getWorkspaceGitSummary()).resolves.toEqual({
      hasFolder: false,
      isRepo: false,
      branch: '',
      detached: false,
      ahead: 0,
      behind: 0,
      dirtyCount: 0
    });
  });
});
