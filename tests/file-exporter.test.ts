import { describe, expect, it } from 'vitest';
import { getExportFilename } from '../src/utils/file-exporter.js';

describe('getExportFilename', () => {
  it('sanitizes project name and active file name', () => {
    const activeFile = { path: 'docs/My Spec.md' };
    expect(getExportFilename('My Project!', activeFile, '-preview.html')).toBe(
      'my_project_my_spec-preview.html'
    );
  });

  it('prefers the export scope when provided', () => {
    const activeFile = { path: 'docs/My Spec.md' };
    expect(getExportFilename('Demo', activeFile, '.html', 'public.users')).toBe(
      'demo_public_users.html'
    );
  });

  it('falls back to the project name alone', () => {
    expect(getExportFilename('', null, '-diagram.svg')).toBe('project-diagram.svg');
  });
});
