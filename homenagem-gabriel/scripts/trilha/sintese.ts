/**
 * Motor de síntese offline (48 kHz, estéreo, Float32) usado para compor a
 * trilha original do filme. Sem dependências: osciladores com anti-aliasing
 * (PolyBLEP), filtros TPT/SVF, piano aditivo, sinos, bateria sintetizada,
 * reverb FDN, delay ping-pong, chorus e sidechain.
 */

export const SR = 48000;

export class Faixa {
  readonly L: Float32Array;
  readonly R: Float32Array;
  readonly n: number;
  constructor(n: number) {
    this.n = n;
    this.L = new Float32Array(n);
    this.R = new Float32Array(n);
  }
  somar(outra: Faixa, ganho = 1): void {
    for (let i = 0; i < this.n; i++) {
      this.L[i] += outra.L[i] * ganho;
      this.R[i] += outra.R[i] * ganho;
    }
  }
  multiplicar(curva: Float32Array): void {
    for (let i = 0; i < this.n; i++) {
      this.L[i] *= curva[i];
      this.R[i] *= curva[i];
    }
  }
}

// ---------------------------------------------------------------- utilidades

export const dbParaGanho = (db: number): number => Math.pow(10, db / 20);

const NOMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#4' → 66 (MIDI). */
export const midi = (nome: string): number => {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(nome);
  if (!m) throw new Error(`nota inválida: ${nome}`);
  let v = NOMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return v + (Number(m[3]) + 1) * 12;
};
export const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** Gerador pseudoaleatório determinístico (mulberry32). */
export const aleatorio = (semente: number): (() => number) => {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const panorama = (pan: number): [number, number] => {
  const a = ((pan + 1) * Math.PI) / 4; // lei de potência constante
  return [Math.cos(a), Math.sin(a)];
};

const polyblep = (t: number, dt: number): number => {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
};

/** Filtro de estado variável TPT (Zavalishin), estável com modulação rápida. */
export class SVF {
  private ic1 = 0;
  private ic2 = 0;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private k = 1;
  definir(fc: number, q: number): void {
    const f = Math.min(Math.max(fc, 10), SR * 0.45);
    const g = Math.tan((Math.PI * f) / SR);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  private passo(x: number): void {
    const v3 = x - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.ultBP = v1;
    this.ultLP = v2;
    this.ultHP = x - this.k * v1 - v2;
  }
  private ultLP = 0;
  private ultBP = 0;
  private ultHP = 0;
  lp(x: number): number {
    this.passo(x);
    return this.ultLP;
  }
  bp(x: number): number {
    this.passo(x);
    return this.ultBP;
  }
  hp(x: number): number {
    this.passo(x);
    return this.ultHP;
  }
}

/** Biquad RBJ para equalização de barramentos inteiros. */
export const biquad = (
  x: Float32Array,
  tipo: 'passaAltas' | 'passaBaixas' | 'prateleiraGrave' | 'prateleiraAguda' | 'pico',
  f: number,
  q = 0.707,
  ganhoDb = 0,
): void => {
  const A = Math.pow(10, ganhoDb / 40);
  const w = (2 * Math.PI * f) / SR;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const alpha = sw / (2 * q);
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (tipo === 'passaAltas') {
    b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (tipo === 'passaBaixas') {
    b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (tipo === 'pico') {
    b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A;
  } else {
    const s = tipo === 'prateleiraGrave' ? 1 : -1;
    const sq = 2 * Math.sqrt(A) * alpha;
    b0 = A * ((A + 1) - s * (A - 1) * cw + sq);
    b1 = 2 * s * A * ((A - 1) - s * (A + 1) * cw);
    b2 = A * ((A + 1) - s * (A - 1) * cw - sq);
    a0 = (A + 1) + s * (A - 1) * cw + sq;
    a1 = -2 * s * ((A - 1) + s * (A + 1) * cw);
    a2 = (A + 1) + s * (A - 1) * cw - sq;
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = y;
    x[i] = y;
  }
};

/** Envelope ADSR com decaimento/liberação exponenciais. */
export const adsr = (t: number, gate: number, a: number, d: number, s: number, r: number): number => {
  const nivel = (u: number): number => {
    if (u < a) return u / a;
    return s + (1 - s) * Math.exp((-(u - a) * 4.6) / Math.max(d, 1e-4));
  };
  if (t < gate) return nivel(t);
  return nivel(gate) * Math.exp((-(t - gate) * 4.6) / Math.max(r, 1e-4));
};

// --------------------------------------------------------------- instrumentos

export type Nota = { t: number; dur: number; m: number; vel: number };

/** Supersaw (pads e acordes). */
export const supersaw = (
  saida: Faixa,
  notas: Nota[],
  o: { vozes: number; detune: number; corte: number | ((t: number) => number); q: number; a: number; d: number; s: number; r: number; ganho: number; largura: number; semente: number },
): void => {
  const rnd = aleatorio(o.semente);
  for (const n of notas) {
    const i0 = Math.floor(n.t * SR);
    const len = Math.floor((n.dur + o.r) * SR);
    const f0 = hz(n.m);
    const fases: number[] = [];
    const dts: number[] = [];
    const pans: [number, number][] = [];
    for (let v = 0; v < o.vozes; v++) {
      const desvio = o.vozes === 1 ? 0 : (v / (o.vozes - 1)) * 2 - 1; // -1..1
      const cents = desvio * o.detune * (0.85 + 0.3 * rnd());
      dts.push((f0 * Math.pow(2, cents / 1200)) / SR);
      fases.push(rnd());
      pans.push(panorama(desvio * o.largura));
    }
    const filtroL = new SVF();
    const filtroR = new SVF();
    for (let k = 0; k < len; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      if (i < 0) continue;
      const t = k / SR;
      if ((k & 31) === 0) {
        const fc = typeof o.corte === 'function' ? o.corte(n.t + t) : o.corte;
        filtroL.definir(fc, o.q);
        filtroR.definir(fc, o.q);
      }
      let l = 0;
      let r = 0;
      for (let v = 0; v < o.vozes; v++) {
        let ph = fases[v];
        const dt = dts[v];
        const val = 2 * ph - 1 - polyblep(ph, dt);
        ph += dt;
        if (ph >= 1) ph -= 1;
        fases[v] = ph;
        l += val * pans[v][0];
        r += val * pans[v][1];
      }
      const env = adsr(t, n.dur, o.a, o.d, o.s, o.r) * n.vel * o.ganho / Math.sqrt(o.vozes);
      saida.L[i] += filtroL.lp(l) * env;
      saida.R[i] += filtroR.lp(r) * env;
    }
  }
};

/** Pluck (arpejos): serra + quadrada com envelope de filtro rápido. */
export const pluck = (saida: Faixa, notas: Nota[], o: { corteMax: number; corteMin: number; decaiFiltro: number; decai: number; ganho: number; brilho?: (t: number) => number }): void => {
  for (const n of notas) {
    const i0 = Math.floor(n.t * SR);
    const len = Math.floor((n.dur + o.decai * 2) * SR);
    const dt1 = hz(n.m) / SR;
    const dt2 = (hz(n.m) * Math.pow(2, 6 / 1200)) / SR;
    let p1 = 0.1, p2 = 0.6;
    const f = new SVF();
    const pan = panorama(((n.m % 7) / 6) * 0.5 - 0.25);
    const brilho = o.brilho ? o.brilho(n.t) : 1;
    for (let k = 0; k < len; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      if ((k & 15) === 0) f.definir(o.corteMin + (o.corteMax * brilho - o.corteMin) * Math.exp(-t / o.decaiFiltro), 0.9);
      const saw = 2 * p1 - 1 - polyblep(p1, dt1);
      const sq = (p2 < 0.5 ? 1 : -1) + polyblep(p2, dt2) - polyblep((p2 + 0.5) % 1, dt2);
      p1 += dt1; if (p1 >= 1) p1 -= 1;
      p2 += dt2; if (p2 >= 1) p2 -= 1;
      const env = Math.min(1, t / 0.002) * Math.exp(-t / o.decai) * (t > n.dur ? Math.exp(-(t - n.dur) / 0.03) : 1);
      const y = f.lp(saw * 0.7 + sq * 0.3) * env * n.vel * o.ganho;
      saida.L[i] += y * pan[0];
      saida.R[i] += y * pan[1];
    }
  }
};

/** Lead com duas serras, sub-oitava, vibrato tardio e portamento entre notas ligadas. */
export const lead = (saida: Faixa, notas: Nota[], o: { corte: number; ganho: number; vibrato: number; camadaAguda?: number }): void => {
  const ordenadas = [...notas].sort((a, b) => a.t - b.t);
  for (let idx = 0; idx < ordenadas.length; idx++) {
    const n = ordenadas[idx];
    const ant = ordenadas[idx - 1];
    const ligada = ant && Math.abs(ant.t + ant.dur - n.t) < 0.02;
    const mDe = ligada ? ant.m : n.m;
    const i0 = Math.floor(n.t * SR);
    const rel = 0.22;
    const len = Math.floor((n.dur + rel) * SR);
    let p1 = 0, p2 = 0.33, p3 = 0.66, p4 = 0;
    const f = new SVF();
    f.definir(o.corte, 0.8);
    for (let k = 0; k < len; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      const glide = ligada ? Math.min(1, t / 0.045) : 1;
      const mAtual = mDe + (n.m - mDe) * glide;
      const vib = o.vibrato * Math.min(1, Math.max(0, (t - 0.22) / 0.3)) * Math.sin(2 * Math.PI * 5.2 * t);
      const f0 = hz(mAtual + vib / 100);
      const d1 = (f0 * Math.pow(2, 7 / 1200)) / SR;
      const d2 = (f0 * Math.pow(2, -7 / 1200)) / SR;
      const d3 = f0 / 2 / SR;
      const s1 = 2 * p1 - 1 - polyblep(p1, d1);
      const s2 = 2 * p2 - 1 - polyblep(p2, d2);
      const s3 = (p3 < 0.5 ? 1 : -1) + polyblep(p3, d3) - polyblep((p3 + 0.5) % 1, d3);
      const s4 = Math.sin(2 * Math.PI * p4);
      p1 += d1; if (p1 >= 1) p1 -= 1;
      p2 += d2; if (p2 >= 1) p2 -= 1;
      p3 += d3; if (p3 >= 1) p3 -= 1;
      p4 += (f0 * 2) / SR; if (p4 >= 1) p4 -= 1;
      const ataque = ligada ? 1 : Math.min(1, t / 0.012);
      const env = ataque * (t < n.dur ? 0.82 + 0.18 * Math.exp(-t / 0.25) : (0.82 + 0.18 * Math.exp(-n.dur / 0.25)) * Math.exp(-(t - n.dur) / (rel / 4)));
      const y = (f.lp(s1 * 0.5 + s2 * 0.5 + s3 * 0.22) + s4 * (o.camadaAguda ?? 0)) * env * n.vel * o.ganho;
      saida.L[i] += y * 0.97;
      saida.R[i] += y;
    }
  }
};

/** Piano aditivo (timbre de "felt piano"): parciais com leve inarmonicidade. */
export const piano = (saida: Faixa, notas: Nota[], o: { ganho: number; brilho: number; semente: number }): void => {
  const rnd = aleatorio(o.semente);
  for (const n of notas) {
    const f0 = hz(n.m);
    const i0 = Math.floor(n.t * SR);
    const tau = 3.2 * Math.pow(261.6 / f0, 0.55); // notas graves duram mais
    const rel = 0.35;
    const len = Math.floor(Math.min(n.dur + rel, n.dur + tau * 1.5) * SR) + 1;
    const B = 0.00025 * Math.pow(f0 / 261.6, 0.6);
    const pan = panorama(Math.max(-0.6, Math.min(0.6, (n.m - 62) / 30)));
    const NP = 10;
    for (let corda = 0; corda < 2; corda++) {
      const desafina = corda === 0 ? -0.9 : 0.9;
      for (let p = 1; p <= NP; p++) {
        const fp = p * f0 * Math.sqrt(1 + B * p * p) * Math.pow(2, desafina / 1200);
        if (fp > SR * 0.45) break;
        const amp = (n.vel * Math.pow(p, -1.15) * Math.exp(-(p - 1) * (0.55 - 0.35 * n.vel * o.brilho))) / 2;
        const t1 = tau / (1 + 0.5 * (p - 1));
        const t2 = t1 * 3.5;
        const w = (2 * Math.PI * fp) / SR;
        const cw = Math.cos(w);
        const sw = Math.sin(w);
        let c = Math.cos(rnd() * 6.283);
        let s = Math.sin(rnd() * 6.283);
        const k1 = Math.exp(-1 / (t1 * SR));
        const k2 = Math.exp(-1 / (t2 * SR));
        let e1 = 0.72;
        let e2 = 0.28;
        for (let k = 0; k < len; k++) {
          const i = i0 + k;
          if (i >= saida.n) break;
          const t = k / SR;
          const nc = c * cw - s * sw;
          s = c * sw + s * cw;
          c = nc;
          e1 *= k1;
          e2 *= k2;
          let env = (e1 + e2) * Math.min(1, t / 0.004);
          if (t > n.dur) env *= Math.exp(-(t - n.dur) / (rel / 4.6));
          const y = s * amp * env * o.ganho;
          saida.L[i] += y * pan[0];
          saida.R[i] += y * pan[1];
        }
      }
    }
    // martelo de feltro (ruído grave e curto)
    const f = new SVF();
    f.definir(700, 0.7);
    for (let k = 0; k < SR * 0.02; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const y = f.lp(rnd() * 2 - 1) * Math.exp(-k / (SR * 0.004)) * 0.08 * n.vel * o.ganho;
      saida.L[i] += y;
      saida.R[i] += y;
    }
  }
};

/** Sino/celesta suave para as memórias. */
export const sino = (saida: Faixa, notas: Nota[], o: { ganho: number }): void => {
  const parciais = [
    [1, 1, 2.6],
    [2.0, 0.32, 1.3],
    [3.0, 0.12, 0.8],
    [4.16, 0.08, 0.5],
    [5.43, 0.05, 0.35],
  ];
  for (const n of notas) {
    const f0 = hz(n.m);
    const i0 = Math.floor(n.t * SR);
    const len = Math.floor(3.2 * SR);
    const pan = panorama(Math.max(-0.5, Math.min(0.5, (n.m - 74) / 20)));
    for (const [razao, amp, dec] of parciais) {
      const w = (2 * Math.PI * f0 * razao) / SR;
      const cw = Math.cos(w), sw = Math.sin(w);
      let c = 1, s = 0, e = 1;
      const k1 = Math.exp(-1 / (dec * SR));
      for (let k = 0; k < len; k++) {
        const i = i0 + k;
        if (i >= saida.n) break;
        const nc = c * cw - s * sw;
        s = c * sw + s * cw;
        c = nc;
        e *= k1;
        const y = s * amp * e * Math.min(1, k / (SR * 0.002)) * n.vel * o.ganho;
        saida.L[i] += y * pan[0];
        saida.R[i] += y * pan[1];
      }
    }
  }
};

/** Baixo: sub senoidal + serra filtrada. */
export const baixo = (saida: Faixa, notas: Nota[], o: { ganho: number; corte: number; serra: number }): void => {
  for (const n of notas) {
    const f0 = hz(n.m);
    const i0 = Math.floor(n.t * SR);
    const len = Math.floor((n.dur + 0.08) * SR);
    let ph = 0, ps = 0;
    const dt = f0 / SR;
    const f = new SVF();
    f.definir(o.corte, 0.8);
    for (let k = 0; k < len; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      const sub = Math.sin(2 * Math.PI * ph);
      const saw = 2 * ps - 1 - polyblep(ps, dt);
      ph += dt; if (ph >= 1) ph -= 1;
      ps += dt; if (ps >= 1) ps -= 1;
      const env = Math.min(1, t / 0.006) * (t < n.dur ? 1 : Math.exp(-(t - n.dur) / 0.02));
      const y = (sub * 0.85 + f.lp(saw) * o.serra) * env * n.vel * o.ganho;
      saida.L[i] += y;
      saida.R[i] += y;
    }
  }
};

// ------------------------------------------------------------------- bateria

export const bumbo = (saida: Faixa, tempos: number[], ganho: number, semente = 1): void => {
  const rnd = aleatorio(semente);
  for (const t0 of tempos) {
    const i0 = Math.floor(t0 * SR);
    let ph = 0;
    const hp = new SVF();
    hp.definir(1800, 0.7);
    for (let k = 0; k < SR * 0.5; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      const f = 46 + 110 * Math.exp(-t / 0.032);
      ph += f / SR;
      const corpo = Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.26) * Math.min(1, t / 0.0015);
      const clique = hp.hp(rnd() * 2 - 1) * Math.exp(-t / 0.0025) * 0.35;
      const y = Math.tanh(1.6 * (corpo + clique)) * 0.82 * ganho;
      saida.L[i] += y;
      saida.R[i] += y;
    }
  }
};

export const palma = (saida: Faixa, tempos: number[], ganho: number, semente = 2): void => {
  const rnd = aleatorio(semente);
  for (const t0 of tempos) {
    const i0 = Math.floor(t0 * SR);
    const f = new SVF();
    f.definir(1350, 1.1);
    const f2 = new SVF();
    f2.definir(2600, 0.9);
    for (let k = 0; k < SR * 0.4; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      let env = 0;
      for (const atraso of [0, 0.009, 0.019]) if (t >= atraso) env += Math.exp(-(t - atraso) / 0.0045) * 0.75;
      if (t >= 0.024) env += Math.exp(-(t - 0.024) / 0.11) * 0.55;
      const r = rnd() * 2 - 1;
      const y = (f.bp(r) + 0.5 * f2.bp(r)) * env * ganho;
      saida.L[i] += y * (0.9 + 0.1 * rnd());
      saida.R[i] += y * (0.9 + 0.1 * rnd());
    }
  }
};

export const caixaSuave = (saida: Faixa, tempos: number[], ganho: number, semente = 3): void => {
  const rnd = aleatorio(semente);
  for (const t0 of tempos) {
    const i0 = Math.floor(t0 * SR);
    const f = new SVF();
    f.definir(2400, 0.8);
    let ph = 0;
    for (let k = 0; k < SR * 0.45; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      ph += (185 + 40 * Math.exp(-t / 0.01)) / SR;
      const corpo = Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.07) * 0.6;
      const esteira = f.bp(rnd() * 2 - 1) * Math.exp(-t / 0.14) * 1.1;
      const y = (corpo + esteira) * Math.min(1, t / 0.002) * ganho;
      saida.L[i] += y;
      saida.R[i] += y;
    }
  }
};

export const chimbal = (saida: Faixa, eventos: { t: number; vel: number; aberto?: boolean }[], ganho: number, semente = 4): void => {
  const rnd = aleatorio(semente);
  for (const e of eventos) {
    const i0 = Math.floor(e.t * SR);
    const dec = e.aberto ? 0.17 : 0.028;
    const f = new SVF();
    f.definir(7800, 0.8);
    const f2 = new SVF();
    f2.definir(11000, 0.7);
    const pan = panorama(e.aberto ? 0.18 : -0.12);
    for (let k = 0; k < SR * dec * 6; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      const r = rnd() * 2 - 1;
      const y = (f.hp(r) * 0.7 + f2.bp(r) * 0.5) * Math.exp(-t / dec) * e.vel * ganho;
      saida.L[i] += y * pan[0];
      saida.R[i] += y * pan[1];
    }
  }
};

export const chocalho = (saida: Faixa, eventos: { t: number; vel: number }[], ganho: number, semente = 5): void => {
  const rnd = aleatorio(semente);
  for (const e of eventos) {
    const i0 = Math.floor(e.t * SR);
    const f = new SVF();
    f.definir(6500, 1.2);
    const pan = panorama(0.3);
    for (let k = 0; k < SR * 0.12; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      const env = Math.min(1, t / 0.012) * Math.exp(-t / 0.045);
      const y = f.bp(rnd() * 2 - 1) * env * e.vel * ganho;
      saida.L[i] += y * pan[0];
      saida.R[i] += y * pan[1];
    }
  }
};

/** Prato (ruído + metálicos inarmônicos), usado com parcimônia. */
export const prato = (saida: Faixa, tempos: number[], ganho: number, semente = 6): void => {
  const rnd = aleatorio(semente);
  const freqs = [296, 412, 534, 627, 819, 1077];
  for (const t0 of tempos) {
    const i0 = Math.floor(t0 * SR);
    const f = new SVF();
    f.definir(5200, 0.6);
    const fm = new SVF();
    fm.definir(7200, 1.4);
    const fases = freqs.map(() => rnd());
    for (let k = 0; k < SR * 2.2; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      let met = 0;
      for (let j = 0; j < freqs.length; j++) {
        fases[j] += (freqs[j] * 7.3) / SR;
        if (fases[j] >= 1) fases[j] -= 1;
        met += fases[j] < 0.5 ? 1 : -1;
      }
      const y = (f.hp(rnd() * 2 - 1) * 0.6 + fm.bp(met / 6) * 0.5) * Math.exp(-t / 0.55) * Math.min(1, t / 0.001) * ganho;
      saida.L[i] += y * (0.85 + 0.15 * Math.sin(t * 3));
      saida.R[i] += y * (0.85 + 0.15 * Math.cos(t * 3));
    }
  }
};

// ----------------------------------------------------------------- efeitos fx

/** Subida de ruído filtrado (riser) com crescendo. */
export const subida = (saida: Faixa, t0: number, dur: number, ganho: number, semente = 7): void => {
  const rnd = aleatorio(semente);
  const i0 = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  const fL = new SVF();
  const fR = new SVF();
  for (let k = 0; k < len; k++) {
    const i = i0 + k;
    if (i >= saida.n) break;
    const u = k / len;
    if ((k & 31) === 0) {
      const fc = 350 * Math.pow(8000 / 350, u);
      fL.definir(fc, 2.2);
      fR.definir(fc * 1.04, 2.2);
    }
    const env = Math.pow(u, 2.2) * ganho;
    saida.L[i] += fL.bp(rnd() * 2 - 1) * env;
    saida.R[i] += fR.bp(rnd() * 2 - 1) * env;
  }
};

/** Impacto grave suave (marca o título). */
export const impacto = (saida: Faixa, t0: number, ganho: number, semente = 8): void => {
  const rnd = aleatorio(semente);
  const i0 = Math.floor(t0 * SR);
  let ph = 0;
  const f = new SVF();
  f.definir(2500, 0.6);
  for (let k = 0; k < SR * 2.5; k++) {
    const i = i0 + k;
    if (i >= saida.n) break;
    const t = k / SR;
    ph += (34 + 46 * Math.exp(-t / 0.09)) / SR;
    const boom = Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.75) * Math.min(1, t / 0.003);
    const ar = f.lp(rnd() * 2 - 1) * Math.exp(-t / 0.18) * 0.25;
    const y = (boom + ar) * ganho;
    saida.L[i] += y;
    saida.R[i] += y;
  }
};

/** Prato invertido (sobe e corta no tempo alvo). */
export const pratoInvertido = (saida: Faixa, alvo: number, dur: number, ganho: number, semente = 9): void => {
  const tmp = new Faixa(Math.floor(dur * SR) + 10);
  prato(tmp, [0], 1, semente);
  const i0 = Math.floor((alvo - dur) * SR);
  const len = Math.floor(dur * SR);
  for (let k = 0; k < len; k++) {
    const i = i0 + k;
    if (i < 0 || i >= saida.n) continue;
    const j = len - 1 - k;
    const fade = Math.min(1, (len - k) / (SR * 0.01));
    saida.L[i] += tmp.L[j] * ganho * fade;
    saida.R[i] += tmp.R[j] * ganho * fade;
  }
};

/** Clique de obturador de câmera digital (dois estalos curtos). */
export const obturador = (saida: Faixa, t0: number, ganho: number, semente = 10): void => {
  const rnd = aleatorio(semente);
  for (const [atraso, amp, fc] of [[0, 1, 3800], [0.075, 0.7, 2900]] as const) {
    const i0 = Math.floor((t0 + atraso) * SR);
    const f = new SVF();
    f.definir(fc, 1.6);
    let ph = 0;
    for (let k = 0; k < SR * 0.05; k++) {
      const i = i0 + k;
      if (i >= saida.n) break;
      const t = k / SR;
      ph += 160 / SR;
      const y = (f.bp(rnd() * 2 - 1) * Math.exp(-t / 0.004) + Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.012) * 0.25) * amp * ganho;
      saida.L[i] += y;
      saida.R[i] += y;
    }
  }
};

