/**
 * Trilha ORIGINAL do filme, composta para esta montagem (não reproduz nem
 * imita a melodia de nenhuma obra existente). Ré maior, 120 BPM.
 *
 * Estrutura (sincronizada com os atos de src/timeline.ts):
 *  - intro    → pad e piano de feltro sob o som real da rua; subida até o título
 *  - tema     → impacto no título; o motivo melódico aparece no piano; bumbo entra
 *  - festa    → "drop": bateria, baixo, acordes com sidechain, arpejo e o tema no lead
 *  - (parabéns: a trilha sai e fica só o som real)
 *  - memorias → volta sob os aplausos: piano, sino e batida lenta
 *  - final    → o tema retorna suave e resolve em Ré com nona
 *
 * Saídas: public/gerado/trilha.wav (música) e public/gerado/efeitos.wav (obturador/bipes).
 * Uso: node scripts/trilha/gerar-trilha.ts
 */
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  SR, Faixa, midi, type Nota, supersaw, pluck, lead, piano, sino, baixo, bumbo, palma, caixaSuave, chimbal, chocalho, prato,
  subida, impacto, pratoInvertido, obturador, bipe, reverb, pingPong, chorus, curvaSidechain, filtroAutomatizado, saturar,
  picoAbsoluto, biquad,
} from './sintese.ts';
import { escreverWav } from '../audio/wav.ts';
import { BATIDA, COMPASSO, DURACAO_TOTAL, secoesMusicais, planosNaTimeline, type SecaoMusical } from '../../src/timeline.ts';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const SAIDA = join(RAIZ, 'public', 'gerado');

type Acorde = { baixo: string; pad: string[]; arp: string[]; piano: string[] };
const AC: Record<string, Acorde> = {
  D: { baixo: 'D2', pad: ['A3', 'D4', 'F#4', 'A4'], arp: ['D4', 'F#4', 'A4', 'D5'], piano: ['D3', 'A3', 'D4', 'F#4'] },
  'A/C#': { baixo: 'C#2', pad: ['A3', 'C#4', 'E4', 'A4'], arp: ['C#4', 'E4', 'A4', 'C#5'], piano: ['C#3', 'A3', 'C#4', 'E4'] },
  Bm: { baixo: 'B1', pad: ['B3', 'D4', 'F#4', 'B4'], arp: ['B3', 'D4', 'F#4', 'B4'], piano: ['B2', 'F#3', 'B3', 'D4'] },
  G: { baixo: 'G1', pad: ['B3', 'D4', 'G4', 'B4'], arp: ['G3', 'B3', 'D4', 'G4'], piano: ['G2', 'D3', 'G3', 'B3'] },
  A: { baixo: 'A1', pad: ['A3', 'C#4', 'E4', 'A4'], arp: ['A3', 'C#4', 'E4', 'A4'], piano: ['A2', 'E3', 'A3', 'C#4'] },
  Em7: { baixo: 'E2', pad: ['B3', 'D4', 'E4', 'G4'], arp: ['E4', 'G4', 'B4', 'D5'], piano: ['E2', 'B2', 'E3', 'G3'] },
  A7sus4: { baixo: 'A1', pad: ['A3', 'D4', 'E4', 'G4'], arp: ['A3', 'D4', 'E4', 'G4'], piano: ['A2', 'E3', 'G3', 'D4'] },
  Dadd9: { baixo: 'D2', pad: ['A3', 'D4', 'E4', 'F#4', 'A4'], arp: ['D4', 'E4', 'F#4', 'A4'], piano: ['D2', 'A2', 'E3', 'F#3'] },
};

