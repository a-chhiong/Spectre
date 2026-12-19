// Default project templates.
// The canonical files live under examples/default/ so the starter project can
// be opened, previewed, and edited like any other workspace in the repo.
import defaultYaml from '../examples/default/openapi/openapi.yaml?raw';
import userPathYaml from '../examples/default/openapi/paths/users.yaml?raw';
import userSchemaYaml from '../examples/default/openapi/components/schemas/user.yaml?raw';
import defaultMermaid from '../examples/default/mermaid/template.mmd?raw';
import defaultPlantUmlShared from '../examples/default/plantuml/shared.puml?raw';
import defaultPlantUml from '../examples/default/plantuml/template.puml?raw';
import defaultPlainYaml from '../examples/default/data/settings.yaml?raw';
import defaultPlainJson from '../examples/default/data/sample.json?raw';
import defaultMd from '../examples/default/markdown/description.md?raw';
import defaultDbmlEcommerce from '../examples/default/dbml/ecommerce.dbml?raw';

export const DEFAULT_YAML = defaultYaml;
export const USER_PATH_YAML = userPathYaml;
export const USER_SCHEMA_YAML = userSchemaYaml;
export const DEFAULT_MERMAID = defaultMermaid;
export const DEFAULT_PLANTUML_SHARED = defaultPlantUmlShared;
export const DEFAULT_PLANTUML = defaultPlantUml;
export const DEFAULT_PLAIN_YAML = defaultPlainYaml;
export const DEFAULT_PLAIN_JSON = defaultPlainJson;
export const DEFAULT_MD = defaultMd;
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
