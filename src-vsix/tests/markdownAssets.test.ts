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

function docUriFor(fsPath: string): Parameters<typeof rewriteMarkdownAssets>[1] {
  return { scheme: 'file', fsPath } as Parameters<typeof rewriteMarkdownAssets>[1];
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
    const content = [
      '![alt](pic.png "title")',
      '![remote](https://example.com/a.png)',
      '<img src="pic.png" alt="x" />',
      '![missing](nope.png)'
    ].join('\n');

    const result = rewriteMarkdownAssets(content, docUriFor(path.join(dir, 'doc.md')), fakeWebview(), []);

    expect(result).toContain('![alt](webview://local/pic.png "title")');
    expect(result).toContain('![remote](https://example.com/a.png)');
    expect(result).toContain('<img src="webview://local/pic.png" alt="x" />');
    expect(result).toContain('![missing](nope.png)');
  });

  it('resolves Windows backslash paths with parentheses and CJK names', () => {
    const dir = createTempDir();
    const drawioDir = path.join(dir, 'drawio');
    fs.mkdirSync(drawioDir);
    const filename = '貴賓室系統架構_CI-網路架構(PRD).webp';
    fs.writeFileSync(path.join(drawioDir, filename), 'x');

    const content = `![arch](drawio\\${filename})`;
    const result = rewriteMarkdownAssets(content, docUriFor(path.join(dir, 'readme.md')), fakeWebview(), []);

    expect(result).toBe(`![arch](webview://local/${filename})`);
  });

  it('rewrites every image in a document without duplicating trailing content', () => {
    const dir = createTempDir();
    const diagramsDir = path.join(dir, 'diagrams');
    fs.mkdirSync(diagramsDir);
    const names = ['topology(PRD).webp', 'topology(SIT).webp', 'topology(UAT).webp'];
    for (const name of names) fs.writeFileSync(path.join(diagramsDir, name), 'x');

    const content = [
      '# Images',
      '',
      ...names.map((name) => `![${name}](diagrams\\${name})`),
      '',
      'Related document: [Infra README](infra\\readme.md)',
      '',
      'The End'
    ].join('\n');

    const result = rewriteMarkdownAssets(content, docUriFor(path.join(dir, 'README.md')), fakeWebview(), []);

    for (const name of names) {
      expect(result).toContain(`![${name}](webview://local/${name})`);
    }
    expect(result.match(/# Images/g)).toHaveLength(1);
    expect(result.match(/The End/g)).toHaveLength(1);
    expect(result.match(/Related document/g)).toHaveLength(1);
  });

  it('preserves angle-bracket destinations when rewriting', () => {
    const dir = createTempDir();
    fs.writeFileSync(path.join(dir, 'pic (1).png'), 'x');
    const result = rewriteMarkdownAssets(
      '![a](<pic (1).png> "title")',
      docUriFor(path.join(dir, 'doc.md')),
      fakeWebview(),
      []
    );
    expect(result).toBe('![a](<webview://local/pic (1).png> "title")');
  });

  it('decodes percent-encoded paths, preserves titles, and handles HTML img tags', () => {
    const dir = createTempDir();
    const docsDir = path.join(dir, 'My Docs');
    fs.mkdirSync(docsDir);
    fs.writeFileSync(path.join(docsDir, 'pic (1).png'), 'x');
    const content = [
      '![a](My%20Docs/pic%20(1).png "title")',
      '<img alt="a" src="My Docs\\pic (1).png" />',
      '```md',
      '![example](My%20Docs/pic%20(1).png)',
      '```',
      '`![inline](My%20Docs/pic%20(1).png)`'
    ].join('\n');

    const result = rewriteMarkdownAssets(content, docUriFor(path.join(dir, 'doc.md')), fakeWebview(), []);

    expect(result).toContain('![a](webview://local/pic (1).png "title")');
    expect(result).toContain('<img alt="a" src="webview://local/pic (1).png" />');
    expect(result).toContain('![example](My%20Docs/pic%20(1).png)');
    expect(result).toContain('`![inline](My%20Docs/pic%20(1).png)`');
  });

  it('rewrites reference-style image definitions with special characters', () => {
    const dir = createTempDir();
    fs.mkdirSync(path.join(dir, 'drawio'));
    fs.writeFileSync(path.join(dir, 'drawio', 'arch(SIT).webp'), 'x');
    const content = '[arch]: drawio\\arch(SIT).webp "Architecture"\n\n![arch][arch]';

    const result = rewriteMarkdownAssets(content, docUriFor(path.join(dir, 'doc.md')), fakeWebview(), []);
    expect(result).toContain('[arch]: webview://local/arch(SIT).webp "Architecture"');
  });

  it('resolves workspace-root relative image paths', () => {
    const root = createTempDir();
    const docsDir = path.join(root, 'docs');
    const assetsDir = path.join(root, 'assets');
    fs.mkdirSync(docsDir);
    fs.mkdirSync(assetsDir);
    fs.writeFileSync(path.join(assetsDir, 'diagram.svg'), '<svg/>');
    const folders = [{ uri: { fsPath: root } }] as unknown as Parameters<
      typeof rewriteMarkdownAssets
    >[3];

    const result = rewriteMarkdownAssets('![d](/assets/diagram.svg)', docUriFor(path.join(docsDir, 'guide.md')), fakeWebview(), folders);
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
