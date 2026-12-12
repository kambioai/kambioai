import type { StatusAssinatura } from "@/lib/stripe/acesso";
import { PRECOS, type Plano } from "@/lib/stripe/planos";

// Métricas do painel admin (PURO, testável — sem banco). Dinheiro em centavos.
// MRR = o que a oficina paga por mês, e só conta quando a assinatura está ATIVA
// (pendente/inadimplente/bloqueada/cancelada não entram na receita realizada).

/**
 * Assentos pagos de uma empresa = funcionários + gerentes (PLAN-5 F6 / PLAN-6
 * F2). O gerente conta como um funcionário adicional para a cobrança — igual ao
 * `PAPEIS_PAGOS` de src/server/assinatura.ts. É esse número que entra no MRR e
 * nos "adicionais", para o admin bater com o que o Stripe cobra.
 */
export function assentosPagos(funcionarios: number, gerentes: number): number {
  return funcionarios + gerentes;
}

export function mrrEmpresaCentavos(
  plano: Plano,
  status: StatusAssinatura,
  assentosAtivos: number,
): number {
  if (status !== "ativa") return 0;
  if (plano === "basico") return PRECOS.basico;
  const adicionais = Math.max(0, assentosAtivos - 2);
  return PRECOS.pro + adicionais * PRECOS.funcionarioAdicional;
}

/** Fração de OS em que o patrão corrigiu o cartão da IA (0..1). */
export function taxaCorrecao(corrigidas: number, total: number): number {
  return total > 0 ? corrigidas / total : 0;
}

/**
 * Taxa de churn mensal (0..1): clientes que CANCELARAM no mês ÷ clientes que
 * estavam ATIVOS no começo do mês. Como não guardamos um retrato do começo do
 * mês, aproximamos "ativos no começo" por (ativos agora + cancelados no mês) —
 * quem cancelou no mês estava ativo no início dele. Sem base (ninguém ativo no
 * começo do mês), é 0. É vinculada à Stripe: o cancelamento é gravado pelo
 * webhook (`customer.subscription.deleted` → `empresas.cancelada_em`), então só
 * conta cancelamento REAL confirmado pela Stripe. Conta só clientes pagantes
 * (fora conta isenta/cortesia e órfãs — filtro feito em lerVisaoGeralAdmin).
 */
export function taxaChurn(canceladosNoMes: number, ativosAgora: number): number {
  const baseInicioMes = ativosAgora + canceladosNoMes;
  return baseInicioMes > 0 ? canceladosNoMes / baseInicioMes : 0;
}
