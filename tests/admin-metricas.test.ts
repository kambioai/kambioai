import { describe, expect, it } from "vitest";

import {
  assentosPagos,
  mrrEmpresaCentavos,
  taxaChurn,
  taxaCorrecao,
} from "@/lib/admin/metricas";
import { PRECOS } from "@/lib/stripe/planos";

describe("MRR por empresa (admin)", () => {
  it("só conta receita quando a assinatura está ativa", () => {
    expect(mrrEmpresaCentavos("basico", "pendente", 0)).toBe(0);
    expect(mrrEmpresaCentavos("pro", "inadimplente", 3)).toBe(0);
    expect(mrrEmpresaCentavos("pro", "bloqueada", 3)).toBe(0);
    expect(mrrEmpresaCentavos("pro", "cancelada", 3)).toBe(0);
  });

  it("Básico ativo = preço do Básico", () => {
    expect(mrrEmpresaCentavos("basico", "ativa", 0)).toBe(PRECOS.basico);
  });

  it("PRO ativo com até 2 funcionários = preço do PRO", () => {
    expect(mrrEmpresaCentavos("pro", "ativa", 0)).toBe(PRECOS.pro);
    expect(mrrEmpresaCentavos("pro", "ativa", 2)).toBe(PRECOS.pro);
  });

  it("PRO ativo soma adicionais a partir do 3º funcionário", () => {
    expect(mrrEmpresaCentavos("pro", "ativa", 4)).toBe(
      PRECOS.pro + 2 * PRECOS.funcionarioAdicional,
    );
  });
});

describe("assentos pagos (funcionário + gerente)", () => {
  it("soma funcionários e gerentes", () => {
    expect(assentosPagos(0, 0)).toBe(0);
    expect(assentosPagos(1, 1)).toBe(2);
    expect(assentosPagos(3, 1)).toBe(4);
  });

  it("PRO com 1 funcionário + 1 gerente = PRO sem adicional (2 inclusos)", () => {
    expect(mrrEmpresaCentavos("pro", "ativa", assentosPagos(1, 1))).toBe(
      PRECOS.pro,
    );
  });

  it("PRO com 1 funcionário + 2 gerentes = PRO + 1 adicional", () => {
    expect(mrrEmpresaCentavos("pro", "ativa", assentosPagos(1, 2))).toBe(
      PRECOS.pro + PRECOS.funcionarioAdicional,
    );
  });

  it("o gerente conta como assento: 3 func + 1 gerente = 2 adicionais", () => {
    expect(mrrEmpresaCentavos("pro", "ativa", assentosPagos(3, 1))).toBe(
      PRECOS.pro + 2 * PRECOS.funcionarioAdicional,
    );
  });
});

describe("taxa de correção", () => {
  it("é 0 quando não houve uso da IA", () => {
    expect(taxaCorrecao(0, 0)).toBe(0);
  });
  it("é corrigidas / total", () => {
    expect(taxaCorrecao(1, 4)).toBe(0.25);
  });
});

describe("taxa de churn", () => {
  it("é 0 quando não há base (ninguém ativo no começo do mês)", () => {
    expect(taxaChurn(0, 0)).toBe(0);
  });
  it("é 0 quando ninguém cancelou", () => {
    expect(taxaChurn(0, 10)).toBe(0);
  });
  it("cancelados ÷ (ativos agora + cancelados no mês)", () => {
    // 1 cancelou, 9 seguem ativos → base 10 → 10%.
    expect(taxaChurn(1, 9)).toBeCloseTo(0.1, 5);
    // 2 cancelaram, 2 ativos → base 4 → 50%.
    expect(taxaChurn(2, 2)).toBe(0.5);
  });
});
