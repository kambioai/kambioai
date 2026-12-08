import { describe, expect, it } from "vitest";

import { rotuloSegmentoCom } from "@/lib/rotulos";

describe("rótulo de segmento com fallback (admin)", () => {
  it("usa o rótulo padrão para um segmento normal", () => {
    expect(rotuloSegmentoCom("mecanica", null)).toBe("Mecânica");
    // texto livre é ignorado quando o segmento não é "outro"
    expect(rotuloSegmentoCom("mecanica", "qualquer coisa")).toBe("Mecânica");
  });

  it('mostra o texto digitado quando o segmento é "outro"', () => {
    expect(rotuloSegmentoCom("outro", "Lava-rápido")).toBe("Lava-rápido");
  });

  it('cai no genérico "Outro" quando não há texto livre', () => {
    expect(rotuloSegmentoCom("outro", null)).toBe("Outro");
    expect(rotuloSegmentoCom("outro", "   ")).toBe("Outro");
  });
});
