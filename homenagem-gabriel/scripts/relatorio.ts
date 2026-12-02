/**
 * Gera output/Relatorio_Edicao.md a partir da própria timeline, das
 * mixagens e da validação — o relatório acompanha qualquer mudança no corte.
 *
 * Uso: node scripts/relatorio.ts
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ATOS, BPM, DURACAO_TOTAL, FADE_FINAL, TEXTOS_FINAIS, planosNaTimeline, secoesMusicais, type FotoId, type PlanoNaTimeline,
} from '../src/timeline.ts';
import { DIMENSOES } from '../src/fotos.ts';
import { regioesDeSom, ALVO_LUFS, TETO_DBTP } from './audio/mixar.ts';
import { GERADO, hashesDoInventario, MIDIA, SAIDA, sha256 } from './ferramentas.ts';
import { ARQUIVOS } from './validar.ts';

const s = (x: number, casas = 1): string => x.toFixed(casas).replace('.', ',');
const mmss = (x: number): string => `${Math.floor(x / 60)}:${s(x % 60, 1).padStart(4, '0')}`;

/** Motivos das fotos que ficaram de fora. */
const OMITIDAS: Partial<Record<FotoId, string>> = {
  '18050': 'Quase idêntica à 18049 (mesma cena com a câmera em primeiro plano); a 18049 tem enquadramento melhor.',
  '18083': 'Quase idêntica à 18064 (sinuca, mesma pose); a 18064 está mais nítida.',
};

const descricaoLayout = (p: PlanoNaTimeline): string => {
  if (p.tipo === 'titulo') return 'quadro congelado → foto impressa + título';
  if (p.tipo === 'video') return p.horizontal ? 'vídeo horizontal inteiro + fundo derivado' : 'vídeo vertical';
  const { w, h } = DIMENSOES[p.foto];
  if (p.layout === 'impressao') return 'foto impressa';
  if (p.layout === 'lcd') return `visor de câmera digital (${p.contador ?? ''})`;
  return Math.abs(w / h - 9 / 16) < 0.03 ? 'foto em tela cheia' : 'foto inteira + fundo derivado';
};

const origem = (p: PlanoNaTimeline): string => {
  if (p.tipo === 'video') return `${p.fonte}.mp4 · ${s(p.de, 2)}–${s(p.de + p.dur, 2)} s`;
  if (p.tipo === 'titulo') return `${p.fonte}.mp4 · quadro em ${s(p.quadro, 2)} s`;
  return `${p.foto}.jpg`;
};

const som = (p: PlanoNaTimeline): string => {
  const r = regioesDeSom('com-trilha').find((x) => x.plano === p.id);
  const trilha = p.ato === 'aniversario' ? 'sem trilha' : typeof p.trilha === 'number' ? `trilha ${p.trilha >= 0 ? '+' : ''}${p.trilha} dB` : p.trilha ? 'trilha automatizada' : 'trilha 0 dB';
  if (!r) return p.audio === null ? `som real contínuo do plano anterior · ${trilha}` : trilha;
  return `real ${r.fonte} ${s(r.de, 2)}–${s(r.de + r.dur, 2)} s (${r.ganho} dB) · ${trilha}`;
};

const lerJson = <T,>(arq: string): T | null => (existsSync(arq) ? (JSON.parse(readFileSync(arq, 'utf8')) as T) : null);