/** Bipe discreto de botão de câmera digital. */
export const bipe = (saida: Faixa, t0: number, ganho: number): void => {
  const i0 = Math.floor(t0 * SR);
  for (let k = 0; k < SR * 0.06; k++) {
    const i = i0 + k;
    if (i >= saida.n) break;
    const t = k / SR;
    const env = Math.min(1, t / 0.002) * (t < 0.035 ? 1 : Math.exp(-(t - 0.035) / 0.006));
    const y = Math.sin(2 * Math.PI * 2730 * t) * env * ganho;
    saida.L[i] += y;
    saida.R[i] += y;
  }
};

// ------------------------------------------------------------------- efeitos

/** Reverb por rede de atraso com realimentação (FDN 8×8, matriz de Householder). */
export const reverb = (
  entrada: Faixa,
  o: { rt60: number; amortecimento: number; preAtraso: number; tamanho: number },
): Faixa => {
  const n = entrada.n;
  const saida = new Faixa(n);
  const base = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116].map((d) => Math.floor(d * o.tamanho * (SR / 44100)));
  const linhas = base.map((d) => new Float32Array(d));
  const pos = base.map(() => 0);
  const g = base.map((d) => Math.pow(10, (-3 * d) / (o.rt60 * SR)));
  const lp = base.map(() => 0);
  const pre = Math.floor(o.preAtraso * SR);
  // difusão de entrada: 4 allpass em série
  const apLen = [225, 556, 441, 341].map((d) => Math.floor(d * (SR / 44100)));
  const apBuf = apLen.map((d) => new Float32Array(d));
  const apPos = apLen.map(() => 0);
  const v = new Float64Array(8);
  const sinais = [1, -1, 1, -1, 1, -1, 1, -1];
  for (let i = 0; i < n; i++) {
    const j = i - pre;
    let x = j >= 0 ? (entrada.L[j] + entrada.R[j]) * 0.5 : 0;
    for (let a = 0; a < 4; a++) {
      const b = apBuf[a];
      const p = apPos[a];
      const atrasado = b[p];
      const y = -0.5 * x + atrasado;
      b[p] = x + 0.5 * y;
      apPos[a] = (p + 1) % b.length;
      x = y;
    }
    let soma = 0;
    for (let k = 0; k < 8; k++) {
      const s = linhas[k][pos[k]];
      lp[k] = s * (1 - o.amortecimento) + lp[k] * o.amortecimento;
      v[k] = lp[k] * g[k];
      soma += v[k];
    }
    const h = (2 / 8) * soma;
    let l = 0, r = 0;
    for (let k = 0; k < 8; k++) {
      const s = v[k] - h + x * sinais[k] * 0.35;
      linhas[k][pos[k]] = s;
      pos[k] = (pos[k] + 1) % linhas[k].length;
      if (k % 2 === 0) l += v[k] * (k % 4 === 0 ? 1 : -1);
      else r += v[k] * (k % 4 === 1 ? 1 : -1);
    }
    saida.L[i] = l * 0.6;
    saida.R[i] = r * 0.6;
  }
  return saida;
};

