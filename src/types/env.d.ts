/// <reference types="vite/client" />

declare module 'swagger-ui-dist/swagger-ui-bundle.js' {
  const SwaggerUI: (config: Record<string, unknown>) => {
    preauthorizeApiKey?: () => void;
  };
  export default SwaggerUI;
}
