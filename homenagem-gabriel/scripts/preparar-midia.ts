/**
 * Prepara a mídia para a montagem, SEM tocar nos originais de midia/:
 *  1. confere o SHA-256 de cada original com o INVENTARIO.md;
 *  2. copia as fotos para public/midia/fotos (o Remotion lê de public/);
 *  3. gera proxies de edição dos vídeos em 30 fps constantes
 *     (os verticais 478×850 são ampliados para 1080×1920 com Lanczos e
 *     redução leve de ruído — isso melhora a apresentação, mas não recupera
 *     detalhes que o arquivo comprimido não tem);
 *  4. extrai os quadros congelados usados nos planos de título;
 *  5. extrai o áudio de cada vídeo em WAV 48 kHz (float) para a mixagem.
 *
 * Uso: node scripts/preparar-midia.ts
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FPS, LARGURA, ALTURA, planosNaTimeline, type VideoId } from '../src/timeline.ts';
import { ffmpeg, GERADO, hashesDoInventario, log, MIDIA, PUBLICO, rodar, sha256 } from './ferramentas.ts';

const PROXIES = join(PUBLICO, 'proxies');
const FOTOS_PUB = join(PUBLICO, 'midia', 'fotos');
const AUDIO = join(GERADO, 'audio');
const RECEITAS = join(PROXIES, 'receitas.json');

const receitas: Record<string, string> = existsSync(RECEITAS) ? JSON.parse(readFileSync(RECEITAS, 'utf8')) : {};

/** Executa o FFmpeg só se a saída não existir ou se a receita (argumentos) mudou. */
const gerar = (saida: string, args: string[]): void => {
  const receita = args.join(' ');
  if (existsSync(saida) && receitas[saida] === receita && statSync(saida).size > 0) {
    log('ok (já existe):', saida.replace(PUBLICO, 'public'));
    return;
  }
  log('gerando', saida.replace(PUBLICO, 'public'));
  rodar(ffmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', ...args, saida]);
  receitas[saida] = receita;
  writeFileSync(RECEITAS, JSON.stringify(receitas, null, 2));
};

const verificarOriginais = (): void => {
  const esperados = hashesDoInventario();
  if (esperados.size === 0) throw new Error('INVENTARIO.md sem lista de SHA-256.');
  let ok = 0;
  for (const [rel, hash] of esperados) {
    const arq = join(MIDIA, rel);
    if (!existsSync(arq)) throw new Error(`Original ausente: midia/${rel}`);
    const h = sha256(arq);
    if (h !== hash) throw new Error(`SHA-256 diferente do inventário: midia/${rel}`);
    ok++;
  }
  log(`originais conferidos: ${ok}/${esperados.size} com SHA-256 idêntico ao inventário`);
};

const copiarFotos = (): void => {
  mkdirSync(FOTOS_PUB, { recursive: true });
  for (const f of readdirSync(join(MIDIA, 'fotos'))) {
    if (!f.toLowerCase().endsWith('.jpg')) continue;
    const de = join(MIDIA, 'fotos', f);
    const para = join(FOTOS_PUB, f);
    if (!existsSync(para) || statSync(para).size !== statSync(de).size) copyFileSync(de, para);
  }
  log('fotos disponíveis em public/midia/fotos');
};

const gerarProxies = (): void => {
  mkdirSync(PROXIES, { recursive: true });
  const f = ffmpeg();
  const x264 = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-g', String(FPS), '-pix_fmt', 'yuv420p', '-an'];
  // verticais: ampliação para o quadro final
  const filtroVertical = f.sistema
    ? `fps=${FPS},hqdn3d=1.2:1.2:2.5:2.5,scale=${LARGURA}:${ALTURA}:flags=lanczos,unsharp=5:5:0.32:5:5:0,setsar=1`
    : `fps=${FPS},scale=${LARGURA}:${ALTURA}:flags=lanczos,setsar=1`;
  for (const id of ['19084', '19088'] as VideoId[]) {
    gerar(join(PROXIES, `${id}.mp4`), ['-i', join(MIDIA, 'videos', `${id}.mp4`), '-vf', filtroVertical, ...x264, '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']);
  }
  // horizontal: mantém a resolução (vai ocupar a largura do quadro)
  gerar(join(PROXIES, '18096.mp4'), ['-i', join(MIDIA, 'videos', '18096.mp4'), '-vf', `fps=${FPS},setsar=1`, ...x264, '-crf', '14']);

  // quadros congelados dos planos de título
  for (const p of planosNaTimeline()) {
    if (p.tipo !== 'titulo') continue;
    const n = Math.round(p.quadro * FPS);
    gerar(join(PROXIES, `quadro_${p.fonte}_${n}.png`), ['-i', join(PROXIES, `${p.fonte}.mp4`), '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', '-update', '1']);
  }
};

const extrairAudio = (): void => {
  mkdirSync(AUDIO, { recursive: true });
  for (const id of ['18096', '19084', '19088'] as VideoId[]) {
    gerar(join(AUDIO, `${id}.wav`), [
      '-i', join(MIDIA, 'videos', `${id}.mp4`), '-vn', '-af', 'aresample=48000:filter_size=64:phase_shift=10:cutoff=0.97', '-ac', '2', '-c:a', 'pcm_f32le',
    ]);
  }
};

export const prepararMidia = (): void => {
  verificarOriginais();
  copiarFotos();
  gerarProxies();
  extrairAudio();
  log('mídia preparada');
};

if (import.meta.url === `file://${process.argv[1]}`) prepararMidia();
