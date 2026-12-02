/**
 * Utilitários compartilhados pelos scripts de produção: caminhos do projeto,
 * localização do FFmpeg/ffprobe e do navegador, execução de comandos e hashes.
 *
 * FFmpeg: usa o do sistema quando existe (tem os filtros de melhor qualidade);
 * caso contrário usa o FFmpeg que vem dentro do próprio Remotion
 * (node_modules/@remotion/compositor-*), sem instalar nada no sistema.
 */
import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
export const MIDIA = join(RAIZ, 'midia');
export const PUBLICO = join(RAIZ, 'public');
export const GERADO = join(PUBLICO, 'gerado');
export const SAIDA = join(RAIZ, 'output');

export type Ferramenta = { bin: string; env: NodeJS.ProcessEnv; sistema: boolean };

const temFiltros = (bin: string, filtros: string[]): boolean => {
  const r = spawnSync(bin, ['-hide_banner', '-filters'], { encoding: 'utf8' });
  if (r.status !== 0) return false;
  return filtros.every((f) => new RegExp(`\\s${f}\\s`).test(r.stdout));
};

const compositorDoRemotion = (): string | null => {
  const base = join(RAIZ, 'node_modules', '@remotion');
  if (!existsSync(base)) return null;
  const dir = readdirSync(base).find((d) => d.startsWith('compositor-'));
  return dir ? join(base, dir) : null;
};

let cacheFfmpeg: Ferramenta | null = null;
/** FFmpeg com os filtros necessários; prefere o do sistema. */
export const ffmpeg = (): Ferramenta => {
  if (cacheFfmpeg) return cacheFfmpeg;
  const sistema = process.env.FFMPEG_BIN ?? 'ffmpeg';
  if (temFiltros(sistema, ['ebur128', 'hqdn3d', 'unsharp', 'scale', 'aresample'])) {
    cacheFfmpeg = { bin: sistema, env: process.env, sistema: true };
    return cacheFfmpeg;
  }
  const dir = compositorDoRemotion();
  if (dir && existsSync(join(dir, 'ffmpeg'))) {
    const env = { ...process.env, LD_LIBRARY_PATH: [dir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') };
    cacheFfmpeg = { bin: join(dir, 'ffmpeg'), env, sistema: false };
    return cacheFfmpeg;
  }
  throw new Error('FFmpeg não encontrado (nem no sistema, nem no pacote do Remotion). Rode "npm install".');
};

/** ffprobe correspondente ao FFmpeg escolhido. */
export const ffprobe = (): Ferramenta => {
  const f = ffmpeg();
  if (f.sistema) return { ...f, bin: process.env.FFPROBE_BIN ?? 'ffprobe' };
  return { ...f, bin: join(dirname(f.bin), 'ffprobe') };
};

/** Navegador headless para o Remotion: variável de ambiente, Chromium pré-instalado ou o padrão do Remotion. */
export const navegador = (): string | null => {
  const candidatos = [
    process.env.REMOTION_BROWSER_EXECUTABLE,
    '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
  ];
  if (existsSync('/opt/pw-browsers')) {
    for (const d of readdirSync('/opt/pw-browsers')) {
      if (d.startsWith('chromium_headless_shell')) candidatos.push(join('/opt/pw-browsers', d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
    }
  }
  return candidatos.find((c): c is string => !!c && existsSync(c)) ?? null;
};

/** Executa um comando e falha com a saída de erro se ele não terminar bem. */
export const rodar = (f: Ferramenta | string, args: string[], opcoes: SpawnSyncOptions = {}): string => {
  const bin = typeof f === 'string' ? f : f.bin;
  const env = typeof f === 'string' ? process.env : f.env;
  const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 1 << 28, env, ...opcoes });
  if (r.status !== 0) {
    const err = String(r.stderr ?? '').split('\n').slice(-25).join('\n');
    throw new Error(`Falhou: ${bin} ${args.join(' ')}\n${err}`);
  }
  return String(r.stdout ?? '') + String(r.stderr ?? '');
};

export const sha256 = (caminho: string): string => createHash('sha256').update(readFileSync(caminho)).digest('hex');

/** Lê os hashes SHA-256 de referência listados em midia/INVENTARIO.md. */
export const hashesDoInventario = (): Map<string, string> => {
  const texto = readFileSync(join(MIDIA, 'INVENTARIO.md'), 'utf8');
  const mapa = new Map<string, string>();
  for (const m of texto.matchAll(/^([0-9a-f]{64})\s+midia\/(\S+)$/gm)) mapa.set(m[2], m[1]);
  return mapa;
};

export const log = (...partes: unknown[]): void => {
  const t = new Date().toLocaleTimeString('pt-BR', { hour12: false });
  console.log(`[${t}]`, ...partes);
};
