import { NextResponse } from "next/server";

import { montarComprovante } from "@/lib/pdf/comprovante";
import { gerarPdfBuffer } from "@/lib/pdf/documento-orcamento";
import { placaMaiuscula } from "@/lib/placa";
import type { OSDocumento } from "@/lib/os/documento";
import { lerOSParaDocumento } from "@/server/documento-os";
import { lerOficinaDocumento } from "@/server/oficina-documento";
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
      numero: null,
      criadoEm: null,
      entregueEm: null,
      status: intent.status,
      forma: intent.forma,
      parcelas: intent.parcelas,
      placa: intent.placa,
      marca: intent.marca,
      modelo: intent.modelo,
      ano: intent.ano,
      km: intent.km,
      cliente: intent.clienteNome
        ? { nome: intent.clienteNome, documento: null, telefone: null }
        : null,
      // Lista explícita: `resolvidos` tem custo e ele não pode seguir.
      itens: resolvidos.map((it) => ({
        descricao: it.descricao,
        quantidade: it.quantidade,
        precoCentavos: it.precoCentavos,
        tipo: it.tipo,
        codigo: it.codigo ?? null,
      })),
      totalCentavos: totais.totalCentavos,
      relato: null,
      observacoes: null,
    };
  }

  const { oficina, logoPath } = await lerOficinaDocumento(ctx.empresaId);
  const dados = montarComprovante({
    oficina,
    os: { ...doc, placa: doc.placa ? placaMaiuscula(doc.placa) : null },
    recibo: corpo?.recibo === true,
    hoje: new Date(),
  });
  const pdf = await gerarPdfBuffer(dados, await carregarLogo(logoPath));

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${dados.nomeArquivo}"`,
    },
  });
}
