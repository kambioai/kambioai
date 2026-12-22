// PLAN-10 Fase 1 — Provedor de nota fiscal (multi-provedor).
//
// A PLAN-9 entregou a integração ABERTA (webhook/API). A PLAN-10 acrescenta o
// conector NATIVO da Bling. O `provedor` em fiscal_config decide o canal:
//   - "aberto" (padrão): repassa pro sistema da oficina (PLAN-9, fallback).
//   - "bling": conector nativo OAuth (PLAN-10).
// Helper PURO (sem I/O) pra o despacho ramificar sem depender da string crua.

export type ProvedorFiscal = "aberto" | "bling";

/** Canal usado quando a coluna ainda não existe/está nula (toda oficina da PLAN-9). */
export const PROVEDOR_PADRAO: ProvedorFiscal = "aberto";

/** Normaliza o valor cru do banco pro provedor conhecido; desconhecido → padrão. */
export function normalizarProvedor(
  valor: string | null | undefined,
): ProvedorFiscal {
  return valor === "bling" ? "bling" : PROVEDOR_PADRAO;
}

/** true quando a oficina usa o conector nativo (não a integração aberta). */
export function usaConectorNativo(valor: string | null | undefined): boolean {
  return normalizarProvedor(valor) !== "aberto";
}
