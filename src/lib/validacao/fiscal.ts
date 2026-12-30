// PLAN-9 Fase 1 — Validação da integração de Nota Fiscal (Opção B).
//
// Schemas Zod reaproveitados pelo form da tela Integrações (Fase 3) e pela
// validação no servidor (Server Action de config e rota de retorno). A tela
// nunca é a única barreira (CLAUDE.md §13.2): o mesmo schema valida no servidor.
//
// Nada de dinheiro aqui — a config fiscal não calcula valores; o pacote (só
// venda) é montado no servidor na Fase 2.

import { z } from "zod";

// ===== Constantes (alimentam selects da tela e validação) =====
export const MODOS_FISCAIS = [
  { id: "push", rotulo: "Enviar pro meu sistema (webhook)" },
  { id: "pull", rotulo: "Meu sistema busca no Kambio (API)" },
  { id: "ambos", rotulo: "Os dois" },
] as const;

export const REGIMES_TRIBUTARIOS = [
  { id: "simples", rotulo: "Simples Nacional" },
  { id: "presumido", rotulo: "Lucro Presumido" },
  { id: "real", rotulo: "Lucro Real" },
] as const;

export type ModoFiscal = (typeof MODOS_FISCAIS)[number]["id"];
export type RegimeTributario = (typeof REGIMES_TRIBUTARIOS)[number]["id"];

// ===== Helpers =====
/** Aceita só http/https; o resto é inválido. */
function ehUrlHttp(valor: string): boolean {
  try {
    const u = new URL(valor);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Texto opcional: vazio vira `null` (casa com as colunas nullable do banco). */
export const textoOpcional = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null));

/** URL opcional http/https; vazio vira `null`. */
const urlOpcional = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || ehUrlHttp(v), {
    message: "URL inválida — use http:// ou https://.",
  });

/** CNPJ opcional: guarda só os 14 dígitos; se vier, precisa ter 14. */
export const cnpjOpcional = z
  .string()
  .trim()
  .optional()
  .transform((v) => {
    const digitos = (v ?? "").replace(/\D/g, "");
    return digitos.length > 0 ? digitos : null;
  })
  .refine((v) => v === null || v.length === 14, {
    message: "CNPJ precisa ter 14 dígitos.",
  });

/** UF opcional em maiúsculas; vazio vira `null`. */
export const ufOpcional = z
  .string()
  .trim()
  .toUpperCase()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || v.length === 2, {
    message: "UF precisa ter 2 letras (ex.: SP).",
  });

// ===== Config fiscal (form + Server Action) =====
export const configFiscalSchema = z
  .object({
    ativo: z.boolean().default(false),
    modo: z.enum(["push", "pull", "ambos"]).default("ambos"),
    webhookUrl: urlOpcional,
    cnpj: cnpjOpcional,
    inscricaoEstadual: textoOpcional,
    inscricaoMunicipal: textoOpcional,
    regimeTributario: z
      .enum(["simples", "presumido", "real"])
      .optional()
      .transform((v) => v ?? null),
    enderecoCep: textoOpcional,
    enderecoLogradouro: textoOpcional,
    enderecoNumero: textoOpcional,
    enderecoBairro: textoOpcional,
    enderecoMunicipio: textoOpcional,
    enderecoUf: ufOpcional,
  })
  // Push sem URL não funciona: exige a URL quando o envio automático está ligado.
  .superRefine((val, ctx) => {
    const usaPush = val.ativo && (val.modo === "push" || val.modo === "ambos");
    if (usaPush && !val.webhookUrl) {
      ctx.addIssue({
        code: "custom",
        path: ["webhookUrl"],
        message:
          "Informe a URL do webhook do seu sistema pra usar o envio (push).",
      });
    }
  });

export type ConfigFiscalInput = z.input<typeof configFiscalSchema>;
export type ConfigFiscalValidada = z.output<typeof configFiscalSchema>;

// ===== Retorno do sistema externo (callback POST /os/:id/retorno) =====
// O sistema fiscal da oficina devolve o resultado da emissão/cancelamento.
export const retornoFiscalSchema = z.object({
  status: z.enum(["confirmado", "erro", "cancelado"]),
  numeroNota: textoOpcional,
  serie: textoOpcional,
  chaveAcesso: textoOpcional,
  linkPdf: urlOpcional,
  linkXml: urlOpcional,
  mensagem: textoOpcional,
});

export type RetornoFiscalInput = z.input<typeof retornoFiscalSchema>;
export type RetornoFiscalValidado = z.output<typeof retornoFiscalSchema>;
