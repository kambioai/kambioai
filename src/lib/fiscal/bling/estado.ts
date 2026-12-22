// PLAN-10 Fase 2 — "state" assinado do OAuth (anti-CSRF + amarra à empresa).
//
// O `state` viaja do Kambio pra Bling e volta no callback. Ele é ASSINADO (HMAC
// derivado da service role key) e carrega a empresa + um carimbo de tempo:
//   - ninguém forja um state pra outra empresa (a assinatura não bate);
//   - o callback sabe de qual empresa é o retorno, mesmo sem confiar na query;
//   - expira em minutos (não vale pra sempre).
// Determinístico e testável. Defesa em profundidade: o callback ainda confere a
// sessão logada contra a empresa do state.

import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

const VALIDADE_MS = 10 * 60 * 1000; // 10 minutos

function segredo(): string {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente para assinar o state da Bling.");
  }
  return `fiscal-bling-estado:${base}`;
}

function assinar(b64: string): string {
  return createHmac("sha256", segredo()).update(b64).digest("base64url");
}

/** Gera o state assinado pra empresa. `agora` é injetável pra teste. */
export function assinarEstado(empresaId: string, agora: number = Date.now()): string {
  const corpo = Buffer.from(`${empresaId}.${agora}`).toString("base64url");
  return `${corpo}.${assinar(corpo)}`;
}

/** Devolve a empresa do state se a assinatura bate e não expirou; senão null. */
export function verificarEstado(
  state: string,
  agora: number = Date.now(),
): string | null {
  const ponto = state.lastIndexOf(".");
  if (ponto <= 0) return null;
  const corpo = state.slice(0, ponto);
  const sig = state.slice(ponto + 1);

  const esperado = assinar(corpo);
  const a = Buffer.from(sig);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  let texto: string;
  try {
    texto = Buffer.from(corpo, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const corte = texto.lastIndexOf(".");
  if (corte <= 0) return null;
  const empresaId = texto.slice(0, corte);
  const ts = Number(texto.slice(corte + 1));
  if (!empresaId || !Number.isFinite(ts)) return null;
  const idade = agora - ts;
  if (idade < 0 || idade > VALIDADE_MS) return null;
  return empresaId;
}
