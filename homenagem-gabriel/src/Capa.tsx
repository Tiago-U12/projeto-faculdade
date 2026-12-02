/**
 * Capa vertical (1080×1920) a partir de uma foto real (19085: as velas).
 * A foto é exibida inteira, sem recorte de rostos; só correção de cor leve.
 * O título fica na área livre do alto (teto e parede), acima das pessoas.
 */
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import './componentes/fontes.ts';
import { PALETA } from './timeline.ts';
import { caminhoFoto } from './fotos.ts';
import { DefinicoesDeFiltros } from './componentes/cor.tsx';
import { SERIFADA } from './componentes/fontes.ts';
import { Grao, Vinheta } from './componentes/Efeitos.tsx';

export const Capa: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: PALETA.preto }}>
    <DefinicoesDeFiltros filtros={[{ id: 'cor-capa', cor: { exposicao: 0.28, contraste: 0.06, pretos: 0.015, saturacao: -0.04 } }]} />
    <AbsoluteFill style={{ filter: 'url(#cor-capa)' }}>
      <Img src={staticFile(caminhoFoto('19085'))} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    </AbsoluteFill>
    {/* escurece só o alto, onde fica o título */}
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(11,9,7,0.82) 0%, rgba(11,9,7,0.62) 22%, rgba(11,9,7,0.25) 33%, rgba(11,9,7,0) 39%)' }} />
    <Vinheta forca={0.45} />
    <Grao intensidade={0.05} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: 300, textAlign: 'center', fontFamily: SERIFADA, color: PALETA.creme, textShadow: '0 4px 30px rgba(0,0,0,0.65)' }}>
      <div style={{ fontSize: 214, lineHeight: 1 }}>
        Gabriel<span style={{ color: PALETA.ambar }}>.</span>
      </div>
      <div style={{ marginTop: 26, fontSize: 64, fontStyle: 'italic', color: PALETA.cremeSuave, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
        <span style={{ width: 60, height: 1, background: 'rgba(224,164,90,0.75)' }} />
        Uma noite para lembrar.
        <span style={{ width: 60, height: 1, background: 'rgba(224,164,90,0.75)' }} />
      </div>
    </div>
  </AbsoluteFill>
);
