// PLAN-9 Fase 5 — Autenticação da API pública de nota fiscal (por API key).
//
// O sistema fiscal da oficina chama estas rotas (pull + retorno) sem sessão
// Supabase: autentica pela API KEY (Authorization: Bearer / x-api-key). A chave
// é hasheada e comparada com fiscal_segredos.api_key_hash (service role). Tudo
// que a rota ler/gravar depois é escopado por esse empresaId — isolamento.

import "server-only";

import { hashChave } from "@/lib/fiscal/credenciais";
import { criarClienteServico } from "@/lib/supabase/service";

export interface AutenticacaoApi {
  empresaId: string;
}

/** Devolve a empresa dona da API key (se válida e com integração ligada). */
export async function autenticarApiKey(
  req: Request,
): Promise<AutenticacaoApi | null> {
  const auth = req.headers.get("authorization");
  const xKey = req.headers.get("x-api-key");
  let chave: string | null = null;
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    chave = auth.slice(7).trim();
  } else if (xKey) {
    chave = xKey.trim();
  }
  if (!chave) return null;

  const sb = criarClienteServico();
  const { data } = await sb
    .from("fiscal_segredos")
    .select("empresa_id")
    .eq("api_key_hash", hashChave(chave))
    .maybeSingle();
  if (!data) return null;

  const { data: cfg } = await sb
    .from("fiscal_config")
    .select("ativo")
    .eq("empresa_id", data.empresa_id)
    .maybeSingle();
  if (!cfg?.ativo) return null;

  return { empresaId: data.empresa_id };
}

// Rate limit simples por empresa (janela deslizante em memória). Em serverless é
// por instância — é uma barreira básica contra abuso, não um limite global. Pra
// um limite rígido depois, usar um store (Supabase/Redis).
const JANELA_MS = 60_000;
const LIMITE = 120;
const baldes = new Map<string, number[]>();

export function dentroDoLimite(empresaId: string): boolean {
  const agora = Date.now();
  const recentes = (baldes.get(empresaId) ?? []).filter(
    (t) => agora - t < JANELA_MS,
  );
  if (recentes.length >= LIMITE) {
    baldes.set(empresaId, recentes);
    return false;
  }
  recentes.push(agora);
  baldes.set(empresaId, recentes);
  return true;
}
