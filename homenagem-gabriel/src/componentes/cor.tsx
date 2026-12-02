/**
 * Correção de cor moderada, feita com filtros SVG aplicados por CSS.
 * Nada aqui altera formas ou rostos: só exposição, contraste, saturação,
 * balanço de branco e uma curva suave de "papel fotográfico" comum a todo o filme.
 */
import React from 'react';
import type { Correcao } from '../timeline.ts';

type Matriz = number[]; // 3×4 (linhas R, G, B; colunas r, g, b, deslocamento)

const IDENTIDADE: Matriz = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

/** a ∘ b (aplica b, depois a). */
const compor = (a: Matriz, b: Matriz): Matriz => {
  const r = new Array<number>(12).fill(0);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j];
    r[i * 4 + 3] = a[i * 4] * b[3] + a[i * 4 + 1] * b[7] + a[i * 4 + 2] * b[11] + a[i * 4 + 3];
  }
  return r;
};

const diagonal = (r: number, g: number, b: number, o: [number, number, number] = [0, 0, 0]): Matriz => [r, 0, 0, o[0], 0, g, 0, o[1], 0, 0, b, o[2]];

const LUMA = [0.2126, 0.7152, 0.0722];

export const matrizDeCor = (c: Correcao = {}): string => {
  let m = IDENTIDADE;
  const aplicar = (x: Matriz) => {
    m = compor(x, m);
  };
  if (c.pretos) {
    const k = 1 / (1 - c.pretos);
    aplicar(diagonal(k, k, k, [-c.pretos * k, -c.pretos * k, -c.pretos * k]));
  }
  if (c.contraste) {
    const k = 1 + c.contraste;
    const o = 0.5 * (1 - k);
    aplicar(diagonal(k, k, k, [o, o, o]));
  }
  if (c.saturacao) {
    const k = 1 + c.saturacao;
    const s: Matriz = [];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) s.push((1 - k) * LUMA[j] + (i === j ? k : 0));
      s.push(0);
    }
    aplicar(s);
  }
  if (c.temperatura) {
    const t = c.temperatura;
    aplicar(diagonal(1 + 0.06 * t, 1 + 0.01 * t, 1 - 0.075 * t));
  }
  if (c.tinta) {
    const t = c.tinta;
    aplicar(diagonal(1 + 0.02 * t, 1 - 0.045 * t, 1 + 0.02 * t));
  }
  const v = [m[0], m[1], m[2], 0, m[3], m[4], m[5], m[6], 0, m[7], m[8], m[9], m[10], 0, m[11], 0, 0, 0, 1, 0];
  return v.map((x) => +x.toFixed(5)).join(' ');
};

/** Curva comum do filme: pretos levemente levantados, altas suaves e um toque creme nas luzes. */
const CURVA = {
  r: '0.026 0.232 0.508 0.783 0.976',
  g: '0.022 0.224 0.5 0.773 0.964',
  b: '0.03 0.219 0.49 0.759 0.946',
};

type PropsFiltro = { id: string; cor?: Correcao; curva?: boolean };

/** Um <filter> SVG com a correção do plano + curva do filme. */
export const FiltroDeCor: React.FC<PropsFiltro> = ({ id, cor = {}, curva = true }) => {
  const e = cor.exposicao ?? 0;
  const amp = Math.pow(2, 0.35 * e);
  const expoente = 1 / (1 + 0.55 * e);
  return (
    <filter id={id} colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
      {e !== 0 ? (
        <feComponentTransfer>
          <feFuncR type="gamma" amplitude={amp} exponent={expoente} offset={0} />
          <feFuncG type="gamma" amplitude={amp} exponent={expoente} offset={0} />
          <feFuncB type="gamma" amplitude={amp} exponent={expoente} offset={0} />
        </feComponentTransfer>
      ) : null}
      <feColorMatrix type="matrix" values={matrizDeCor(cor)} />
      {curva ? (
        <feComponentTransfer>
          <feFuncR type="table" tableValues={CURVA.r} />
          <feFuncG type="table" tableValues={CURVA.g} />
          <feFuncB type="table" tableValues={CURVA.b} />
        </feComponentTransfer>
      ) : null}
    </filter>
  );
};

/** Bloco <svg> invisível com vários filtros. */
export const DefinicoesDeFiltros: React.FC<{ filtros: PropsFiltro[] }> = ({ filtros }) => (
  <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
    <defs>
      {filtros.map((f) => (
        <FiltroDeCor key={f.id} {...f} />
      ))}
    </defs>
  </svg>
);

export const idFiltro = (planoId: string): string => `cor-${planoId}`;
