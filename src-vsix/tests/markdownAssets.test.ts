import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => ({
  Uri: {
    file: (fsPath: string) => ({ scheme: 'file', fsPath, path: fsPath })
  }
}));

import { rewriteMarkdownAssets } from '../src/host/markdownAssets';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spectre-vsix-test-'));
  tempDirs.push(dir);
  return dir;
}

function fakeWebview() {
  return {
    asWebviewUri: (uri: { fsPath: string }) => ({
      toString: () => `webview://local/${path.basename(uri.fsPath)}`
    })
  } as unknown as Parameters<typeof rewriteMarkdownAssets>[2];
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('rewriteMarkdownAssets', () => {
  it('rewrites local markdown and HTML image sources and leaves remote URLs alone', () => {
    const dir = createTempDir();
    fs.writeFileSync(path.join(dir, 'pic.png'), 'x');
    const docUri = { scheme: 'file', fsPath: path.join(dir, 'doc.md') } as Parameters<
      typeof rewriteMarkdownAssets
    >[1];
    const content = [
      '![alt](pic.png "title")',
      '![remote](https://example.com/a.png)',
      '<img src="pic.png" alt="x" />',
      '![missing](nope.png)'
    ].join('\n');

    const result = rewriteMarkdownAssets(content, docUri, fakeWebview(), []);

    expect(result).toContain('![alt](webview://local/pic.png "title")');
    expect(result).toContain('![remote](https://example.com/a.png)');
    expect(result).toContain('<img src="webview://local/pic.png" alt="x" />');
    expect(result).toContain('![missing](nope.png)');
  });

  it('resolves workspace-root relative image paths', () => {
    const root = createTempDir();
    const docsDir = path.join(root, 'docs');
    const assetsDir = path.join(root, 'assets');
    fs.mkdirSync(docsDir);
    fs.mkdirSync(assetsDir);
    fs.writeFileSync(path.join(assetsDir, 'diagram.svg'), '<svg/>');
    const docUri = { scheme: 'file', fsPath: path.join(docsDir, 'guide.md') } as Parameters<
      typeof rewriteMarkdownAssets
    >[1];
    const folders = [{ uri: { fsPath: root } }] as unknown as Parameters<
      typeof rewriteMarkdownAssets
    >[3];

    const result = rewriteMarkdownAssets('![d](/assets/diagram.svg)', docUri, fakeWebview(), folders);
    expect(result).toBe('![d](webview://local/diagram.svg)');
  });

  it('does not touch content for non-file URIs', () => {
    const docUri = { scheme: 'untitled', fsPath: 'Untitled-1' } as Parameters<
      typeof rewriteMarkdownAssets
    >[1];
    const content = '![x](pic.png)';
    expect(rewriteMarkdownAssets(content, docUri, fakeWebview(), [])).toBe(content);
  });
});
