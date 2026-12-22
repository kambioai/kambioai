// PLAN-9 Fase 2 — Pacote fiscal (função PURA).
//
// Monta o JSON aberto que o Kambio repassa ao sistema fiscal da oficina a partir
// SÓ dos valores de VENDA — por construção, custo, taxa e lucro NUNCA entram
// (o helper nem os recebe, igual ao `montarComprovante` do PDF, CLAUDE.md §6/§11).
// O servidor monta isto a partir dos dados já calculados da OS; a tela não calcula.
//
// Valores em CENTAVOS (inteiros) pra não ter erro de ponto flutuante — o
// integrador divide por 100 pra ter reais. Os itens já vêm separados por
// `tipo` (`produto` → NF-e/NFC-e no sistema deles; `servico` → NFS-e).

/** Versão do formato do pacote. Sobe quando o contrato muda (documentação da API). */
export const FORMATO_FISCAL_VERSAO = "1.0";

export interface EnderecoFiscal {
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  municipio: string | null;
  uf: string | null;
}

/** Dados do EMITENTE (a oficina) — vêm de fiscal_config; nada de segredo. */
export interface EmitenteFiscal {
  nome: string;
  cnpj: string | null;
  inscricaoEstadual: string | null;
  inscricaoMunicipal: string | null;
  regimeTributario: string | null;
  endereco: EnderecoFiscal | null;
}

/** Item de entrada: SÓ venda. Sem custo — o tipo não o permite. */
export interface ItemFiscalEntrada {
  descricao: string;
  tipo: "produto" | "servico";
  quantidade: number;
  /** preço de venda UNITÁRIO em centavos. */
  precoUnitarioCentavos: number;
  /** código da peça (variante/SKU), quando houver. */
  codigo?: string | null;
}

export interface ItemFiscalPayload {
  descricao: string;
  tipo: "produto" | "servico";
  quantidade: number;
  valorUnitarioCentavos: number;
  valorTotalCentavos: number;
  codigo: string | null;
}

export interface PayloadFiscal {
  versao: string;
  emitente: EmitenteFiscal;
  referencia: {
    osId: string;
    placa: string | null;
    /** "marca modelo · ano · km" (só o que tem). */
    veiculo: string;
    dataIso: string;
  };
  destinatario: {
    nome: string | null;
    telefone: string | null;
    /** CPF/CNPJ do cliente (só dígitos ou como digitado); null se não identificado. */
    documento: string | null;
  } | null;
  pagamento: { forma: string; parcelas: number | null };
  itens: ItemFiscalPayload[];
  totais: {
    produtosCentavos: number;
    servicosCentavos: number;
    totalCentavos: number;
  };
}

/** "marca modelo · ano · km" a partir do que existe (igual ao comprovante). */
function descreverVeiculo(entrada: {
  marca: string | null;
  modelo: string | null;
  ano: number | null;
  km: number | null;
}): string {
  return [
    [entrada.marca, entrada.modelo].filter(Boolean).join(" ").trim(),
    entrada.ano ? String(entrada.ano) : "",
    entrada.km != null ? `${entrada.km.toLocaleString("pt-BR")} km` : "",
  ]
    .filter((p) => p !== "")
    .join(" · ");
}

export function montarPayloadFiscal(entrada: {
  emitente: EmitenteFiscal;
  os: {
    id: string;
    placa: string | null;
    marca: string | null;
    modelo: string | null;
    ano: number | null;
    km: number | null;
    dataIso: string;
  };
  cliente: {
    nome: string | null;
    telefone: string | null;
    documento: string | null;
  } | null;
  pagamento: { forma: string; parcelas: number | null };
  itens: ItemFiscalEntrada[];
}): PayloadFiscal {
  const itens: ItemFiscalPayload[] = entrada.itens.map((it) => ({
    descricao: it.descricao,
    tipo: it.tipo,
    quantidade: it.quantidade,
    valorUnitarioCentavos: it.precoUnitarioCentavos,
    valorTotalCentavos: it.precoUnitarioCentavos * it.quantidade,
    codigo: it.codigo ?? null,
  }));

  const produtosCentavos = itens
    .filter((i) => i.tipo === "produto")
    .reduce((s, i) => s + i.valorTotalCentavos, 0);
  const servicosCentavos = itens
    .filter((i) => i.tipo === "servico")
    .reduce((s, i) => s + i.valorTotalCentavos, 0);

  return {
    versao: FORMATO_FISCAL_VERSAO,
    emitente: entrada.emitente,
    referencia: {
      osId: entrada.os.id,
      placa: entrada.os.placa,
      veiculo: descreverVeiculo(entrada.os),
      dataIso: entrada.os.dataIso,
    },
    destinatario: entrada.cliente,
    pagamento: entrada.pagamento,
    itens,
    totais: {
      produtosCentavos,
      servicosCentavos,
      // Total derivado dos itens (nunca de um número avulso): soma venda.
      totalCentavos: produtosCentavos + servicosCentavos,
    },
  };
}
