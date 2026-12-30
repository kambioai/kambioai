import { describe, expect, it } from "vitest";

import { anotacoesSchema, LIMITE_ANOTACAO } from "@/lib/validacao/anotacoes";

describe("relato e observações da OS", () => {
  it("apara, normaliza a quebra de linha e transforma vazio em null", () => {
    expect(anotacoesSchema.parse({ relato: "  Barulho\r\nao frear ", observacoes: " \n " })).toEqual({
      relato: "Barulho\nao frear",
      observacoes: null,
    });
  });

  it("barra texto acima do limite com aviso em português", () => {
    const cheio = "a".repeat(LIMITE_ANOTACAO);
    expect(anotacoesSchema.safeParse({ relato: cheio, observacoes: "" }).success).toBe(true);
    const r = anotacoesSchema.safeParse({ relato: "", observacoes: `${cheio}a` });
    expect(r.error?.issues[0]?.message).toBe('Texto muito longo em "Observações": o limite é 1000 letras.');
  });
});
