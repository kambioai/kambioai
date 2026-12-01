import { describe, expect, it } from "vitest";

import {
  adicionaisPorFuncionarios,
  planoPorFuncionarios,
} from "@/lib/stripe/planos";

// Cobrança por nº de funcionários (CLAUDE.md §7 / PLAN-2 Fase 4): PRO inclui 2,
// a partir do 3º cada um é adicional. Sem teto — suporta 5, 10, N funcionários.
describe("planos — cobrança por funcionários", () => {
  it("0 funcionários = Básico, sem adicionais", () => {
    expect(planoPorFuncionarios(0)).toBe("basico");
    expect(adicionaisPorFuncionarios(0)).toBe(0);
  });

  it("1 e 2 funcionários = PRO, 0 adicionais (2 inclusos)", () => {
    expect(planoPorFuncionarios(1)).toBe("pro");
    expect(planoPorFuncionarios(2)).toBe("pro");
    expect(adicionaisPorFuncionarios(1)).toBe(0);
    expect(adicionaisPorFuncionarios(2)).toBe(0);
  });

  it("5 funcionários = PRO + 3 adicionais", () => {
    expect(planoPorFuncionarios(5)).toBe("pro");
    expect(adicionaisPorFuncionarios(5)).toBe(3);
  });

  it("10 funcionários = PRO + 8 adicionais", () => {
    expect(adicionaisPorFuncionarios(10)).toBe(8);
  });
});
