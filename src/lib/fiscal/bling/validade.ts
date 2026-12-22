// PLAN-10 Fase 2 — Validade do token OAuth (puro).
//
// O access token da Bling expira em horas. Antes de usar, renovamos via refresh
// se estiver expirado OU perto de expirar (buffer). Puro pra testar sem rede.

const BUFFER_MS = 60_000; // renova 1 min antes de expirar (margem de segurança)

/** true se não há validade, está ilegível, ou falta <= buffer pra expirar. */
export function precisaRenovar(
  expiraEmIso: string | null | undefined,
  agora: number = Date.now(),
  bufferMs: number = BUFFER_MS,
): boolean {
  if (!expiraEmIso) return true;
  const t = Date.parse(expiraEmIso);
  if (!Number.isFinite(t)) return true;
  return t - agora <= bufferMs;
}
