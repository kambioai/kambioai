import { describe, expect, it } from "vitest";

import { placaMaiuscula } from "@/lib/placa";

// PLAN-4 Fase 2c: o Whisper às vezes transcreve a placa soletrada, com espaços
// entre as letras ("S R T Y 78 00"). A placa sobe em maiúsculas e SEM espaços.
describe("placaMaiuscula", () => {
  it("remove espaços internos e põe em maiúsculas", () => {
    expect(placaMaiuscula("S R T Y 78 00")).toBe("SRTY7800");
    expect(placaMaiuscula("abc 1d23")).toBe("ABC1D23");
  });

  it("placa já limpa continua igual", () => {
    expect(placaMaiuscula("ABC1D23")).toBe("ABC1D23");
  });
});
