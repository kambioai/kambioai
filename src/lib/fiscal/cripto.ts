// PLAN-9 Fase 4 — Cifra do segredo do webhook (em repouso).
//
// O segredo do webhook precisa ser recuperável pra assinar os envios (HMAC), mas
// não deve ficar em claro no banco. Cifra com AES-256-GCM; a chave é DERIVADA da
// service role key (sha256) — sem env nova. Se a service role key rotacionar, o
// dono regenera as chaves fiscais (a tela avisa). Formato: iv:tag:conteudo (hex).

import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

function chave(): Buffer {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY ausente para cifrar o segredo fiscal.",
    );
  }
  return createHash("sha256").update(`fiscal-webhook:${base}`).digest();
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave(), iv);
  const enc = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  const tag = c.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

export function decifrar(blob: string): string {
  const [ivHex, tagHex, dadoHex] = blob.split(":");
  if (!ivHex || !tagHex || !dadoHex) {
    throw new Error("Segredo fiscal malformado.");
  }
  const d = createDecipheriv("aes-256-gcm", chave(), Buffer.from(ivHex, "hex"));
  d.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    d.update(Buffer.from(dadoHex, "hex")),
    d.final(),
  ]).toString("utf8");
}
