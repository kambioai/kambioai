import { describe, expect, it } from "vitest";

import {
  normalizarProvedor,
  PROVEDOR_PADRAO,
  usaConectorNativo,
} from "@/lib/fiscal/provedor";

// PLAN-10 Fase 1 — o provedor decide o canal de emissão. O padrão é "aberto"
// (PLAN-9), então toda oficina existente segue na Opção B sem mudar nada.
describe("provedor fiscal (multi-provedor)", () => {
  it("o padrão é a integração aberta (PLAN-9)", () => {
    expect(PROVEDOR_PADRAO).toBe("aberto");
  });

  it("nulo/indefinido/vazio caem no padrão aberto", () => {
    expect(normalizarProvedor(null)).toBe("aberto");
    expect(normalizarProvedor(undefined)).toBe("aberto");
    expect(normalizarProvedor("")).toBe("aberto");
  });

  it("valor desconhecido também cai no padrão (nunca quebra o despacho)", () => {
    expect(normalizarProvedor("omie")).toBe("aberto");
    expect(normalizarProvedor("BLING")).toBe("aberto"); // sensível a caixa de propósito
  });

  it("reconhece o conector nativo da Bling", () => {
    expect(normalizarProvedor("bling")).toBe("bling");
    expect(usaConectorNativo("bling")).toBe(true);
  });

  it("aberto não é conector nativo", () => {
    expect(usaConectorNativo("aberto")).toBe(false);
    expect(usaConectorNativo(null)).toBe(false);
  });
});
