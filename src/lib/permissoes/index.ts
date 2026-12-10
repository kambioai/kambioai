import { cache } from "react";

import {
  avisoCobranca,
  nivelAcesso,
  type NivelAcesso,
  type StatusAssinatura,
} from "@/lib/stripe/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Papel } from "@/types";

/**
 * Checagem de permissão no SERVIDOR (CLAUDE.md §13.2): a RLS já isola no banco,
 * aqui repetimos para rotear telas. Devolve o vínculo ATIVO do usuário logado —
 * ou null quando ele não está logado ou foi desativado (acesso cortado na hora).
 */
export interface MembroAtual {
  empresaId: string;
  papel: Papel;
  nome: string | null;
}

// `cache` do React dedupa por request: layout, topo e página compartilham a
// mesma leitura de vínculo em vez de bater no Supabase (getUser + membros) uma
// vez para cada chamada no mesmo render.
export const membroAtual = cache(
  async (): Promise<MembroAtual | null> => {
    const sb = await criarClienteServidor();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) return null;

    const { data } = await sb
      .from("membros")
      .select("empresa_id, papel, nome")
      .eq("usuario_id", user.id)
      .eq("ativo", true)
      .maybeSingle();

    if (!data) return null;
    return { empresaId: data.empresa_id, papel: data.papel, nome: data.nome };
  },
);

/**
 * Admin do SaaS (CLAUDE.md §1/§11). Lê a PRÓPRIA linha em `admins` (policy
 * `admins_self`). O painel admin é gated por isto; os dados de várias empresas
 * só são lidos depois, com a service role, atrás desta checagem.
 */
export interface AdminAtual {
  id: string;
  nome: string | null;
}

export const adminAtual = cache(async (): Promise<AdminAtual | null> => {
  const sb = await criarClienteServidor();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return null;

  const { data } = await sb
    .from("admins")
    .select("usuario_id, nome")
    .eq("usuario_id", user.id)
    .maybeSingle();
  if (!data) return null;
  return { id: data.usuario_id, nome: data.nome };
});

export async function ehAdmin(): Promise<boolean> {
  return (await adminAtual()) !== null;
}

export interface AcessoEmpresa {
  nivel: NivelAcesso;
  aviso: string | null;
  status: StatusAssinatura;
}

/**
 * Nível de acesso da empresa segundo a régua de cobrança (CLAUDE.md §7),
 * derivado do status + inadimplência. Lido sob RLS (a própria empresa).
 */
export async function acessoEmpresa(): Promise<AcessoEmpresa | null> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("empresas")
    .select("status_assinatura, inadimplente_desde, isento")
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const status = data.status_assinatura as StatusAssinatura;
  const isento = data.isento === true;
  return {
    nivel: nivelAcesso(status, data.inadimplente_desde, undefined, isento),
    aviso: avisoCobranca(status, data.inadimplente_desde, undefined, isento),
    status,
  };
}

/**
 * Guarda de escrita para as ações sensíveis: se a conta está em modo leitura ou
 * bloqueada (pagamento em atraso), a escrita é recusada no SERVIDOR — não basta
 * esconder na tela (CLAUDE.md §13.2).
 */
export async function garantirEscrita(): Promise<
  { ok: true } | { ok: false; erro: string }
> {
  const acesso = await acessoEmpresa();
  if (acesso && acesso.nivel !== "completo") {
    return {
      ok: false,
      erro:
        "Conta com pagamento pendente: não dá para lançar agora. Atualize o cartão em Conta.",
    };
  }
  return { ok: true };
}
