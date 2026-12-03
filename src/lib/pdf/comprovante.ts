// Dados do comprovante de OS/orçamento (PLAN-3 Fase 7). Função PURA que monta o
// que vai no PDF a partir SÓ dos valores de VENDA — por construção, custo, taxa
// e lucro NUNCA entram aqui (o helper nem os recebe). O servidor gera o PDF; o
// funcionário nem recebe esses números.

export interface ItemPdf {
  descricao: string;
  quantidade: number;
  /** preço de venda UNITÁRIO em centavos. */
  precoCentavos: number;
  tipo: "produto" | "servico";
}

export interface LinhaComprovante {
  descricao: string;
  quantidade: number;
  totalCentavos: number;
  tipo: "produto" | "servico";
}

export interface DadosComprovante {
  oficina: string;
  placa: string | null;
  /** "marca modelo · ano · km" (só o que tem). */
  veiculo: string;
  cliente: string | null;
  pagamento: string;
  /** true quando não há forma de pagamento (é orçamento, não OS paga). */
  ehOrcamento: boolean;
  itens: LinhaComprovante[];
  produtosCentavos: number;
  maoDeObraCentavos: number;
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
  ehOrcamento: boolean;
  itens: ItemPdf[];
  totalCentavos: number;
  dataRotulo: string;
}): DadosComprovante {
  const itens: LinhaComprovante[] = entrada.itens.map((it) => ({
    descricao: it.descricao,
    quantidade: it.quantidade,
    totalCentavos: it.precoCentavos * it.quantidade,
    tipo: it.tipo,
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
    ehOrcamento: entrada.ehOrcamento,
    itens,
    produtosCentavos,
    maoDeObraCentavos,
    totalCentavos: entrada.totalCentavos,
    dataRotulo: entrada.dataRotulo,
  };
}