/** Delay ping-pong com filtro na realimentação. */
export const pingPong = (entrada: Faixa, tempo: number, realim: number, corte: number): Faixa => {
  const n = entrada.n;
  const saida = new Faixa(n);
  const d = Math.floor(tempo * SR);
  const bl = new Float32Array(d);
  const br = new Float32Array(d);
  let p = 0;
  let fl = 0, fr = 0;
  const a = 1 - Math.exp((-2 * Math.PI * corte) / SR);
  for (let i = 0; i < n; i++) {
    const outL = bl[p];
    const outR = br[p];
    fl += a * (outR - fl);
    fr += a * (outL - fr);
    bl[p] = (entrada.L[i] + entrada.R[i]) * 0.5 + fl * realim;
    br[p] = fr * realim;
    p = (p + 1) % d;
    saida.L[i] = outL;
    saida.R[i] = outR;
  }
  return saida;
};

/** Chorus estéreo (duas linhas moduladas). */
export const chorus = (f: Faixa, taxa: number, prof: number, mix: number): void => {
  const n = f.n;
  const max = Math.floor(0.04 * SR);
  const bl = new Float32Array(max);
  const br = new Float32Array(max);
  let p = 0;
  for (let i = 0; i < n; i++) {
    bl[p] = f.L[i];
    br[p] = f.R[i];
    const t = i / SR;
    const dl = (0.012 + prof * (0.5 + 0.5 * Math.sin(2 * Math.PI * taxa * t))) * SR;
    const dr = (0.012 + prof * (0.5 + 0.5 * Math.cos(2 * Math.PI * taxa * 1.07 * t))) * SR;
    const ler = (b: Float32Array, atraso: number): number => {
      let q = p - atraso;
      while (q < 0) q += max;
      const q0 = Math.floor(q);
      const fr = q - q0;
      return b[q0 % max] * (1 - fr) + b[(q0 + 1) % max] * fr;
    };
    const wl = ler(bl, dl);
    const wr = ler(br, dr);
    f.L[i] = f.L[i] * (1 - mix * 0.5) + wl * mix;
    f.R[i] = f.R[i] * (1 - mix * 0.5) + wr * mix;
    p = (p + 1) % max;
  }
};

