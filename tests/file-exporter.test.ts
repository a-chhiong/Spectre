import { describe, expect, it } from 'vitest';
import { getExportFilename } from '../packages/preview/rendering/file-exporter.js';

describe('getExportFilename', () => {
  it('derives the filename from the active document and keeps its casing', () => {
    const activeFile = { path: 'docs/My Spec.md' };
    expect(getExportFilename('My Project!', activeFile, '.html')).toBe('My Spec.html');
  });

  it('preserves Unicode and parenthesized document names', () => {
    const activeFile = { path: 'diagrams/智慧票務平台_CI-網路拓撲(PRD).md' };
    expect(getExportFilename('專案', activeFile, '.html')).toBe(
      '智慧票務平台_CI-網路拓撲(PRD).html'
    );
  });

  it('handles Windows-style active file paths', () => {
    const activeFile = { path: 'infra\\readme.md' };
    expect(getExportFilename('Workspace', activeFile, '.html')).toBe('readme.html');
  });

  it('prefers the export scope when provided', () => {
    const activeFile = { path: 'docs/My Spec.md' };
    expect(getExportFilename('Demo', activeFile, '.html', 'public.users')).toBe(
      'public_users.html'
    );
  });

  it('falls back to the project name alone', () => {
    expect(getExportFilename('', null, '.svg')).toBe('project.svg');
  });
});
