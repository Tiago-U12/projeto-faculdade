import React from 'react';
import { Composition, Still } from 'remotion';
import { Filme, type PropsFilme } from './Filme.tsx';
import { Capa } from './Capa.tsx';
import { ALTURA, DURACAO_QUADROS, FPS, LARGURA } from './timeline.ts';

export const Raiz: React.FC = () => (
  <>
    <Composition
      id="Filme"
      component={Filme}
      durationInFrames={DURACAO_QUADROS}
      fps={FPS}
      width={LARGURA}
      height={ALTURA}
      defaultProps={{ audio: 'com-trilha' } satisfies PropsFilme}
    />
    <Still id="Capa" component={Capa} width={LARGURA} height={ALTURA} />
  </>
);
