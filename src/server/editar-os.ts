"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { garantirEscrita } from "@/lib/permissoes";
import { placaMaiuscula } from "@/lib/placa";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  carregarContexto,
  dadosVeiculo,
  intentSchema,
  processar,
  type IntentOS,
} from "@/server/voz-core";

// PLAN-4 Fase 2e: editar OS/orçamento como SERVER ACTION (antes era um Route
// Handler + router.refresh, que não atualizava o card de forma confiável — o
// banco gravava certo, mas a tela ficava velha). Como Server Action +
// revalidatePath, a tela atualiza na hora, igual aos botões de status.
//
// Recalcula TUDO no servidor (nunca confia na tela) e grava via atualizar_os.
// Funcionário só edita os PRÓPRIOS lançamentos e não em dia fechado (barrado
// aqui E no banco). — CLAUDE.md §11/§13.2.

type Resultado = { ok: true } | { ok: false; erro: string };

export async function editarOS(
  osId: string,
  intentBruto: IntentOS,
): Promise<Resultado> {
  const ctx = await carregarContexto();
  if (!ctx) return { ok: false, erro: "Não autenticado." };

  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  if (!z.string().uuid().safeParse(osId).success) {
    return { ok: false, erro: "OS inválida." };
  }
  const parsed = intentSchema.safeParse(intentBruto);
  if (!parsed.success) return { ok: false, erro: "Dados inválidos." };
  const intent = parsed.data;

  const sb = await criarClienteServidor();

  // Funcionário só edita o que ELE registrou (lê o autor pela view que enxerga).
  if (ctx.papel === "funcionario") {
    const { data: os } = await sb
      .from("vw_ordens_funcionario")
      .select("autor_id")
      .eq("id", osId)
      .maybeSingle();
    if (!os) return { ok: false, erro: "OS não encontrada." };
    if (os.autor_id !== ctx.userId) {
      return { ok: false, erro: "Você só pode editar os seus lançamentos." };
    }
  }

  // Recalcula tudo a partir do catálogo/taxas/variantes.
  const { resolvidos, totais } = processar(ctx, intent);

  // Resolve/cria o veículo (e cliente, se houver nome) — igual ao confirmar.
  let veiculoId: string | null = null;
  let clienteId: string | null = null;
  if (intent.placa && intent.placa.trim()) {
    const placa = placaMaiuscula(intent.placa);
    const camposVeiculo = dadosVeiculo(intent);
    const { data: existente } = await sb
      .from("veiculos")
      .select("id, cliente_id")
      .ilike("placa", placa)
      .limit(1)
      .maybeSingle();
    if (existente) {
      veiculoId = existente.id;
      // Preserva o cliente atual (senão atualizar_os zeraria o cliente da OS).
      clienteId = existente.cliente_id ?? null;
      // Vincula um cliente se foi informado e o veículo ainda não tem — antes o
      // nome do cliente era ignorado quando o veículo já existia.
      let novoClienteId: string | null = null;
      if (intent.clienteNome && !clienteId) {
        const { data: cli } = await sb
          .from("clientes")
          .insert({ nome: intent.clienteNome, empresa_id: ctx.empresaId })
          .select("id")
          .single();
        novoClienteId = cli?.id ?? null;
        if (novoClienteId) clienteId = novoClienteId;
      }
      if (Object.keys(camposVeiculo).length > 0 || novoClienteId) {
        await sb
          .from("veiculos")
          .update({
            ...camposVeiculo,
            ...(novoClienteId ? { cliente_id: novoClienteId } : {}),
          })
          .eq("id", existente.id);
      }
    } else {
      if (intent.clienteNome) {
        const { data: cli } = await sb
          .from("clientes")
          .insert({ nome: intent.clienteNome, empresa_id: ctx.empresaId })
          .select("id")
          .single();
        clienteId = cli?.id ?? null;
      }
      const { data: novo } = await sb
        .from("veiculos")
        .insert({
          placa,
          ...camposVeiculo,
          cliente_id: clienteId,
          empresa_id: ctx.empresaId,
        })
        .select("id")
        .single();
      veiculoId = novo?.id ?? null;
    }
  }

  const itensPayload = resolvidos.map((r) => ({
    item_id: r.itemId,
    variante_id: r.varianteId, // SKU: baixa/estorna o estoque da variante certa
    descricao: r.descricao,
    quantidade: r.quantidade,
    preco: r.precoCentavos,
    custo: r.custoCentavos,
    tipo: r.tipo, // peça/serviço (o banco usa o do catálogo quando há item)
  }));

  const { error } = await sb.rpc("atualizar_os", {
    p_os_id: osId,
    p_empresa_id: ctx.empresaId,
    p_veiculo_id: veiculoId as string,
    p_cliente_id: clienteId as string,
    p_status: intent.status,
    p_total: totais.totalCentavos,
    p_custo_total: totais.custoTotalCentavos,
    p_taxa: totais.taxaCentavos,
    p_forma_pagamento: intent.forma as "pix" | "dinheiro" | "debito" | "credito",
    p_parcelas: intent.parcelas,
    p_itens: itensPayload,
  });

  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    const erro = msg.includes("fechado")
      ? "Esse dia já foi fechado. Só o patrão pode alterar este lançamento."
      : msg.includes("lançamentos")
        ? "Você só pode editar os seus lançamentos."
        : "Não consegui salvar a edição. Tente de novo.";
    return { ok: false, erro };
  }

  // Revalida as telas que mostram a OS, pra edição aparecer na hora.
  revalidatePath(`/patrao/os/${osId}`);
  revalidatePath(`/funcionario/os/${osId}`);
  revalidatePath("/patrao/patio");
  revalidatePath("/funcionario/patio");
  revalidatePath("/patrao/painel");

  return { ok: true };
}
