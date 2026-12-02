/**
 * ROTEIRO / TIMELINE — fonte única da montagem.
 *
 * Tudo o que define o filme está aqui: ordem dos planos, trechos dos vídeos
 * (em segundos do arquivo original), duração de cada foto, textos, correção de
 * cor, nível do som real e onde a trilha original entra.
 * O vídeo (Remotion), a trilha (scripts/trilha) e a mixagem (scripts/audio)
 * leem este mesmo arquivo — ao mudar um tempo aqui, tudo se reajusta.
 *
 * Grade musical: 120 BPM → 1 batida = 0,5 s, 1 compasso = 2 s.
 * Os atos com trilha (prólogo, protagonista, amigos, memórias, encerramento)
 * devem ter duração múltipla de 2 s para que os cortes caiam no tempo da música.
 * O ato "aniversario" é livre: a trilha sai e fica só o som real do parabéns.
 */

export const FPS = 30;
export const LARGURA = 1080;
export const ALTURA = 1920;
export const BPM = 120;
export const BATIDA = 60 / BPM; // 0,5 s
export const COMPASSO = 4 * BATIDA; // 2 s

export type VideoId = '18096' | '19084' | '19088';
export type FotoId =
  | '18022' | '18049' | '18050' | '18052' | '18059' | '18064' | '18072' | '18083' | '18090'
  | '18572' | '18574' | '18576' | '18578' | '18580' | '18582' | '18584' | '19085';

/** Correção moderada de cor (0 = sem alteração). */
export type Correcao = {
  exposicao?: number; // em stops aproximados (-1 .. +1)
  contraste?: number; // -0.5 .. +0.5
  saturacao?: number; // -0.5 .. +0.5
  temperatura?: number; // -1 (frio) .. +1 (quente)
  tinta?: number; // -1 (verde) .. +1 (magenta)
  pretos?: number; // ponto de preto: +0.05 aprofunda, -0.03 levanta
};

/** Movimento de câmera suave (Ken Burns) do início ao fim do plano. */
export type Movimento = {
  zoom?: [number, number];
  x?: [number, number]; // deslocamento em px (canvas 1080)
  y?: [number, number];
  rot?: [number, number]; // graus
};

export type Texto = {
  linhas: string[];
  de: number; // segundos relativos ao início do plano
  ate: number;
  estilo: 'citacao' | 'titulo' | 'mensagem' | 'assinatura';
  /** Posição vertical do bloco (centro), em px do canvas 1920. */
  y: number;
};

export type AudioDoPlano = {
  /** Fonte do som. Padrão: o próprio vídeo do plano. */
  fonte?: VideoId;
  /** Início no arquivo de origem (s). Padrão: o mesmo trecho da imagem. */
  de?: number;
  /** Ganho do som real em dB (0 = original). */
  ganho?: number;
  /** Rampas de entrada/saída em segundos. */
  entrada?: number;
  saida?: number;
  /** Duração do som, se diferente da imagem (ex.: som que continua no próximo plano). */
  dur?: number;
  /** Automação do ganho (dB) ao longo do trecho: [segundos desde o início do som, dB]. Só na versão com trilha. */
  pontos?: [number, number][];
  /** Ganho (dB) na versão sem trilha adicionada, se diferente. */
  semTrilha?: number;
};

type PlanoBase = {
  id: string;
  dur: number; // segundos na timeline final
  /** Transição de entrada: dissolve sobre o plano anterior (segundos). */
  dissolver?: number;
  /** Lampejo suave de obturador no início do plano. */
  obturador?: boolean;
  cor?: Correcao;
  movimento?: Movimento;
  textos?: Texto[];
  audio?: AudioDoPlano | null; // null = sem som real neste plano
  /** Nível da trilha neste plano: dB relativos ao normal, ou automação [segundos no plano, dB]. */
  trilha?: number | [number, number][];
  /** Motivo da escolha (vai para o relatório). */
  nota?: string;
};

export type PlanoVideo = PlanoBase & {
  tipo: 'video';
  fonte: VideoId;
  de: number; // segundo inicial no arquivo original
  /** Vídeo horizontal dentro do quadro vertical, com fundo derivado do próprio vídeo. */
  horizontal?: boolean;
};

