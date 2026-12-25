/// <reference types="vite/client" />

declare module 'swagger-ui-dist/swagger-ui-bundle.js' {
  const SwaggerUI: (config: Record<string, unknown>) => {
    preauthorizeApiKey?: () => void;
  };
  export default SwaggerUI;
}

declare module 'swagger-ui-dist/swagger-ui-bundle.js?raw' {
  const code: string;
  export default code;
}

declare module 'swagger-ui-dist/swagger-ui.css?raw' {
  const css: string;
  export default css;
}

declare module 'markdown-it-emoji/lib/data/full.mjs' {
  const emojis: Record<string, string>;
  export default emojis;
}

declare module 'turndown-plugin-gfm' {
  import type TurndownService from 'turndown';
  export const gfm: TurndownService.Plugin;
  export const tables: TurndownService.Plugin;
  export const strikethrough: TurndownService.Plugin;
  export const taskListItems: TurndownService.Plugin;
}

declare module '*.css?raw' {
  const css: string;
  export default css;
}
