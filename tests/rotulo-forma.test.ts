import { describe, expect, it } from "vitest";

import { rotuloFormaCompleta } from "@/lib/rotulos";

// PLAN-5 Fase 3c — forma de pagamento no Fechamento, com parcelas no crédito.
describe("rotuloFormaCompleta", () => {
  it("crédito mostra o nº de parcelas", () => {
    expect(rotuloFormaCompleta("credito", 3)).toBe("Crédito 3x");
    expect(rotuloFormaCompleta("credito", 1)).toBe("Crédito 1x");
  });

  it("crédito sem parcelas cai em 1x", () => {
    expect(rotuloFormaCompleta("credito", null)).toBe("Crédito 1x");
    expect(rotuloFormaCompleta("credito", 0)).toBe("Crédito 1x");
  });

  it("demais formas são à vista (sem parcelas)", () => {
    expect(rotuloFormaCompleta("dinheiro", null)).toBe("Dinheiro");
    expect(rotuloFormaCompleta("pix", 1)).toBe("Pix");
    expect(rotuloFormaCompleta("debito", 2)).toBe("Débito");
  });

  it("sem forma definida vira traço", () => {
    expect(rotuloFormaCompleta(null, null)).toBe("—");
  });
});
