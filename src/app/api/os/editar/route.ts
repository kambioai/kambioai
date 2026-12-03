import { NextResponse } from "next/server";
import { z } from "zod";

import { garantirEscrita } from "@/lib/permissoes";
import { placaMaiuscula } from "@/lib/placa";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  carregarContexto,
  dadosVeiculo,
  intentSchema,
  processar,
} from "@/server/voz-core";

// POST /api/os/editar — edita uma OS existente a partir de um intent (do modal
// de edição, igual ao da voz). Recalcula TUDO no servidor (nunca confia na
// tela) e grava via a função transacional atualizar_os. Permissões: o
// funcionário só edita os PRÓPRIOS lançamentos e não em dia fechado (barrado
// aqui E no banco — CLAUDE.md §11/§13.2).
export async function POST(req: Request) {
  const ctx = await carregarContexto();
  if (!ctx) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }

  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) {
    return NextResponse.json({ erro: bloqueio.erro }, { status: 402 });
  }

  const corpo = await req.json().catch(() => null);
  const osId: unknown = corpo?.osId;
  if (!z.string().uuid().safeParse(osId).success) {
    return NextResponse.json({ erro: "OS inválida." }, { status: 400 });
  }
  const parsed = intentSchema.safeParse(corpo?.intent);
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }
  const intent = parsed.data;
  const osIdStr = osId as string;

  const sb = await criarClienteServidor();

  // Barreira de servidor: funcionário só edita o que ELE registrou. Lê o autor
  // pela view que ele enxerga (a base é só-patrão).
  if (ctx.papel === "funcionario") {
    const { data: os } = await sb
      .from("vw_ordens_funcionario")
      .select("autor_id")
      .eq("id", osIdStr)
      .maybeSingle();
    if (!os) {
      return NextResponse.json({ erro: "OS não encontrada." }, { status: 404 });
    }
    if (os.autor_id !== ctx.userId) {
      return NextResponse.json(
        { erro: "Você só pode editar os seus lançamentos." },
        { status: 403 },
      );
    }
  }

  // Recalcula tudo a partir do catálogo/taxas.
  const { resolvidos, totais } = processar(ctx, intent);

  // Resolve/cria o veículo (e cliente, se houver nome) — igual ao confirmar.
  let veiculoId: string | null = null;
  let clienteId: string | null = null;
  if (intent.placa && intent.placa.trim()) {
    const placa = placaMaiuscula(intent.placa);
    const camposVeiculo = dadosVeiculo(intent);
    const { data: existente } = await sb
      .from("veiculos")
      .select("id")
      .ilike("placa", placa)
      .limit(1)
      .maybeSingle();
    if (existente) {
      veiculoId = existente.id;
      if (Object.keys(camposVeiculo).length > 0) {
        await sb.from("veiculos").update(camposVeiculo).eq("id", existente.id);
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
    descricao: r.descricao,
    quantidade: r.quantidade,
    preco: r.precoCentavos,
    custo: r.custoCentavos,
  }));

  const { error } = await sb.rpc("atualizar_os", {
    p_os_id: osIdStr,
    p_empresa_id: ctx.empresaId,
    p_veiculo_id: veiculoId as string,
    p_cliente_id: clienteId as string,
    p_status: intent.status,
    p_total: totais.totalCentavos,
    p_custo_total: totais.custoTotalCentavos,
    p_taxa: totais.taxaCentavos,
    p_forma_pagamento: intent.forma as
      | "pix"
      | "dinheiro"
      | "debito"
      | "credito",
    p_parcelas: intent.parcelas,
    p_itens: itensPayload,
  });

  if (error) {
    // Traduz os erros conhecidos do banco (dia fechado / autoria) para pt-BR.
    const msg = (error.message ?? "").toLowerCase();
    const erro = msg.includes("fechado")
      ? "Esse dia já foi fechado. Só o patrão pode alterar este lançamento."
      : msg.includes("lançamentos")
        ? "Você só pode editar os seus lançamentos."
        : "Não consegui salvar a edição. Tente de novo.";
    return NextResponse.json({ erro }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
