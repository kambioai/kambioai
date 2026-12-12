import type { FormaPagamento } from "@/types";

// Helpers puros do Fechamento (PLAN-5 Fase 3), separados da camada de dados pra
// serem testados sem o grafo de servidor (next/headers, Supabase).

/** Uma OS finalizada, para o card "Por quem registrou" e o detalhe do dia. */
export interface OsFechada {
  osId: string;
  placa: string | null;
  modelo: string | null;
  /** Nome do cliente da OS (null na venda de balcão). */
  cliente: string | null;
  /** Nome de quem registrou (funcionário ou patrão; cai pro papel se sem nome). */
  autor: string;
  /** Forma de pagamento usada (null se ainda não definida). */
  forma: FormaPagamento | null;
  /** Parcelas do crédito (null/1 nas demais formas). */
  parcelas: number | null;
  totalCentavos: number;
}

/** Linha crua vinda do Supabase (OS entregue com veículo e cliente). */
export interface LinhaFechamentoOS {
  id: string;
  total: number;
  forma_pagamento: FormaPagamento | null;
  parcelas: number | null;
  criado_em: string;
  autor_id: string | null;
  /** Nome gravado na OS (sobrevive à exclusão da conta do autor). */
  autor_nome?: string | null;
  veiculos: { placa: string; modelo: string | null } | null;
  clientes: { nome: string | null } | null;
}

/**
 * Monta a lista de OS finalizadas (mais recente primeiro), já com o nome de
 * quem registrou resolvido pelo mapa de autores. `autores` mapeia usuario_id →
 * nome (do helper `mapaAutores`, que já cai pro papel quando falta o nome).
 */
export function montarOsFechadas(
  linhas: LinhaFechamentoOS[],
  autores: Map<string, string>,
): OsFechada[] {
  return linhas
    .slice()
    .sort((a, b) => b.criado_em.localeCompare(a.criado_em))
    .map((o) => ({
      osId: o.id,
      placa: o.veiculos?.placa ?? null,
      modelo: o.veiculos?.modelo ?? null,
      cliente: o.clientes?.nome ?? null,
      autor: o.autor_nome ?? (o.autor_id ? autores.get(o.autor_id) : null) ?? "—",
      forma: o.forma_pagamento,
      parcelas: o.parcelas,
      totalCentavos: o.total,
    }));
}
