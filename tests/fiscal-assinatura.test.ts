import { describe, expect, it } from "vitest";

import { assinarHmac, CABECALHO_ASSINATURA } from "@/lib/fiscal/assinatura";
import { cifrar, decifrar } from "@/lib/fiscal/cripto";

// PLAN-9 Fase 4 — a assinatura (HMAC) protege o envio; a cifra guarda o segredo
// do webhook em repouso. Ambos precisam ser estáveis e corretos.

describe("assinarHmac", () => {
  it("é determinística (mesmo corpo + segredo → mesma assinatura hex)", () => {
    const a = assinarHmac("corpo", "segredo");
    expect(a).toBe(assinarHmac("corpo", "segredo"));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("muda quando o segredo ou o corpo muda", () => {
    expect(assinarHmac("corpo", "s1")).not.toBe(assinarHmac("corpo", "s2"));
    expect(assinarHmac("c1", "s")).not.toBe(assinarHmac("c2", "s"));
  });

  it("bate com um vetor conhecido de HMAC-SHA256", () => {
    expect(assinarHmac("abc", "key")).toBe(
      "9c196e32dc0175f86f4b1cb89289d6619de6bee699e4c378e68309ed97a1a6ab",
    );
  });

  it("usa o cabeçalho combinado", () => {
    expect(CABECALHO_ASSINATURA).toBe("x-kambio-assinatura");
  });
});

describe("cifrar/decifrar segredo do webhook", () => {
  it("ida e volta recupera o texto original", () => {
    const segredo = "whsec_1234567890abcdef";
    expect(decifrar(cifrar(segredo))).toBe(segredo);
  });

  it("gera blob diferente a cada chamada (IV aleatório)", () => {
    expect(cifrar("mesmo")).not.toBe(cifrar("mesmo"));
  });

  it("recusa um blob adulterado (GCM detecta)", () => {
    const partes = cifrar("segredo").split(":");
    const conteudo = partes[2] ?? "";
    const adulterado = `${partes[0]}:${partes[1]}:${conteudo.slice(0, -2)}00`;
    expect(() => decifrar(adulterado)).toThrow();
  });
});
