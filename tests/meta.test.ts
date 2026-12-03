import { describe, expect, it } from "vitest";

import { calcularMeta } from "@/lib/dinheiro/meta";

// Meta do mês (PLAN-3 Fase 5): contas fixas vs. lucro do mês.
describe("calcularMeta", () => {
  it("ainda falta pagar as contas do mês", () => {
    // Contas R$ 5.000; lucro do mês R$ 3.000 → faltam R$ 2.000.
    const m = calcularMeta(500000, 300000);
    expect(m.faltaCentavos).toBe(200000);
    expect(m.pago).toBe(false);
    expect(m.lucroLiquidoCentavos).toBe(-200000);
    expect(m.progresso).toBeCloseTo(0.6, 5);
  });

  it("contas pagas: entra no lucro", () => {
    // Contas R$ 5.000; lucro do mês R$ 8.000 → pago, lucro líquido R$ 3.000.
    const m = calcularMeta(500000, 800000);
    expect(m.faltaCentavos).toBe(0);
    expect(m.pago).toBe(true);
    expect(m.lucroLiquidoCentavos).toBe(300000);
    expect(m.progresso).toBe(1);
  });

  it("exatamente no ponto de equilíbrio", () => {
    const m = calcularMeta(500000, 500000);
    expect(m.faltaCentavos).toBe(0);
    expect(m.pago).toBe(true);
    expect(m.lucroLiquidoCentavos).toBe(0);
    expect(m.progresso).toBe(1);
  });

  it("sem contas cadastradas: nada falta, progresso cheio", () => {
    const m = calcularMeta(0, 120000);
    expect(m.faltaCentavos).toBe(0);
    expect(m.pago).toBe(true);
    expect(m.progresso).toBe(1);
  });

  it("lucro negativo (prejuízo no mês) não estoura o progresso", () => {
    const m = calcularMeta(500000, -10000);
    expect(m.faltaCentavos).toBe(510000);
    expect(m.pago).toBe(false);
    expect(m.progresso).toBe(0);
  });
});
