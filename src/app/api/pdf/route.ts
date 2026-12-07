import { NextResponse } from "next/server";

import { buscarIntentOrdem, buscarIntentOrdemFuncionario } from "@/lib/dados";
import { montarComprovante, type ItemPdf } from "@/lib/pdf/comprovante";
import { gerarPdfBuffer } from "@/lib/pdf/documento-orcamento";
import { membroAtual } from "@/lib/permissoes";
import { placaMaiuscula } from "@/lib/placa";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  carregarContexto,
  intentSchema,
  processar,
  type IntentOS,
} from "@/server/voz-core";

// POST /api/pdf — gera o PDF do orçamento/OS. Dois caminhos:
//  • { intent }  → a partir do cartão de confirmação (botão "Gerar PDF" na voz);
//  • { osId }    → a partir de uma OS/orçamento já salvo (botão no Pátio).
// Em ambos o servidor recalcula (processar) e monta o comprovante SÓ com valores
// de venda — nunca custo/taxa/lucro (nem o funcionário recebe esses números). No
// caminho { osId } o funcionário lê a OS pelas VIEWS sem dinheiro.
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

  // Caminho { osId }: reconstrói o intent da OS salva (patrão lê a OS completa;
  // funcionário lê pelas views sem dinheiro). Caminho { intent }: valida o que
  // veio do cartão.
  let intent: IntentOS;
  const osId: unknown = corpo?.osId;
  if (typeof osId === "string" && osId.length > 0) {
    const membro = await membroAtual();
    if (!membro) {
      return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
    }
    const editavel =
      membro.papel !== "funcionario"
        ? await buscarIntentOrdem(osId)
        : await buscarIntentOrdemFuncionario(osId);
    if (!editavel) {
      return NextResponse.json(
        { erro: "OS não encontrada." },
        { status: 404 },
      );
    }
    intent = editavel.intent;
  } else {
    const parsed = intentSchema.safeParse(corpo?.intent);
    if (!parsed.success) {
      return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
    }
    intent = parsed.data;
  }

  const { resolvidos, totais, cartao } = processar(ctx, intent);

  // Tipo de cada item (produto/serviço) vem do catálogo; avulso conta como produto.
  // `codigo` = peça por carro/ano (SKU) resolvida — valor de venda, nunca custo.
  const itens: ItemPdf[] = resolvidos.map((r) => ({
    descricao: r.descricao,
    quantidade: r.quantidade,
    precoCentavos: r.precoCentavos,
    tipo: r.itemId
      ? (ctx.catalogo.find((c) => c.id === r.itemId)?.tipo ?? "produto")
      : "produto",
    codigo: r.codigo,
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
  const ehOrcamento = intent.status
    ? intent.status === "orcamento"
    : !intent.forma;
  const querRecibo = corpo?.recibo === true;
  const tipo =
    querRecibo && intent.status === "entregue"
      ? "recibo"
      : ehOrcamento
        ? "orcamento"
        : "os";

  const dados = montarComprovante({
    oficina: emp?.nome ?? "Oficina",
    placa: intent.placa ? placaMaiuscula(intent.placa) : null,
    marca: intent.marca,
    modelo: intent.modelo,
    ano: intent.ano,
    km: intent.km,
    cliente: intent.clienteNome,
    pagamento: cartao.pagamentoRotulo,
    tipo,
    itens,
    totalCentavos: totais.totalCentavos,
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
