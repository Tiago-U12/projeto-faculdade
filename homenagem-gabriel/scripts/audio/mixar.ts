/**
 * Mixagem a partir da timeline (src/timeline.ts):
 *  - som real de cada plano (com rampas, ganho e automação);
 *  - trilha original com automação de nível por plano (ducking sob falas);
 *  - efeitos da edição (obturador, bipes do visor);
 *  - fade final junto com a imagem;
 *  - normalização para -15 LUFS integrados e limitador de pico verdadeiro (-1,5 dBTP).
 *
 * Gera duas versões:
 *  - public/gerado/mix_com-trilha.wav
 *  - public/gerado/mix_sem-trilha.wav (som real + efeitos, para quem quiser
 *    adicionar música licenciada pelo próprio Instagram)
 *
 * Uso: node scripts/audio/mixar.ts
 */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerWav, escreverWav, type Estereo } from './wav.ts';
import { limitar, loudnessIntegrado, loudnessTrecho, picoVerdadeiroDb } from './loudness.ts';
import { biquad, dbParaGanho } from '../trilha/sintese.ts';
import { ATOS, DURACAO_QUADROS, FADE_FINAL, FPS, inicioDoAto, planosNaTimeline, type PlanoNaTimeline, type VideoId } from '../../src/timeline.ts';
import { GERADO, log } from '../ferramentas.ts';

const TAXA = 48000;
export const ALVO_LUFS = -15;
export const TETO_DBTP = -1.5;
/** Nível base da trilha em relação ao arquivo gerado (que sai com pico em -1 dBFS). */
const GANHO_TRILHA_DB = -6;
const GANHO_EFEITOS_DB = 0;

type Versao = 'com-trilha' | 'sem-trilha';

const cache = new Map<string, Estereo>();
const fonte = (id: VideoId): Estereo => {
  const arq = join(GERADO, 'audio', `${id}.wav`);
  if (!cache.has(arq)) {
    if (!existsSync(arq)) throw new Error(`Falta ${arq}. Rode "node scripts/preparar-midia.ts".`);
    const w = lerWav(arq);
    if (w.taxa !== TAXA) throw new Error(`${arq}: esperado ${TAXA} Hz`);
    // tira ronco/vento abaixo de 70 Hz, preserva a voz
    biquad(w.L, 'passaAltas', 70, 0.707);
    biquad(w.R, 'passaAltas', 70, 0.707);
    cache.set(arq, w);
  }
  return cache.get(arq)!;
};

/** Curva cosseno 0→1. */
const rampa = (x: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));

/** Interpola dB por pontos [t, dB] (constante antes do primeiro e depois do último). */
const interpolarPontos = (pontos: [number, number][], t: number): number => {
  if (t <= pontos[0][0]) return pontos[0][1];
  for (let i = 1; i < pontos.length; i++) {
    if (t <= pontos[i][0]) {
      const [t0, v0] = pontos[i - 1];
      const [t1, v1] = pontos[i];
      return v0 + ((v1 - v0) * (t - t0)) / Math.max(1e-9, t1 - t0);
    }
  }
  return pontos[pontos.length - 1][1];
};

export type Regiao = { plano: string; fonte: VideoId; de: number; inicio: number; dur: number; ganho: number; pontos?: [number, number][]; entrada: number; saida: number };

/** Trechos de som real, derivados dos planos. */
export const regioesDeSom = (versao: Versao): Regiao[] => {
  const out: Regiao[] = [];
  for (const p of planosNaTimeline()) {
    const a = p.audio;
    if (!a) continue; // null = sem som próprio; undefined (fotos) = sem som
    const fonteId = a.fonte ?? (p.tipo === 'video' || p.tipo === 'titulo' ? p.fonte : null);
    if (!fonteId) continue;
    const de = a.de ?? (p.tipo === 'video' ? p.de : 0);
    out.push({
      plano: p.id,
      fonte: fonteId,
      de,
      inicio: p.inicio,
      dur: a.dur ?? p.dur + p.cauda,
      ganho: versao === 'sem-trilha' ? (a.semTrilha ?? a.ganho ?? 0) : (a.ganho ?? 0),
      pontos: versao === 'com-trilha' ? a.pontos : undefined,
      entrada: a.entrada ?? 0.05,
      saida: a.saida ?? 0.05,
    });
  }
  return out;
};

