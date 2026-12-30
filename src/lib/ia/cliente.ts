import "server-only";

import { intencoes, statusOs, validarRespostaIa, type RespostaIa } from "./schema";

// Cliente de IA de voz (CLAUDE.md §6) — GROQ, com Structured Outputs.
// Pipeline em 2 passos:
//   1) Whisper-large-v3-turbo : áudio → texto (rápido, ótimo pt-BR).
//   2) gpt-oss-120b + JSON SCHEMA : texto → JSON GARANTIDO no esquema.
// A transcrição roda UMA vez (com 1 tentativa extra em caso de exceção); só a
// interpretação repete. Assim um erro de formato não re-transcreve o áudio.

const BASE = "https://api.groq.com/openai/v1";
const MODELO_LLM = process.env.GROQ_MODELO ?? "openai/gpt-oss-120b";
const MODELO_STT = process.env.GROQ_MODELO_STT ?? "whisper-large-v3-turbo";

const TEMPO_LLM_MS = 15_000;
const TEMPO_STT_MS = 25_000;

// Esquema JSON travado (Structured Outputs). Espelha o Zod de ./schema.
// strict:true exige todas as props em "required" e additionalProperties:false.
// Exportado para o teste de regressão garantir que ele não volte a exigir a
// transcrição (o eco que truncava o JSON) e fique em sincronia com o Zod.
export const JSON_SCHEMA = {
  name: "resposta_os",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: [
      "intencao",
      "veiculo",
      "cliente",
      "itens",
      "itens_fora_do_catalogo",
      "total_falado",
      "pagamento",
      "status",
      "lembrete",
    ],
    properties: {
      intencao: { type: "string", enum: [...intencoes] },
      // A transcrição NÃO entra no schema de saída: o servidor usa o texto real
      // do Whisper (mais fiel) e sobrescreve. Fazer a IA ecoar a frase inteira
      // gastava o orçamento de atenção (reasoning low) e, em frase longa, podia
      // truncar o JSON → "não entendi". Sem isso, ela foca em extrair placa+itens.
      veiculo: {
        type: ["object", "null"],
        additionalProperties: false,
        required: ["placa", "modelo", "marca", "ano", "km", "confianca"],
        properties: {
          placa: { type: "string" },
          modelo: { type: ["string", "null"] },
          marca: { type: ["string", "null"] },
          ano: { type: ["integer", "null"] },
          km: { type: ["integer", "null"] },
          confianca: { type: ["number", "null"] },
        },
      },
      cliente: {
        type: ["object", "null"],
        additionalProperties: false,
        required: ["nome"],
        properties: { nome: { type: "string" } },
      },
      itens: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["item_id", "quantidade", "custo_avulso"],
          properties: {
            item_id: { type: ["string", "null"] },
            quantidade: { type: ["integer", "null"] },
            custo_avulso: { type: ["number", "null"] },
          },
        },
      },
      itens_fora_do_catalogo: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["descricao", "preco", "custo", "tipo"],
          properties: {
            descricao: { type: "string" },
            preco: { type: ["number", "null"] },
            custo: { type: ["number", "null"] },
            tipo: { type: ["string", "null"], enum: ["produto", "servico", null] },
          },
        },
      },
      total_falado: { type: ["number", "null"] },
      pagamento: {
        type: ["object", "null"],
        additionalProperties: false,
        required: ["forma", "parcelas"],
        properties: {
          forma: { type: "string", enum: ["pix", "dinheiro", "debito", "credito"] },
          parcelas: { type: ["integer", "null"] },
        },
      },
      status: { type: ["string", "null"], enum: [...statusOs, null] },
      lembrete: {
        type: ["object", "null"],
        additionalProperties: false,
        required: ["texto", "quando"],
        properties: {
          texto: { type: "string" },
          quando: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

export interface UsoIa {
  tokensEntrada: number;
  tokensSaida: number;
  /** Duração do áudio transcrito (segundos). 0 quando é texto digitado. Usado
   * no custo do Whisper (PLAN-6 Fase 1). */
  segundosAudio: number;
}

export type ResultadoIa =
  | { ok: true; dados: RespostaIa; uso: UsoIa }
  // `mostrarAoUsuario`: erro seguro pra exibir direto (ex.: "Não ouvi nada").
  // Sem isso, a rota mostra a mensagem genérica "Não entendi".
  // `transcricao`: a frase que a IA não entendeu (texto digitado ou transcrito
  // pelo Whisper), presente só quando a INTERPRETAÇÃO falhou — a rota a captura
  // em `frases_nao_entendidas` (PLAN-7 F6). Ausente em falha de captura de áudio.
  | { ok: false; erro: string; mostrarAoUsuario?: boolean; transcricao?: string };

function chave(): string {
  const k = process.env.GROQ_API_KEY;
  if (!k) throw new Error("GROQ_API_KEY não configurada.");
  return k;
}

/** Transcrição do Whisper: o texto falado + a duração do áudio (segundos). */
interface Transcricao {
  texto: string;
  segundos: number;
}

/** Transcreve áudio (base64) via Whisper no Groq. `verbose_json` traz também a
 * duração do áudio (`duration`), usada no custo do Whisper (PLAN-6 Fase 1). */
async function transcrever(
  audioBase64: string,
  mimeType: string,
): Promise<Transcricao> {
  const buf = Buffer.from(audioBase64, "base64");
  const ext = mimeType.includes("wav")
    ? "wav"
    : mimeType.includes("webm")
      ? "webm"
      : mimeType.includes("mp3") || mimeType.includes("mpeg")
        ? "mp3"
        : "m4a";
  const form = new FormData();
  form.append("file", new Blob([buf], { type: mimeType || "audio/wav" }), `fala.${ext}`);
  form.append("model", MODELO_STT);
  form.append("language", "pt");
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");

  const res = await fetch(`${BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${chave()}` },
    body: form,
    signal: AbortSignal.timeout(TEMPO_STT_MS),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`Whisper ${res.status}: ${t.slice(0, 200)}`);
  }
  const j = (await res.json()) as { text?: string; duration?: number };
  return {
    texto: (j.text ?? "").trim(),
    segundos: Math.max(0, Math.round(j.duration ?? 0)),
  };
}

