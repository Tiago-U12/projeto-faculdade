/**
 * Fontes (licença SIL Open Font License, empacotadas via @fontsource):
 *  - Instrument Serif: título e frases (serifada editorial)
 *  - Inter: textos de apoio
 *  - JetBrains Mono: informações do visor da câmera digital
 */
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/inter/index.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import { continueRender, delayRender } from 'remotion';

export const SERIFADA = '"Instrument Serif", "Times New Roman", serif';
export const SEM_SERIFA = '"Inter Variable", "Inter", Arial, sans-serif';
export const MONO = '"JetBrains Mono", "DejaVu Sans Mono", monospace';

const AMOSTRA = 'Gabriel. Feliz aniversário — histórias, ção, são, até 0123456789/';

if (typeof document !== 'undefined') {
  const espera = delayRender('Carregando fontes');
  Promise.all([
    document.fonts.load(`400 72px "Instrument Serif"`, AMOSTRA),
    document.fonts.load(`italic 400 72px "Instrument Serif"`, AMOSTRA),
    document.fonts.load(`600 30px "Inter Variable"`, AMOSTRA),
    document.fonts.load(`500 30px "JetBrains Mono"`, AMOSTRA),
  ])
    .then(() => continueRender(espera))
    .catch((e) => {
      console.error('Falha ao carregar fontes', e);
      continueRender(espera);
    });
}
