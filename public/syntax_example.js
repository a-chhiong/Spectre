// Default project manifest.
// The canonical files live under examples/projects/sample/ so the starter project can
// be opened, previewed, and edited like any other workspace in the repo.
import defaultYaml from '../examples/projects/sample/openapi/openapi.yaml?raw';
import userPathYaml from '../examples/projects/sample/openapi/paths/users.yaml?raw';
import userSchemaYaml from '../examples/projects/sample/openapi/components/schemas/user.yaml?raw';
import defaultMermaid from '../examples/projects/sample/mermaid/template.mmd?raw';
import defaultPlantUmlShared from '../examples/projects/sample/plantuml/shared.puml?raw';
import defaultPlantUml from '../examples/projects/sample/plantuml/template.puml?raw';
import defaultPlainYaml from '../examples/projects/sample/data/settings.yaml?raw';
import defaultPlainJson from '../examples/projects/sample/data/sample.json?raw';
import defaultMd from '../examples/projects/sample/markdown/description.md?raw';
import defaultMdShowcase from '../examples/projects/sample/markdown/showcase.md?raw';
import defaultMdSampleMermaid from '../examples/projects/sample/markdown/sample.mmd?raw';
import defaultMdSharedPuml from '../examples/projects/sample/markdown/shared.puml?raw';
import defaultMdTestPuml from '../examples/projects/sample/markdown/測試/sample.puml?raw';
import defaultDbmlEcommerce from '../examples/projects/sample/dbml/ecommerce.dbml?raw';

export const DEFAULT_YAML = defaultYaml;
export const USER_PATH_YAML = userPathYaml;
export const USER_SCHEMA_YAML = userSchemaYaml;
export const DEFAULT_MERMAID = defaultMermaid;
export const DEFAULT_PLANTUML_SHARED = defaultPlantUmlShared;
export const DEFAULT_PLANTUML = defaultPlantUml;
export const DEFAULT_PLAIN_YAML = defaultPlainYaml;
export const DEFAULT_PLAIN_JSON = defaultPlainJson;
export const DEFAULT_MD = defaultMd;
export const DEFAULT_MD_SHOWCASE = defaultMdShowcase;
export const DEFAULT_MD_SAMPLE_MERMAID = defaultMdSampleMermaid;
export const DEFAULT_MD_SHARED_PUML = defaultMdSharedPuml;
export const DEFAULT_MD_TEST_PUML = defaultMdTestPuml;
export const DEFAULT_DBML_ECOMMERCE = defaultDbmlEcommerce;

const DEFAULT_PROJECT_FILES = [
  ['openapi/openapi.yaml', DEFAULT_YAML],
  ['openapi/paths/users.yaml', USER_PATH_YAML],
  ['openapi/components/schemas/user.yaml', USER_SCHEMA_YAML],
  ['mermaid/template.mmd', DEFAULT_MERMAID],
  ['plantuml/shared.puml', DEFAULT_PLANTUML_SHARED],
  ['plantuml/template.puml', DEFAULT_PLANTUML],
  ['data/settings.yaml', DEFAULT_PLAIN_YAML],
  ['data/sample.json', DEFAULT_PLAIN_JSON],
  ['markdown/description.md', DEFAULT_MD],
  ['markdown/showcase.md', DEFAULT_MD_SHOWCASE],
  ['markdown/sample.mmd', DEFAULT_MD_SAMPLE_MERMAID],
  ['markdown/shared.puml', DEFAULT_MD_SHARED_PUML],
  ['markdown/測試/sample.puml', DEFAULT_MD_TEST_PUML],
  ['dbml/ecommerce.dbml', DEFAULT_DBML_ECOMMERCE]
];

// Default Project folder structure helper function
export function getInitialProjectFiles(key) {
  return DEFAULT_PROJECT_FILES.map(([path, content]) => ({
    projectKey: key,
    path,
    content,
    type: 'file'
  }));
}
