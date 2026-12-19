import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const manifestPath = fileURLToPath(new URL('../package.json', import.meta.url));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
  contributes: {
    commands: { command: string }[];
    customEditors: {
      viewType: string;
      selector: { filenamePattern?: string }[];
      priority?: string;
    }[];
    menus: { 'editor/title': { command: string; when?: string }[] };
  };
};

describe('VSIX manifest coexistence with Markdown Preview Kit', () => {
  it('does not claim standalone PlantUML/Mermaid files as custom editors', () => {
    const editor = manifest.contributes.customEditors.find(
      (entry) => entry.viewType === 'spectre.preview.editor'
    );
    expect(editor).toBeDefined();
    expect(editor?.priority).toBe('option');

    const patterns = editor?.selector.map((entry) => entry.filenamePattern) ?? [];
    for (const pattern of ['*.puml', '*.plantuml', '*.pu', '*.mmd', '*.mermaid']) {
      expect(patterns).not.toContain(pattern);
    }
  });

  it('keeps Spectre preview actions available for standalone diagrams', () => {
    const titleMenu = manifest.contributes.menus['editor/title'].find(
      (entry) => entry.command === 'spectre.openPreview'
    );
    expect(titleMenu?.when).toBeDefined();
    for (const ext of ['puml', 'plantuml', 'pu', 'mmd', 'mermaid']) {
      expect(titleMenu?.when).toContain(ext);
    }
    expect(manifest.contributes.commands.some((entry) => entry.command === 'spectre.openPreview')).toBe(
      true
    );
  });
});
