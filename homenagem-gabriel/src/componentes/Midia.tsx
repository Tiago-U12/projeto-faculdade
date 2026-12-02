/**
 * Os planos visuais: vídeo vertical, vídeo horizontal com fundo derivado,
 * foto em tela cheia, foto impressa, visor de câmera digital e o título.
 * Regra de ouro: nunca esticar, nunca recortar rostos — quando a proporção não
 * cabe no 9:16, a foto aparece inteira sobre um fundo feito dela mesma.
 */
import React from 'react';
import { AbsoluteFill, Freeze, Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { FPS, LARGURA, ALTURA, PALETA, type PlanoNaTimeline, type PlanoFoto, type PlanoVideo, type PlanoTitulo } from '../timeline.ts';
import { DIMENSOES, caminhoFoto } from '../fotos.ts';
import { idFiltro } from './cor.tsx';
import { transformacao, saida, suave } from './movimento.ts';
import { MONO, SERIFADA } from './fontes.ts';

const filtroDoPlano = (p: PlanoNaTimeline): string => `url(#${idFiltro(p.id)})`;

// ------------------------------------------------------------------ fundos

/** Fundo derivado da própria imagem: ampliada, desfocada e escurecida. */
const FundoDerivado: React.FC<{ children: React.ReactNode; brilho?: number; filtro?: string }> = ({ children, brilho = 0.42, filtro }) => (
  <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: PALETA.preto }}>
    <AbsoluteFill style={{ transform: 'scale(1.18)', filter: `${filtro ?? ''} blur(34px) brightness(${brilho}) saturate(0.85)` }}>{children}</AbsoluteFill>
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse 70% 55% at 50% 50%, rgba(11,9,7,0) 0%, rgba(11,9,7,0.55) 100%)' }} />
  </AbsoluteFill>
);

// ------------------------------------------------------------------ vídeo

const Video: React.FC<{ plano: PlanoVideo & PlanoNaTimeline; estilo?: React.CSSProperties }> = ({ plano, estilo }) => (
  <OffthreadVideo
    src={staticFile(`proxies/${plano.fonte}.mp4`)}
    trimBefore={Math.round(plano.de * FPS)}
    muted
    style={{ width: '100%', height: '100%', objectFit: 'cover', ...estilo }}
  />
);

/** Na "cauda" (durante o dissolve para o próximo plano) o vídeo fica congelado no último quadro. */
const comCauda = (frame: number, plano: PlanoNaTimeline, conteudo: React.ReactNode): React.ReactNode =>
  frame >= plano.duracaoQuadros ? <Freeze frame={plano.duracaoQuadros - 1}>{conteudo}</Freeze> : conteudo;

export const PlanoDeVideo: React.FC<{ plano: PlanoVideo & PlanoNaTimeline }> = ({ plano }) => {
  const frame = useCurrentFrame();
  const t = transformacao(plano.movimento, frame, plano.duracaoQuadros);
  if (!plano.horizontal) {
    return (
      <AbsoluteFill style={{ overflow: 'hidden' }}>
        <AbsoluteFill style={{ transform: t, filter: filtroDoPlano(plano) }}>{comCauda(frame, plano, <Video plano={plano} />)}</AbsoluteFill>
      </AbsoluteFill>
    );
  }
  // horizontal: inteiro na largura, sobre o próprio vídeo desfocado
  const altura = Math.round((LARGURA * 9) / 16);
  return (
    <AbsoluteFill>
      <FundoDerivado filtro={filtroDoPlano(plano)}>{comCauda(frame, plano, <Video plano={plano} />)}</FundoDerivado>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: (ALTURA - altura) / 2,
          width: LARGURA,
          height: altura,
          transform: t,
          filter: filtroDoPlano(plano),
          boxShadow: '0 30px 80px rgba(0,0,0,0.55)',
          overflow: 'hidden',
        }}
      >
        {comCauda(frame, plano, <Video plano={plano} />)}
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ fotos

