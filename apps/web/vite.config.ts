import { fileURLToPath } from 'node:url';
import { createSpectreAppConfig } from '../../tooling/vite/preset.mjs';

const appRoot = fileURLToPath(new URL('.', import.meta.url));

export default createSpectreAppConfig(appRoot);
