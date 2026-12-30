// Dados do comprovante de OS/orçamento (PLAN-3 Fase 7). Função PURA que monta o
// que vai no PDF a partir SÓ dos valores de VENDA — por construção, custo, taxa
// e lucro NUNCA entram aqui (o helper nem os recebe). O servidor gera o PDF; o
// funcionário nem recebe esses números.

/** Tipo do documento: orçamento (sem pagamento), OS (paga) ou recibo de entrega. */
export type TipoComprovante = "orcamento" | "os" | "recibo";

export interface ItemPdf {
  descricao: string;
  quantidade: number;
  /** preço de venda UNITÁRIO em centavos. */
  precoCentavos: number;
  /** null = avulso a definir; aparece junto das peças. */
  tipo: "produto" | "servico" | null;
  /** código da peça (variante/SKU) — só quando há; nunca custo. */
  codigo?: string | null;
}

export interface LinhaComprovante {
  descricao: string;
  quantidade: number;
  totalCentavos: number;
  tipo: "produto" | "servico";
  codigo: string | null;
}

export interface DadosComprovante {
  oficina: string;
  placa: string | null;
  /** "marca modelo · ano · km" (só o que tem). */
  veiculo: string;
  cliente: string | null;
  pagamento: string;
  tipo: TipoComprovante;
  itens: LinhaComprovante[];
  produtosCentavos: number;
  maoDeObraCentavos: number;
  /** Total cobrado − soma dos itens (0 = bate; negativo = cobrou menos). */
  ajusteCentavos: number;
  totalCentavos: number;
  dataRotulo: string;
}

export function montarComprovante(entrada: {
  oficina: string;
  placa: string | null;
  marca: string | null;
  modelo: string | null;
  ano: number | null;
  km: number | null;
  cliente: string | null;
  pagamento: string;
  tipo: TipoComprovante;
  itens: ItemPdf[];
  totalCentavos: number;
  dataRotulo: string;
}): DadosComprovante {
  const itens: LinhaComprovante[] = entrada.itens.map((it) => ({
    descricao: it.descricao,
    quantidade: it.quantidade,
    totalCentavos: it.precoCentavos * it.quantidade,
    tipo: it.tipo ?? "produto",
    codigo: it.codigo ?? null,
  }));
  const produtosCentavos = itens
    .filter((i) => i.tipo === "produto")
    .reduce((s, i) => s + i.totalCentavos, 0);
  const maoDeObraCentavos = itens
    .filter((i) => i.tipo === "servico")
    .reduce((s, i) => s + i.totalCentavos, 0);

  const veiculo = [
    [entrada.marca, entrada.modelo].filter(Boolean).join(" ").trim(),
    entrada.ano ? String(entrada.ano) : "",
    entrada.km != null ? `${entrada.km.toLocaleString("pt-BR")} km` : "",
  ]
    .filter((p) => p !== "")
    .join(" · ");

  return {
    oficina: entrada.oficina,
    placa: entrada.placa,
    veiculo,
    cliente: entrada.cliente,
    pagamento: entrada.pagamento,
    tipo: entrada.tipo,
    itens,
    produtosCentavos,
    maoDeObraCentavos,
    ajusteCentavos: entrada.totalCentavos - produtosCentavos - maoDeObraCentavos,
    totalCentavos: entrada.totalCentavos,
    dataRotulo: entrada.dataRotulo,
  };
}
