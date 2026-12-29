import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const manifestPath = fileURLToPath(new URL('../package.json', import.meta.url));
const extensionRoot = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
  activationEvents?: string[];
  contributes: {
    commands: { command: string; title: string; category?: string }[];
    keybindings?: { command: string; key: string; mac?: string }[];
    viewsContainers?: { activitybar?: { id: string; title: string; icon: string }[] };
    views?: Record<string, { id: string; name: string }[]>;
    customEditors: {
      viewType: string;
      selector: { filenamePattern?: string }[];
      priority?: string;
    }[];
    menus: {
      'editor/title': { command: string; when?: string }[];
      'scm/title'?: { command: string; group?: string }[];
      'view/title'?: { command: string; when?: string; group?: string }[];
      'explorer/context'?: { command: string; group?: string }[];
    };
    languages?: { id?: string; configuration?: string; extensions?: string[] }[];
    grammars?: {
      language?: string;
      scopeName?: string;
      path?: string;
      injectTo?: string[];
    }[];
    configuration?: {
      properties: Record<string, { default?: unknown; minimum?: number }>;
    };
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

  it('contributes the Check for Updates command and activation event', () => {
    expect(manifest.activationEvents).toContain('onCommand:spectre.checkForUpdates');
    const command = manifest.contributes.commands.find(
      (entry) => entry.command === 'spectre.checkForUpdates'
    );
    expect(command).toBeDefined();
    expect(command?.title).toBe('Check for Updates');
    expect(command?.category).toBe('Spectre');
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

describe('PlantUML/Mermaid syntax highlighting contributions', () => {
  it('ships valid language configurations and TextMate grammars', () => {
    const plantumlLanguage = manifest.contributes.languages?.find((lang) => lang.id === 'plantuml');
    expect(plantumlLanguage?.configuration).toBe('./languages/plantuml/language-configuration.json');
    expect(plantumlLanguage?.extensions).toEqual(
      expect.arrayContaining(['.puml', '.plantuml', '.wsd', '.pu', '.iuml'])
    );

    const plantumlConfig = JSON.parse(
      fs.readFileSync(
        path.join(extensionRoot, 'languages/plantuml/language-configuration.json'),
        'utf8'
      )
    ) as {
      comments?: { lineComment?: string };
      folding?: { markers?: { start?: string; end?: string } };
    };
    expect(plantumlConfig.comments?.lineComment).toBe("'");
    expect(new RegExp(plantumlConfig.folding!.markers!.start!)).toBeInstanceOf(RegExp);
    expect(new RegExp(plantumlConfig.folding!.markers!.end!)).toBeInstanceOf(RegExp);

    const mermaidLanguage = manifest.contributes.languages?.find((lang) => lang.id === 'mermaid');
    expect(mermaidLanguage?.configuration).toBe('./languages/mermaid/language-configuration.json');
    expect(mermaidLanguage?.extensions).toEqual(expect.arrayContaining(['.mmd', '.mermaid']));
    const mermaidConfig = JSON.parse(
      fs.readFileSync(
        path.join(extensionRoot, 'languages/mermaid/language-configuration.json'),
        'utf8'
      )
    ) as { comments?: { lineComment?: string } };
    expect(mermaidConfig.comments?.lineComment).toBe('%%');

    const grammars = manifest.contributes.grammars ?? [];
    expect(grammars).toHaveLength(5);
    for (const grammar of grammars) {
      const fullPath = path.join(extensionRoot, grammar.path!);
      expect(fs.existsSync(fullPath), grammar.path).toBe(true);
      const raw = fs.readFileSync(fullPath, 'utf8');
      if (fullPath.endsWith('.json')) {
        const parsed = JSON.parse(raw) as { scopeName?: string };
        expect(parsed.scopeName).toBe(grammar.scopeName);
      } else {
        expect(raw).toMatch(
          new RegExp(
            `<key>scopeName</key>\\s*<string>${grammar.scopeName!.replace('.', '\\.')}</string>`
          )
        );
      }
    }

    const plantumlInjection = JSON.parse(
      fs.readFileSync(
        path.join(extensionRoot, 'syntaxes/markdown-plantuml.tmLanguage.json'),
        'utf8'
      )
    ) as {
      repository: {
        'plantuml-code-block': {
          patterns: Array<{ patterns: Array<{ include: string }> }>;
        };
      };
    };
    const plantumlIncludes = plantumlInjection.repository['plantuml-code-block'].patterns.flatMap(
      (pattern) => pattern.patterns.map((entry) => entry.include)
    );
    expect(plantumlIncludes).toContain('source.wsd');

    const mermaidInjection = JSON.parse(
      fs.readFileSync(
        path.join(extensionRoot, 'syntaxes/markdown-mermaid.tmLanguage.json'),
        'utf8'
      )
    ) as { injectionSelector?: string; patterns: Array<{ include: string }> };
    expect(mermaidInjection.injectionSelector).toBe('L:text.html.markdown');
    expect(mermaidInjection.patterns.map((entry) => entry.include)).toContain(
      '#mermaid-code-block'
    );
  });

  it('contributes the PlantUML SVG fail-safe setting with the MPK default', () => {
    const property = manifest.contributes.configuration?.properties['spectre.plantuml.maxSvgSize'];
    expect(property?.default).toBe(8192);
    expect(property?.minimum).toBe(0);
  });

  it('attributes the vendored PlantUML and Mermaid grammars', () => {
    const notices = fs.readFileSync(
      path.join(extensionRoot, 'THIRD_PARTY_NOTICES.md'),
      'utf8'
    );
    expect(notices).toContain('Copyright (c) 2016 jebbs');
    expect(notices).toContain('Copyright (c) 2018 Brian Pruitt-Goddard');
    expect(notices).toContain('Copyright (c) 2009-2024, Arnaud Roques');
    expect(notices).toContain('Copyright (c) 2014-2018 Michael Daines');
  });
});

describe('Spectre Git discoverability contributions', () => {
  it('registers SCM/Explorer menus, keybinding, and startup activation without a native sidebar view', () => {
    expect(manifest.activationEvents).toContain('onStartupFinished');
    expect(manifest.activationEvents).toContain('onCommand:spectre.openGit');
    expect(manifest.activationEvents).not.toContain('onView:spectre.gitSidebar');
    expect(manifest.activationEvents).not.toContain('onCommand:spectre.refreshGitSidebar');

    // The native Activity Bar / Git Workspace tree sidebar was removed;
    // Spectre Git lives in the shared Git workspace webview only.
    expect(manifest.contributes.viewsContainers).toBeUndefined();
    expect(manifest.contributes.views).toBeUndefined();
    expect(manifest.contributes.commands.some((c) => c.command === 'spectre.refreshGitSidebar')).toBe(false);
    expect(manifest.contributes.menus['view/title']).toBeUndefined();

    expect(manifest.contributes.commands.some((c) => c.command === 'spectre.openGit')).toBe(true);
    expect(manifest.contributes.menus['scm/title']?.some((m) => m.command === 'spectre.openGit')).toBe(true);
    expect(manifest.contributes.menus['explorer/context']?.some((m) => m.command === 'spectre.openGit')).toBe(true);

    const kb = manifest.contributes.keybindings?.find((k) => k.command === 'spectre.openGit');
    expect(kb?.key).toBe('ctrl+alt+g');
    expect(kb?.mac).toBe('cmd+alt+g');
  });
});
