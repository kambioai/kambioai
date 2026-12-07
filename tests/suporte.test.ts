import { describe, expect, it } from "vitest";

import { LINK_WHATSAPP_SUPORTE, linkWhatsappSuporte } from "@/lib/suporte";

describe("link do suporte (WhatsApp)", () => {
  it("usa o número oficial do Kambio no formato wa.me", () => {
    expect(LINK_WHATSAPP_SUPORTE).toContain("https://wa.me/5517936189694");
  });

  it("já vem com a mensagem padrão codificada", () => {
    expect(LINK_WHATSAPP_SUPORTE).toContain(
      `text=${encodeURIComponent("Olá, preciso de ajuda com o Kambio.")}`,
    );
  });

  it("codifica uma mensagem personalizada (sem quebrar a URL)", () => {
    const link = linkWhatsappSuporte("Dúvida: taxa & plano?");
    expect(link).toContain(encodeURIComponent("Dúvida: taxa & plano?"));
    expect(link).not.toContain(" ");
  });
});
