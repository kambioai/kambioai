// PLAN-9 Fase 3 — Geração e hash das credenciais da integração fiscal.
//
// Segredos só no servidor (CLAUDE.md §3): a API key e o segredo do webhook são
// gerados aqui, mostrados ao dono UMA vez, e guardados só como HASH
// (fiscal_segredos, service-role). Pra autenticar depois (pull/callback),
// hasheia o que chega e compara. O import "server-only" barra ir pro navegador.

import "server-only";

import { createHash, randomBytes } from "node:crypto";

/** API key que o sistema externo usa pra puxar dados e devolver o retorno. */
export function gerarApiKey(): string {
  return `kmb_${randomBytes(24).toString("hex")}`;
}

/** Segredo pra assinar (HMAC) os envios do webhook. */
export function gerarSegredoWebhook(): string {
  return `whsec_${randomBytes(24).toString("hex")}`;
}

/** SHA-256 em hex — guardamos o hash, nunca a chave em claro. */
export function hashChave(valor: string): string {
  return createHash("sha256").update(valor).digest("hex");
}

/** Parte visível pra exibir na tela (ex.: "kmb_ab12cd34") sem revelar a chave. */
export function prefixoVisivel(apiKey: string): string {
  return apiKey.slice(0, 12);
}
