import { fileURLToPath } from 'node:url';
import { createSpectreAppConfig } from '../../scripts/vite-preset.mjs';

const appRoot = fileURLToPath(new URL('.', import.meta.url));

export default createSpectreAppConfig(appRoot);
