// PLAN-10 Fase 2 — OAuth da Bling (server): troca de code, refresh, guarda do
// token (cifrado) e leitura de um access token válido.
//
// O token fica CIFRADO em fiscal_segredos (só service-role), igual ao segredo do
// webhook. Conectar seta fiscal_config.provedor='bling' + ativo=true. A emissão
// de verdade (usar o token pra chamar a API da Bling) é a Fase 3.

import "server-only";

import { BLING_TOKEN_URL, redirectUriBling } from "@/lib/fiscal/bling/constantes";
import { precisaRenovar } from "@/lib/fiscal/bling/validade";
import { cifrar, decifrar } from "@/lib/fiscal/cripto";
import { criarClienteServico } from "@/lib/supabase/service";

type ClienteServico = ReturnType<typeof criarClienteServico>;

export interface TokenBling {
  access: string;
  refresh: string;
  expiresIn: number; // segundos
}

/** POST no endpoint de token (Basic auth). Nunca lança — null em qualquer falha. */
async function pedirToken(
  params: Record<string, string>,
): Promise<TokenBling | null> {
  const id = process.env.BLING_CLIENT_ID;
  const secret = process.env.BLING_CLIENT_SECRET;
  if (!id || !secret) return null;

  const basic = Buffer.from(`${id}:${secret}`).toString("base64");
  try {
    const res = await fetch(BLING_TOKEN_URL, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        authorization: `Basic ${basic}`,
        accept: "application/json",
      },
      body: new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!j.access_token || !j.refresh_token) return null;
    return {
      access: j.access_token,
      refresh: j.refresh_token,
      expiresIn: typeof j.expires_in === "number" ? j.expires_in : 3600,
    };
  } catch {
    return null;
  }
}

const trocarCodigoPorToken = (code: string) =>
  pedirToken({
    grant_type: "authorization_code",
    code,
    // Tem que ser IDÊNTICO ao redirect_uri usado no authorize (RFC 6749 §4.1.3).
    redirect_uri: redirectUriBling(),
  });

const renovarComRefresh = (refresh: string) =>
  pedirToken({ grant_type: "refresh_token", refresh_token: refresh });

/** Grava só as colunas de token (cifradas) + nova validade. */
async function gravarSegredoBling(
  sb: ClienteServico,
  empresaId: string,
  token: TokenBling,
): Promise<boolean> {
  const expira = new Date(Date.now() + token.expiresIn * 1000).toISOString();
  const { error } = await sb.from("fiscal_segredos").upsert(
    {
      empresa_id: empresaId,
      bling_access_cifrado: cifrar(token.access),
      bling_refresh_cifrado: cifrar(token.refresh),
      bling_expira_em: expira,
    },
    { onConflict: "empresa_id" },
  );
  return !error;
}

/**
 * Callback: troca o code por token, guarda cifrado e liga o provedor Bling.
 * Devolve true no sucesso.
 */
export async function conectarBling(
  empresaId: string,
  code: string,
): Promise<boolean> {
  const token = await trocarCodigoPorToken(code);
  if (!token) return false;

  const sb = criarClienteServico();
  if (!(await gravarSegredoBling(sb, empresaId, token))) return false;

  const { error } = await sb
    .from("fiscal_config")
    .upsert(
      { empresa_id: empresaId, provedor: "bling", ativo: true },
      { onConflict: "empresa_id" },
    );
  return !error;
}

/**
 * Devolve um access token VÁLIDO (renovando via refresh se preciso), ou null se
 * a oficina não está conectada / o refresh falhou. Usado pela emissão (Fase 3).
 */
export async function tokenBlingValido(empresaId: string): Promise<string | null> {
  const sb = criarClienteServico();
  const { data } = await sb
    .from("fiscal_segredos")
    .select("bling_access_cifrado, bling_refresh_cifrado, bling_expira_em")
    .eq("empresa_id", empresaId)
    .maybeSingle();

  if (!data?.bling_access_cifrado || !data.bling_refresh_cifrado) return null;

  if (!precisaRenovar(data.bling_expira_em)) {
    try {
      return decifrar(data.bling_access_cifrado);
    } catch {
      return null;
    }
  }

  let refresh: string;
  try {
    refresh = decifrar(data.bling_refresh_cifrado);
  } catch {
    return null;
  }
  const novo = await renovarComRefresh(refresh);
  if (!novo) return null;
  await gravarSegredoBling(sb, empresaId, novo);
  return novo.access;
}