const somarRegiao = (L: Float32Array, R: Float32Array, r: Regiao): void => {
  const src = fonte(r.fonte);
  const i0 = Math.round(r.inicio * TAXA);
  const s0 = Math.round(r.de * TAXA);
  const n = Math.round(r.dur * TAXA);
  for (let k = 0; k < n; k++) {
    const i = i0 + k;
    const s = s0 + k;
    if (i >= L.length || s >= src.L.length) break;
    const t = k / TAXA;
    let g = dbParaGanho(r.pontos ? interpolarPontos(r.pontos, t) + (r.ganho - r.pontos[0][1]) : r.ganho);
    if (r.entrada > 0 && t < r.entrada) g *= rampa(t / r.entrada);
    const resta = r.dur - t;
    if (r.saida > 0 && resta < r.saida) g *= rampa(resta / r.saida);
    L[i] += src.L[s] * g;
    R[i] += src.R[s] * g;
  }
};

/** Automação da trilha em dB ao longo do filme, suavizada (fase zero, ~90 ms). */
const automacaoTrilha = (n: number): Float32Array => {
  const db = new Float32Array(n);
  for (const p of planosNaTimeline()) {
    const i0 = Math.round(p.inicio * TAXA);
    const i1 = Math.min(n, Math.round(p.fim * TAXA));
    for (let i = i0; i < i1; i++) {
      const t = (i - i0) / TAXA;
      db[i] = typeof p.trilha === 'number' ? p.trilha : p.trilha ? interpolarPontos(p.trilha, t) : 0;
    }
  }
  const a = Math.exp(-1 / (0.09 * TAXA));
  for (let i = 1; i < n; i++) db[i] = a * db[i - 1] + (1 - a) * db[i];
  for (let i = n - 2; i >= 0; i--) db[i] = a * db[i + 1] + (1 - a) * db[i];
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = dbParaGanho(db[i] + GANHO_TRILHA_DB);
  return g;
};

/** Ambiência do bar (18096) em laço suave sob as fotos do ato "amigos" — só na versão sem trilha. */
const camaAmbiente = (L: Float32Array, R: Float32Array): void => {
  const amigos = planosNaTimeline().filter((p) => p.ato === 'amigos');
  const video = amigos.find((p) => p.tipo === 'video');
  if (!video || video.tipo !== 'video') return;
  const src = fonte(video.fonte);
  // começa no meio da saída do som do vídeo e continua o mesmo arquivo (cruzamento sem degrau)
  const regiao = regioesDeSom('sem-trilha').find((r) => r.plano === video.id);
  const sobra = regiao?.saida ?? 0.1;
  const t0 = video.fim - sobra;
  const t1 = amigos[amigos.length - 1].fim;
  const ganho = dbParaGanho(regiao?.ganho ?? -6);
  const cruz = Math.round(0.6 * TAXA);
  const inicioFonte = Math.round((video.de + video.dur - sobra) * TAXA);
  const fimFonte = src.L.length - Math.round(0.1 * TAXA);
  const laco = fimFonte - inicioFonte;
  const n = Math.round((t1 - t0) * TAXA);
  const i0 = Math.round(t0 * TAXA);
  for (let k = 0; k < n; k++) {
    const pos = k % (laco - cruz);
    let a = src.L[inicioFonte + pos];
    let b = src.R[inicioFonte + pos];
    // cruzamento no fim de cada volta do laço
    if (pos < cruz && k >= laco - cruz) {
      const x = pos / cruz;
      const ant = inicioFonte + pos + (laco - cruz);
      a = a * Math.sin((x * Math.PI) / 2) + src.L[ant] * Math.cos((x * Math.PI) / 2);
      b = b * Math.sin((x * Math.PI) / 2) + src.R[ant] * Math.cos((x * Math.PI) / 2);
    }
    const t = k / TAXA;
    let g = ganho * rampa(t / sobra) * rampa((t1 - t0 - t) / 0.6);
    if (k === 0) g = 0;
    L[i0 + k] += a * g;
    R[i0 + k] += b * g;
  }
};

