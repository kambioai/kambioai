import { NextResponse } from "next/server";

import { montarComprovante, type ItemPdf } from "@/lib/pdf/comprovante";
import { gerarPdfBuffer } from "@/lib/pdf/documento-orcamento";
import { placaMaiuscula } from "@/lib/placa";
import { rotuloPagamento } from "@/lib/rotulos";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { OSDocumento } from "@/lib/os/documento";
import { lerOSParaDocumento } from "@/server/documento-os";
import { carregarContexto, intentSchema, processar } from "@/server/voz-core";

// POST /api/pdf — gera o PDF do orçamento/OS. Dois caminhos:
//  • { intent }  → a partir do cartão de confirmação (botão "Gerar PDF" na voz);
//  • { osId }    → a partir de uma OS/orçamento já salvo (botão no Pátio).
// No { osId } o PDF sai com o que foi SALVO na venda (PLAN-11 Fase 1): preço,
// tipo e total — reajuste no catálogo não muda documento antigo. No { intent } a
// OS ainda não existe, então o servidor calcula (processar). Nos dois, SÓ valores
// de venda: nunca custo/taxa/lucro (o funcionário também gera).
export const runtime = "nodejs";
export const maxDuration = 30;

/** Baixa a logo (bucket público) e devolve como data URI pro @react-pdf. */
async function carregarLogo(path: string | null): Promise<string | null> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!path || !base) return null;
  try {
    const res = await fetch(`${base}/storage/v1/object/public/logos/${path}`);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const ctx = await carregarContexto();
  if (!ctx) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }

  const corpo = await req.json().catch(() => null);

  let doc: Omit<OSDocumento, "id">;
  const osId: unknown = corpo?.osId;
  if (typeof osId === "string" && osId.length > 0) {
    const salva = await lerOSParaDocumento(osId, ctx.empresaId);
    if (!salva) {
      return NextResponse.json(
        { erro: "OS não encontrada." },
        { status: 404 },
      );
    }
    doc = salva;
  } else {
    const parsed = intentSchema.safeParse(corpo?.intent);
    if (!parsed.success) {
      return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
    }
    const intent = parsed.data;
    const { resolvidos, totais } = processar(ctx, intent);
    doc = {
      status: intent.status,
      forma: intent.forma,
      parcelas: intent.parcelas,
      placa: intent.placa,
      marca: intent.marca,
      modelo: intent.modelo,
      ano: intent.ano,
      km: intent.km,
      cliente: intent.clienteNome
        ? { nome: intent.clienteNome, documento: null }
        : null,
      itens: resolvidos,
      totalCentavos: totais.totalCentavos,
    };
  }

  // Lista explícita de campos: `resolvidos` tem custo e ele não pode seguir.
  const itens: ItemPdf[] = doc.itens.map((it) => ({
    descricao: it.descricao,
    quantidade: it.quantidade,
    precoCentavos: it.precoCentavos,
    tipo: it.tipo,
    codigo: it.codigo,
  }));

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("nome, logo_path")
    .limit(1)
    .maybeSingle();

  const dataRotulo = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  // Tipo do documento: orçamento (sem pagamento), OS (paga) ou RECIBO de entrega
  // (só quando pedido e a OS está entregue). O recibo tem o mesmo conteúdo (só
  // venda), com carimbo "RECIBO DE ENTREGA".
  const querRecibo = corpo?.recibo === true;
  const tipo =
    querRecibo && doc.status === "entregue"
      ? "recibo"
      : doc.status === "orcamento"
        ? "orcamento"
        : "os";

  const pagamento = doc.forma
    ? `${rotuloPagamento[doc.forma]}${doc.parcelas > 1 ? ` ${doc.parcelas}×` : ""}`
    : "Pendente";

  const dados = montarComprovante({
    oficina: emp?.nome ?? "Oficina",
    placa: doc.placa ? placaMaiuscula(doc.placa) : null,
    marca: doc.marca,
    modelo: doc.modelo,
    ano: doc.ano,
    km: doc.km,
    cliente: doc.cliente?.nome ?? null,
    pagamento,
    tipo,
    itens,
    totalCentavos: doc.totalCentavos,
    dataRotulo,
  });

  const logo = await carregarLogo(emp?.logo_path ?? null);
  const pdf = await gerarPdfBuffer(dados, logo);

  const nomeArquivo =
    tipo === "recibo" ? "recibo" : tipo === "orcamento" ? "orcamento" : "os";
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nomeArquivo}.pdf"`,
    },
  });
}
