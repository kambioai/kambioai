"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { enviarCancelamento } from "@/lib/fiscal/envio";
import { garantirEscrita } from "@/lib/permissoes";
import { notificarOsPaga, notificarStatus } from "@/server/notificacoes";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteServico } from "@/lib/supabase/service";

/** Revalida as telas que mostram a OS (detalhe dos 2 perfis + pátio + painel),
 *  pra edição/status/entrega aparecerem na hora após a mutação. — Fase 2e. */
function revalidarOS(osId: string) {
  revalidatePath(`/patrao/os/${osId}`);
  revalidatePath(`/funcionario/os/${osId}`);
  revalidatePath("/patrao/patio");
  revalidatePath("/funcionario/patio");
  revalidatePath("/patrao/painel");
}

/** Membro ativo do usuário logado (papel + empresa), para decidir avisos. */
async function membroAtual(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
): Promise<{ papel: string; empresaId: string } | null> {
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return null;
  // Filtra pelo usuário logado: a RLS deixa ver outros membros da empresa, e
  // sem este filtro o .limit(1) pegava um qualquer (ex.: o patrão).
  const { data } = await sb
    .from("membros")
    .select("papel, empresa_id")
    .eq("usuario_id", user.id)
    .eq("ativo", true)
    .maybeSingle();
  return data?.empresa_id
    ? { papel: data.papel, empresaId: data.empresa_id }
    : null;
}

/**
 * Veículo da OS (placa + modelo) para o texto do aviso. — PLAN-5 Fase 2.
 * Lê com a SERVICE ROLE: estes avisos só disparam quando quem age é o
 * FUNCIONÁRIO, e ele não lê `ordens_servico` (RLS de SELECT é só-patrão) — com o
 * cliente dele vinha sempre null, e o push caía no texto genérico. É só pro
 * texto do push (server-only, igual às funções de notificação); nunca vai pra
 * tela do funcionário.
 */
async function veiculoDaOS(
  osId: string,
): Promise<{ placa: string | null; modelo: string | null }> {
  const { data } = await criarClienteServico()
    .from("ordens_servico")
    .select("veiculos(placa, modelo)")
    .eq("id", osId)
    .maybeSingle();
  const v = data?.veiculos as { placa?: string; modelo?: string } | null;
  return { placa: v?.placa ?? null, modelo: v?.modelo ?? null };
}

// Escrita da operação (CLAUDE.md §3): tudo no SERVIDOR, sob RLS, validado.
// Dinheiro em centavos; cálculo de taxa/lucro só aqui.

type Resultado = { ok: true } | { ok: false; erro: string };

