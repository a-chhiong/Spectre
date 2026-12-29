import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  postMessage: vi.fn(async () => true),
  reveal: vi.fn(),
  disposePanel: vi.fn(),
  messageHandler: null as null | ((msg: Record<string, unknown>) => void),
  createWebviewPanel: vi.fn()
}));

vi.mock('vscode', () => {
  const disposable = () => ({ dispose: () => {} });
  return {
    window: {
      activeTextEditor: undefined,
      activeColorTheme: { kind: 2 },
      onDidChangeActiveColorTheme: vi.fn(() => disposable()),
      createWebviewPanel: mocks.createWebviewPanel
    },
    workspace: {
      workspaceFolders: [{ uri: { fsPath: 'C:/repo' } }],
      getWorkspaceFolder: () => undefined,
      getConfiguration: () => ({ get: (_key: string, fallback?: unknown) => fallback })
    },
    ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 },
    ViewColumn: { Active: -1, One: 1 },
    Uri: {
      joinPath: (...parts: Array<{ fsPath?: string } | string>) => ({
        fsPath: parts.map((p) => (typeof p === 'string' ? p : p.fsPath ?? '')).join('/'),
        toString: () => parts.map((p) => (typeof p === 'string' ? p : p.fsPath ?? '')).join('/')
      }),
      file: (fsPath: string) => ({ fsPath })
    }
  };
});

vi.mock('../src/host/gitRunner', () => ({
  runHostGit: vi.fn(async () => ({ stdout: '', stderr: '', exitCode: 0, durationMs: 1 })),
  openHostGitTerminal: vi.fn(),
  validateHostGitArgs: vi.fn(() => ({ readOnly: true, error: null }))
}));

import { GitPanel } from '../src/host/gitPanel';

describe('GitPanel host bridge', () => {
  beforeEach(() => {
    mocks.postMessage.mockClear();
    mocks.reveal.mockClear();
    mocks.messageHandler = null;
    GitPanel.setMutationListener(undefined);
    mocks.createWebviewPanel.mockImplementation(() => ({
      webview: {
        html: '',
        cspSource: 'vscode-resource:',
        asWebviewUri: (uri: unknown) => uri,
        onDidReceiveMessage: (cb: (msg: Record<string, unknown>) => void) => {
          mocks.messageHandler = cb;
          return { dispose: () => {} };
        },
        postMessage: mocks.postMessage
      },
      onDidChangeViewState: () => ({ dispose: () => {} }),
      onDidDispose: () => ({ dispose: () => {} }),
      reveal: mocks.reveal,
      dispose: mocks.disposePanel
    }));
  });

  it('queues host messages until the git webview reports ready and tracks selection', async () => {
    const panel = GitPanel.createOrShow({ fsPath: 'C:/ext' } as never);
    expect(panel).toBeDefined();
    expect(GitPanel.current).toBe(panel);

    panel!.post({ type: 'git-select-commit', sha: 'abc1234' });
    expect(mocks.postMessage).not.toHaveBeenCalled();

    mocks.messageHandler?.({ type: 'git-ready' });
    expect(mocks.postMessage).toHaveBeenCalledWith({ type: 'git-select-commit', sha: 'abc1234' });

    mocks.messageHandler?.({ type: 'git-selection', selection: { view: 'changes', file: 'a.ts' } });
    expect(panel!.lastSelection).toEqual({ view: 'changes', file: 'a.ts' });

    GitPanel.notifyRefresh();
    expect(mocks.postMessage).toHaveBeenCalledWith({ type: 'git-refresh' });

    const listener = vi.fn();
    GitPanel.setMutationListener(listener);
    mocks.messageHandler?.({ type: 'git-refresh-request' });
    expect(listener).toHaveBeenCalledTimes(1);

    panel!.dispose();
    expect(GitPanel.current).toBeUndefined();
  });
});
