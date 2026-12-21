import { describe, expect, it } from "vitest";

import { dentroDoLimite } from "@/lib/fiscal/api-auth";
import { retornoFiscalSchema } from "@/lib/validacao/fiscal";

// PLAN-9 Fase 5 — o callback de retorno e o rate limit da API pública.

describe("retornoFiscalSchema", () => {
  it("aceita só o status (resto vira null)", () => {
    const r = retornoFiscalSchema.safeParse({ status: "confirmado" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.status).toBe("confirmado");
      expect(r.data.numeroNota).toBeNull();
      expect(r.data.linkPdf).toBeNull();
    }
  });

  it("aceita o retorno completo", () => {
    const r = retornoFiscalSchema.safeParse({
      status: "confirmado",
      numeroNota: "123",
      serie: "1",
      chaveAcesso: "3526...",
      linkPdf: "https://sis.com/nota/123.pdf",
      mensagem: "autorizada",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.numeroNota).toBe("123");
      expect(r.data.linkPdf).toBe("https://sis.com/nota/123.pdf");
    }
  });

  it("recusa status fora do conjunto", () => {
    expect(retornoFiscalSchema.safeParse({ status: "qualquer" }).success).toBe(
      false,
    );
  });

  it("recusa link que não é URL http(s)", () => {
    expect(
      retornoFiscalSchema.safeParse({ status: "erro", linkPdf: "ftp://x" })
        .success,
    ).toBe(false);
  });
});

describe("dentroDoLimite", () => {
  it("libera até o limite e depois bloqueia (por empresa)", () => {
    const emp = `teste-${Math.random()}`;
    let liberadas = 0;
    for (let i = 0; i < 121; i++) {
      if (dentroDoLimite(emp)) liberadas++;
    }
    expect(liberadas).toBe(120);
    expect(dentroDoLimite(emp)).toBe(false);
  });

  it("empresas diferentes têm limites independentes", () => {
    const a = `a-${Math.random()}`;
    const b = `b-${Math.random()}`;
    expect(dentroDoLimite(a)).toBe(true);
    expect(dentroDoLimite(b)).toBe(true);
  });
});
