// Default project manifest.
// The canonical files live directly under examples/ so the starter project can
// be opened, previewed, and edited like any other workspace in the repo. Every
// example asset is bundled into this single project, reused by both the web app
// (IndexedDB) and the Tauri app (physical app-data folder).
import defaultReadme from '../../../examples/README.md?raw';

// Data (plain YAML & JSON tree viewer)
import defaultPlainJson from '../../../examples/data/sample.json?raw';
import defaultPlainYaml from '../../../examples/data/settings.yaml?raw';

// DBML (monolithic E-commerce + distributed Smart Ticketing)
import defaultDbmlEcommerce from '../../../examples/dbml/ecommerce.dbml?raw';
import defaultDbmlTicketingIndex from '../../../examples/dbml/ticketing/index.dbml?raw';
import defaultDbmlTicketingIdentity from '../../../examples/dbml/ticketing/identity.dbml?raw';
import defaultDbmlTicketingEvents from '../../../examples/dbml/ticketing/events.dbml?raw';
import defaultDbmlTicketingBookings from '../../../examples/dbml/ticketing/bookings.dbml?raw';

// Diagrams (Mermaid, PlantUML, shared includes, CJK folder include, topology WebP)
import defaultMermaidArchitecture from '../../../examples/diagrams/architecture.mmd?raw';
import defaultMermaidCheckout from '../../../examples/diagrams/checkout-flow.mmd?raw';
import defaultMermaidDecision from '../../../examples/diagrams/decision-flow.mmd?raw';
import defaultPlantUmlBooking from '../../../examples/diagrams/booking-sequence.puml?raw';
import defaultPlantUmlShared from '../../../examples/diagrams/shared/style.puml?raw';
import defaultPlantUmlActors from '../../../examples/diagrams/shared/actors.puml?raw';
import defaultPlantUmlDeployment from '../../../examples/diagrams/測試/deployment.puml?raw';
import defaultDiagramPrd from '../../../examples/diagrams/topology/智慧票務平台_CI-網路拓撲(PRD).webp?inline';
import defaultDiagramSit from '../../../examples/diagrams/topology/智慧票務平台_CI-網路拓撲(SIT).webp?inline';
import defaultDiagramUat from '../../../examples/diagrams/topology/智慧票務平台_CI-網路拓撲(UAT).webp?inline';

// Docs (Markdown guides, embedded OpenAPI descriptions, ADR, runbook, showcase)
import defaultAdrDocsAsCode from '../../../examples/docs/adr-0001-docs-as-code.md?raw';
import defaultMdGuide from '../../../examples/docs/api-guide.md?raw';
import defaultMd from '../../../examples/docs/api-overview.md?raw';
import defaultMdDatabaseGuide from '../../../examples/docs/database-guide.md?raw';
import defaultInfraTopology from '../../../examples/docs/infra-topology.md?raw';
import defaultMdPartnerApi from '../../../examples/docs/partner-api.md?raw';
import defaultMdShowcase from '../../../examples/docs/spectre-showcase.md?raw';

// HTML (rich zero-JS sandboxed preview)
import defaultHtmlOrderConfirmation from '../../../examples/html/order-confirmation.html?raw';

// OpenAPI (Petstore-style hybrid YAML + coexisting JSON)
import defaultYaml from '../../../examples/openapi/openapi.yaml?raw';
import defaultOpenApiJson from '../../../examples/openapi/openapi.json?raw';
import productsPathYaml from '../../../examples/openapi/paths/products.yaml?raw';
import ordersPathYaml from '../../../examples/openapi/paths/orders.yaml?raw';
import usersPathYaml from '../../../examples/openapi/paths/users.yaml?raw';
import productSchemaYaml from '../../../examples/openapi/components/schemas/product.yaml?raw';
import orderSchemaYaml from '../../../examples/openapi/components/schemas/order.yaml?raw';
import userSchemaYaml from '../../../examples/openapi/components/schemas/user.yaml?raw';
import errorSchemaJson from '../../../examples/openapi/components/schemas/error.json?raw';

export const DEFAULT_README = defaultReadme;
export const DEFAULT_PLAIN_JSON = defaultPlainJson;
export const DEFAULT_PLAIN_YAML = defaultPlainYaml;

export const DEFAULT_DBML_ECOMMERCE = defaultDbmlEcommerce;
export const DEFAULT_DBML_TICKETING_INDEX = defaultDbmlTicketingIndex;
export const DEFAULT_DBML_TICKETING_IDENTITY = defaultDbmlTicketingIdentity;
export const DEFAULT_DBML_TICKETING_EVENTS = defaultDbmlTicketingEvents;
export const DEFAULT_DBML_TICKETING_BOOKINGS = defaultDbmlTicketingBookings;