export type ResumoMix = {
  versao: Versao;
  lufs: number;
  picoVerdadeiro: number;
  reducaoLimitador: number;
  ganhoNormalizacao: number;
  porAto: { ato: string; lufs: number }[];
};

export const mixar = (versao: Versao): ResumoMix => {
  const n = Math.round((DURACAO_QUADROS / FPS) * TAXA);
  const L = new Float32Array(n);
  const R = new Float32Array(n);

  for (const r of regioesDeSom(versao)) somarRegiao(L, R, r);

  if (versao === 'com-trilha') {
    const arq = join(GERADO, 'trilha.wav');
    if (!existsSync(arq)) throw new Error('Falta public/gerado/trilha.wav. Rode "node scripts/trilha/gerar-trilha.ts".');
    const m = lerWav(arq);
    const g = automacaoTrilha(n);
    for (let i = 0; i < n && i < m.L.length; i++) {
      L[i] += m.L[i] * g[i];
      R[i] += m.R[i] * g[i];
    }
  } else {
    camaAmbiente(L, R);
  }

  const efeitos = join(GERADO, 'efeitos.wav');
  if (existsSync(efeitos)) {
    const e = lerWav(efeitos);
    const g = dbParaGanho(GANHO_EFEITOS_DB);
    for (let i = 0; i < n && i < e.L.length; i++) {
      L[i] += e.L[i] * g;
      R[i] += e.R[i] * g;
    }
  }

  // fecha junto com a imagem
  const fade = Math.round(FADE_FINAL * TAXA);
  for (let k = 0; k < fade; k++) {
    const g = rampa(1 - k / fade);
    L[n - fade + k] *= g;
    R[n - fade + k] *= g;
  }
  // micro rampa de abertura (sem clique no primeiro quadro)
  for (let k = 0; k < 480; k++) {
    L[k] *= k / 480;
    R[k] *= k / 480;
  }

  // normalização + limitador (duas passadas: o limitador baixa um pouco o loudness)
  let ganhoTotal = 0;
  let reducao = 0;
  for (let passada = 0; passada < 3; passada++) {
    const medido = loudnessIntegrado(L, R, TAXA);
    const ajuste = ALVO_LUFS - medido;
    if (Math.abs(ajuste) < 0.05 && passada > 0) break;
    const g = dbParaGanho(ajuste);
    for (let i = 0; i < n; i++) {
      L[i] *= g;
      R[i] *= g;
    }
    ganhoTotal += ajuste;
    reducao = Math.min(reducao, limitar(L, R, TETO_DBTP - 0.1, TAXA));
  }

  const lufs = loudnessIntegrado(L, R, TAXA);
  const tp = picoVerdadeiroDb(L, R);
  const porAto = ATOS.map((a) => {
    const t0 = inicioDoAto(a.id);
    const t1 = t0 + a.planos.reduce((s, p) => s + p.dur, 0);
    return { ato: a.nome, lufs: +loudnessTrecho(L, R, t0, Math.min(t1, n / TAXA), TAXA).toFixed(1) };
  });
  const arq = join(GERADO, `mix_${versao}.wav`);
  escreverWav(arq, L, R, TAXA, 32);
  const resumo: ResumoMix = { versao, lufs: +lufs.toFixed(2), picoVerdadeiro: +tp.toFixed(2), reducaoLimitador: +reducao.toFixed(2), ganhoNormalizacao: +ganhoTotal.toFixed(2), porAto };
  log(`mix ${versao}: ${resumo.lufs} LUFS, pico verdadeiro ${resumo.picoVerdadeiro} dBTP, limitador ${resumo.reducaoLimitador} dB → ${arq.replace(GERADO, 'public/gerado')}`);
  return resumo;
};

export const mixarTudo = (): ResumoMix[] => {
  const r = [mixar('com-trilha'), mixar('sem-trilha')];
  writeFileSync(join(GERADO, 'mix_resumo.json'), JSON.stringify(r, null, 2));
  return r;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = mixarTudo();
  for (const x of r) console.log(x.versao, x.porAto.map((a) => `${a.ato}: ${a.lufs}`).join(' | '));
}
