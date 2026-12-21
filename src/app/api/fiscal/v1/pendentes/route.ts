import { NextResponse } from "next/server";

import { autenticarApiKey, dentroDoLimite } from "@/lib/fiscal/api-auth";
import { criarClienteServico } from "@/lib/supabase/service";

// GET /api/fiscal/v1/pendentes — a fila de OS esperando emissão (modo pull): os
// eventos de EMISSÃO ainda "pendente". O sistema emite e confirma pelo callback
// POST /os/:id/retorno. Autenticado por API key; escopado à empresa.
export const runtime = "nodejs";

export async function GET(req: Request) {
  const auth = await autenticarApiKey(req);
  if (!auth) {
    return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  }
  if (!dentroDoLimite(auth.empresaId)) {
    return NextResponse.json(
      { erro: "Muitas requisições. Tente em instantes." },
      { status: 429 },
    );
  }

  const sb = criarClienteServico();
  const { data } = await sb
    .from("fiscal_eventos")
    .select("id, os_id, payload, criado_em")
    .eq("empresa_id", auth.empresaId)
    .eq("tipo", "emissao")
    .eq("status", "pendente")
    .order("criado_em", { ascending: true })
    .limit(200);

  const itens = (data ?? []).map((e) => {
    const envelope = e.payload as { dados?: unknown } | null;
    return {
      eventoId: e.id,
      osId: e.os_id,
      criadoEm: e.criado_em,
      pacote: envelope?.dados ?? e.payload,
    };
  });

  return NextResponse.json({ pendentes: itens });
}