const Foto: React.FC<{ plano: PlanoFoto; estilo?: React.CSSProperties }> = ({ plano, estilo }) => (
  <Img src={staticFile(caminhoFoto(plano.foto))} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...estilo }} />
);

export const FotoCheia: React.FC<{ plano: PlanoFoto & PlanoNaTimeline }> = ({ plano }) => {
  const frame = useCurrentFrame();
  const { w, h } = DIMENSOES[plano.foto];
  const [fx, fy] = plano.foco ?? [0.5, 0.5];
  const t = transformacao(plano.movimento, frame, plano.duracaoQuadros);
  const origem = `${fx * 100}% ${fy * 100}%`;
  // Só preenche o quadro quando a foto já é ~9:16 (nada de rosto cortado nas laterais).
  const cabeNoQuadro = h >= w && Math.abs(w / h - LARGURA / ALTURA) < 0.03;
  if (cabeNoQuadro) {
    // vertical 9:16: preenche o quadro
    return (
      <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: PALETA.preto }}>
        <AbsoluteFill style={{ transform: t, transformOrigin: origem, filter: filtroDoPlano(plano) }}>
          <Foto plano={plano} estilo={{ objectPosition: origem }} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  // demais proporções: foto inteira na largura, sobre fundo derivado da própria foto
  const altura = Math.round((LARGURA * h) / w);
  const centro = plano.centroY ?? ALTURA / 2;
  return (
    <AbsoluteFill>
      <FundoDerivado filtro={filtroDoPlano(plano)}>
        <Foto plano={plano} />
      </FundoDerivado>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: centro - altura / 2,
          width: LARGURA,
          height: altura,
          transform: t,
          transformOrigin: origem,
          filter: filtroDoPlano(plano),
          boxShadow: '0 30px 90px rgba(0,0,0,0.6)',
        }}
      >
        <Foto plano={plano} />
      </div>
    </AbsoluteFill>
  );
};

/** Moldura de foto impressa (papel creme, sombra e um leve brilho de papel). */
const Impressao: React.FC<{
  largura: number;
  altura: number;
  centroY: number;
  transform: string;
  borda?: number;
  children: React.ReactNode;
  filtroImagem?: string;
}> = ({ largura, altura, centroY, transform, borda = 22, children, filtroImagem }) => (
  <div
    style={{
      position: 'absolute',
      left: (LARGURA - largura) / 2 - borda,
      top: centroY - altura / 2 - borda,
      width: largura + 2 * borda,
      height: altura + 2 * borda,
      padding: borda,
      boxSizing: 'border-box',
      background: 'linear-gradient(160deg, #f6eedf 0%, #efe5d3 55%, #e6dac5 100%)',
      borderRadius: 3,
      transform,
      boxShadow: '0 50px 90px rgba(0,0,0,0.55), 0 14px 26px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.35)',
    }}
  >
    <div style={{ width: largura, height: altura, overflow: 'hidden', position: 'relative', filter: filtroImagem, backgroundColor: '#111' }}>{children}</div>
    {/* brilho do papel fotográfico */}
    <div
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: 3,
        background: 'linear-gradient(118deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.03) 32%, rgba(255,255,255,0) 33%, rgba(255,255,255,0) 100%)',
        pointerEvents: 'none',
      }}
    />
  </div>
);

