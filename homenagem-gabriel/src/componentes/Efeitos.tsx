/**
 * Acabamento: granulação digital discreta, vinheta, luz vazada rara,
 * lampejo de obturador e fades de abertura/fechamento.
 */
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { LARGURA, ALTURA } from '../timeline.ts';
import { saida, suave } from './movimento.ts';

/** Granulação determinística (mesma semente por quadro → render reproduzível). */
export const Grao: React.FC<{ intensidade?: number }> = ({ intensidade = 0.07 }) => {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  const w = LARGURA / 2;
  const h = ALTURA / 2;
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    let s = (frame * 2654435761) >>> 0 || 1;
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      s ^= s << 13;
      s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5;
      s >>>= 0;
      const v = 128 + (((s & 0xffff) / 0xffff) - 0.5) * 150;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [frame, w, h]);
  return <canvas ref={ref} width={w} height={h} style={{ position: 'absolute', inset: 0, width: LARGURA, height: ALTURA, mixBlendMode: 'overlay', opacity: intensidade }} />;
};

export const Vinheta: React.FC<{ forca?: number }> = ({ forca = 0.5 }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse 78% 62% at 50% 48%, rgba(0,0,0,0) 55%, rgba(0,0,0,${forca}) 100%)`, pointerEvents: 'none' }} />
);

/** Obturador: piscada escura de 2 quadros e um flash curto que se apaga. */
export const Obturador: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame > 9) return null;
  const preto = frame < 1 ? 0.85 : 0;
  const branco = frame >= 1 ? interpolate(frame, [1, 9], [0.55, 0], { extrapolateRight: 'clamp', easing: saida }) : 0;
  return (
    <>
      {preto ? <AbsoluteFill style={{ backgroundColor: '#000', opacity: preto }} /> : null}
      {branco > 0 ? <AbsoluteFill style={{ backgroundColor: '#fff6ea', opacity: branco }} /> : null}
    </>
  );
};

/** Luz vazada quente, rara e suave (só em duas viradas do filme). */
export const LuzVazada: React.FC<{ duracao: number; de?: [number, number]; ate?: [number, number]; pico?: number }> = ({
  duracao,
  de = [-10, 30],
  ate = [60, 55],
  pico = 0.3,
}) => {
  const frame = useCurrentFrame();
  const p = frame / duracao;
  const o = interpolate(p, [0, 0.35, 1], [0, pico, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: suave });
  const x = interpolate(p, [0, 1], [de[0], ate[0]]);
  const y = interpolate(p, [0, 1], [de[1], ate[1]]);
  return (
    <AbsoluteFill
      style={{
        mixBlendMode: 'screen',
        opacity: o,
        background: `radial-gradient(ellipse 65% 45% at ${x}% ${y}%, rgba(255,178,96,0.95) 0%, rgba(240,120,48,0.55) 35%, rgba(200,70,30,0) 70%)`,
      }}
    />
  );
};

/** Abre do preto e fecha no preto. */
export const Fades: React.FC<{ abertura: number; fechamento: number }> = ({ abertura, fechamento }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const a = interpolate(frame, [0, abertura], [1, 0], { extrapolateRight: 'clamp', easing: suave });
  const f = interpolate(frame, [durationInFrames - fechamento, durationInFrames - 1], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: suave });
  const o = Math.max(a, f);
  return o > 0 ? <AbsoluteFill style={{ backgroundColor: '#000', opacity: o }} /> : null;
};
