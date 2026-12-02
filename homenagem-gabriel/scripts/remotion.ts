/**
 * Empacotamento e renderização com a API do Remotion (sem CLI interativa).
 */
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition, type RenderMediaOnProgress } from '@remotion/renderer';
import { join } from 'node:path';
import { cpus } from 'node:os';
import { RAIZ, PUBLICO, navegador, log } from './ferramentas.ts';
import type { PropsFilme } from '../src/Filme.tsx';

let pacote: string | null = null;

export const empacotar = async (): Promise<string> => {
  if (pacote) return pacote;
  log('empacotando o projeto Remotion…');
  pacote = await bundle({
    entryPoint: join(RAIZ, 'src', 'index.ts'),
    publicDir: PUBLICO,
    onProgress: () => undefined,
  });
  return pacote;
};

const opcoesComuns = () => {
  const exe = navegador();
  return {
    browserExecutable: exe,
    chromiumOptions: { gl: 'swangle' as const, ignoreCertificateErrors: false },
    logLevel: 'warn' as const,
    timeoutInMilliseconds: 120000,
  };
};

export const renderizarQuadro = async (composicao: 'Filme' | 'Capa', quadro: number, saida: string, props: PropsFilme | Record<string, never> = { audio: 'nenhum' }, formato: 'png' | 'jpeg' = 'jpeg'): Promise<void> => {
  const serveUrl = await empacotar();
  const comp = await selectComposition({ serveUrl, id: composicao, inputProps: props, ...opcoesComuns() });
  await renderStill({
    serveUrl,
    composition: comp,
    frame: quadro,
    output: saida,
    inputProps: props,
    imageFormat: formato,
    ...(formato === 'jpeg' ? { jpegQuality: 94 } : {}),
    ...opcoesComuns(),
  });
};

export type OpcoesVideo = {
  saida: string;
  crf?: number;
  escala?: number;
  quadros?: [number, number];
  concorrencia?: number;
};

export const renderizarFilme = async (o: OpcoesVideo): Promise<void> => {
  const serveUrl = await empacotar();
  const props: PropsFilme = { audio: 'nenhum' };
  const comp = await selectComposition({ serveUrl, id: 'Filme', inputProps: props, ...opcoesComuns() });
  let ultimo = -1;
  const progresso: RenderMediaOnProgress = ({ progress, renderedFrames }) => {
    const p = Math.floor(progress * 20);
    if (p !== ultimo) {
      ultimo = p;
      log(`render ${(progress * 100).toFixed(0)}% (${renderedFrames} quadros)`);
    }
  };
  await renderMedia({
    serveUrl,
    composition: comp,
    codec: 'h264',
    outputLocation: o.saida,
    inputProps: props,
    muted: true,
    crf: o.crf ?? 16,
    x264Preset: 'slow',
    pixelFormat: 'yuv420p',
    colorSpace: 'bt709',
    imageFormat: 'jpeg',
    jpegQuality: 95,
    scale: o.escala ?? 1,
    frameRange: o.quadros ?? null,
    concurrency: o.concorrencia ?? Math.max(1, Math.min(cpus().length, 6)),
    onProgress: progresso,
    ...opcoesComuns(),
  });
};