export type PlanoFoto = PlanoBase & {
  tipo: 'foto';
  foto: FotoId;
  /**
   * cheia: preenche a tela (fotos verticais) ou a largura, com fundo derivado da própria foto;
   * impressao: foto impressa com borda creme sobre fundo escuro;
   * lcd: reprodução no visor de uma câmera digital;
   */
  layout: 'cheia' | 'impressao' | 'lcd';
  /** Rotação da impressão (graus). */
  inclinacao?: number;
  /** Texto do contador do visor da câmera (layout lcd). */
  contador?: string;
  /** Ponto focal para enquadrar sem cortar rostos (0..1). */
  foco?: [number, number];
  /** Centro vertical da foto (px) nos layouts com fundo, para deixar espaço ao texto. */
  centroY?: number;
};

/** Quadro congelado do vídeo que vira uma foto impressa com o título. */
export type PlanoTitulo = PlanoBase & {
  tipo: 'titulo';
  fonte: VideoId;
  quadro: number; // segundo do quadro congelado no arquivo original
};

export type Plano = PlanoVideo | PlanoFoto | PlanoTitulo;

export type Ato = {
  id: 'prologo' | 'protagonista' | 'amigos' | 'aniversario' | 'memorias' | 'encerramento';
  nome: string;
  planos: Plano[];
};

// Paleta tirada do próprio evento: âmbar das lâmpadas, creme das paredes,
// preto do bar e o azul dos neons.
export const PALETA = {
  preto: '#0b0907',
  carvao: '#17120e',
  ambar: '#e0a45a',
  ambarProfundo: '#b86a2c',
  creme: '#f4e8d2',
  cremeSuave: '#d9ccb6',
  neon: '#5b8cff',
};

export const TEXTOS_FINAIS = {
  frase1: ['Que nunca faltem motivos para celebrar,', 'histórias para contar', 'e amigos para compartilhar a vida.'],
  frase2: ['Feliz aniversário, Gabriel.'],
  frase3: ['Que venham muitas', 'outras noites como essa.'],
  assinatura: ['Dos seus amigos'],
};

