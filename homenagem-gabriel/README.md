# Gabriel. — Uma noite para lembrar.

Filme vertical de aniversário (1080 × 1920, 30 fps, ~1 min 38 s) montado de forma
programática com **Remotion** (React) e **FFmpeg**, a partir das fotos e vídeos
originais da festa. A trilha é **original**, composta por código para este filme.

> A mídia pessoal (`midia/`), os arquivos gerados (`public/`) e os vídeos finais
> (`output/`) **não são versionados** — o repositório é público. Só o código fica no Git.

## Arquivos entregues (pasta `output/`)

| Arquivo | Para quê |
|---|---|
| `Gabriel_Uma_Noite_Para_Lembrar_Master.mp4` | Master em alta qualidade (H.264, AAC 320 kbps). |
| `Gabriel_Uma_Noite_Para_Lembrar_Compartilhar.mp4` | Versão compacta (< 50 MB) para WhatsApp e Instagram. |
| `Gabriel_Sem_Trilha_Adicionada.mp4` | Só o som real do evento — para colocar música pelo próprio Instagram. |
| `Capa_Gabriel.jpg` | Capa vertical 1080 × 1920. |
| `Relatorio_Edicao.md` | Fontes, cortes, fotos usadas/omitidas, trilha e licença, decisões, validações e limitações. |
| `validacao.json` | Resultado técnico da validação. |

## Rodar de novo (um comando)

Requisitos: **Node.js 22.18 ou mais novo** (executa os scripts TypeScript direto).
Tudo o mais fica dentro desta pasta: `npm install` instala o Remotion, que já traz
um FFmpeg próprio; se o computador tiver FFmpeg instalado, ele é usado (tem filtros
de melhor qualidade para ampliar os vídeos). O Remotion baixa sozinho o navegador
headless de que precisa na primeira renderização.

```bash
cd homenagem-gabriel
npm install          # uma vez
npm run produzir     # confere originais → proxies → trilha → mixagem → render → validação
```

O comando faz tudo e grava os arquivos em `output/`. Outras opções:

| Comando | O que faz |
|---|---|
| `npm run previa` | Render rápido em meia resolução (`output/Previa_meia_resolucao.mp4`). |
| `npm run estudio` | Abre o Remotion Studio para ver e ajustar a montagem no navegador. |
| `npm run trilha` | Recompõe só a trilha original (`public/gerado/trilha.wav`). |
| `npm run mixar` | Refaz só as mixagens (com e sem trilha). |
| `npm run validar` | Revalida os arquivos de `output/`. |
| `npm run relatorio` | Regenera `output/Relatorio_Edicao.md`. |
| `node scripts/produzir.ts --refazer-trilha` | Produção completa recompondo também a trilha. |

Os originais precisam estar em `midia/fotos` e `midia/videos`, com o `midia/INVENTARIO.md`
(os SHA-256 são conferidos antes de cada produção; os originais nunca são alterados).

## Como editar

Quase tudo está em **`src/timeline.ts`** — a fonte única da montagem:

- **Cortes e duração**: a ordem dos planos, o trecho de cada vídeo (`de`, em segundos do
  arquivo original) e a duração na tela (`dur`). Mantenha os atos com trilha em múltiplos
  de 2 s (1 compasso a 120 BPM) para os cortes caírem na música.
- **Textos**: `TEXTOS_FINAIS` e o campo `textos` de cada plano (posição vertical `y`).
- **Cor**: `cor` de cada plano (exposição, contraste, saturação, temperatura…), sempre moderada.
- **Som**: `audio` (trecho, ganho em dB, rampas) e `trilha` (nível da música em cada plano).

Depois de editar, rode `npm run produzir`. A trilha, a mixagem, o vídeo e o relatório se
reajustam juntos, porque todos leem a mesma timeline.

### Trocar a música

- **No Instagram** (inclusive para usar “The Nights”, do Avicii): publique
  `Gabriel_Sem_Trilha_Adicionada.mp4` e escolha a faixa na biblioteca de músicas do app.
- **Outra faixa licenciada**: salve-a como WAV 48 kHz estéreo em `public/gerado/trilha.wav`
  (com a mesma duração do filme) e rode `node scripts/audio/mixar.ts` e depois
  `npm run produzir` (sem `--refazer-trilha`, para não sobrescrever o arquivo). A mixagem
  aplica sobre ela a mesma automação de volume e o ducking.

## Estrutura

```
src/
  timeline.ts          roteiro: planos, trechos, textos, cor, níveis de som
  Filme.tsx            composição principal (camadas, dissolves, textos, fades)
  Capa.tsx             capa (still)
  componentes/         mídia (vídeo, foto, impressão, visor), textos, cor, efeitos, fontes
scripts/
  produzir.ts          produção completa
  preparar-midia.ts    conferência dos originais, proxies, quadro congelado, áudios
  trilha/              síntese e arranjo da trilha original
  audio/               leitura/escrita WAV, mixagem, loudness (BS.1770) e limitador
  remotion.ts          empacotamento e render via @remotion/renderer
  validar.ts           ffprobe, decodificação completa, faststart, loudness
  relatorio.ts         relatório de edição
```

## Licenças

- **Remotion**: gratuito para uso pessoal e equipes pequenas; empresas maiores precisam de
  licença (ver remotion.dev/license).
- **Fontes**: Instrument Serif, Inter e JetBrains Mono — SIL Open Font License (via @fontsource).
- **Trilha**: composição original criada para este projeto, sem samples de terceiros.
- **Mídia**: fotos e vídeos pessoais do evento, de uso privado dos donos.
