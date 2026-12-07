// Custo da IA de voz (Groq) — PURO e testável, sem banco (CLAUDE.md §6/§11).
//
// Cada chamada custa FRAÇÃO de centavo (tokens do LLM + segundos de áudio do
// Whisper). Por isso NÃO guardamos um custo arredondado por chamada — isso
// zeraria a soma do mês. Guardamos os INSUMOS no `uso_ia` (tokens já existiam;
// `segundos_audio` veio na migração 0032) e calculamos o custo do mês AQUI, a
// partir dos agregados — assim o arredondamento acontece uma vez só, no fim.
//
// Preços do Groq (USD) — conferir em https://groq.com/pricing e ajustar:
//  - openai/gpt-oss-120b: US$ 0,15 / 1M tokens de entrada; US$ 0,60 / 1M de saída.
//  - whisper-large-v3-turbo: US$ 0,04 por hora de áudio transcrito.
// Como o admin mostra em reais, convertemos por um câmbio aproximado (ajustável).

export const PRECOS_GROQ = {
  /** USD por 1M tokens de entrada do LLM. */
  llmEntradaPorMilhao: 0.15,
  /** USD por 1M tokens de saída do LLM. */
  llmSaidaPorMilhao: 0.6,
  /** USD por hora de áudio transcrito (Whisper turbo). */
  sttPorHora: 0.04,
} as const;

/** Câmbio USD→BRL aproximado (ajustável; o custo da IA é uma estimativa). */
export const USD_PARA_BRL = 5.4;

export interface InsumosIa {
  tokensEntrada: number;
  tokensSaida: number;
  segundosAudio: number;
}

/** Custo em REAIS (float) dos insumos — pode ser de uma chamada ou do mês. */
export function custoReais({
  tokensEntrada,
  tokensSaida,
  segundosAudio,
}: InsumosIa): number {
  const llmUsd =
    (tokensEntrada / 1_000_000) * PRECOS_GROQ.llmEntradaPorMilhao +
    (tokensSaida / 1_000_000) * PRECOS_GROQ.llmSaidaPorMilhao;
  const sttUsd = (segundosAudio / 3600) * PRECOS_GROQ.sttPorHora;
  return (llmUsd + sttUsd) * USD_PARA_BRL;
}

/** Custo em CENTAVOS inteiros — some os insumos ANTES de chamar (arredonda 1×). */
export function custoCentavos(insumos: InsumosIa): number {
  return Math.round(custoReais(insumos) * 100);
}
