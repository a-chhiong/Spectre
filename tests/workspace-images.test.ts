import { describe, expect, it } from 'vitest';
import type { WorkspaceFile } from '../packages/core/src/types/workspace';
import {
  bytesToDataUrl,
  getRasterImageMimeType,
  parseBase64DataUrl
} from '../packages/core/src/domain/shared/image-data';
import { findWorkspaceImageFile, getWorkspaceImageDataUrl } from '../packages/core/src/domain/workspace/workspace-images';

function workspaceFile(path: string, content: string): WorkspaceFile {
  return { projectKey: 'test', path, content, type: 'file' };
}

const imagePath = 'diagrams/智慧票務平台_CI-網路拓撲(SIT).webp';

describe('image data helpers', () => {
  it('round-trips raster image bytes through base64 data URLs', () => {
    expect(getRasterImageMimeType('diagrams/topology(WEBP).webp')).toBe('image/webp');
    expect(getRasterImageMimeType('diagrams/flow.svg')).toBeNull();

    const bytes = new Uint8Array([0, 1, 2, 127, 128, 255]);
    const dataUrl = bytesToDataUrl('image/webp', bytes);
    const parsed = parseBase64DataUrl(dataUrl);
    expect(parsed?.mime).toBe('image/webp');
    expect(Array.from(parsed?.bytes || [])).toEqual(Array.from(bytes));
  });
});

describe('workspace image resolution', () => {
  const dataUrl = 'data:image/webp;base64,UklGRg==';
  const files = [
    workspaceFile('README.md', '# hi'),
    workspaceFile(imagePath, dataUrl),
    workspaceFile('diagrams/flow.mmd', 'flowchart LR')
  ];

  it('resolves Windows backslash, percent-encoded, and CJK image references', () => {
    const title = '智慧票務平台_CI-網路拓撲(SIT).webp';
    expect(findWorkspaceImageFile(files, 'README.md', `diagrams\\${title}`)?.path).toBe(imagePath);
    expect(
      findWorkspaceImageFile(files, 'README.md', `diagrams%5C${encodeURIComponent(title)}`)?.path
    ).toBe(imagePath);
  });

  it('resolves nested and workspace-root relative references', () => {
    expect(
      findWorkspaceImageFile(files, 'infra/readme.md', `../${imagePath}`)?.path
    ).toBe(imagePath);
    expect(findWorkspaceImageFile(files, 'infra/readme.md', `/${imagePath}`)?.path).toBe(imagePath);
  });

  it('ignores remote/data sources and converts workspace images to usable sources', () => {
    expect(findWorkspaceImageFile(files, 'README.md', 'https://example.com/a.webp')).toBeUndefined();
    expect(findWorkspaceImageFile(files, 'README.md', dataUrl)).toBeUndefined();
    const imageFile = findWorkspaceImageFile(files, 'README.md', `diagrams\\智慧票務平台_CI-網路拓撲(SIT).webp`);
    expect(imageFile && getWorkspaceImageDataUrl(imageFile)).toBe(dataUrl);

    const svg = getWorkspaceImageDataUrl(workspaceFile('diagrams/a.svg', '<svg/>'));
    expect(svg).toContain('data:image/svg+xml');
  });
});
