import { z } from "zod";

// Esquema FIXO da resposta da IA (CLAUDE.md §6). O LLM (Groq/gpt-oss) devolve
// JSON nesse formato (Structured Outputs); o servidor valida com Zod antes de usar.
// A IA só interpreta a fala — quem calcula dinheiro é o servidor.

export const intencoes = [
  "os_paga",
  "os_abrir",
  "os_atualizar",
  "compra_estoque",
  "atualizar_custo",
  "pergunta",
  "lembrete",
] as const;
export type Intencao = (typeof intencoes)[number];

export const statusOs = [
  "orcamento",
  "em_servico",
  "aguardando_peca",
  "pronto",
  "entregue",
  "cancelado",
] as const;

const veiculo = z
  .object({
    placa: z.string(),
    modelo: z.string().nullable().default(null),
    marca: z.string().nullable().default(null),
    ano: z.number().int().nullable().default(null),
    // quilometragem em km (inteiro). A IA resolve "45 mil" → 45000.
    km: z.number().int().nonnegative().nullable().default(null),
    // A IA pode mandar null quando não estima confiança; usa 0.5 como neutro.
    confianca: z
      .number()
      .min(0)
      .max(1)
      .nullish()
      .transform((v) => v ?? 0.5),
  })
  .nullable()
  .default(null);

const cliente = z
  .object({ nome: z.string() })
  .nullable()
  .default(null);

const item = z.object({
  item_id: z.string().nullable().default(null),
  // A IA às vezes manda null (ex.: "uma pastilha" sem número). Normaliza para 1.
  quantidade: z
    .number()
    .int()
    .positive()
    .nullish()
    .transform((v) => v ?? 1),
  // valores que a pessoa falou, em REAIS (o servidor converte e recalcula).
  custo_avulso: z.number().nonnegative().nullable().default(null),
});

const itemFora = z.object({
  descricao: z.string(),
  preco: z.number().nonnegative().nullable().default(null),
  custo: z.number().nonnegative().nullable().default(null),
  // Peça (produto) ou serviço; null = a IA não soube dizer (o usuário escolhe).
  tipo: z.enum(["produto", "servico"]).nullable().default(null),
});

const pagamento = z
  .object({
    forma: z.enum(["pix", "dinheiro", "debito", "credito"]),
    // Débito, pix e dinheiro NÃO têm parcelas: a IA manda null (correto). Antes
    // o schema exigia número e rejeitava o null, derrubando toda OS que não
    // fosse crédito parcelado. Normaliza null/ausente para 1 (à vista).
    parcelas: z
      .number()
      .int()
      .positive()
      .nullish()
      .transform((v) => v ?? 1),
  })
  .nullable()
  .default(null);

// Lembrete falado: o que lembrar e quando. "quando" vem em hora local de
// São Paulo no formato YYYY-MM-DDTHH:mm (o servidor converte e valida).
const lembrete = z
  .object({
    texto: z.string(),
    quando: z.string().nullable().default(null),
  })
  .nullable()
  .default(null);

export const respostaIaSchema = z.object({
  intencao: z.enum(intencoes),
  transcricao: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
  veiculo,
  cliente,
  itens: z.array(item).default([]),
  itens_fora_do_catalogo: z.array(itemFora).default([]),
  total_falado: z.number().nonnegative().nullable().default(null),
  pagamento,
  status: z.enum(statusOs).nullable().default(null),
  lembrete,
});

export type RespostaIa = z.infer<typeof respostaIaSchema>;

/** Valida o JSON da IA. Retorna {ok, dados} ou {ok:false, erro}. */
export function validarRespostaIa(
  bruto: unknown,
): { ok: true; dados: RespostaIa } | { ok: false; erro: string } {
  const r = respostaIaSchema.safeParse(bruto);
  if (!r.success) {
    return { ok: false, erro: "Resposta da IA fora do formato esperado." };
  }
  return { ok: true, dados: r.data };
}
