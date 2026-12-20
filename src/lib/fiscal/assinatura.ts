// PLAN-9 Fase 4 — Assinatura HMAC dos envios (pura).
//
// O Kambio assina o corpo do webhook com o segredo da oficina; o sistema dela
// confere a mesma assinatura e confia que o dado veio do Kambio (e não foi
// forjado). SHA-256, hex. Determinística — testável.

import { createHmac } from "node:crypto";

/** Cabeçalho HTTP onde a assinatura viaja. */
export const CABECALHO_ASSINATURA = "x-kambio-assinatura";

/** HMAC-SHA256(corpo, segredo) em hex. */
export function assinarHmac(corpo: string, segredo: string): string {
  return createHmac("sha256", segredo).update(corpo, "utf8").digest("hex");
}
