/**
 * Composição principal: "Gabriel. — Uma noite para lembrar."
 * Lê tudo de src/timeline.ts. Camadas (de baixo para cima):
 * planos (com dissolves) → luz vazada → vinheta → granulação → textos → fades.
 */
import React, { useMemo } from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import './componentes/fontes.ts';
import { FADE_FINAL, FPS, PALETA, inicioDoAto, planosNaTimeline, quadro, type PlanoNaTimeline } from './timeline.ts';
import { DefinicoesDeFiltros, idFiltro } from './componentes/cor.tsx';
import { FotoCheia, FotoImpressa, FotoLcd, PlanoDeVideo, PlanoDoTitulo } from './componentes/Midia.tsx';
import { BlocoDeTexto } from './componentes/Textos.tsx';
import { Fades, Grao, LuzVazada, Obturador, Vinheta } from './componentes/Efeitos.tsx';
import { suave } from './componentes/movimento.ts';

export type PropsFilme = { audio: 'com-trilha' | 'sem-trilha' | 'nenhum' };

/** Progresso (0..1) dentro de uma sequência de planos LCD consecutivos. */
const progressoLcd = (planos: PlanoNaTimeline[], p: PlanoNaTimeline, frame: number): number => {
  let i = p.indice;
  while (i > 0 && planos[i - 1].tipo === 'foto' && (planos[i - 1] as { layout?: string }).layout === 'lcd') i--;
  let j = p.indice;
  while (j < planos.length - 1 && planos[j + 1].tipo === 'foto' && (planos[j + 1] as { layout?: string }).layout === 'lcd') j++;
  const ini = planos[i].inicioQuadro;
  const fim = planos[j].inicioQuadro + planos[j].duracaoQuadros;
  return (p.inicioQuadro + frame - ini) / Math.max(1, fim - ini);
};

const PlanoVisual: React.FC<{ plano: PlanoNaTimeline; planos: PlanoNaTimeline[] }> = ({ plano, planos }) => {
  const frame = useCurrentFrame();
  const dissolve = quadro(plano.dissolver ?? 0);
  const opacidade = dissolve > 0 ? interpolate(frame, [0, dissolve], [0, 1], { extrapolateRight: 'clamp', easing: suave }) : 1;
  let conteudo: React.ReactNode;
  if (plano.tipo === 'video') conteudo = <PlanoDeVideo plano={plano} />;
  else if (plano.tipo === 'titulo') conteudo = <PlanoDoTitulo plano={plano} />;
  else if (plano.layout === 'impressao') conteudo = <FotoImpressa plano={plano} />;
  else if (plano.layout === 'lcd') conteudo = <FotoLcd plano={plano} progressoGrupo={progressoLcd(planos, plano, frame)} />;
  else conteudo = <FotoCheia plano={plano} />;
  return (
    <AbsoluteFill style={{ opacity: opacidade }}>
      {conteudo}
      {plano.obturador ? <Obturador /> : null}
    </AbsoluteFill>
  );
};

export const Filme: React.FC<PropsFilme> = ({ audio }) => {
  const planos = useMemo(() => planosNaTimeline(), []);
  const filtros = useMemo(() => planos.map((p) => ({ id: idFiltro(p.id), cor: p.cor })), [planos]);
  const textos = planos.flatMap((p) =>
    (p.textos ?? []).map((t, k) => ({ chave: `${p.id}-${k}`, de: p.inicioQuadro + quadro(t.de), dur: quadro(t.ate) - quadro(t.de), t, sobreVideo: p.tipo === 'video' })),
  );
  const memorias = quadro(inicioDoAto('memorias'));
  const encerramento = quadro(inicioDoAto('encerramento'));
  return (
    <AbsoluteFill style={{ backgroundColor: PALETA.preto }}>
      <DefinicoesDeFiltros filtros={filtros} />
      {planos.map((p) => (
        <Sequence key={p.id} name={p.id} from={p.inicioQuadro} durationInFrames={p.duracaoQuadros + quadro(p.cauda)}>
          <PlanoVisual plano={p} planos={planos} />
        </Sequence>
      ))}
      <Sequence name="luz: memórias" from={memorias - 6} durationInFrames={Math.round(1.8 * FPS)}>
        <LuzVazada duracao={Math.round(1.8 * FPS)} de={[-15, 25]} ate={[70, 45]} pico={0.26} />
      </Sequence>
      <Sequence name="luz: encerramento" from={encerramento} durationInFrames={Math.round(2.4 * FPS)}>
        <LuzVazada duracao={Math.round(2.4 * FPS)} de={[110, 10]} ate={[30, 40]} pico={0.2} />
      </Sequence>
      <Vinheta forca={0.42} />
      <Grao intensidade={0.06} />
      {textos.map((x) => (
        <Sequence key={x.chave} name={`texto ${x.chave}`} from={x.de} durationInFrames={x.dur}>
          <BlocoDeTexto texto={x.t} escurecerFundo={x.sobreVideo} />
        </Sequence>
      ))}
      <Fades abertura={20} fechamento={quadro(FADE_FINAL)} />
      {audio !== 'nenhum' ? <Audio src={staticFile(`gerado/mix_${audio}.wav`)} /> : null}
    </AbsoluteFill>
  );
};
