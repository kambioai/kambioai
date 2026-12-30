// PLAN-11 Fase 1 — A OS como DOCUMENTO (PDF e nota fiscal). Função PURA.
//
// Usa SÓ o que foi salvo na venda: preço, tipo e total. Nunca recalcula pelo
// catálogo — senão um reajuste de preço mudaria um recibo já entregue, e o total
// combinado com o cliente se perderia. Por construção não carrega custo, taxa nem
// lucro (a entrada nem os tem), então serve também pro funcionário.

import type { FormaPagamento, StatusOS, TipoItem } from "@/types";

/** A linha como vem do banco (só colunas de venda). */
export interface LinhaOSDocumento {
  id: string;
  numero: number;
  criado_em: string;
  entregue_em: string | null;
  status: StatusOS;
  forma_pagamento: FormaPagamento | null;
  parcelas: number | null;
  total: number;
  relato: string | null;
  observacoes: string | null;
  veiculos: {
    placa: string;
    marca: string | null;
    modelo: string | null;
    ano: number | null;
    km: number | null;
    clientes: {
      nome: string;
      cpf: string | null;
      telefone: string | null;
    } | null;
  } | null;
  os_itens: {
    descricao: string;
    quantidade: number;
    preco: number;
    tipo: TipoItem | null;
    catalogo_variantes: { codigo: string | null } | null;
  }[];
}

export interface ItemDocumento {
  descricao: string;
  quantidade: number;
  /** preço de venda UNITÁRIO cobrado, em centavos. */
  precoCentavos: number;
  /** null = avulso que ninguém marcou como peça ou serviço. */
  tipo: TipoItem | null;
  codigo: string | null;
}

export interface OSDocumento {
  id: string;
  /** null = OS da voz ainda sem salvar. */
  numero: number | null;
  criadoEm: string | null;
  /** null = não entregue, ou entregue antes da migração 0053. */
  entregueEm: string | null;
  status: StatusOS;
  forma: FormaPagamento | null;
  parcelas: number;
  placa: string | null;
  marca: string | null;
  modelo: string | null;
  ano: number | null;
  km: number | null;
  cliente: {
    nome: string;
    documento: string | null;
    telefone: string | null;
  } | null;
  itens: ItemDocumento[];
  /** Total COBRADO (o salvo na OS) — pode diferir da soma dos itens. */
  totalCentavos: number;
  /** O que o cliente reclamou. */
  relato: string | null;
  /** Observações da oficina pro cliente. */
  observacoes: string | null;
}

export function montarOSDocumento(linha: LinhaOSDocumento): OSDocumento {
  const v = linha.veiculos;
  return {
    id: linha.id,
    numero: linha.numero,
    criadoEm: linha.criado_em,
    entregueEm: linha.entregue_em,
    status: linha.status,
    forma: linha.forma_pagamento,
    parcelas: linha.parcelas ?? 1,
    placa: v?.placa ?? null,
    marca: v?.marca ?? null,
    modelo: v?.modelo ?? null,
    ano: v?.ano ?? null,
    km: v?.km ?? null,
    cliente: v?.clientes
      ? {
          nome: v.clientes.nome,
          documento: v.clientes.cpf,
          telefone: v.clientes.telefone,
        }
      : null,
    itens: linha.os_itens.map((it) => ({
      descricao: it.descricao,
      quantidade: it.quantidade,
      precoCentavos: it.preco,
      tipo: it.tipo,
      codigo: it.catalogo_variantes?.codigo ?? null,
    })),
    totalCentavos: linha.total,
    relato: linha.relato,
    observacoes: linha.observacoes,
  };
}
