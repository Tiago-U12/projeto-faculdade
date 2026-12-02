/**
 * Configuração do Remotion para o Studio/CLI (npx remotion studio).
 * A renderização final é feita por scripts/produzir.ts, que usa a API do
 * @remotion/renderer com as mesmas opções.
 */
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setPublicDir('public');
Config.setOverwriteOutput(true);