/** Transcreve com 1 tentativa extra em caso de exceção (rede/timeout). */
async function transcreverComRetry(
  audioBase64: string,
  mimeType: string,
): Promise<Transcricao> {
  try {
    return await transcrever(audioBase64, mimeType);
  } catch {
    return await transcrever(audioBase64, mimeType);
  }
}

/** Interpreta um texto → JSON do esquema via LLM com Structured Outputs. */
async function interpretarTextoLLM(
  texto: string,
  prompt: string,
): Promise<ResultadoIa> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${chave()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELO_LLM,
      temperature: 0,
      // Extração objetiva: pouco "raciocínio" basta e mantém a latência baixa.
      reasoning_effort: "low",
      // Teto de saída: o JSON extraído é curto (sem a transcrição). Evita
      // resposta gigante travando, sem risco de truncar o JSON normal.
      max_completion_tokens: 1200,
      response_format: { type: "json_schema", json_schema: JSON_SCHEMA },
      messages: [
        { role: "system", content: prompt },
        { role: "user", content: `Frase do usuário:\n${texto}` },
      ],
    }),
    signal: AbortSignal.timeout(TEMPO_LLM_MS),
  });

  const j = (await res.json()) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  if (!res.ok) {
    return { ok: false, erro: j?.error?.message ?? "Falha ao chamar a IA." };
  }
  const conteudo = j.choices?.[0]?.message?.content ?? "";
  let bruto: unknown;
  try {
    bruto = JSON.parse(conteudo);
  } catch {
    console.error("[ia] resposta não-JSON:", conteudo.slice(0, 500));
    return { ok: false, erro: "A IA não devolveu JSON válido." };
  }
  const v = validarRespostaIa(bruto);
  if (!v.ok) {
    console.error(
      "[ia] JSON fora do schema:",
      v.erro,
      "| bruto:",
      JSON.stringify(bruto).slice(0, 500),
    );
    return { ok: false, erro: v.erro };
  }
  // A transcrição fiel é o texto de entrada (Whisper ou digitado).
  v.dados.transcricao = texto;
  return {
    ok: true,
    dados: v.dados,
    uso: {
      tokensEntrada: j.usage?.prompt_tokens ?? 0,
      tokensSaida: j.usage?.completion_tokens ?? 0,
      // Texto digitado não tem áudio; na voz, `interpretarAudio` preenche depois.
      segundosAudio: 0,
    },
  };
}

/** Repete SÓ a interpretação (nunca re-transcreve) uma vez (CLAUDE.md §6). Numa
 * falha, carrega a `transcricao` (a frase que não foi entendida) pra rota
 * capturar em `frases_nao_entendidas` (PLAN-7 F6). */
async function interpretarComRetry(
  texto: string,
  prompt: string,
): Promise<ResultadoIa> {
  const r = await (async (): Promise<ResultadoIa> => {
    try {
      const r1 = await interpretarTextoLLM(texto, prompt);
      if (r1.ok) return r1;
      return await interpretarTextoLLM(texto, prompt);
    } catch (e) {
      try {
        return await interpretarTextoLLM(texto, prompt);
      } catch (e2) {
        console.error("[ia] exceção ao interpretar:", e2 ?? e);
        return { ok: false, erro: "Falha ao chamar a IA." };
      }
    }
  })();
  if (!r.ok) r.transcricao = texto;
  return r;
}

/** Interpreta um áudio (base64) + prompt de contexto: Whisper → LLM. */
export async function interpretarAudio(params: {
  audioBase64: string;
  mimeType: string;
  prompt: string;
}): Promise<ResultadoIa> {
  let tr: Transcricao;
  try {
    tr = await transcreverComRetry(params.audioBase64, params.mimeType);
  } catch (e) {
    console.error("[ia] transcrição falhou:", e);
    return {
      ok: false,
      erro: "Não consegui ouvir o áudio. Tente de novo.",
      mostrarAoUsuario: true,
    };
  }
  if (tr.texto.replace(/[^\p{L}\p{N}]/gu, "").length < 2) {
    return {
      ok: false,
      erro: "Não ouvi nada. Fale de novo.",
      mostrarAoUsuario: true,
    };
  }
  const r = await interpretarComRetry(tr.texto, params.prompt);
  // Anexa a duração do áudio ao uso (o custo do Whisper sai disso — PLAN-6 F1).
  if (r.ok) r.uso.segundosAudio = tr.segundos;
  return r;
}

/** Interpreta um texto digitado + prompt de contexto (pula a transcrição). */
export function interpretarTexto(params: {
  texto: string;
  prompt: string;
}): Promise<ResultadoIa> {
  return interpretarComRetry(params.texto, params.prompt);
}