export const DEFAULT_MERMAID_ARCHITECTURE = defaultMermaidArchitecture;
export const DEFAULT_MERMAID_CHECKOUT = defaultMermaidCheckout;
export const DEFAULT_MERMAID_DECISION = defaultMermaidDecision;
export const DEFAULT_PLANTUML_BOOKING = defaultPlantUmlBooking;
export const DEFAULT_PLANTUML_SHARED = defaultPlantUmlShared;
export const DEFAULT_PLANTUML_ACTORS = defaultPlantUmlActors;
export const DEFAULT_PLANTUML_DEPLOYMENT = defaultPlantUmlDeployment;
export const DEFAULT_DIAGRAM_PRD = defaultDiagramPrd;
export const DEFAULT_DIAGRAM_SIT = defaultDiagramSit;
export const DEFAULT_DIAGRAM_UAT = defaultDiagramUat;

export const DEFAULT_ADR_TEMPLATE = defaultAdrDocsAsCode;
export const DEFAULT_MD_GUIDE = defaultMdGuide;
export const DEFAULT_MD = defaultMd;
export const DEFAULT_MD_DATABASE_GUIDE = defaultMdDatabaseGuide;
export const DEFAULT_INFRA_TOPOLOGY = defaultInfraTopology;
export const DEFAULT_MD_PARTNER_API = defaultMdPartnerApi;
export const DEFAULT_MD_SHOWCASE = defaultMdShowcase;

export const DEFAULT_HTML_ORDER_CONFIRMATION = defaultHtmlOrderConfirmation;

export const DEFAULT_YAML = defaultYaml;
export const DEFAULT_OPENAPI_JSON = defaultOpenApiJson;
export const PRODUCTS_PATH_YAML = productsPathYaml;
export const ORDERS_PATH_YAML = ordersPathYaml;
export const USER_PATH_YAML = usersPathYaml;
export const PRODUCT_SCHEMA_YAML = productSchemaYaml;
export const ORDER_SCHEMA_YAML = orderSchemaYaml;
export const USER_SCHEMA_YAML = userSchemaYaml;
export const ERROR_SCHEMA_JSON = errorSchemaJson;

const DEFAULT_PROJECT_FILES = [
  ['README.md', DEFAULT_README],
  ['data/sample.json', DEFAULT_PLAIN_JSON],
  ['data/settings.yaml', DEFAULT_PLAIN_YAML],
  ['dbml/ecommerce.dbml', DEFAULT_DBML_ECOMMERCE],
  ['dbml/ticketing/bookings.dbml', DEFAULT_DBML_TICKETING_BOOKINGS],
  ['dbml/ticketing/events.dbml', DEFAULT_DBML_TICKETING_EVENTS],
  ['dbml/ticketing/identity.dbml', DEFAULT_DBML_TICKETING_IDENTITY],
  ['dbml/ticketing/index.dbml', DEFAULT_DBML_TICKETING_INDEX],
  ['diagrams/architecture.mmd', DEFAULT_MERMAID_ARCHITECTURE],
  ['diagrams/booking-sequence.puml', DEFAULT_PLANTUML_BOOKING],
  ['diagrams/checkout-flow.mmd', DEFAULT_MERMAID_CHECKOUT],
  ['diagrams/decision-flow.mmd', DEFAULT_MERMAID_DECISION],
  ['diagrams/shared/actors.puml', DEFAULT_PLANTUML_ACTORS],
  ['diagrams/shared/style.puml', DEFAULT_PLANTUML_SHARED],
  ['diagrams/topology/智慧票務平台_CI-網路拓撲(PRD).webp', DEFAULT_DIAGRAM_PRD],
  ['diagrams/topology/智慧票務平台_CI-網路拓撲(SIT).webp', DEFAULT_DIAGRAM_SIT],
  ['diagrams/topology/智慧票務平台_CI-網路拓撲(UAT).webp', DEFAULT_DIAGRAM_UAT],
  ['diagrams/測試/deployment.puml', DEFAULT_PLANTUML_DEPLOYMENT],
  ['docs/adr-0001-docs-as-code.md', DEFAULT_ADR_TEMPLATE],
  ['docs/api-guide.md', DEFAULT_MD_GUIDE],
  ['docs/api-overview.md', DEFAULT_MD],
  ['docs/database-guide.md', DEFAULT_MD_DATABASE_GUIDE],
  ['docs/infra-topology.md', DEFAULT_INFRA_TOPOLOGY],
  ['docs/partner-api.md', DEFAULT_MD_PARTNER_API],
  ['docs/spectre-showcase.md', DEFAULT_MD_SHOWCASE],
  ['html/order-confirmation.html', DEFAULT_HTML_ORDER_CONFIRMATION],
  ['openapi/components/schemas/error.json', ERROR_SCHEMA_JSON],
  ['openapi/components/schemas/order.yaml', ORDER_SCHEMA_YAML],
  ['openapi/components/schemas/product.yaml', PRODUCT_SCHEMA_YAML],
  ['openapi/components/schemas/user.yaml', USER_SCHEMA_YAML],
  ['openapi/openapi.json', DEFAULT_OPENAPI_JSON],
  ['openapi/openapi.yaml', DEFAULT_YAML],
  ['openapi/paths/orders.yaml', ORDERS_PATH_YAML],
  ['openapi/paths/products.yaml', PRODUCTS_PATH_YAML],
  ['openapi/paths/users.yaml', USER_PATH_YAML]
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
