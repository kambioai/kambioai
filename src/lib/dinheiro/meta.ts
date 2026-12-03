// Meta do mês (PLAN-3 Fase 5 / #1): quanto falta pra pagar as contas fixas do
// mês e, a partir daí, quanto já é lucro. Função PURA e testável; os números
// vêm do servidor (custos_fixos + lucro das OS entregues no mês). Centavos.

export interface MetaMes {
  /** Soma das contas fixas do mês (custos_fixos). */
  custosFixosCentavos: number;
  /** Lucro BRUTO do mês (entregues): total − custo − taxa, antes das contas. */
  lucroMesCentavos: number;
  /** Quanto falta pra cobrir as contas do mês (0 quando já cobriu). */
  faltaCentavos: number;
  /** Lucro LÍQUIDO do mês (lucroMes − contas). Negativo = ainda no vermelho. */
  lucroLiquidoCentavos: number;
  /** true quando o lucro do mês já cobriu as contas (passou do equilíbrio). */
  pago: boolean;
  /** 0..1 — quanto das contas do mês já foi coberto pelo lucro. */
  progresso: number;
}

export function calcularMeta(
  custosFixosCentavos: number,
  lucroMesCentavos: number,
): MetaMes {
  const faltaCentavos = Math.max(0, custosFixosCentavos - lucroMesCentavos);
  const progresso =
    custosFixosCentavos > 0
      ? Math.min(1, Math.max(0, lucroMesCentavos / custosFixosCentavos))
      : 1;
  return {
    custosFixosCentavos,
    lucroMesCentavos,
    faltaCentavos,
    lucroLiquidoCentavos: lucroMesCentavos - custosFixosCentavos,
    pago: lucroMesCentavos >= custosFixosCentavos,
    progresso,
  };
}
