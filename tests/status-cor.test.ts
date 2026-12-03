import { describe, expect, it } from "vitest";

import { classeStatus } from "@/lib/rotulos";

// Cor da tag por status (PLAN-3 Fase 3 / #3.4): entregue verde, cancelado
// vermelho, demais cinza. Trava a regra pra não voltar tudo cinza.
describe("classeStatus", () => {
  it("entregue é verde (confirmado)", () => {
    expect(classeStatus.entregue).toContain("confirmado");
  });

  it("cancelado é vermelho (erro)", () => {
    expect(classeStatus.cancelado).toContain("erro");
  });

  it("os demais são cinza (nem verde nem vermelho)", () => {
    for (const s of ["orcamento", "em_servico", "aguardando_peca", "pronto"] as const) {
      expect(classeStatus[s]).not.toContain("confirmado");
      expect(classeStatus[s]).not.toContain("erro");
    }
  });
});
