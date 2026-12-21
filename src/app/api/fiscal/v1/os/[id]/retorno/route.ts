import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { autenticarApiKey, dentroDoLimite } from "@/lib/fiscal/api-auth";
import { criarClienteServico } from "@/lib/supabase/service";
import { retornoFiscalSchema } from "@/lib/validacao/fiscal";

// POST /api/fiscal/v1/os/:id/retorno — o sistema fiscal da oficina DEVOLVE o
// resultado da emissão (número, chave, PDF/XML, status). O Kambio grava no último
// evento de emissão daquela OS e revalida as telas — aí o dono vê "Nota nº X
// emitida" (verde). Autenticado por API key; escopado à empresa da chave.
export const runtime = "nodejs";

export async function POST(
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

  const corpo = await req.json().catch(() => null);
  const parsed = retornoFiscalSchema.safeParse(corpo);
  if (!parsed.success) {
    return NextResponse.json(
      { erro: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const sb = criarClienteServico();

  // Alvo: o último evento de EMISSÃO desta OS, nesta empresa (isolamento).
  const { data: ev } = await sb
    .from("fiscal_eventos")
    .select("id")
    .eq("empresa_id", auth.empresaId)
    .eq("os_id", id)
    .eq("tipo", "emissao")
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!ev) {
    return NextResponse.json(
      { erro: "Nenhum envio fiscal para esta OS." },
      { status: 404 },
    );
  }

  const d = parsed.data;
  const { error } = await sb
    .from("fiscal_eventos")
    .update({
      status: d.status,
      numero_nota: d.numeroNota,
      serie: d.serie,
      chave_acesso: d.chaveAcesso,
      link_pdf: d.linkPdf,
      link_xml: d.linkXml,
      ultima_resposta: d.mensagem,
    })
    .eq("id", ev.id);

  if (error) {
    return NextResponse.json(
      { erro: "Não consegui gravar o retorno." },
      { status: 500 },
    );
  }

  // O dono vê o status atualizado na hora (OS dos 2 perfis).
  revalidatePath(`/patrao/os/${id}`);
  revalidatePath(`/funcionario/os/${id}`);

  return NextResponse.json({ ok: true });
}