export const FotoImpressa: React.FC<{ plano: PlanoFoto & PlanoNaTimeline }> = ({ plano }) => {
  const frame = useCurrentFrame();
  const { w, h } = DIMENSOES[plano.foto];
  const horizontal = w > h;
  const largura = horizontal ? 920 : Math.round((1060 * w) / h);
  const altura = horizontal ? Math.round((920 * h) / w) : 1060;
  const centro = plano.centroY ?? (horizontal ? 900 : 920);
  // a foto "pousa" na mesa nos primeiros quadros
  const pouso = interpolate(frame, [0, 9], [1.035, 1], { extrapolateRight: 'clamp', easing: saida });
  const t = `${transformacao(plano.movimento, frame, plano.duracaoQuadros, plano.inclinacao ?? 0)} scale(${pouso.toFixed(4)})`;
  return (
    <AbsoluteFill>
      <FundoDerivado brilho={0.3} filtro={filtroDoPlano(plano)}>
        <Foto plano={plano} />
      </FundoDerivado>
      <Impressao largura={largura} altura={altura} centroY={centro} transform={t} filtroImagem={filtroDoPlano(plano)}>
        <Foto plano={plano} />
      </Impressao>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------- visor da câmera

const Bateria: React.FC = () => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
    <div style={{ width: 52, height: 26, border: '3px solid rgba(255,255,255,0.9)', borderRadius: 4, padding: 3, boxSizing: 'border-box', display: 'flex', gap: 3 }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ flex: 1, background: 'rgba(255,255,255,0.9)' }} />
      ))}
    </div>
    <div style={{ width: 5, height: 11, background: 'rgba(255,255,255,0.9)', borderRadius: 1 }} />
  </div>
);

