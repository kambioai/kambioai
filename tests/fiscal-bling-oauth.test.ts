import { describe, expect, it } from "vitest";

import { assinarEstado, verificarEstado } from "@/lib/fiscal/bling/estado";
import { precisaRenovar } from "@/lib/fiscal/bling/validade";

// O state da Bling é assinado com uma chave derivada da service role key. Pro
// teste puro, garante uma chave presente (real, se houver; fallback senão). O
// estado.ts lê a env de forma preguiçosa (só ao assinar/verificar), então basta
// estar setada antes dos testes rodarem.
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "chave-de-teste-fiscal-bling";

// PLAN-10 Fase 2 — OAuth da Bling: o `state` amarra o fluxo à empresa e é
// à prova de forja; o token renova na hora certa.
describe("state do OAuth da Bling", () => {
  const empresaA = "11111111-1111-1111-1111-111111111111";
  const empresaB = "22222222-2222-2222-2222-222222222222";

  it("ida e volta: devolve a empresa que assinou", () => {
    const state = assinarEstado(empresaA);
    expect(verificarEstado(state)).toBe(empresaA);
  });

  it("isolamento: o state de A decodifica como A, nunca como B", () => {
    const state = assinarEstado(empresaA);
    expect(verificarEstado(state)).toBe(empresaA);
    expect(verificarEstado(state)).not.toBe(empresaB);
  });

  it("assinatura adulterada → null (não dá pra forjar outra empresa)", () => {
    const state = assinarEstado(empresaA);
    const corpo = state.slice(0, state.lastIndexOf("."));
    // troca o corpo (empresa) mantendo a assinatura antiga
    const forjado = `${Buffer.from(`${empresaB}.${Date.now()}`).toString(
      "base64url",
    )}.${state.slice(state.lastIndexOf(".") + 1)}`;
    expect(verificarEstado(forjado)).toBeNull();
    // e mexer só na assinatura também cai
    expect(verificarEstado(`${corpo}.deadbeef`)).toBeNull();
  });

  it("expirado → null; recém-criado → ok", () => {
    const agora = Date.now();
    const velho = assinarEstado(empresaA, agora - 11 * 60 * 1000); // 11 min atrás
    expect(verificarEstado(velho, agora)).toBeNull();
    const novo = assinarEstado(empresaA, agora - 30 * 1000); // 30 s atrás
    expect(verificarEstado(novo, agora)).toBe(empresaA);
  });

  it("lixo → null", () => {
    expect(verificarEstado("")).toBeNull();
    expect(verificarEstado("semponto")).toBeNull();
    expect(verificarEstado("a.b.c")).toBeNull();
  });
});

describe("validade do token (precisaRenovar)", () => {
  const agora = Date.parse("2026-12-21T12:00:00.000Z");

  it("sem validade / ilegível → renova", () => {
    expect(precisaRenovar(null, agora)).toBe(true);
    expect(precisaRenovar(undefined, agora)).toBe(true);
    expect(precisaRenovar("não-é-data", agora)).toBe(true);
  });

  it("já expirado → renova", () => {
    expect(precisaRenovar("2026-12-21T11:00:00.000Z", agora)).toBe(true);
  });

  it("dentro do buffer (falta < 1 min) → renova", () => {
    expect(precisaRenovar("2026-12-21T12:00:30.000Z", agora)).toBe(true);
  });

  it("validade folgada → não renova", () => {
    expect(precisaRenovar("2026-12-21T13:00:00.000Z", agora)).toBe(false);
  });
});
