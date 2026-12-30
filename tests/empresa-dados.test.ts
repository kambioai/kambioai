import { describe, expect, it } from "vitest";

import {
  formatarCep,
  formatarCnpj,
  formatarTelefone,
  rotuloNumeroOS,
} from "@/lib/formato";
import { empresaSchema } from "@/lib/validacao/empresa";

const base = { nome: "Oficina", cidade: "Rio Preto", segmento: "mecanica" as const };

describe("cadastro da empresa (PLAN-11 Fase 2)", () => {
  it("campos vazios viram null, sem travar quem não preencheu", () => {
    const r = empresaSchema.parse({ ...base, telefone: "", garantiaDias: "", cnpj: "" });
    expect(r).toMatchObject({
      telefone: null, cnpj: null, garantiaDias: null, garantiaTexto: null,
      orcamentoValidadeDias: null, enderecoCep: null, enderecoUf: null,
    });
  });

  it("guarda só dígitos e tira o 55 do telefone", () => {
    const r = empresaSchema.parse({
      ...base, telefone: "+55 (17) 93618-9694", cnpj: "12.345.678/0001-90",
      enderecoCep: "15010-000", enderecoUf: "sp", garantiaDias: "90", orcamentoValidadeDias: "7",
    });
    expect(r).toMatchObject({
      telefone: "17936189694", cnpj: "12345678000190", enderecoCep: "15010000",
      enderecoUf: "SP", garantiaDias: 90, orcamentoValidadeDias: 7,
    });
  });

  it("DDD 55 (RS) não é confundido com o código do Brasil", () => {
    expect(empresaSchema.parse({ ...base, telefone: "(55) 99999-8888" }).telefone).toBe("55999998888");
  });

  it.each([
    { telefone: "99999" }, { cnpj: "123" }, { enderecoCep: "15" }, { enderecoUf: "S" },
    { garantiaDias: "0" }, { garantiaDias: "1,5" }, { garantiaDias: "abc" },
    { orcamentoValidadeDias: "366" }, { garantiaTexto: "x".repeat(301) },
  ])("recusa %o", (extra) => {
    expect(empresaSchema.safeParse({ ...base, ...extra }).success).toBe(false);
  });

  it("formata para a tela", () => {
    expect(formatarTelefone("17936189694")).toBe("(17) 93618-9694");
    expect(formatarTelefone("1732221111")).toBe("(17) 3222-1111");
    expect(formatarCnpj("12345678000190")).toBe("12.345.678/0001-90");
    expect(formatarCep("15010000")).toBe("15010-000");
    expect(rotuloNumeroOS(42, false)).toBe("OS nº 0042");
    expect(rotuloNumeroOS(12345, true)).toBe("Orçamento nº 12345");
  });
});
