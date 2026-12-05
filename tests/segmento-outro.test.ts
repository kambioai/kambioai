import { describe, expect, it } from "vitest";

import {
  ehSegmentoOutro,
  segmentoLivreValido,
} from "@/lib/onboarding/segmento";

// Segmento "Outro" (PLAN-5 Fase 1): quando o patrão escolhe "Outro", precisa
// digitar o próprio segmento. Mesma regra no formulário e no servidor.

describe("ehSegmentoOutro", () => {
  it("só é verdadeiro para 'outro'", () => {
    expect(ehSegmentoOutro("outro")).toBe(true);
    expect(ehSegmentoOutro("oficina_moto")).toBe(false);
    expect(ehSegmentoOutro("mecanica")).toBe(false);
  });
});

describe("segmentoLivreValido", () => {
  it("aceita um segmento digitado com 2+ caracteres", () => {
    expect(segmentoLivreValido("Retífica de motores")).toBe(true);
    expect(segmentoLivreValido("Ar")).toBe(true);
  });

  it("recusa vazio, só espaços ou curto demais", () => {
    expect(segmentoLivreValido("")).toBe(false);
    expect(segmentoLivreValido("   ")).toBe(false);
    expect(segmentoLivreValido("a")).toBe(false);
    expect(segmentoLivreValido(" a ")).toBe(false);
    expect(segmentoLivreValido(null)).toBe(false);
    expect(segmentoLivreValido(undefined)).toBe(false);
  });

  it("ignora espaços nas pontas ao contar", () => {
    expect(segmentoLivreValido("  ab  ")).toBe(true);
  });
});
