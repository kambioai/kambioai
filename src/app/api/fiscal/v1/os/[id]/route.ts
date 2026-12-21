import { NextResponse } from "next/server";

import { autenticarApiKey, dentroDoLimite } from "@/lib/fiscal/api-auth";
import { criarClienteServico } from "@/lib/supabase/service";

// GET /api/fiscal/v1/os/:id — o sistema fiscal da oficina BUSCA o pacote de uma
// OS (modo pull). Autenticado por API key; escopado à empresa da chave. Devolve
// o último envio de EMISSÃO (o pacote só tem venda, montado no Kambio).
export const runtime = "nodejs";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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

  const { id } = await params;
  const sb = criarClienteServico();
  const { data } = await sb
    .from("fiscal_eventos")
    .select(
      "id, status, numero_nota, serie, chave_acesso, link_pdf, link_xml, payload, criado_em",
    )
    .eq("empresa_id", auth.empresaId)
    .eq("os_id", id)
    .eq("tipo", "emissao")
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) {
    return NextResponse.json(
      { erro: "Nenhum envio fiscal para esta OS." },
      { status: 404 },
    );
  }

  const envelope = data.payload as { dados?: unknown } | null;
  return NextResponse.json({
    eventoId: data.id,
    osId: id,
    status: data.status,
    numeroNota: data.numero_nota,
    serie: data.serie,
    chaveAcesso: data.chave_acesso,
    linkPdf: data.link_pdf,
    linkXml: data.link_xml,
    pacote: envelope?.dados ?? data.payload,
  });
}
