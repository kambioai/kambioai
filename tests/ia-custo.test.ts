import { describe, expect, it } from "vitest";

import {
  custoCentavos,
  custoReais,
  PRECOS_GROQ,
  USD_PARA_BRL,
} from "@/lib/ia/custo";

// PLAN-6 Fase 1 — custo da IA é PURO: calcula reais/centavos a partir dos
// insumos (tokens do LLM + segundos de áudio). Guardado no uso_ia como insumos;
// o admin soma e calcula uma vez (cada chamada custa fração de centavo).

describe("custo da IA (Groq)", () => {
  it("1M tokens de entrada = preço de entrada × câmbio", () => {
    const c = custoReais({
      tokensEntrada: 1_000_000,
      tokensSaida: 0,
      segundosAudio: 0,
    });
    expect(c).toBeCloseTo(PRECOS_GROQ.llmEntradaPorMilhao * USD_PARA_BRL, 6);
  });

  it("1 hora de áudio = preço por hora × câmbio", () => {
    const c = custoReais({
      tokensEntrada: 0,
      tokensSaida: 0,
      segundosAudio: 3600,
    });
    expect(c).toBeCloseTo(PRECOS_GROQ.sttPorHora * USD_PARA_BRL, 6);
  });

  it("soma LLM entrada + saída + Whisper", () => {
    const c = custoReais({
      tokensEntrada: 2_000_000,
      tokensSaida: 1_000_000,
      segundosAudio: 3600,
    });
    const esperado =
      (2 * PRECOS_GROQ.llmEntradaPorMilhao +
        1 * PRECOS_GROQ.llmSaidaPorMilhao +
        PRECOS_GROQ.sttPorHora) *
      USD_PARA_BRL;
    expect(c).toBeCloseTo(esperado, 6);
  });

  it("centavos: 1M de entrada = 81 centavos (0,15 × 5,4 × 100)", () => {
    expect(
      custoCentavos({ tokensEntrada: 1_000_000, tokensSaida: 0, segundosAudio: 0 }),
    ).toBe(81);
  });

  it("uma OS típica rende centavos > 0 só no AGREGADO do mês", () => {
    const umaChamada = {
      tokensEntrada: 3000,
      tokensSaida: 150,
      segundosAudio: 15,
    };
    // Uma chamada só arredonda pra ~0 centavos (fração de centavo)...
    expect(custoCentavos(umaChamada)).toBeLessThanOrEqual(1);
    // ...mas o mês (somando os insumos de 1000 chamadas) dá um valor real.
    const mes = custoCentavos({
      tokensEntrada: umaChamada.tokensEntrada * 1000,
      tokensSaida: umaChamada.tokensSaida * 1000,
      segundosAudio: umaChamada.segundosAudio * 1000,
    });
    expect(mes).toBeGreaterThan(0);
  });

  it("sem uso = 0 centavos", () => {
    expect(
      custoCentavos({ tokensEntrada: 0, tokensSaida: 0, segundosAudio: 0 }),
    ).toBe(0);
  });
});
