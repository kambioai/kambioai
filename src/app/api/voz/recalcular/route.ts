import { NextResponse } from "next/server";

import { criarClienteServico } from "@/lib/supabase/service";
import { carregarContexto, intentSchema, processar } from "@/server/voz-core";

// POST /api/voz/recalcular — recebe um intent EDITADO (do modal "Corrigir") e
// devolve o cartão recalculado. O dinheiro é sempre recalculado no servidor a
// partir do catálogo/taxas (PLAN-2 M4) — o cliente nunca manda valor final.
export async function POST(req: Request) {
  const ctx = await carregarContexto();
  if (!ctx) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }

  const corpo = await req.json().catch(() => null);
  const parsed = intentSchema.safeParse(corpo?.intent);
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }

  // O usuário aplicou uma correção no cartão da IA → marca `corrigido=true` na
  // linha de uso (métrica do admin — PLAN-6 F1). Escopado pela empresa do
  // usuário; best-effort (não quebra o recálculo se falhar).
  const usoIaId = corpo?.usoIaId;
  if (typeof usoIaId === "string" && /^[0-9a-fA-F-]{36}$/.test(usoIaId)) {
    try {
      await criarClienteServico()
        .from("uso_ia")
        .update({ corrigido: true })
        .eq("id", usoIaId)
        .eq("empresa_id", ctx.empresaId);
    } catch {
      // ignora: a métrica de correção é best-effort
    }
  }

  const { cartao } = processar(ctx, parsed.data);
  return NextResponse.json({ tipo: "os", cartao });
}