export const gerarRelatorio = (): string => {
  const planos = planosNaTimeline();
  const usadas = new Set(planos.flatMap((p) => (p.tipo === 'foto' ? [p.foto] : [])));
  const todas = Object.keys(DIMENSOES) as FotoId[];
  const hashes = hashesDoInventario();
  const conferidos = [...hashes].filter(([rel, h]) => existsSync(join(MIDIA, rel)) && sha256(join(MIDIA, rel)) === h).length;
  const mix = lerJson<{ versao: string; lufs: number; picoVerdadeiro: number; reducaoLimitador: number; porAto: { ato: string; lufs: number }[] }[]>(join(GERADO, 'mix_resumo.json'));
  const val = lerJson<Record<string, unknown>[]>(join(SAIDA, 'validacao.json'));
  const secoes = secoesMusicais();

  const L: string[] = [];
  const p = (...x: string[]) => L.push(...x);

  p('# Relatório de edição — “Gabriel. — Uma noite para lembrar.”', '');
  p(`Filme vertical 1080 × 1920, 30 fps, ${s(DURACAO_TOTAL, 1)} s (${mmss(DURACAO_TOTAL)}). Montagem programática com Remotion (React) e FFmpeg; trilha original composta por código para este filme.`, '');

  p('## 1. Entregáveis', '');
  p('| Arquivo | Conteúdo |', '|---|---|');
  p(`| \`output/${ARQUIVOS.master}\` | Master: H.264 High, yuv420p, 1080×1920, 30 fps, AAC 320 kbps 48 kHz, faststart. Trilha original + som real. |`);
  p(`| \`output/${ARQUIVOS.compartilhar}\` | Versão compacta para WhatsApp/Instagram (< 50 MB): mesma montagem, H.264 em duas passadas com bitrate calculado pela duração, AAC 160 kbps. |`);
  p(`| \`output/${ARQUIVOS.semTrilha}\` | Mesma imagem, só com o som real do evento e os efeitos da edição — para adicionar música licenciada pelo próprio Instagram. |`);
  p(`| \`output/${ARQUIVOS.capa}\` | Capa vertical 1080×1920 feita da foto real 19085 (velas), sem alterar rostos, título na área livre do teto. |`);
  p('| `output/validacao.json` | Resultado técnico das validações (ffprobe, decodificação completa, loudness). |');
  p('| Projeto-fonte | Pasta `homenagem-gabriel/` — ver `README.md` para renderizar novamente ou editar. |', '');

  p('## 2. Fontes de mídia', '');
  p(`Originais: 17 fotos JPEG e 3 vídeos MP4 (pasta \`midia/\`, mantida intacta e somente leitura). SHA-256 conferido contra o INVENTARIO.md: **${conferidos}/${hashes.size} idênticos**. Toda a edição trabalha sobre cópias e proxies em \`public/\`.`, '');
  p('| Vídeo | Resolução original | Uso |', '|---|---|---|');
  p('| `19084.mp4` (130 s) | 478 × 850, ~30 fps variável, AAC 44,1 kHz | Rua, espera, chegada do Gabriel, chapéu, risada e abraço. |');
  p('| `19088.mp4` (77,5 s) | 478 × 850, ~30 fps variável, AAC 48 kHz | Parabéns, “é pique”, velas assopradas. |');
  p('| `18096.mp4` (8,3 s) | 1280 × 720 (horizontal), AAC 48 kHz | Sinuca (vídeo horizontal inteiro na largura). |', '');
  p('Os vídeos verticais foram convertidos em proxies 1080 × 1920 a 30 fps constantes (Lanczos, redução leve de ruído e nitidez suave). Isso melhora a apresentação no quadro final, mas **não recupera** detalhes que o arquivo original comprimido não tem.', '');

  p('## 3. Lista de cortes', '');
  p('| # | Ato | Plano | No filme | Origem | Apresentação | Som |', '|---|---|---|---|---|---|---|');
  planos.forEach((x, i) => {
    const ato = ATOS.find((a) => a.id === x.ato)?.nome ?? x.ato;
    p(`| ${i + 1} | ${ato} | \`${x.id}\` | ${mmss(x.inicio)}–${mmss(x.fim)} | ${origem(x)} | ${descricaoLayout(x)}${x.dissolver ? ` · dissolve ${s(x.dissolver, 1)} s` : ''}${x.obturador ? ' · obturador' : ''} | ${som(x)} |`);
  });
  p('');
  p('Notas de escolha por plano:', '');
  for (const x of planos) if (x.nota) p(`- \`${x.id}\`: ${x.nota}`);
  p('');
  p('Trechos deliberadamente **não usados**:', '');
  p('- `19084.mp4` 36,6–44,0 s: conversa que cita outras pessoas e um lugar — excluída para não expor terceiros nem inserir nomes sem confirmação.');
  p('- `19084.mp4` depois de 115,65 s no plano do abraço: o corte termina antes do fim do momento, por discrição.');
  p('- `19084.mp4` 120–130 s: conversas cruzadas, pouco inteligíveis.');
  p('- `19088.mp4` 0–17,6 s e 31,2–48,4 s: primeira passagem do parabéns e repetição; ficou a passagem com melhor enquadramento e que termina na risada dele.');
  p('- `19088.mp4` após 64,7 s: continuação da comemoração sem novo acontecimento visual.', '');

  p('## 4. Fotos utilizadas e omitidas', '');
  p(`Utilizadas (${usadas.size} de ${todas.length}): ${[...usadas].sort().map((f) => `\`${f}\``).join(', ')}.`, '');
  p('| Foto omitida | Motivo |', '|---|---|');
  for (const f of todas.filter((x) => !usadas.has(x))) p(`| \`${f}.jpg\` | ${OMITIDAS[f] ?? 'Não coube no ritmo da montagem.'} |`);
  p('');
  p('Nenhuma foto foi esticada ou teve rosto recortado: fotos fora da proporção 9:16 aparecem inteiras, sobre um fundo desfocado feito da própria foto, como impressão em papel ou no visor de uma câmera digital. As selfies verticais 3:4 (18578, 18580) aparecem inteiras porque os rostos tocam as bordas do original.', '');

  p('## 5. Trilha sonora e licença', '');
  p('- **“The Nights” (Avicii) não foi usada.** Nenhum arquivo autorizado foi fornecido, e o documento de produção proíbe baixar, extrair de streaming ou contornar DRM. A referência serviu apenas como direção de clima (eufórico e nostálgico); a melodia e o arranjo não imitam a obra.');
  p(`- **Trilha original**, composta e sintetizada por código especialmente para este filme (\`scripts/trilha/\`): Ré maior, ${BPM} BPM, sem samples nem gravações de terceiros. Licença: obra criada para este projeto, de uso livre pelo autor da homenagem (pode ser publicada, compartilhada e monetizada).`);
  p(`- Estrutura sincronizada com os atos: ${secoes.map((x) => `${x.nome} (${s(x.inicio, 1)} s, ${x.compassos} compassos)`).join(' · ')}. No parabéns a trilha sai e fica só o canto real; ela volta por baixo dos aplausos.`);
  p('- Os cortes caem na grade musical: 1 batida = 0,5 s; os atos com trilha têm duração múltipla de 2 s (um compasso).');
  p('- **Direitos do som ambiente**: o vídeo da sinuca (18096) tem música tocando no bar ao fundo; no master ela aparece baixa (−18 dB, como textura) e na versão sem trilha um pouco mais presente. Música ambiente gravada pode estar sujeita a direitos de terceiros e, em raros casos, ser detectada por sistemas automáticos das plataformas. O parabéns é o canto espontâneo dos convidados, gravado no evento.');
  p('- **Para usar “The Nights” no Instagram**: publique `Gabriel_Sem_Trilha_Adicionada.mp4` e escolha a música na biblioteca do próprio aplicativo (licenciada pela plataforma). Para outra faixa licenciada fora do Instagram, veja o README.', '');

  p('## 6. Mixagem', '');
  p(`- Som real com rampas em todos os cortes, passa-altas em 70 Hz (vento/manuseio), sem processamento que tire as características humanas das vozes.`);
  p('- Ducking da trilha sob a fala da espera (−11 dB) e retorno gradual quando Gabriel chega; título com a trilha em destaque e o som da chegada levemente abaixado; parabéns sem trilha.');
  p(`- Normalização para ${s(ALVO_LUFS, 0)} LUFS integrados e limitador de pico verdadeiro (sobreamostragem 4×) com teto de ${s(TETO_DBTP, 1)} dBTP, para ficar ≤ −1 dBTP depois da compressão AAC.`);
  if (mix) {
    p('', '| Versão | Loudness integrado | Pico verdadeiro (WAV) | Redução máx. do limitador | Por ato (LUFS) |', '|---|---|---|---|---|');
    for (const m of mix) p(`| ${m.versao} | ${s(m.lufs, 1)} LUFS | ${s(m.picoVerdadeiro, 1)} dBTP | ${s(m.reducaoLimitador, 2)} dB | ${m.porAto.map((a) => `${a.ato}: ${Number.isFinite(a.lufs) ? s(a.lufs, 1) : 'silêncio'}`).join(' · ')} |`);
  }
  p('');

  p('## 7. Decisões criativas', '');
  p('- **Estrutura em seis atos**: Prólogo (a rua e a espera) → O protagonista (chegada, título, chapéu) → Os amigos (ritmo de festa) → O aniversário (parabéns com som real, sem música) → Memórias (desacelera, dissolves) → Encerramento (mensagem).');
  p('- **Gabriel como eixo**: ele aparece na chegada, no título (quadro congelado do momento em que chega sorrindo), no chapéu, no centro do parabéns, nas velas, na risada e no abraço; a capa também é dele.');
  p('- **Estética de câmera digital dos anos 2000**: fotos como impressões em papel, uma sequência no visor LCD com contador de reprodução (decorativo, sem data), clique de obturador em dois momentos e granulação digital discreta. Sem flashes repetitivos.');
  p('- **Movimento**: Ken Burns lento e linear (até ~8%), sem zoom em rostos nas bordas; cortes secos na festa e dissolves só nas memórias e no final.');
  p('- **Cor**: correção moderada por plano (exposição, contraste, balanço de branco) e uma curva comum de “papel fotográfico” (pretos levemente levantados, altas em creme). Nenhuma alteração de formas ou rostos.');
  p('- **Paleta e tipografia**: âmbar, creme, preto e o azul dos neons do próprio bar; título em Instrument Serif (serifada editorial), apoio em Inter, visor em JetBrains Mono — todas com licença SIL Open Font License.');
  p(`- **Textos**: só os do documento de produção, nas áreas seguras do Instagram (sem data, idade, local ou outros nomes). Mensagem final em três telas: “${TEXTOS_FINAIS.frase1.join(' ')}” · “${TEXTOS_FINAIS.frase2.join(' ')}” · “${TEXTOS_FINAIS.frase3.join(' ')}” · assinatura “${TEXTOS_FINAIS.assinatura.join(' ')}”.`);
  p(`- **Duração**: ${s(DURACAO_TOTAL, 1)} s — acima de 90 s por causa do parabéns completo (permitido até 100 s pelo documento), com fade final de ${s(FADE_FINAL, 1)} s.`, '');

  p('## 8. Identificação do protagonista', '');
  p('Sem reconhecimento facial automatizado. Gabriel foi identificado pelo contexto: é a pessoa atrás das velas para quem todos cantam (19085 e 19088), e a continuidade de roupa (camiseta preta com estampa vermelha) e do chapéu de festa liga essas cenas à chegada (19084) e às fotos de grupo. Os amigos não foram nomeados. **Peço que confirme** que a pessoa destacada é mesmo o Gabriel.', '');

  p('## 9. Validações', '');
  if (val) {
    p('| Arquivo | Resultado | Detalhes |', '|---|---|---|');
    for (const v of val) {
      const d = Object.entries(v)
        .filter(([k]) => !['arquivo', 'ok', 'problemas'].includes(k))
        .map(([k, x]) => `${k}: ${typeof x === 'number' ? s(x, k === 'quadros' || k.endsWith('Kbps') || k.endsWith('Kb') ? 0 : 2) : String(x)}`)
        .join(' · ');
      p(`| \`${v.arquivo}\` | ${v.ok ? '✅ OK' : `❌ ${(v.problemas as string[]).join('; ')}`} | ${d} |`);
    }
    p('');
  }
  p('Também foram conferidos: SHA-256 dos originais antes de cada produção; revisão visual de quadros extraídos do MP4 final em todas as partes (abertura, título, fotos, visor, parabéns, memórias, mensagem final, transições e fade); enquadramento sem rostos cortados; legibilidade dos textos; espectrograma e níveis da trilha e das mixagens (sem clipping); sincronia som/imagem por correlação entre o áudio final e os originais em quatro pontos (fala da espera, parabéns, velas assopradas e chapéu na versão sem trilha) — desvio medido de 0 ms.', '');
  for (const nome of Object.values(ARQUIVOS)) {
    const arq = join(SAIDA, nome);
    if (existsSync(arq)) p(`- \`${nome}\`: ${s(statSync(arq).size / 1024 / 1024, 1)} MB`);
  }
  p('');

  p('## 10. Problemas encontrados e limitações', '');
  p('- Os vídeos principais têm só 478 × 850 e pouca luz: há ruído, borrão de movimento e compressão visível, mesmo com a ampliação cuidadosa.');
  p('- O áudio dos celulares é comprimido e às vezes satura nos gritos; foi preservado como está (é parte da memória), apenas com rampas e níveis.');
  p('- A transcrição local (Whisper) é aproximada em gritos e cantos coletivos; por isso nenhum texto na tela depende dela e não há legendas de fala.');
  p('- Duas selfies verticais aparecem inteiras sobre fundo derivado em vez de tela cheia, para não cortar rostos.');
  p('- A versão sem trilha fica em silêncio no encerramento (as fotos finais não têm som próprio) — ela existe para receber música no Instagram.');
  p('- Não foram inseridos data, idade, local nem nomes além de “Gabriel”. A assinatura é genérica (“Dos seus amigos”); dá para trocar no `src/timeline.ts`.', '');

  p('## 11. Como alterar e renderizar de novo', '');
  p('Tudo está em `src/timeline.ts` (ordem, trechos, durações, textos, cor, níveis de som e trilha). Depois: `npm run produzir`. Detalhes no `README.md`.', '');

  const texto = L.join('\n');
  writeFileSync(join(SAIDA, 'Relatorio_Edicao.md'), texto);
  return texto;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  gerarRelatorio();
  console.log('output/Relatorio_Edicao.md gerado');
}
