/**
 * Medição de loudness (ITU-R BS.1770-4 / EBU R128), pico verdadeiro com
 * sobreamostragem 4× e limitador de pico verdadeiro com antecipação.
 * Tudo em JavaScript puro, para 48 kHz.
 */

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

// Filtro de ponderação K para 48 kHz (coeficientes da própria norma).
const PRE: Biquad = { b0: 1.53512485958697, b1: -2.69169618940638, b2: 1.19839281085285, a1: -1.69065929318241, a2: 0.73248077421585 };
const RLB: Biquad = { b0: 1.0, b1: -2.0, b2: 1.0, a1: -1.99004745483398, a2: 0.99007225036621 };

const filtrar = (x: Float32Array, f: Biquad): Float32Array => {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = f.b0 * x[i] + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
};

/** Energia média (já ponderada K) de blocos de 400 ms com passo de 100 ms. */
const blocos = (L: Float32Array, R: Float32Array, taxa: number, janela = 0.4, passo = 0.1): number[] => {
  if (taxa !== 48000) throw new Error('loudness: esperado 48 kHz');
  const kl = filtrar(filtrar(L, PRE), RLB);
  const kr = filtrar(filtrar(R, PRE), RLB);
  const n = Math.round(janela * taxa);
  const p = Math.round(passo * taxa);
  // soma acumulada para janelas rápidas
  const acum = new Float64Array(L.length + 1);
  for (let i = 0; i < L.length; i++) acum[i + 1] = acum[i] + kl[i] * kl[i] + kr[i] * kr[i];
  const z: number[] = [];
  for (let i = 0; i + n <= L.length; i += p) z.push((acum[i + n] - acum[i]) / n);
  return z;
};

const paraLufs = (z: number): number => -0.691 + 10 * Math.log10(Math.max(z, 1e-12));

/** Loudness integrado (LUFS) com as portas absoluta (-70) e relativa (-10 LU). */
export const loudnessIntegrado = (L: Float32Array, R: Float32Array, taxa = 48000): number => {
  const z = blocos(L, R, taxa).filter((e) => paraLufs(e) > -70);
  if (!z.length) return -Infinity;
  const media = z.reduce((s, e) => s + e, 0) / z.length;
  const limiar = paraLufs(media) - 10;
  const z2 = z.filter((e) => paraLufs(e) > limiar);
  return paraLufs(z2.reduce((s, e) => s + e, 0) / z2.length);
};

/** Loudness de curto prazo (janelas de 3 s, passo de 1 s). */
export const loudnessCurto = (L: Float32Array, R: Float32Array, taxa = 48000): { t: number; lufs: number }[] =>
  blocos(L, R, taxa, 3, 1).map((e, i) => ({ t: i, lufs: paraLufs(e) }));

/** Loudness integrado de um trecho [t0, t1) em segundos. */
export const loudnessTrecho = (L: Float32Array, R: Float32Array, t0: number, t1: number, taxa = 48000): number =>
  loudnessIntegrado(L.subarray(Math.round(t0 * taxa), Math.round(t1 * taxa)), R.subarray(Math.round(t0 * taxa), Math.round(t1 * taxa)), taxa);

// --------------------------------------------------------- pico verdadeiro

const FASES = 4;
const MEIO = 8; // 17 coeficientes por fase
const NUCLEO: Float64Array[] = (() => {
  const c = FASES * MEIO;
  const n = 2 * c + 1;
  const h = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i - c) / FASES;
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    h[i] = sinc * w;
  }
  const fases: Float64Array[] = [];
  for (let p = 1; p < FASES; p++) {
    const k = new Float64Array(2 * MEIO + 1);
    let soma = 0;
    for (let j = -MEIO; j <= MEIO; j++) {
      const idx = FASES * j + p + c;
      k[j + MEIO] = idx >= 0 && idx < n ? h[idx] : 0;
      soma += k[j + MEIO];
    }
    for (let j = 0; j < k.length; j++) k[j] /= soma;
    fases.push(k);
  }
  return fases;
})();

/** Pico (absoluto) por amostra, considerando as amostras interpoladas 4× nos dois canais. */
export const envelopeDePico = (L: Float32Array, R: Float32Array): Float32Array => {
  const n = L.length;
  const pk = new Float32Array(n);
  for (const x of [L, R]) {
    for (let i = 0; i < n; i++) {
      let m = Math.abs(x[i]);
      if (i >= MEIO && i < n - MEIO) {
        for (const k of NUCLEO) {
          let s = 0;
          for (let j = -MEIO; j <= MEIO; j++) s += k[j + MEIO] * x[i - j];
          const a = Math.abs(s);
          if (a > m) m = a;
        }
      }
      if (m > pk[i]) pk[i] = m;
    }
  }
  return pk;
};

export const picoVerdadeiroDb = (L: Float32Array, R: Float32Array): number => {
  const pk = envelopeDePico(L, R);
  let m = 0;
  for (let i = 0; i < pk.length; i++) if (pk[i] > m) m = pk[i];
  return 20 * Math.log10(Math.max(m, 1e-12));
};

/**
 * Limitador de pico verdadeiro (processamento offline, sem atraso):
 * ganho mínimo com antecipação, suavizado por média móvel e liberação exponencial.
 */
export const limitar = (L: Float32Array, R: Float32Array, tetoDb: number, taxa = 48000, antecipacaoMs = 1.5, liberacaoMs = 80): number => {
  const n = L.length;
  const teto = Math.pow(10, tetoDb / 20);
  const pk = envelopeDePico(L, R);
  // 1. ganho necessário com liberação exponencial (cai na hora, volta devagar)
  const rel = 1 - Math.exp(-1 / ((liberacaoMs / 1000) * taxa));
  const g = new Float32Array(n);
  let atual = 1;
  for (let i = 0; i < n; i++) {
    const req = pk[i] > teto ? teto / pk[i] : 1;
    atual = req < atual ? req : atual + (1 - atual) * rel;
    if (req < atual) atual = req;
    g[i] = atual;
  }
  // 2. mínimo antecipado (janela [i, i+A]) e 3. média móvel (janela [i-A, i])
  const A = Math.max(1, Math.round((antecipacaoMs / 1000) * taxa));
  const minimo = new Float32Array(n);
  const fila: number[] = [];
  let cabeca = 0;
  for (let i = n - 1; i >= 0; i--) {
    // deque monotônico para o mínimo de g[i..i+A]
    while (fila.length > cabeca && g[fila[fila.length - 1]] >= g[i]) fila.pop();
    fila.push(i);
    while (fila[cabeca] > i + A) cabeca++;
    minimo[i] = g[fila[cabeca]];
  }
  let soma = 0;
  let reducaoMax = 1;
  for (let i = 0; i < n; i++) {
    soma += minimo[i];
    if (i > A) soma -= minimo[i - A - 1];
    const s = soma / Math.min(i + 1, A + 1);
    L[i] *= s;
    R[i] *= s;
    if (s < reducaoMax) reducaoMax = s;
  }
  return 20 * Math.log10(reducaoMax);
};
