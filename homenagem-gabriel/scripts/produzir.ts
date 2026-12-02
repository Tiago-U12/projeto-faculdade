/**
 * PRODUÇÃO COMPLETA — um comando faz tudo:
 *   node scripts/produzir.ts            (ou: npm run produzir)
 *   node scripts/produzir.ts --previa   (rápida, meia resolução, só para conferir)
 *
 * Etapas: confere os originais → proxies/áudios → trilha original → mixagens
 * → render do vídeo (Remotion) → master, versão para compartilhar, versão sem
 * trilha → capa → validação (ffprobe + decodificação completa + loudness).
 */
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DURACAO_QUADROS, FPS } from '../src/timeline.ts';
import { prepararMidia } from './preparar-midia.ts';
import { mixarTudo } from './audio/mixar.ts';
import { renderizarFilme, renderizarQuadro } from './remotion.ts';
import { ARQUIVOS, validar } from './validar.ts';
import { gerarRelatorio } from './relatorio.ts';
import { ffmpeg, GERADO, log, rodar, SAIDA } from './ferramentas.ts';

const previa = process.argv.includes('--previa');
const refazerTrilha = process.argv.includes('--refazer-trilha');

/** Bitrate de vídeo para caber no limite (MB), descontando o áudio e ~1,5% de contêiner. */
export const bitrateParaCaber = (limiteMb: number, duracao: number, audioKbps: number): number => {
  const bits = limiteMb * 1024 * 1024 * 8 * 0.985;
  return Math.floor(bits / duracao / 1000 - audioKbps);
};

const juntar = (video: string, audio: string, saida: string, audioKbps: number): void => {
  rodar(ffmpeg(), [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', video, '-i', audio,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', `${audioKbps}k`, '-ar', '48000', '-ac', '2',
    '-shortest', '-movflags', '+faststart',
    '-metadata', 'title=Gabriel. — Uma noite para lembrar.',
    saida,
  ]);
};

const compartilhar = (video: string, audio: string, saida: string): void => {
  const duracao = DURACAO_QUADROS / FPS;
  const audioKbps = 160;
  const alvo = Math.min(4200, bitrateParaCaber(45, duracao, audioKbps)); // alvo 45 MB (< 50 MB com folga)
  log(`versão para compartilhar: vídeo ${alvo} kbps + áudio ${audioKbps} kbps (duas passadas)`);
  const passlog = join(tmpdir(), `gabriel-2pass-${process.pid}`);
  const comum = ['-c:v', 'libx264', '-preset', 'slow', '-b:v', `${alvo}k`, '-maxrate', `${Math.round(alvo * 1.6)}k`, '-bufsize', `${alvo * 3}k`, '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-passlogfile', passlog];
  rodar(ffmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', video, ...comum, '-pass', '1', '-an', '-f', 'mp4', '/dev/null']);
  rodar(ffmpeg(), [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-i', audio, '-map', '0:v:0', '-map', '1:a:0', ...comum, '-pass', '2',
    '-c:a', 'aac', '-b:a', `${audioKbps}k`, '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart',
    '-metadata', 'title=Gabriel. — Uma noite para lembrar.', saida,
  ]);
  for (const suf of ['-0.log', '-0.log.mbtree']) if (existsSync(passlog + suf)) rmSync(passlog + suf);
};

/** Capa: renderiza em PNG (sem perdas) e grava o JPEG final em alta qualidade. */
const gerarCapa = async (): Promise<void> => {
  const capaPng = join(GERADO, 'capa.png');
  await renderizarQuadro('Capa', 0, capaPng, {}, 'png');
  rodar(ffmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', capaPng, '-q:v', '2', '-pix_fmt', 'yuvj444p', join(SAIDA, ARQUIVOS.capa)]);
  log(`capa: output/${ARQUIVOS.capa}`);
};

const main = async (): Promise<void> => {
  if (process.argv.includes('--so-capa-e-validacao')) {
    // retoma só o fim da produção (útil se os vídeos já foram gerados)
    await gerarCapa();
    const r = validar();
    gerarRelatorio();
    log('relatório: output/Relatorio_Edicao.md');
    if (r.some((x) => !x.ok)) process.exit(1);
    return;
  }

  const t0 = Date.now();
  mkdirSync(SAIDA, { recursive: true });

  log('1/6 mídia');
  prepararMidia();

  log('2/6 trilha original');
  if (refazerTrilha || !existsSync(join(GERADO, 'trilha.wav'))) {
    await import('./trilha/gerar-trilha.ts');
  } else log('ok (já existe): public/gerado/trilha.wav  — use --refazer-trilha para recompor');

  log('3/6 mixagem');
  mixarTudo();
  if (process.argv.includes('--so-preparar')) {
    log('mídia, trilha e mixagens prontas (use "npx remotion studio src/index.ts" para abrir o estúdio)');
    return;
  }

  log('4/6 render do vídeo (Remotion)');
  const videoSemAudio = join(GERADO, previa ? 'video_previa.mp4' : 'video_master_sem_audio.mp4');
  await renderizarFilme({ saida: videoSemAudio, crf: previa ? 23 : 16, escala: previa ? 0.5 : 1 });

  if (previa) {
    const saida = join(SAIDA, 'Previa_meia_resolucao.mp4');
    juntar(videoSemAudio, join(GERADO, 'mix_com-trilha.wav'), saida, 192);
    log(`prévia pronta: ${saida}`);
    return;
  }

  log('5/6 arquivos finais');
  juntar(videoSemAudio, join(GERADO, 'mix_com-trilha.wav'), join(SAIDA, ARQUIVOS.master), 320);
  juntar(videoSemAudio, join(GERADO, 'mix_sem-trilha.wav'), join(SAIDA, ARQUIVOS.semTrilha), 256);
  compartilhar(videoSemAudio, join(GERADO, 'mix_com-trilha.wav'), join(SAIDA, ARQUIVOS.compartilhar));
  await gerarCapa();

  log('6/6 validação e relatório');
  const r = validar();
  gerarRelatorio();
  log('relatório: output/Relatorio_Edicao.md');
  for (const nome of Object.values(ARQUIVOS)) {
    const arq = join(SAIDA, nome);
    if (existsSync(arq)) log(`  ${nome}: ${(statSync(arq).size / 1024 / 1024).toFixed(1)} MB`);
  }
  log(`concluído em ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  if (r.some((x) => !x.ok)) process.exit(1);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
