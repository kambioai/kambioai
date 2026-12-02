import { NextResponse } from "next/server";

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

  const { cartao } = processar(ctx, parsed.data);
  return NextResponse.json({ tipo: "os", cartao });
}
