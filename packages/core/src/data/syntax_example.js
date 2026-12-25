// Default project manifest.
// The canonical files live directly under examples/ so the starter project can
// be opened, previewed, and edited like any other workspace in the repo. Every
// example workspace/template is merged into this single project, which is reused
// by both the web app (IndexedDB) and the Tauri app (physical app-data folder).
import defaultReadme from '../../../../examples/README.md?raw';
import defaultYaml from '../../../../examples/openapi/openapi.yaml?raw';
import defaultMinimalYaml from '../../../../examples/openapi/minimal.yaml?raw';
import userPathYaml from '../../../../examples/openapi/paths/users.yaml?raw';
import userSchemaYaml from '../../../../examples/openapi/components/schemas/user.yaml?raw';
import defaultMermaid from '../../../../examples/mermaid/template.mmd?raw';
import defaultMermaidArchitecture from '../../../../examples/mermaid/architecture.mmd?raw';
import defaultPlantUmlShared from '../../../../examples/plantuml/shared.puml?raw';
import defaultPlantUml from '../../../../examples/plantuml/template.puml?raw';
import defaultPlainYaml from '../../../../examples/data/settings.yaml?raw';
import defaultPlainJson from '../../../../examples/data/sample.json?raw';
import defaultMd from '../../../../examples/markdown/description.md?raw';
import defaultMdGuide from '../../../../examples/markdown/guide.md?raw';
import defaultMdDatabaseGuide from '../../../../examples/markdown/database-guide.md?raw';
import defaultMdShowcase from '../../../../examples/markdown/showcase.md?raw';
import defaultMdSampleMermaid from '../../../../examples/markdown/sample.mmd?raw';
import defaultMdSharedPuml from '../../../../examples/markdown/shared.puml?raw';
import defaultMdTestPuml from '../../../../examples/markdown/測試/sample.puml?raw';
import defaultDbmlEcommerce from '../../../../examples/dbml/ecommerce.dbml?raw';
import defaultDbmlIndex from '../../../../examples/dbml/index.dbml?raw';
import defaultAdrTemplate from '../../../../examples/docs/adr-0001-template.md?raw';
import defaultAdrFlow from '../../../../examples/diagrams/flow.mmd?raw';
import defaultInfraReadme from '../../../../examples/infra/readme.md?raw';
import defaultDiagramPrd from '../../../../examples/diagrams/智慧票務平台_CI-網路拓撲(PRD).webp?inline';
import defaultDiagramSit from '../../../../examples/diagrams/智慧票務平台_CI-網路拓撲(SIT).webp?inline';
import defaultDiagramUat from '../../../../examples/diagrams/智慧票務平台_CI-網路拓撲(UAT).webp?inline';

export const DEFAULT_README = defaultReadme;
export const DEFAULT_YAML = defaultYaml;
export const DEFAULT_OPENAPI_MINIMAL = defaultMinimalYaml;
export const USER_PATH_YAML = userPathYaml;
export const USER_SCHEMA_YAML = userSchemaYaml;
export const DEFAULT_MERMAID = defaultMermaid;
export const DEFAULT_MERMAID_ARCHITECTURE = defaultMermaidArchitecture;
export const DEFAULT_PLANTUML_SHARED = defaultPlantUmlShared;
export const DEFAULT_PLANTUML = defaultPlantUml;
export const DEFAULT_PLAIN_YAML = defaultPlainYaml;
export const DEFAULT_PLAIN_JSON = defaultPlainJson;
export const DEFAULT_MD = defaultMd;
export const DEFAULT_MD_GUIDE = defaultMdGuide;
export const DEFAULT_MD_DATABASE_GUIDE = defaultMdDatabaseGuide;
export const DEFAULT_MD_SHOWCASE = defaultMdShowcase;
export const DEFAULT_MD_SAMPLE_MERMAID = defaultMdSampleMermaid;
export const DEFAULT_MD_SHARED_PUML = defaultMdSharedPuml;
export const DEFAULT_MD_TEST_PUML = defaultMdTestPuml;
export const DEFAULT_DBML_ECOMMERCE = defaultDbmlEcommerce;
export const DEFAULT_DBML_INDEX = defaultDbmlIndex;
export const DEFAULT_ADR_TEMPLATE = defaultAdrTemplate;
export const DEFAULT_ADR_FLOW = defaultAdrFlow;
export const DEFAULT_INFRA_README = defaultInfraReadme;
export const DEFAULT_DIAGRAM_PRD = defaultDiagramPrd;
export const DEFAULT_DIAGRAM_SIT = defaultDiagramSit;
export const DEFAULT_DIAGRAM_UAT = defaultDiagramUat;

const DEFAULT_PROJECT_FILES = [
  ['README.md', DEFAULT_README],
  ['data/sample.json', DEFAULT_PLAIN_JSON],
  ['data/settings.yaml', DEFAULT_PLAIN_YAML],
  ['dbml/ecommerce.dbml', DEFAULT_DBML_ECOMMERCE],
  ['dbml/index.dbml', DEFAULT_DBML_INDEX],
  ['diagrams/flow.mmd', DEFAULT_ADR_FLOW],
  ['diagrams/智慧票務平台_CI-網路拓撲(PRD).webp', DEFAULT_DIAGRAM_PRD],
  ['diagrams/智慧票務平台_CI-網路拓撲(SIT).webp', DEFAULT_DIAGRAM_SIT],
  ['diagrams/智慧票務平台_CI-網路拓撲(UAT).webp', DEFAULT_DIAGRAM_UAT],
  ['docs/adr-0001-template.md', DEFAULT_ADR_TEMPLATE],
  ['infra/readme.md', DEFAULT_INFRA_README],
  ['markdown/database-guide.md', DEFAULT_MD_DATABASE_GUIDE],
  ['markdown/description.md', DEFAULT_MD],
  ['markdown/guide.md', DEFAULT_MD_GUIDE],
  ['markdown/sample.mmd', DEFAULT_MD_SAMPLE_MERMAID],
  ['markdown/shared.puml', DEFAULT_MD_SHARED_PUML],
  ['markdown/showcase.md', DEFAULT_MD_SHOWCASE],
  ['markdown/測試/sample.puml', DEFAULT_MD_TEST_PUML],
  ['mermaid/architecture.mmd', DEFAULT_MERMAID_ARCHITECTURE],
  ['mermaid/template.mmd', DEFAULT_MERMAID],
  ['openapi/components/schemas/user.yaml', USER_SCHEMA_YAML],
  ['openapi/minimal.yaml', DEFAULT_OPENAPI_MINIMAL],
  ['openapi/openapi.yaml', DEFAULT_YAML],
  ['openapi/paths/users.yaml', USER_PATH_YAML],
  ['plantuml/shared.puml', DEFAULT_PLANTUML_SHARED],
  ['plantuml/template.puml', DEFAULT_PLANTUML]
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
