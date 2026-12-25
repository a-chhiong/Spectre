import { describe, expect, it } from 'vitest';
import {
  resolvePlantUmlFences,
  resolvePlantUmlIncludes
} from '../packages/core/src/domain/diagrams/plantuml-includes.js';
import { computeDiagnostics } from '../packages/core/src/domain/markdown/diagnostics.js';

function file(path: string, content: string) {
  return { projectKey: 'p', path, type: 'file' as const, content };
}

describe('resolvePlantUmlIncludes', () => {
  it('inlines nested relative !include files', () => {
    const files = [
      file('diagrams/main.puml', '@startuml\n!include ./defs/common.puml\nactor User\n@enduml\n'),
      file('diagrams/defs/common.puml', '!include ./colors.puml\nboundary "API" as Api\n'),
      file('diagrams/defs/colors.puml', 'skinparam backgroundColor #ffffff\n')
    ];
    const result = resolvePlantUmlIncludes(files[0].content, files[0].path, files);
    expect(result.errors).toEqual([]);
    expect(result.source).toContain('skinparam backgroundColor #ffffff');
    expect(result.source).toContain('boundary "API" as Api');
    expect(result.source).not.toContain('!include');
    expect(result.includedPaths).toEqual(
      expect.arrayContaining(['diagrams/defs/common.puml', 'diagrams/defs/colors.puml'])
    );
  });

  it('detects circular includes and does not recurse forever', () => {
    const files = [
      file('a.puml', '!include ./b.puml\n'),
      file('b.puml', '!include ./a.puml\n')
    ];
    const result = resolvePlantUmlIncludes(files[0].content, 'a.puml', files);
    expect(result.errors.some((e) => e.message.includes('Circular PlantUML include'))).toBe(true);
    expect(result.source.length).toBeLessThan(200);
  });

  it('supports include_once, include_many, includesub and local themes', () => {
    const files = [
      file(
        'main.puml',
        '!include_once ./defs.puml\n!include_once ./defs.puml\n!include_many ./defs.puml\n!includesub ./defs.puml!part\n!theme dusk from ./themes\n'
      ),
      file('defs.puml', 'skinparam shadowing false\n!startsub part\nclass Subpart\n!endsub\n'),
      file('themes/puml-theme-dusk.puml', 'skinparam backgroundColor #1e293b\n')
    ];
    const result = resolvePlantUmlIncludes(files[0].content, 'main.puml', files);
    expect(result.errors).toEqual([]);
    expect(result.source.match(/skinparam shadowing false/g)?.length).toBe(2);
    expect(result.source).toContain('class Subpart');
    expect(result.source).toContain('skinparam backgroundColor #1e293b');
  });

  it('leaves remote and standard-library includes untouched', () => {
    const src = '@startuml\n!include <C4/C4_Container>\n!includeurl https://example.com/x.puml\n@enduml\n';
    const result = resolvePlantUmlIncludes(src, 'main.puml', []);
    expect(result.errors).toEqual([]);
    expect(result.source).toBe(src);
  });

  it('ignores directives inside comments', () => {
    const src = "' !include ./missing.puml\n/' !include ./missing2.puml '/\n!include ./also-missing.puml\n";
    const result = resolvePlantUmlIncludes(src, 'main.puml', []);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].message).toContain('also-missing.puml');
  });
});

describe('resolvePlantUmlFences and diagnostics', () => {
  it('resolves includes inside plantuml fences while keeping other fences intact', () => {
    const files = [
      file('diagrams/defs.puml', 'class Shared\n'),
      file('doc.md', '# Doc\n\n```plantuml\n@startuml\n!include ./diagrams/defs.puml\n@enduml\n```\n\n```js\n!include ./not-resolved.js\n```\n')
    ];
    const resolved = resolvePlantUmlFences(files[1].content, 'doc.md', files);
    expect(resolved).toContain('class Shared');
    expect(resolved).toContain('!include ./not-resolved.js');
    const detail = computeDiagnostics('doc.md', files[1].content, files);
    expect(detail.some((d) => d.source === 'plantuml')).toBe(false);
  });

  it('reports missing includes in standalone .puml files', () => {
    const files = [file('main.puml', '!include ./nope.puml\n')];
    const diags = computeDiagnostics('main.puml', files[0].content, files);
    expect(diags.some((d) => d.message.includes('PlantUML include not found'))).toBe(true);
  });

  it('maps missing include errors inside markdown fences to markdown lines', () => {
    const md = 'line1\n\n```plantuml\n@startuml\n!include ./missing.puml\n@enduml\n```\n';
    const diags = computeDiagnostics('doc.md', md, []);
    expect(diags[0].message).toContain('PlantUML include not found');
    const line = md.slice(0, diags[0].from).split('\n').length;
    expect(line).toBe(5);
  });
});