async function empresaDoUsuario(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
): Promise<string | null> {
  const { data } = await sb
    .from("empresas")
    .select("id")
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

const statusSchema = z.enum([
  "orcamento",
  "em_servico",
  "aguardando_peca",
  "pronto",
  "entregue",
  "cancelado",
]);

/** Muda o status de uma OS (fluxo do pátio). */
export async function mudarStatusOS(
  osId: string,
  status: z.infer<typeof statusSchema>,
): Promise<Resultado> {
  if (!z.string().uuid().safeParse(osId).success)
    return { ok: false, erro: "OS inválida." };
  if (!statusSchema.safeParse(status).success)
    return { ok: false, erro: "Status inválido." };

  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  const sb = await criarClienteServidor();
  // Via RPC SECURITY DEFINER: o UPDATE direto do funcionário afetava 0 linhas
  // (a RLS de SELECT em ordens_servico é só-patrão). — Fase 2e.
  const { error } = await sb.rpc("mudar_status_os", {
    p_os_id: osId,
    p_status: status,
  });
  if (error) return { ok: false, erro: "Não consegui mudar o status." };

  revalidarOS(osId);

  // Nota fiscal (PLAN-9 Fase 4): se cancelou uma OS que já teve nota enviada,
  // avisa o sistema fiscal externo. Best-effort — nunca derruba o cancelamento.
  if (status === "cancelado") {
    await enviarCancelamento(osId);
  }

  // Avisa o patrão quando foi o FUNCIONÁRIO que mudou o status (M7.2).
  const membro = await membroAtual(sb);
  if (membro?.papel === "funcionario") {
    await notificarStatus(membro.empresaId, await veiculoDaOS(osId), status);
  }
  return { ok: true };
}

const entregaSchema = z.object({
  osId: z.string().uuid(),
  forma: z.enum(["pix", "dinheiro", "debito", "credito"]),
  parcelas: z.number().int().positive().max(12),
});

/** Entrega a OS: marca entregue, grava pagamento e recalcula a taxa no servidor. */
export async function entregarOS(
  entrada: z.infer<typeof entregaSchema>,
): Promise<Resultado> {
  const parsed = entregaSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Dados inválidos." };
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;
  const { osId, forma, parcelas } = parsed.data;

  const sb = await criarClienteServidor();
  // RPC SECURITY DEFINER: marca entregue e calcula a taxa por dentro (o
  // funcionário não lê ordens_servico nem taxas_pagamento). Devolve o total
  // pro aviso. — Fase 2e.
  const { data: total, error } = await sb.rpc("entregar_os", {
    p_os_id: osId,
    p_forma: forma,
    p_parcelas: parcelas,
  });
  if (error) return { ok: false, erro: "Não consegui entregar a OS." };

  revalidarOS(osId);

  // Avisa o patrão quando foi o FUNCIONÁRIO que entregou/recebeu (M7.2).
  const membro = await membroAtual(sb);
  if (membro?.papel === "funcionario") {
    await notificarOsPaga(
      membro.empresaId,
      await veiculoDaOS(osId),
      total ?? 0,
    );
  }
  return { ok: true };
}

const fechamentoSchema = z.object({
  // valores contados por forma (centavos)
  valores: z.object({
    pix: z.number().int().min(0).optional(),
    dinheiro: z.number().int().min(0).optional(),
    debito: z.number().int().min(0).optional(),
    credito: z.number().int().min(0).optional(),
  }),
});

/** Fecha o caixa do dia: grava o que foi contado e a diferença para o sistema. */
export async function fecharCaixa(
  entrada: z.infer<typeof fechamentoSchema>,
): Promise<Resultado> {
  const parsed = fechamentoSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Dados inválidos." };
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  const sb = await criarClienteServidor();
  const empresaId = await empresaDoUsuario(sb);
  if (!empresaId) return { ok: false, erro: "Oficina não encontrada." };

  // Soma do sistema por forma (OS entregues de hoje).
  const hoje = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Sao_Paulo",
  });
  const inicio = `${hoje}T00:00:00-03:00`;
  const { data: osHoje } = await sb
    .from("ordens_servico")
    .select("total, forma_pagamento")
    .eq("status", "entregue")
    .gte("criado_em", inicio);

  const sistema: Record<string, number> = {};
  for (const o of osHoje ?? []) {
    if (!o.forma_pagamento) continue;
    sistema[o.forma_pagamento] = (sistema[o.forma_pagamento] ?? 0) + o.total;
  }

  const diferencas: Record<string, number> = {};
  for (const forma of ["pix", "dinheiro", "debito", "credito"]) {
    const informado = parsed.data.valores[forma as keyof typeof parsed.data.valores] ?? 0;
    diferencas[forma] = informado - (sistema[forma] ?? 0);
  }

  const { error } = await sb.from("fechamentos").upsert(
    {
      data: hoje,
      valores_informados: parsed.data.valores,
      diferencas,
      autor_id: (await sb.auth.getUser()).data.user?.id ?? null,
      empresa_id: empresaId,
    },
    { onConflict: "empresa_id,data" },
  );
  if (error) return { ok: false, erro: "Não consegui fechar o caixa." };
  return { ok: true };
}