/** Curva de ganho de sidechain ("respiração" ao ritmo do bumbo). */
export const curvaSidechain = (n: number, tempos: number[], prof: number, retorno: number): Float32Array => {
  const g = new Float32Array(n).fill(1);
  for (const t0 of tempos) {
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(retorno * SR);
    const ataque = Math.floor(0.003 * SR);
    for (let k = -ataque; k < len; k++) {
      const i = i0 + k;
      if (i < 0 || i >= n) continue;
      let d: number;
      if (k < 0) d = prof * (1 + k / ataque);
      else d = prof * (0.5 + 0.5 * Math.cos((Math.PI * k) / len));
      g[i] = Math.min(g[i], 1 - d);
    }
  }
  return g;
};

/** Passa-baixas automatizado no barramento (para "derreter" a música). */
export const filtroAutomatizado = (f: Faixa, pontos: [number, number][]): void => {
  if (!pontos.length) return;
  const sl = new SVF();
  const sr = new SVF();
  const corte = (t: number): number => {
    if (t <= pontos[0][0]) return pontos[0][1];
    for (let k = 1; k < pontos.length; k++) {
      if (t <= pontos[k][0]) {
        const [t0, c0] = pontos[k - 1];
        const [t1, c1] = pontos[k];
        const u = (t - t0) / (t1 - t0);
        return c0 * Math.pow(c1 / c0, u);
      }
    }
    return pontos[pontos.length - 1][1];
  };
  for (let i = 0; i < f.n; i++) {
    if ((i & 31) === 0) {
      const c = corte(i / SR);
      sl.definir(c, 0.75);
      sr.definir(c, 0.75);
    }
    f.L[i] = sl.lp(f.L[i]);
    f.R[i] = sr.lp(f.R[i]);
  }
};

export const saturar = (f: Faixa, drive: number): void => {
  const norm = Math.tanh(drive);
  for (let i = 0; i < f.n; i++) {
    f.L[i] = Math.tanh(f.L[i] * drive) / norm;
    f.R[i] = Math.tanh(f.R[i] * drive) / norm;
  }
};

export const picoAbsoluto = (f: Faixa): number => {
  let p = 0;
  for (let i = 0; i < f.n; i++) p = Math.max(p, Math.abs(f.L[i]), Math.abs(f.R[i]));
  return p;
};