export const ATOS: Ato[] = [
  {
    id: 'prologo',
    nome: 'Prólogo',
    planos: [
      {
        id: 'rua',
        tipo: 'video',
        fonte: '19084',
        de: 1.5,
        dur: 5.7,
        cor: { temperatura: 0.25, tinta: -0.15, contraste: 0.08, pretos: 0.03 },
        movimento: { zoom: [1.06, 1.0] },
        audio: { ganho: -17, semTrilha: -9, entrada: 1.2, saida: 0.08 },
        textos: [{ linhas: ['Algumas noites', 'são apenas noites...'], de: 0.8, ate: 4.9, estilo: 'citacao', y: 760 }],
        nota: 'Abertura intimista: a rua vista da porta do bar, neon e carros passando.',
      },
      {
        id: 'espera-e-chegada',
        tipo: 'video',
        fonte: '19084',
        de: 45.0,
        dur: 10.3,
        cor: { temperatura: 0.25, tinta: -0.15, contraste: 0.08, pretos: 0.03 },
        movimento: { zoom: [1.0, 1.05] },
        // a fala começa em 45,1 s ("cadê ele?"); antes disso, 36,6–44 s, há nomes de terceiros e é excluído
        audio: { ganho: -4, entrada: 0.06, dur: 18.3, saida: 0.6, pontos: [[0, -4], [10.15, -4], [10.45, -8.5], [14.0, -8.5], [14.4, -5]] },
        trilha: [[0, -11], [4.4, -11], [5.6, -4]],
        textos: [
          { linhas: ['...outras se tornam histórias', 'que contamos para sempre.'], de: 5.1, ate: 9.1, estilo: 'citacao', y: 560 },
        ],
        nota: 'Som real: a turma pergunta "cadê ele?" e grita quando Gabriel chega. O som segue contínuo por baixo do título e do chapéu.',
      },
    ],
  },
  {
    id: 'protagonista',
    nome: 'O protagonista',
    planos: [
      {
        id: 'titulo',
        tipo: 'titulo',
        fonte: '19084',
        quadro: 55.3,
        dur: 4.0,
        obturador: true,
        cor: { temperatura: 0.3, tinta: -0.15, contraste: 0.1, pretos: 0.03 },
        audio: null, // o som da chegada continua (vem do plano anterior)
        trilha: 0,
        nota: 'Quadro congelado da chegada (Gabriel sorrindo na calçada) vira foto impressa com o título.',
      },
      {
        id: 'chapeu',
        tipo: 'video',
        fonte: '19084',
        de: 59.3,
        dur: 4.0,
        cor: { temperatura: 0.15, tinta: -0.2, contraste: 0.06, saturacao: -0.06 },
        movimento: { zoom: [1.0, 1.04] },
        audio: null, // continua o som do plano "espera-e-chegada"
        trilha: -2,
        nota: 'Uma amiga coloca o chapéu de festa nele; todos aplaudem.',
      },
    ],
  },
  {
    id: 'amigos',
    nome: 'Os amigos',
    planos: [
      {
        id: 'sinuca-video',
        tipo: 'video',
        fonte: '18096',
        de: 0.4,
        dur: 3.0,
        horizontal: true,
        cor: { temperatura: 0.05, contraste: 0.06, saturacao: -0.05 },
        movimento: { zoom: [1.0, 1.05] },
        audio: { ganho: -18, semTrilha: -6, entrada: 0.15, saida: 0.1 },
        nota: 'Vídeo horizontal da sinuca, inteiro na largura, com fundo desfocado do próprio vídeo.',
      },
      {
        id: 'sinuca-tacada',
        tipo: 'foto',
        foto: '18072',
        layout: 'impressao',
        inclinacao: -3,
        dur: 1.0,
        cor: { contraste: 0.05, saturacao: -0.04 },
        movimento: { zoom: [1.0, 1.04], rot: [-3, -2] },
      },
      {
        id: 'sinuca-dupla',
        tipo: 'foto',
        foto: '18064',
        layout: 'impressao',
        inclinacao: 2.5,
        dur: 1.0,
        cor: { contraste: 0.05, saturacao: -0.04 },
        movimento: { zoom: [1.02, 1.06], rot: [2.5, 1.8] },
        nota: '18064 escolhida no lugar de 18083 (quase idênticas; 18064 mais nítida).',
      },
      {
        id: 'selfie-coracoes',
        tipo: 'foto',
        foto: '18022',
        layout: 'cheia',
        dur: 2.0,
        foco: [0.5, 0.45],
        cor: { contraste: 0.04, saturacao: -0.06, temperatura: -0.05 },
        movimento: { zoom: [1.0, 1.07], x: [10, -10] },
      },
      {
        id: 'lcd-1',
        tipo: 'foto',
        foto: '18572',
        layout: 'lcd',
        contador: '04/17',
        dur: 0.5,
        cor: { contraste: 0.18, pretos: 0.06, exposicao: -0.15, saturacao: -0.05 },
      },
      {
        id: 'lcd-2',
        tipo: 'foto',
        foto: '18574',
        layout: 'lcd',
        contador: '05/17',
        dur: 0.5,
        cor: { contraste: 0.18, pretos: 0.06, exposicao: -0.15, saturacao: -0.05 },
      },
      {
        id: 'lcd-3',
        tipo: 'foto',
        foto: '18576',
        layout: 'lcd',
        contador: '06/17',
        dur: 1.0,
        cor: { contraste: 0.12, pretos: 0.04, exposicao: -0.05 },
        nota: 'Sequência rápida no visor de câmera digital: as selfies com brilho estourado ficam naturais nesse contexto.',
      },
      {
        id: 'selfie-duas',
        tipo: 'foto',
        foto: '18578',
        layout: 'cheia',
        dur: 1.0,
        foco: [0.5, 0.5],
        cor: { contraste: 0.14, pretos: 0.05, exposicao: -0.12 },
        movimento: { zoom: [1.0, 1.025] },
        nota: 'Selfie vertical 3:4 exibida inteira (os rostos tocam as bordas do original).',
      },
      {
        id: 'selfie-escura',
        tipo: 'foto',
        foto: '18580',
        layout: 'cheia',
        dur: 1.0,
        foco: [0.5, 0.5],
        cor: { exposicao: 0.25, contraste: 0.06, pretos: 0.02 },
        movimento: { zoom: [1.025, 1.0] },
      },
      {
        id: 'camera-digital',
        tipo: 'foto',
        foto: '18049',
        layout: 'cheia',
        dur: 2.0,
        foco: [0.55, 0.5],
        cor: { contraste: 0.05, saturacao: -0.04 },
        movimento: { zoom: [1.0, 1.06], y: [0, -10] },
        nota: 'Alguém fotografa o grupo com uma câmera digital — a câmera aparece em primeiro plano.',
      },
      {
        id: 'foto-do-grupo',
        tipo: 'foto',
        foto: '18052',
        layout: 'impressao',
        inclinacao: -1.5,
        dur: 3.0,
        obturador: true,
        cor: { contraste: 0.06, saturacao: -0.03, exposicao: 0.08 },
        movimento: { zoom: [1.0, 1.05], rot: [-1.5, -0.8] },
        nota: 'Clique do obturador: a foto do grupo "revelada".',
      },
    ],
  },
  {
    id: 'aniversario',
    nome: 'O aniversário',
    planos: [
      {
        id: 'velas-foto',
        tipo: 'foto',
        foto: '19085',
        layout: 'cheia',
        dur: 3.0,
        foco: [0.5, 0.5],
        cor: { exposicao: 0.3, contraste: 0.05, pretos: 0.01, saturacao: -0.05 },
        movimento: { zoom: [1.0, 1.06], y: [0, 30] },
        // som contínuo por baixo da foto e do vídeo do parabéns; cruza com o próximo trecho no dissolve
        audio: { fonte: '19088', de: 17.6, ganho: -3, entrada: 0.25, dur: 13.6, saida: 0.4 },
        nota: 'A foto das velas abre o parabéns; o canto real (19088) começa por baixo dela.',
      },
      {
        id: 'parabens',
        tipo: 'video',
        fonte: '19088',
        de: 20.6,
        dur: 10.2,
        cor: { exposicao: 0.12, contraste: 0.05, saturacao: -0.1, temperatura: -0.05 },
        audio: null, // continua do plano anterior
        nota: '"...nesta data querida, muitas felicidades, muitos anos de vida" — termina na gargalhada dele.',
      },
      {
        id: 'pique-hora-velas',
        tipo: 'video',
        fonte: '19088',
        de: 48.4,
        dur: 15.8,
        dissolver: 0.4,
        cor: { exposicao: 0.12, contraste: 0.05, saturacao: -0.1, temperatura: -0.05 },
        audio: { ganho: -3, entrada: 0.4, saida: 2.2 },
        nota: 'É pique, é hora, rá-tim-bum, as velas assopradas (61,3–62,3 s no original) e o agradecimento.',
      },
    ],
  },
  {
    id: 'memorias',
    nome: 'Memórias',
    planos: [
      {
        id: 'risada-chapeu',
        tipo: 'video',
        fonte: '19084',
        de: 118.0,
        dur: 2.0,
        dissolver: 0.5,
        cor: { temperatura: 0.25, tinta: -0.2, contraste: 0.05, saturacao: -0.08 },
        movimento: { zoom: [1.0, 1.04] },
        audio: { ganho: -12, semTrilha: -6, entrada: 0.5, saida: 0.5 },
      },
      {
        id: 'bastidores',
        tipo: 'foto',
        foto: '18090',
        layout: 'cheia',
        dur: 2.0,
        dissolver: 0.5,
        foco: [0.45, 0.55],
        cor: { exposicao: 0.1, contraste: 0.04, saturacao: -0.05 },
        movimento: { zoom: [1.06, 1.0] },
      },
      {
        id: 'abraco',
        tipo: 'video',
        fonte: '19084',
        de: 114.15,
        dur: 1.5,
        dissolver: 0.5,
        cor: { temperatura: 0.25, tinta: -0.2, contraste: 0.05, saturacao: -0.08 },
        movimento: { zoom: [1.0, 1.05] },
        audio: { ganho: -12, semTrilha: -6, entrada: 0.5, saida: 0.5 },
        nota: 'Abraço; o trecho termina antes do fim do momento, por discrição.',
      },
      {
        id: 'grupo-luz',
        tipo: 'foto',
        foto: '18584',
        layout: 'impressao',
        inclinacao: 1.5,
        dur: 2.5,
        dissolver: 0.5,
        cor: { contraste: 0.16, pretos: 0.06, exposicao: -0.1, saturacao: -0.04 },
        movimento: { zoom: [1.0, 1.04], rot: [1.5, 0.8] },
      },
      {
        id: 'sao-as-pessoas',
        tipo: 'foto',
        foto: '18582',
        layout: 'cheia',
        dur: 4.0,
        dissolver: 0.5,
        foco: [0.5, 0.5],
        centroY: 800,
        cor: { contraste: 0.16, pretos: 0.06, exposicao: -0.2, saturacao: -0.06 },
        movimento: { zoom: [1.04, 1.0] },
        textos: [{ linhas: ['No fim, não são os lugares.', 'São as pessoas.'], de: 0.4, ate: 3.6, estilo: 'citacao', y: 1330 }],
      },
    ],
  },
  {
    id: 'encerramento',
    nome: 'Encerramento',
    planos: [
      {
        id: 'final',
        tipo: 'foto',
        foto: '18059',
        layout: 'impressao',
        inclinacao: -1,
        dur: 17.0,
        dissolver: 0.8,
        centroY: 720,
        cor: { exposicao: 0.12, contraste: 0.05, saturacao: -0.03 },
        movimento: { zoom: [1.0, 1.05], rot: [-1, -0.4], y: [0, -12] },
        textos: [
          { linhas: TEXTOS_FINAIS.frase1, de: 0.5, ate: 5.8, estilo: 'mensagem', y: 1300 },
          { linhas: TEXTOS_FINAIS.frase2, de: 6.1, ate: 9.8, estilo: 'titulo', y: 1300 },
          { linhas: TEXTOS_FINAIS.frase3, de: 10.1, ate: 13.9, estilo: 'mensagem', y: 1300 },
          { linhas: TEXTOS_FINAIS.assinatura, de: 14.0, ate: 17.0, estilo: 'assinatura', y: 1300 },
        ],
        nota: 'A foto com mais amigos reunidos encerra o filme; mensagem dividida em três telas.',
      },
    ],
  },
];

