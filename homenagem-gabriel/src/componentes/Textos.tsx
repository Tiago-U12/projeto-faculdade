/**
 * Textos do filme: entram linha a linha com um leve foco, saem juntos.
 * Ficam sempre na área segura do Instagram (aprox. y 220–1550).
 */
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { FPS, PALETA, type Texto } from '../timeline.ts';
import { saida, suave } from './movimento.ts';
import { SERIFADA, SEM_SERIFA } from './fontes.ts';

const SOMBRA = '0 2px 22px rgba(0,0,0,0.6), 0 1px 3px rgba(0,0,0,0.55)';

type Linha = { texto: string; estilo: React.CSSProperties };

/** Quebra o estilo "titulo": "Feliz aniversário, Gabriel." → duas linhas com hierarquia. */
const linhasDoBloco = (t: Texto): Linha[] => {
  switch (t.estilo) {
    case 'citacao':
      return t.linhas.map((texto) => ({ texto, estilo: { fontFamily: SERIFADA, fontStyle: 'italic', fontSize: 72, lineHeight: 1.14, color: PALETA.creme } }));
    case 'mensagem':
      return t.linhas.map((texto) => ({ texto, estilo: { fontFamily: SERIFADA, fontSize: 56, lineHeight: 1.24, color: PALETA.creme } }));
    case 'titulo': {
      const unico = t.linhas.join(' ');
      const i = unico.lastIndexOf(', ');
      if (i < 0) return [{ texto: unico, estilo: { fontFamily: SERIFADA, fontSize: 120, lineHeight: 1.05, color: PALETA.creme } }];
      return [
        { texto: unico.slice(0, i + 1), estilo: { fontFamily: SERIFADA, fontStyle: 'italic', fontSize: 66, lineHeight: 1.2, color: PALETA.cremeSuave } },
        { texto: unico.slice(i + 2), estilo: { fontFamily: SERIFADA, fontSize: 158, lineHeight: 1.0, color: PALETA.creme } },
      ];
    }
    case 'assinatura':
      return t.linhas.map((texto) => ({
        texto,
        estilo: { fontFamily: SEM_SERIFA, fontWeight: 600, fontSize: 28, lineHeight: 1.4, letterSpacing: '0.34em', textTransform: 'uppercase', color: PALETA.ambar },
      }));
  }
};

/** Renderiza a última letra "." do nome em âmbar, como no título. */
const comPontoAmbar = (texto: string): React.ReactNode =>
  texto.endsWith('Gabriel.') ? (
    <>
      {texto.slice(0, -1)}
      <span style={{ color: PALETA.ambar }}>.</span>
    </>
  ) : (
    texto
  );

export const BlocoDeTexto: React.FC<{ texto: Texto; escurecerFundo?: boolean }> = ({ texto, escurecerFundo = false }) => {
  const frame = useCurrentFrame(); // relativo ao início do texto
  const duracao = Math.round((texto.ate - texto.de) * FPS);
  const linhas = linhasDoBloco(texto);
  const atraso = texto.estilo === 'titulo' ? 10 : 7;
  const saidaQ = 12;
  const fora = interpolate(frame, [duracao - saidaQ, duracao], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: suave });
  const subidaFora = interpolate(frame, [duracao - saidaQ, duracao], [0, -8], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const fundo = Math.min(interpolate(frame, [0, 14], [0, 1], { extrapolateRight: 'clamp' }), fora);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: texto.y, transform: 'translateY(-50%)' }}>
      {escurecerFundo ? (
        <div
          style={{
            position: 'absolute',
            left: -60,
            right: -60,
            top: -170,
            bottom: -170,
            background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(8,6,5,0.55) 0%, rgba(8,6,5,0.28) 45%, rgba(8,6,5,0) 75%)',
            opacity: fundo,
          }}
        />
      ) : null}
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0 80px', textAlign: 'center' }}>
        {texto.estilo === 'assinatura' ? (
          <div style={{ width: 120, height: 1, background: 'rgba(224,164,90,0.65)', marginBottom: 26, opacity: Math.min(fora, interpolate(frame, [0, 18], [0, 1], { extrapolateRight: 'clamp' })) }} />
        ) : null}
        {linhas.map((l, i) => {
          const f = frame - i * atraso;
          const o = interpolate(f, [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: suave });
          const y = interpolate(f, [0, 20], [22, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: saida });
          const b = interpolate(f, [0, 14], [7, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return (
            <div
              key={i}
              style={{
                ...l.estilo,
                opacity: Math.min(o, fora),
                transform: `translateY(${(y + subidaFora).toFixed(2)}px)`,
                filter: b > 0.05 ? `blur(${b.toFixed(2)}px)` : undefined,
                textShadow: SOMBRA,
                whiteSpace: 'nowrap',
              }}
            >
              {comPontoAmbar(l.texto)}
            </div>
          );
        })}
      </div>
    </div>
  );
};