export const FotoLcd: React.FC<{ plano: PlanoFoto & PlanoNaTimeline; progressoGrupo: number }> = ({ plano, progressoGrupo }) => {
  const frame = useCurrentFrame();
  const corpoL = 1000;
  const corpoA = 900;
  const telaL = 920;
  const telaA = 690;
  const escala = 1 + 0.035 * progressoGrupo;
  const ligando = frame < 2; // ao passar a foto, o visor pisca em preto
  const osd: React.CSSProperties = { fontFamily: MONO, fontWeight: 500, fontSize: 30, color: 'rgba(255,255,255,0.92)', textShadow: '0 1px 2px rgba(0,0,0,0.9)', letterSpacing: '0.04em' };
  return (
    <AbsoluteFill>
      <FundoDerivado brilho={0.22} filtro={filtroDoPlano(plano)}>
        <Foto plano={plano} />
      </FundoDerivado>
      <div
        style={{
          position: 'absolute',
          left: (LARGURA - corpoL) / 2,
          top: 930 - corpoA / 2,
          width: corpoL,
          height: corpoA,
          borderRadius: 58,
          background: 'linear-gradient(165deg, #2c2c30 0%, #1b1b1e 45%, #111113 100%)',
          boxShadow: '0 60px 120px rgba(0,0,0,0.7), inset 0 2px 0 rgba(255,255,255,0.09), inset 0 -3px 0 rgba(0,0,0,0.5)',
          transform: `scale(${escala.toFixed(4)})`,
        }}
      >
        {/* tela */}
        <div
          style={{
            position: 'absolute',
            left: (corpoL - telaL) / 2,
            top: 40,
            width: telaL,
            height: telaA,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: '#020203',
            boxShadow: '0 0 0 4px #070708, 0 0 0 6px #2f2f33',
          }}
        >
          {!ligando ? (
            <AbsoluteFill style={{ filter: `${filtroDoPlano(plano)} saturate(1.08) contrast(1.04)` }}>
              <Foto plano={plano} />
            </AbsoluteFill>
          ) : null}
          {/* linhas e matiz de LCD antigo */}
          <AbsoluteFill style={{ background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.16) 0px, rgba(0,0,0,0.16) 1px, rgba(0,0,0,0) 1px, rgba(0,0,0,0) 3px)' }} />
          <AbsoluteFill style={{ background: 'rgba(120,150,255,0.06)', mixBlendMode: 'screen' }} />
          <AbsoluteFill style={{ background: 'radial-gradient(ellipse 80% 75% at 50% 50%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.35) 100%)' }} />
          {/* reflexo no vidro */}
          <AbsoluteFill style={{ background: 'linear-gradient(128deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.04) 38%, rgba(255,255,255,0) 39%)' }} />
          {/* informações do visor */}
          <div style={{ position: 'absolute', left: 30, top: 24, ...osd, display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ fontSize: 30 }}>▶</span>
          </div>
          <div style={{ position: 'absolute', right: 30, top: 26 }}>
            <Bateria />
          </div>
          <div style={{ position: 'absolute', left: 30, bottom: 22, ...osd }}>{plano.contador ?? ''}</div>
        </div>
        {/* botões abaixo da tela */}
        <div style={{ position: 'absolute', left: 70, right: 70, top: 40 + telaA + 50, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {['MENU', 'DISP', '▶', '⌫'].map((rotulo) => (
            <div key={rotulo} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 40% 35%, #3a3a3f 0%, #1a1a1c 70%)',
                  boxShadow: '0 3px 6px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.1)',
                }}
              />
              <div style={{ fontFamily: MONO, fontSize: 18, color: 'rgba(220,220,225,0.45)', letterSpacing: '0.12em' }}>{rotulo}</div>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ título

export const PlanoDoTitulo: React.FC<{ plano: PlanoTitulo & PlanoNaTimeline }> = ({ plano }) => {
  const frame = useCurrentFrame();
  const src = staticFile(`proxies/quadro_${plano.fonte}_${Math.round(plano.quadro * FPS)}.png`);
  const largura = 560;
  const altura = Math.round((largura * 16) / 9);
  // a foto "revela": começa estourada e sem cor, como recém-saída do flash
  const revela = interpolate(frame, [1, 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: saida });
  const brilho = 1 + 0.6 * (1 - revela);
  const sat = 0.25 + 0.75 * revela;
  const pouso = interpolate(frame, [0, 12], [1.06, 1], { extrapolateRight: 'clamp', easing: saida });
  const rot = interpolate(frame, [0, 12, plano.duracaoQuadros], [-4, -2.2, -1.6], { extrapolateRight: 'clamp', easing: suave });
  const deriva = interpolate(frame, [0, plano.duracaoQuadros], [0, -10]);
  const nome = 'Gabriel';
  const inicioNome = 12; // na segunda batida
  const inicioSub = 42;
  return (
    <AbsoluteFill>
      <FundoDerivado brilho={0.26} filtro={filtroDoPlano(plano)}>
        <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </FundoDerivado>
      <Impressao
        largura={largura}
        altura={altura}
        centroY={700}
        borda={20}
        transform={`translateY(${deriva}px) rotate(${rot}deg) scale(${pouso})`}
        filtroImagem={`${filtroDoPlano(plano)} brightness(${brilho.toFixed(3)}) saturate(${sat.toFixed(3)})`}
      >
        <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </Impressao>
      {/* Título */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1235, display: 'flex', justifyContent: 'center', fontFamily: SERIFADA, fontSize: 176, lineHeight: 1, color: PALETA.creme, textShadow: '0 4px 30px rgba(0,0,0,0.6)' }}>
        {[...nome, '.'].map((letra, i) => {
          const f = frame - inicioNome - i * 2;
          const o = interpolate(f, [0, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const y = interpolate(f, [0, 14], [26, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: saida });
          const b = interpolate(f, [0, 10], [10, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return (
            <span key={i} style={{ display: 'inline-block', opacity: o, transform: `translateY(${y}px)`, filter: `blur(${b}px)`, color: letra === '.' ? PALETA.ambar : undefined }}>
              {letra}
            </span>
          );
        })}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 1440,
          textAlign: 'center',
          fontFamily: SERIFADA,
          fontStyle: 'italic',
          fontSize: 60,
          color: PALETA.cremeSuave,
          letterSpacing: '0.01em',
          opacity: interpolate(frame, [inicioSub, inicioSub + 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          transform: `translateY(${interpolate(frame, [inicioSub, inicioSub + 18], [16, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: saida })}px)`,
          textShadow: '0 2px 18px rgba(0,0,0,0.7)',
        }}
      >
        <span style={{ display: 'inline-block', width: 54, height: 1, background: 'rgba(224,164,90,0.7)', verticalAlign: 'middle', marginRight: 22 }} />
        Uma noite para lembrar.
        <span style={{ display: 'inline-block', width: 54, height: 1, background: 'rgba(224,164,90,0.7)', verticalAlign: 'middle', marginLeft: 22 }} />
      </div>
    </AbsoluteFill>
  );
};