/** Escurecimento final para o preto (segundos antes do fim). */
export const FADE_FINAL = 1.3;

// ---------------------------------------------------------------------------
// Tempos calculados (não editar abaixo)
// ---------------------------------------------------------------------------

export type PlanoNaTimeline = Plano & {
  ato: Ato['id'];
  inicio: number; // s na timeline
  fim: number;
  inicioQuadro: number;
  duracaoQuadros: number;
  /** Quanto o plano continua visível por baixo do próximo durante o dissolve. */
  cauda: number;
  indice: number;
};

export const quadro = (s: number): number => Math.round(s * FPS);

export const planosNaTimeline = (): PlanoNaTimeline[] => {
  const lista: PlanoNaTimeline[] = [];
  let t = 0;
  for (const ato of ATOS) {
    for (const p of ato.planos) {
      lista.push({ ...p, ato: ato.id, inicio: t, fim: t + p.dur, inicioQuadro: quadro(t), duracaoQuadros: quadro(t + p.dur) - quadro(t), cauda: 0, indice: lista.length });
      t += p.dur;
    }
  }
  for (let i = 0; i < lista.length - 1; i++) lista[i].cauda = lista[i + 1].dissolver ?? 0;
  return lista;
};

export const inicioDoAto = (id: Ato['id']): number => {
  let t = 0;
  for (const ato of ATOS) {
    if (ato.id === id) return t;
    t += ato.planos.reduce((s, p) => s + p.dur, 0);
  }
  throw new Error(`ato desconhecido: ${id}`);
};

