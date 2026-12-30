// PLAN-10 Fase 3 — Mapeia o pacote fiscal (só venda) → corpo da NF-e da Bling.
//
// PURO e testável. Por construção NUNCA carrega custo/taxa/lucro (o PayloadFiscal
// nem os tem). Converte centavos → reais (a Bling fala em reais) e separa: só
// item de PRODUTO entra na NF-e de peça; serviço fica pra NFS-e (fase futura).
//
// ⚠️ CONFIRMAR contra a doc da Bling (API v3) no teste real: campos fiscais que
// dependem do cadastro da oficina na Bling (naturezaOperacao, CFOP, tributação,
// loja) saem do produto/natureza padrão lá — não dá pra inventar aqui. Este
// corpo cobre o que o Kambio sabe (contato, itens, data); o resto a Bling resolve
// pelo cadastro, ou o erro dela nos diz o que falta.

import type { PayloadFiscal } from "@/lib/fiscal/payload";

export interface ContatoBling {
  nome: string;
  tipoPessoa: "F" | "J" | null;
  numeroDocumento: string | null;
}

export interface ItemNfeBling {
  codigo: string | null;
  descricao: string;
  quantidade: number;
  /** valor unitário em REAIS (a Bling não usa centavos). */
  valor: number;
}

export interface NfeBling {
  /** 1 = saída (venda). */
  tipo: 1;
  dataOperacao: string;
  contato: ContatoBling;
  itens: ItemNfeBling[];
}

/** Só os dígitos de um documento ("123.456.789-00" → "12345678900"). */
export function soDigitos(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const d = valor.replace(/\D/g, "");
  return d.length > 0 ? d : null;
}

/** F (CPF, 11) / J (CNPJ, 14) / null (ausente ou tamanho estranho). */
export function tipoPessoaPorDoc(
  valor: string | null | undefined,
): "F" | "J" | null {
  const d = soDigitos(valor);
  if (!d) return null;
  if (d.length === 14) return "J";
  if (d.length === 11) return "F";
  return null;
}

/** Centavos (inteiro) → reais com 2 casas. */
export function centavosParaReais(centavos: number): number {
  return Math.round(centavos) / 100;
}

/**
 * Data de operação no formato que a Bling aceita: **`YYYY-MM-DD`** no fuso de
 * São Paulo (a NF-e usa a data local). Mandar o ISO cru com `T…Z`/milissegundos
 * fazia a Bling recusar com "Data de operação inválida". `en-CA` formata como
 * YYYY-MM-DD.
 */
export function dataOperacaoBling(iso: string): string {
  const d = new Date(iso);
  const quando = Number.isNaN(d.getTime()) ? new Date() : d;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(quando);
}

export function mapearNfeBling(p: PayloadFiscal): NfeBling {
  // NF-e de PEÇA: só produto. Serviço (NFS-e) é outra fase.
  const itens = p.itens
    .filter((i) => i.tipo === "produto")
    .map((i) => ({
      codigo: i.codigo,
      descricao: i.descricao,
      quantidade: i.quantidade,
      valor: centavosParaReais(i.valorUnitarioCentavos),
    }));

  const doc = p.destinatario?.documento ?? null;

  return {
    tipo: 1,
    dataOperacao: dataOperacaoBling(p.referencia.dataIso),
    contato: {
      nome: p.destinatario?.nome?.trim() || "Consumidor não identificado",
      tipoPessoa: tipoPessoaPorDoc(doc),
      numeroDocumento: soDigitos(doc),
    },
    itens,
  };
}

/**
 * Data E HORA da operação (`YYYY-MM-DD HH:mm:ss`, fuso de São Paulo) — o formato
 * da especificação da NFC-e. Só com a data, a Bling guardava "0000-00-00".
 */
export function dataHoraOperacaoBling(iso: string): string {
  const d = new Date(iso);
  const quando = Number.isNaN(d.getTime()) ? new Date() : d;
  const hora = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(quando);
  return `${dataOperacaoBling(quando.toISOString())} ${hora}`;
}

/** Códigos `tipoPagamento` da Bling para cada forma de pagamento da OS. */
export function tiposPagamentoBling(forma: string): number[] {
  switch (forma) {
    case "dinheiro":
      return [1];
    case "credito":
      return [3];
    case "debito":
      return [4];
    case "pix":
      return [17, 20];
    default:
      return [];
  }
}

/**
 * Corpo da **NFC-e** (modelo 65) — a nota de balcão/consumidor. Campos conforme a
 * especificação oficial da API v3 (developer.bling.com.br/referencia). O
 * destinatário só vai quando há CPF/CNPJ ("CPF na nota"); sem documento é
 * consumidor não identificado. Natureza da operação, NCM e impostos vêm do
 * cadastro da oficina na Bling.
 */
export interface NfceBling {
  tipo: 1;
  dataOperacao: string;
  /** Só quando há documento (CPF/CNPJ). Ausente = consumidor não identificado. */
  contato?: ContatoBling & {
    /** 9 = não contribuinte: NFC-e é sempre venda a consumidor final. */
    contribuinte: 9;
  };
  itens: (ItemNfeBling & { unidade: "UN"; tipo: "P" })[];
  /** Pagamento: a soma tem que bater com os itens DESTA nota (só peças). */
  parcelas: {
    data: string;
    valor: number;
    formaPagamento?: { id: number };
  }[];
}

export function mapearNfceBling(
  p: PayloadFiscal,
  /** Id da forma de pagamento na conta Bling da oficina, quando encontrado. */
  formaPagamentoId: number | null = null,
): NfceBling {
  // Só PRODUTO entra (serviço é NFS-e, outra fase).
  const produtos = p.itens.filter((i) => i.tipo === "produto");
  const totalCentavos = produtos.reduce(
    (s, i) => s + i.valorUnitarioCentavos * i.quantidade,
    0,
  );
  const doc = soDigitos(p.destinatario?.documento ?? null);

  const corpo: NfceBling = {
    tipo: 1,
    dataOperacao: dataHoraOperacaoBling(p.referencia.dataIso),
    itens: produtos.map((i) => ({
      codigo: i.codigo,
      descricao: i.descricao,
      unidade: "UN",
      quantidade: i.quantidade,
      valor: centavosParaReais(i.valorUnitarioCentavos),
      tipo: "P",
    })),
    // Uma parcela só: na NFC-e o que conta é a forma e o valor pago.
    parcelas:
      produtos.length > 0
        ? [
            {
              data: dataOperacaoBling(p.referencia.dataIso),
              valor: centavosParaReais(totalCentavos),
              ...(formaPagamentoId
                ? { formaPagamento: { id: formaPagamentoId } }
                : {}),
            },
          ]
        : [],
  };

  if (doc) {
    corpo.contato = {
      nome: p.destinatario?.nome?.trim() || "Consumidor final",
      tipoPessoa: tipoPessoaPorDoc(doc),
      numeroDocumento: doc,
      contribuinte: 9,
    };
  }

  return corpo;
}
