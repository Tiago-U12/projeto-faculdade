/**
 * Validação dos arquivos entregues:
 *  - ffprobe: codec, resolução, fps, pixel format, áudio, duração, tamanho;
 *  - decodificação completa (ffmpeg -f null) sem erros;
 *  - "faststart" (átomo moov antes do mdat);
 *  - loudness integrado e pico verdadeiro do áudio final (EBU R128);
 *  - capa: dimensões e formato.
 * Grava output/validacao.json e imprime um resumo.
 *
 * Uso: node scripts/validar.ts
 */
import { existsSync, openSync, readSync, closeSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DURACAO_QUADROS, FPS } from '../src/timeline.ts';
import { ffmpeg, ffprobe, log, rodar, SAIDA } from './ferramentas.ts';

export const ARQUIVOS = {
  master: 'Gabriel_Uma_Noite_Para_Lembrar_Master.mp4',
  compartilhar: 'Gabriel_Uma_Noite_Para_Lembrar_Compartilhar.mp4',
  semTrilha: 'Gabriel_Sem_Trilha_Adicionada.mp4',
  capa: 'Capa_Gabriel.jpg',
};

/** Ordem dos átomos de topo do MP4 (para conferir o faststart). */
const atomosDeTopo = (arq: string): string[] => {
  const fd = openSync(arq, 'r');
  const tam = statSync(arq).size;
  const nomes: string[] = [];
  let pos = 0;
  const cab = Buffer.alloc(16);
  while (pos + 8 <= tam && nomes.length < 32) {
    readSync(fd, cab, 0, 16, pos);
    let t = cab.readUInt32BE(0);
    const nome = cab.toString('ascii', 4, 8);
    if (t === 1) t = Number(cab.readBigUInt64BE(8));
    if (t < 8) break;
    nomes.push(nome);
    pos += t;
  }
  closeSync(fd);
  return nomes;
};

type Resultado = Record<string, unknown> & { arquivo: string; ok: boolean; problemas: string[] };

const validarVideo = (nome: string, limiteMb?: number): Resultado => {
  const arq = join(SAIDA, nome);
  const problemas: string[] = [];
  if (!existsSync(arq)) return { arquivo: nome, ok: false, problemas: ['arquivo ausente'] };
  const info = JSON.parse(rodar(ffprobe(), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', arq]).trim());
  const v = info.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  const a = info.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
  const duracao = parseFloat(info.format.duration);
  const tamanhoMb = statSync(arq).size / (1024 * 1024);
  const esperado = DURACAO_QUADROS / FPS;
  if (v?.codec_name !== 'h264') problemas.push(`vídeo ${v?.codec_name}, esperado h264`);
  if (v?.width !== 1080 || v?.height !== 1920) problemas.push(`resolução ${v?.width}x${v?.height}`);
  if (v?.pix_fmt !== 'yuv420p') problemas.push(`pix_fmt ${v?.pix_fmt}`);
  if (v?.r_frame_rate !== '30/1') problemas.push(`fps ${v?.r_frame_rate}`);
  if (!a || a.codec_name !== 'aac') problemas.push(`áudio ${a?.codec_name ?? 'ausente'}`);
  if (Math.abs(duracao - esperado) > 0.1) problemas.push(`duração ${duracao.toFixed(2)} s (esperado ${esperado.toFixed(2)} s)`);
  if (limiteMb && tamanhoMb > limiteMb) problemas.push(`tamanho ${tamanhoMb.toFixed(1)} MB > ${limiteMb} MB`);
  const atomos = atomosDeTopo(arq);
  const faststart = atomos.indexOf('moov') >= 0 && atomos.indexOf('moov') < atomos.indexOf('mdat');
  if (!faststart) problemas.push(`sem faststart (átomos: ${atomos.join(',')})`);
  // decodificação completa
  const dec = rodar(ffmpeg(), ['-v', 'error', '-i', arq, '-f', 'null', '-']).trim();
  if (dec) problemas.push(`erros na decodificação: ${dec.slice(0, 300)}`);
  // loudness do áudio final
  const r = rodar(ffmpeg(), ['-hide_banner', '-nostats', '-i', arq, '-vn', '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']);
  const resumo = r.slice(r.lastIndexOf('Summary'));
  const lufs = parseFloat(/I:\s+(-?[\d.]+) LUFS/.exec(resumo)?.[1] ?? 'NaN');
  const tp = parseFloat(/True peak:\s+Peak:\s+(-?[\d.]+) dBFS/.exec(resumo)?.[1] ?? 'NaN');
  if (!(tp <= -1.0)) problemas.push(`pico verdadeiro ${tp} dBTP (> -1)`);
  if (!(lufs >= -16.5 && lufs <= -13.5)) problemas.push(`loudness ${lufs} LUFS fora de -14..-16`);
  return {
    arquivo: nome,
    ok: problemas.length === 0,
    problemas,
    duracao: +duracao.toFixed(3),
    quadros: v?.nb_frames ? +v.nb_frames : undefined,
    tamanhoMb: +tamanhoMb.toFixed(2),
    video: `${v?.codec_name} ${v?.profile ?? ''} ${v?.width}x${v?.height} ${v?.r_frame_rate} ${v?.pix_fmt} ${v?.color_space ?? ''}`.trim(),
    bitrateVideoKbps: v?.bit_rate ? Math.round(+v.bit_rate / 1000) : undefined,
    audio: a ? `${a.codec_name} ${a.sample_rate} Hz ${a.channels} canais ${a.bit_rate ? Math.round(+a.bit_rate / 1000) + ' kbps' : ''}`.trim() : 'ausente',
    loudnessLufs: lufs,
    picoVerdadeiroDbtp: tp,
    faststart,
    decodificacaoCompleta: !dec,
  };
};

const validarCapa = (): Resultado => {
  const arq = join(SAIDA, ARQUIVOS.capa);
  if (!existsSync(arq)) return { arquivo: ARQUIVOS.capa, ok: false, problemas: ['arquivo ausente'] };
  const info = JSON.parse(rodar(ffprobe(), ['-v', 'error', '-print_format', 'json', '-show_streams', arq]).trim());
  const s = info.streams[0];
  const problemas: string[] = [];
  if (s.width !== 1080 || s.height !== 1920) problemas.push(`dimensões ${s.width}x${s.height}`);
  if (s.codec_name !== 'mjpeg') problemas.push(`formato ${s.codec_name}`);
  return { arquivo: ARQUIVOS.capa, ok: problemas.length === 0, problemas, dimensoes: `${s.width}x${s.height}`, tamanhoKb: Math.round(statSync(arq).size / 1024) };
};

export const validar = (): Resultado[] => {
  const r = [validarVideo(ARQUIVOS.master), validarVideo(ARQUIVOS.compartilhar, 50), validarVideo(ARQUIVOS.semTrilha), validarCapa()];
  writeFileSync(join(SAIDA, 'validacao.json'), JSON.stringify(r, null, 2));
  for (const x of r) log(`${x.ok ? 'OK  ' : 'FALHA'} ${x.arquivo}${x.problemas.length ? ' — ' + x.problemas.join('; ') : ''}`);
  return r;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = validar();
  for (const x of r) console.log(JSON.stringify(x));
  if (r.some((x) => !x.ok)) process.exit(1);
}