export const duracaoDoAto = (id: Ato['id']): number => {
  const ato = ATOS.find((a) => a.id === id);
  if (!ato) throw new Error(`ato desconhecido: ${id}`);
  return ato.planos.reduce((s, p) => s + p.dur, 0);
};

export const DURACAO_TOTAL = ATOS.reduce((s, a) => s + a.planos.reduce((x, p) => x + p.dur, 0), 0);
export const DURACAO_QUADROS = quadro(DURACAO_TOTAL);

/** Seções da trilha original, derivadas dos atos. */
export type SecaoMusical = { nome: 'intro' | 'tema' | 'festa' | 'memorias' | 'final'; inicio: number; compassos: number };

export const secoesMusicais = (): SecaoMusical[] => {
  const c = (s: number) => Math.round(s / COMPASSO);
  return [
    { nome: 'intro', inicio: inicioDoAto('prologo'), compassos: c(duracaoDoAto('prologo')) },
    { nome: 'tema', inicio: inicioDoAto('protagonista'), compassos: c(duracaoDoAto('protagonista')) },
    { nome: 'festa', inicio: inicioDoAto('amigos'), compassos: c(duracaoDoAto('amigos')) },
    // a trilha volta um compasso antes, por baixo dos aplausos
    { nome: 'memorias', inicio: inicioDoAto('memorias') - COMPASSO, compassos: c(duracaoDoAto('memorias')) + 1 },
    { nome: 'final', inicio: inicioDoAto('encerramento'), compassos: c(duracaoDoAto('encerramento') - FADE_FINAL) },
  ];
};