// Tema (8 compassos) em colcheias: [nota, início, duração]
type Ev = [string, number, number];
const TEMA_A: Ev[] = [
  ['F#5', 0, 2], ['F#5', 2, 1], ['E5', 3, 1], ['D5', 4, 2], ['A4', 6, 2],
  ['C#5', 8, 3], ['D5', 11, 1], ['E5', 12, 4],
  ['D5', 16, 2], ['D5', 18, 1], ['C#5', 19, 1], ['B4', 20, 2], ['F#4', 22, 2],
  ['G4', 24, 3], ['A4', 27, 1], ['B4', 28, 4],
];
const TEMA_B: Ev[] = [
  ['F#5', 32, 2], ['F#5', 34, 1], ['E5', 35, 1], ['D5', 36, 2], ['A5', 38, 2],
  ['A5', 40, 3], ['G5', 43, 1], ['F#5', 44, 2], ['E5', 46, 2],
  ['D5', 48, 3], ['C#5', 51, 1], ['D5', 52, 2], ['F#5', 54, 2],
  ['E5', 56, 5], ['D5', 61, 3],
];
const MELODIA_MEMORIAS: Ev[] = [
  ['F#5', 0, 4], ['E5', 4, 2], ['D5', 6, 2],
  ['D5', 8, 6], ['B4', 14, 2],
  ['A4', 16, 2], ['D5', 18, 2], ['F#5', 20, 2], ['A5', 22, 2],
  ['G5', 24, 4], ['F#5', 28, 2], ['E5', 30, 2],
  ['F#5', 32, 3], ['E5', 35, 1], ['D5', 36, 4],
  ['E5', 40, 4], ['D5', 44, 2], ['B4', 46, 2],
];
const MELODIA_FINAL: Ev[] = [
  ...TEMA_A,
  ['B4', 32, 4], ['D5', 36, 2], ['E5', 38, 2],
  ['D5', 40, 4], ['C#5', 44, 4],
  ['D5', 48, 12],
];

const colcheia = BATIDA / 2;

