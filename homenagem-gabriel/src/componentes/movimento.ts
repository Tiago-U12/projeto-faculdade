/** Movimentos de câmera suaves (Ken Burns) e curvas de animação. */
import { Easing, interpolate } from 'remotion';
import type { Movimento } from '../timeline.ts';

export const suave = Easing.bezier(0.45, 0, 0.55, 1);
export const saida = Easing.bezier(0.16, 1, 0.3, 1);
export const entrada = Easing.bezier(0.7, 0, 0.84, 0);

/**
 * Transformação CSS do movimento ao longo do plano.
 * Linear e sem travar no fim: durante um dissolve o plano continua andando.
 */
export const transformacao = (mov: Movimento | undefined, frame: number, duracao: number, rotBase = 0): string => {
  const p = frame / Math.max(1, duracao);
  const lerp = (par: [number, number] | undefined, padrao: number) =>
    par ? interpolate(p, [0, 1], par, { extrapolateLeft: 'clamp', extrapolateRight: 'extend' }) : padrao;
  const z = lerp(mov?.zoom, 1);
  const x = lerp(mov?.x, 0);
  const y = lerp(mov?.y, 0);
  const r = mov?.rot ? lerp(mov.rot, rotBase) : rotBase;
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${z.toFixed(5)}) rotate(${r.toFixed(3)}deg)`;
};

/** Valor 0→1→0 para entrar e sair (em quadros). */
export const envelope = (frame: number, ini: number, fim: number, subida: number, descida: number): number => {
  if (frame < ini || frame > fim) return 0;
  const a = subida > 0 ? interpolate(frame, [ini, ini + subida], [0, 1], { extrapolateRight: 'clamp', easing: saida }) : 1;
  const b = descida > 0 ? interpolate(frame, [fim - descida, fim], [1, 0], { extrapolateLeft: 'clamp', easing: suave }) : 1;
  return Math.min(a, b);
};