const main = (): void => {
  const secoes = secoesMusicais();
  const S = Object.fromEntries(secoes.map((s) => [s.nome, s])) as Record<SecaoMusical['nome'], SecaoMusical>;
  for (const s of secoes) {
    const sobra = Math.abs(s.compassos * COMPASSO - (s.nome === 'memorias' ? 0 : 0));
    if (!Number.isFinite(sobra)) throw new Error('seção inválida');
  }
  const N = Math.ceil((DURACAO_TOTAL + 5) * SR);
  const T = (sec: SecaoMusical, compasso: number, batida = 0): number => sec.inicio + compasso * COMPASSO + batida * BATIDA;
  const frase = (sec: SecaoMusical, compasso0: number, evs: Ev[], vel: number, transpor = 0, legato = 0.96): Nota[] =>
    evs.map(([n, i, d]) => ({ t: T(sec, compasso0) + i * colcheia, dur: d * colcheia * legato, m: midi(n) + transpor, vel }));

  const progressoes: Record<SecaoMusical['nome'], string[]> = {
    intro: ['D', 'A/C#', 'Bm', 'G', 'D', 'A/C#', 'Bm', 'A'],
    tema: ['D', 'A/C#', 'Bm', 'G|A'],
    festa: ['D', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'G'],
    memorias: ['G', 'Bm', 'G', 'D', 'A', 'Bm', 'G'],
    final: ['D', 'A/C#', 'Bm', 'G', 'Em7', 'A7sus4|A', 'Dadd9', 'Dadd9'],
  };
  /** Acordes por meio compasso, resolvendo "X|Y". */
  const acordesDe = (nome: SecaoMusical['nome']): { t: number; dur: number; ac: Acorde }[] => {
    const sec = S[nome];
    const out: { t: number; dur: number; ac: Acorde }[] = [];
    progressoes[nome].slice(0, sec.compassos).forEach((c, k) => {
      const partes = c.split('|');
      const d = COMPASSO / partes.length;
      partes.forEach((p, j) => out.push({ t: T(sec, k) + j * d, dur: d, ac: AC[p] }));
    });
    return out;
  };

  // barramentos
  const bPad = new Faixa(N), bAcordes = new Faixa(N), bArp = new Faixa(N), bLead = new Faixa(N), bPiano = new Faixa(N);
  const bSino = new Faixa(N), bBaixo = new Faixa(N), bBumbo = new Faixa(N), bPerc = new Faixa(N), bFx = new Faixa(N);

  // ---------------------------------------------------------------- PAD (todas as seções)
  for (const nome of ['intro', 'tema', 'festa', 'memorias', 'final'] as const) {
    const sec = S[nome];
    const ganho = { intro: 0.26, tema: 0.24, festa: 0.14, memorias: 0.2, final: 0.22 }[nome];
    const notas: Nota[] = [];
    acordesDe(nome).forEach(({ t, dur, ac }, k) => {
      const ultimo = nome === 'final' && t >= T(sec, 6);
      for (const n of ac.pad) notas.push({ t, dur: ultimo ? dur + (t >= T(sec, 7) ? 1.5 : 0) : dur, m: midi(n), vel: 1 });
      if (nome === 'final' && k > 0 && t >= T(sec, 7)) notas.splice(notas.length - ac.pad.length); // compasso 8 sustenta o 7
    });
    const t0 = sec.inicio, t1 = sec.inicio + sec.compassos * COMPASSO;
    supersaw(bPad, notas, {
      vozes: 5, detune: 14, q: 0.7, a: nome === 'intro' ? 1.4 : 0.6, d: 1.5, s: 1, r: nome === 'final' ? 3.5 : 1.2, ganho, largura: 0.85, semente: 11,
      corte: (t) => nome === 'intro' ? 420 * Math.pow(2600 / 420, Math.min(1, (t - t0) / (t1 - t0))) : nome === 'festa' ? 2400 : nome === 'tema' ? 2600 : 1700,
    });
  }

  // ------------------------------------------------------------- PIANO DE FELTRO
  const notasPiano: Nota[] = [];
  // intro: meias no início, depois semínimas
  acordesDe('intro').forEach(({ t, ac }, k) => {
    const tons = ac.piano.map(midi);
    if (k < 2) {
      notasPiano.push({ t, dur: 1.0, m: tons[0], vel: 0.34 }, { t: t + 2 * BATIDA, dur: 1.0, m: tons[2], vel: 0.3 });
    } else {
      [0, 1, 2, 3].forEach((i) => notasPiano.push({ t: t + i * BATIDA, dur: BATIDA * 1.6, m: tons[[0, 1, 2, 3][i]], vel: i === 0 ? 0.4 : 0.3 }));
    }
  });
  // pista do tema no fim da intro (compassos 5-8): fragmentos
  notasPiano.push(...frase(S.intro, 4, [['F#5', 0, 3], ['E5', 4, 2], ['D5', 6, 2], ['C#5', 8, 6], ['D5', 16, 3], ['B4', 20, 4], ['A4', 24, 6]], 0.36));
  // tema: acorde no impacto + motivo
  {
    const sec = S.tema;
    ['D2', 'A2', 'D3', 'F#3', 'A3'].forEach((n, i) => notasPiano.push({ t: T(sec, 0) + i * 0.012, dur: 3.5, m: midi(n), vel: 0.62 }));
    notasPiano.push(...frase(sec, 0, TEMA_A.slice(0, 8), 0.58));
    acordesDe('tema').slice(1).forEach(({ t, dur, ac }) => {
      const tons = ac.piano.map(midi);
      for (let i = 0; i < dur / colcheia; i++) notasPiano.push({ t: t + i * colcheia, dur: colcheia * 1.5, m: tons[[0, 1, 2, 3, 2, 1, 2, 3][i % 8]], vel: 0.26 });
    });
  }
  // memórias e final: colcheias quebradas
  for (const nome of ['memorias', 'final'] as const) {
    acordesDe(nome).forEach(({ t, dur, ac }, k) => {
      const sec = S[nome];
      if (nome === 'memorias' && k === 0) {
        notasPiano.push({ t: t + BATIDA, dur: 1.5, m: midi('B3'), vel: 0.24 }, { t: t + 3 * BATIDA, dur: 1.2, m: midi('D4'), vel: 0.22 });
        return;
      }
      if (nome === 'final' && t >= T(sec, 6)) return; // acorde final é tocado à parte
      const tons = ac.piano.map(midi);
      const padrao = [0, 1, 2, 3, 2, 1, 2, 3];
      for (let i = 0; i < Math.round(dur / colcheia); i++) {
        notasPiano.push({ t: t + i * colcheia, dur: colcheia * 1.8, m: tons[padrao[i % 8]], vel: (i % 4 === 0 ? 0.36 : 0.27) * (nome === 'final' ? 1.08 : 1) });
      }
    });
  }
  notasPiano.push(...frase(S.final, 0, MELODIA_FINAL, 0.5));
  ['D2', 'A2', 'D3', 'A3', 'E4', 'F#4', 'A4'].forEach((n, i) => notasPiano.push({ t: T(S.final, 6) + i * 0.045, dur: 4.6, m: midi(n), vel: 0.5 - i * 0.03 }));
  piano(bPiano, notasPiano, { ganho: 0.55, brilho: 0.7, semente: 21 });

  // -------------------------------------------------------------------- SINO
  const notasSino: Nota[] = [
    ...frase(S.memorias, 1, MELODIA_MEMORIAS, 0.5),
    ...frase(S.final, 0, MELODIA_FINAL.slice(0, 16), 0.2, 12),
    { t: T(S.final, 7), dur: 2, m: midi('A5'), vel: 0.3 },
    { t: T(S.final, 7) + BATIDA * 2, dur: 2, m: midi('E6'), vel: 0.18 },
  ];
  sino(bSino, notasSino, { ganho: 0.42 });

  // ------------------------------------------------------- ARPEJO (tema + festa)
  const notasArp: Nota[] = [];
  for (const nome of ['tema', 'festa'] as const) {
    acordesDe(nome).forEach(({ t, dur, ac }) => {
      const tons = [...ac.arp.map(midi), midi(ac.arp[0]) + 12];
      const padrao = [0, 1, 2, 3, 4, 3, 2, 1];
      const passos = Math.round(dur / (colcheia / 2));
      for (let i = 0; i < passos; i++) {
        const tt = t + i * (colcheia / 2);
        if (nome === 'festa' && tt >= T(S.festa, 7, 2)) continue; // pausa final
        notasArp.push({ t: tt, dur: colcheia / 2, m: tons[padrao[i % 8]], vel: i % 4 === 0 ? 0.62 : 0.46 });
      }
    });
  }
  pluck(bArp, notasArp, {
    corteMax: 4200, corteMin: 520, decaiFiltro: 0.09, decai: 0.16, ganho: 0.42,
    brilho: (t) => (t < S.festa.inicio ? 0.35 + 0.65 * Math.min(1, (t - S.tema.inicio) / (S.tema.compassos * COMPASSO)) : 1),
  });

  // ------------------------------------------------------------ ACORDES (festa)
  const notasAcordes: Nota[] = [];
  acordesDe('festa').forEach(({ t, dur, ac }, k) => {
    for (const n of ac.pad) notasAcordes.push({ t, dur: k === 7 ? dur + 0.6 : dur - 0.02, m: midi(n), vel: 1 });
    notasAcordes.push({ t, dur: dur - 0.02, m: midi(ac.pad[1]) - 12, vel: 0.7 });
  });
  supersaw(bAcordes, notasAcordes, { vozes: 7, detune: 22, corte: 5200, q: 0.75, a: 0.008, d: 0.4, s: 0.9, r: 0.35, ganho: 0.34, largura: 1, semente: 31 });

  // ------------------------------------------------------------------- LEAD
  const notasLead = [...frase(S.festa, 0, TEMA_A, 0.85), ...frase(S.festa, 0, TEMA_B, 0.9)];
  lead(bLead, notasLead, { corte: 3400, ganho: 0.26, vibrato: 14, camadaAguda: 0.12 });

  // ------------------------------------------------------------------- BAIXO
  const notasBaixo: Nota[] = [];
  for (const nome of ['tema', 'festa'] as const) {
    acordesDe(nome).forEach(({ t, dur, ac }) => {
      if (nome === 'tema' && t < T(S.tema, 2)) return;
      for (let i = 1; i < dur / colcheia; i += 2) {
        const tt = t + i * colcheia;
        if (nome === 'festa' && tt >= T(S.festa, 7, 2)) continue;
        notasBaixo.push({ t: tt, dur: colcheia * 0.85, m: midi(ac.baixo), vel: 1 });
      }
    });
  }
  for (const nome of ['memorias', 'final'] as const) {
    acordesDe(nome).forEach(({ t, dur, ac }) => {
      const sec = S[nome];
      if (nome === 'memorias' && t < T(sec, 3)) return;
      if (nome === 'final' && t >= T(sec, 4)) return;
      notasBaixo.push({ t, dur: dur * 0.97, m: midi(ac.baixo), vel: 0.75 });
    });
  }
  // nota grave final
  notasBaixo.push({ t: T(S.final, 6), dur: 3.6, m: midi('D2'), vel: 0.6 });
  baixo(bBaixo, notasBaixo, { ganho: 0.5, corte: 650, serra: 0.32 });

  // ------------------------------------------------------------------ BATERIA
  const bumbos: number[] = [];
  const palmas: number[] = [];
  const caixas: number[] = [];
  const hats: { t: number; vel: number; aberto?: boolean }[] = [];
  const shaker: { t: number; vel: number }[] = [];
  const pratos: number[] = [];
  // tema: compassos 3-4
  for (let c = 2; c < S.tema.compassos; c++) {
    for (let b = 0; b < 4; b++) bumbos.push(T(S.tema, c, b));
    for (let b = 0; b < 4; b++) hats.push({ t: T(S.tema, c, b + 0.5), vel: 0.42, aberto: true });
  }
  for (let i = 0; i < 8; i++) palmas.push(T(S.tema, 3, 2 + i * 0.25)); // virada
  // festa
  for (let c = 0; c < S.festa.compassos; c++) {
    const ultimo = c === S.festa.compassos - 1;
    for (let b = 0; b < (ultimo ? 2 : 4); b++) bumbos.push(T(S.festa, c, b));
    palmas.push(T(S.festa, c, 1));
    if (!ultimo) palmas.push(T(S.festa, c, 3));
    for (let s = 0; s < (ultimo ? 8 : 16); s++) {
      const tt = T(S.festa, c, s / 4);
      if (s % 4 === 2) hats.push({ t: tt, vel: 0.5, aberto: true });
      else hats.push({ t: tt, vel: [0.32, 0.17, 0, 0.2][s % 4] });
      shaker.push({ t: tt, vel: [0.5, 0.3, 0.42, 0.3][s % 4] });
    }
    if (c === 3) for (const s of [13, 14, 15]) palmas.push(T(S.festa, c, s / 4));
  }
  pratos.push(T(S.festa, 0), T(S.festa, 4));
  // memórias e início do final: meio-tempo
  for (const [nome, de, ate] of [['memorias', 3, S.memorias.compassos], ['final', 0, 4]] as const) {
    for (let c = de; c < ate; c++) {
      bumbos.push(T(S[nome], c, 0), T(S[nome], c, 2.5));
      caixas.push(T(S[nome], c, 2));
      for (let s = 0; s < 8; s++) shaker.push({ t: T(S[nome], c, s / 2), vel: s % 2 ? 0.3 : 0.45 });
      for (let s = 0; s < 8; s++) hats.push({ t: T(S[nome], c, s / 2), vel: s % 2 ? 0.1 : 0.16 });
    }
  }
  pratos.push(T(S.final, 3));

  const bumbosFesta = bumbos.filter((t) => t >= S.tema.inicio && t < S.festa.inicio + S.festa.compassos * COMPASSO);
  const bumbosSuaves = bumbos.filter((t) => t >= S.memorias.inicio);
  const bumbosTema = bumbos.filter((t) => t < S.festa.inicio);
  bumbo(bBumbo, bumbos.filter((t) => !bumbosSuaves.includes(t) && !bumbosTema.includes(t)), 0.95);
  bumbo(bBumbo, bumbosTema, 0.62);
  bumbo(bBumbo, bumbosSuaves, 0.55);
  palma(bPerc, palmas.filter((t) => t >= S.festa.inicio), 0.34);
  palma(bPerc, palmas.filter((t) => t < S.festa.inicio), 0.22);
  caixaSuave(bPerc, caixas, 0.26);
  chimbal(bPerc, hats, 0.16);
  chocalho(bPerc, shaker, 0.1);
  prato(bPerc, pratos.slice(0, 2), 0.1);
  prato(bPerc, pratos.slice(2), 0.06);

  // ---------------------------------------------------------------------- FX
  subida(bFx, S.intro.inicio + 4 * COMPASSO, 4 * COMPASSO, 0.12);
  pratoInvertido(bFx, S.tema.inicio, 2.2, 0.16);
  impacto(bFx, S.tema.inicio, 0.5);
  subida(bFx, T(S.tema, 2), 2 * COMPASSO, 0.15);
  pratoInvertido(bFx, S.festa.inicio, 1.8, 0.14);
  pratoInvertido(bFx, T(S.final, 3), 2.0, 0.07);
  pratoInvertido(bFx, T(S.final, 6), 2.6, 0.06);

  // --------------------------------------------------------------- sidechain
  const sc = curvaSidechain(N, bumbosFesta, 0.62, 0.42);
  const scLeve = curvaSidechain(N, bumbosFesta, 0.32, 0.36);
  const scMem = curvaSidechain(N, bumbosSuaves, 0.22, 0.4);
  bAcordes.multiplicar(sc);
  bPad.multiplicar(scLeve);
  bArp.multiplicar(scLeve);
  bBaixo.multiplicar(scLeve);
  bPad.multiplicar(scMem);
  chorus(bPad, 0.35, 0.004, 0.35);
  chorus(bPiano, 0.2, 0.0015, 0.18);

  // -------------------------------------------------------- envios de efeito
  const envioReverb = new Faixa(N);
  envioReverb.somar(bPad, 0.45);
  envioReverb.somar(bAcordes, 0.16);
  envioReverb.somar(bArp, 0.25);
  envioReverb.somar(bLead, 0.28);
  envioReverb.somar(bPiano, 0.32);
  envioReverb.somar(bSino, 0.55);
  envioReverb.somar(bPerc, 0.14);
  envioReverb.somar(bFx, 0.45);
  const envioDelay = new Faixa(N);
  envioDelay.somar(bArp, 0.3);
  envioDelay.somar(bLead, 0.2);
  envioDelay.somar(bSino, 0.18);
  const atraso = pingPong(envioDelay, BATIDA * 0.75, 0.38, 3200);
  envioReverb.somar(atraso, 0.3);
  const rev = reverb(envioReverb, { rt60: 2.6, amortecimento: 0.42, preAtraso: 0.025, tamanho: 1.15 });

  // ------------------------------------------------------------------ mixagem
  const musica = new Faixa(N);
  musica.somar(bBumbo, 1.0);
  musica.somar(bPerc, 0.9);
  musica.somar(bBaixo, 0.85);
  musica.somar(bAcordes, 0.75);
  musica.somar(bPad, 0.8);
  musica.somar(bArp, 0.6);
  musica.somar(bLead, 0.72);
  musica.somar(bPiano, 1.0);
  musica.somar(bSino, 0.7);
  musica.somar(bFx, 0.9);
  musica.somar(atraso, 0.35);
  musica.somar(rev, 0.55);
  biquad(musica.L, 'passaAltas', 28, 0.7);
  biquad(musica.R, 'passaAltas', 28, 0.7);
  biquad(musica.L, 'pico', 320, 0.9, -1.5);
  biquad(musica.R, 'pico', 320, 0.9, -1.5);
  // a música "derrete" no fim da festa, antes do parabéns real
  const fimFesta = S.festa.inicio + S.festa.compassos * COMPASSO;
  filtroAutomatizado(musica, [
    [fimFesta - 1.2, 19000], [fimFesta + 0.6, 260], [S.memorias.inicio - 0.2, 260], [S.memorias.inicio - 0.1, 19000],
  ]);
  saturar(musica, 1.15);
  const pico = picoAbsoluto(musica);
  const norma = 0.89 / pico; // -1 dBFS de pico na trilha isolada
  for (let i = 0; i < N; i++) {
    musica.L[i] *= norma;
    musica.R[i] *= norma;
  }

  // ------------------------------------------------- efeitos sonoros da edição
  const efeitos = new Faixa(N);
  for (const p of planosNaTimeline()) {
    if (p.obturador) obturador(efeitos, p.inicio, 0.32);
    if (p.tipo === 'foto' && p.layout === 'lcd') bipe(efeitos, p.inicio, 0.05);
  }

  mkdirSync(SAIDA, { recursive: true });
  escreverWav(join(SAIDA, 'trilha.wav'), musica.L, musica.R, SR, 32);
  escreverWav(join(SAIDA, 'efeitos.wav'), efeitos.L, efeitos.R, SR, 32);
  console.log(`trilha: ${(N / SR).toFixed(1)} s, pico antes da normalização ${pico.toFixed(3)} → public/gerado/trilha.wav`);
  console.log('seções:', secoes.map((s) => `${s.nome} ${s.inicio.toFixed(1)}s ×${s.compassos}`).join(' | '));
};

main();
