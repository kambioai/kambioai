// Régua de cobrança (CLAUDE.md §7), como função PURA e testável. O nível de
// acesso é DERIVADO do status + desde quando está inadimplente — assim funciona
// sem depender de cron (o bloqueio é recalculado a cada carregamento de tela).
//
// Régua (PLAN-7 Fase 4): cartão recusado → "Em atraso" + 24h de prazo (push na
// hora). Passadas 24h sem pagar → BLOQUEIO (o app não abre). Não há mais fase de
// "só leitura". O Stripe segue tentando recobrar; quando desiste (7 dias), a
// assinatura vira 'cancelada' via webhook. Nenhum dado é apagado — reativa na
// hora ao pagar.

export type StatusAssinatura =
  | "ativa"
  | "pendente"
  | "inadimplente"
  | "bloqueada"
  | "cancelada";

export type NivelAcesso = "completo" | "bloqueado";

/** Horas de tolerância após a recusa do cartão antes de bloquear o acesso. */
export const HORAS_BLOQUEIO = 24;

const MS_DIA = 86_400_000;
const MS_HORA = 3_600_000;

/** Dias inteiros desde o início da inadimplência (para exibição na ficha). */
export function diasDeInadimplencia(
  inadimplenteDesde: string | null,
  agora: Date = new Date(),
): number {
  if (!inadimplenteDesde) return 0;
  const t = new Date(inadimplenteDesde).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.floor((agora.getTime() - t) / MS_DIA);
}

/** Horas inteiras desde o início da inadimplência (base do bloqueio em 24h). */
export function horasDeInadimplencia(
  inadimplenteDesde: string | null,
  agora: Date = new Date(),
): number {
  if (!inadimplenteDesde) return 0;
  const t = new Date(inadimplenteDesde).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.floor((agora.getTime() - t) / MS_HORA);
}

export function nivelAcesso(
  status: StatusAssinatura,
  inadimplenteDesde: string | null,
  agora: Date = new Date(),
  isento = false,
): NivelAcesso {
  // Cortesia (PLAN-7 Fase 3): empresa isenta tem acesso total, pra sempre,
  // independente de status/inadimplência. A régua nunca a toca.
  if (isento) return "completo";
  if (status === "bloqueada" || status === "cancelada") return "bloqueado";
  // `pendente` = conta nova que ainda NÃO assinou. Não há teste grátis (PLAN-2
  // Fase 4): o acesso ao app é barrado no roteamento (patrao/layout manda pro
  // onboarding pra escolher o plano e pagar). Aqui segue "completo" só para não
  // quebrar a régua de cobrança das contas já ativas.
  if (status === "ativa" || status === "pendente") return "completo";

  // inadimplente: completo nas primeiras 24h, bloqueado depois.
  const horas = horasDeInadimplencia(inadimplenteDesde, agora);
  return horas >= HORAS_BLOQUEIO ? "bloqueado" : "completo";
}

/** Mensagem curta pro aviso na tela, conforme a fase da régua. */
export function avisoCobranca(
  status: StatusAssinatura,
  inadimplenteDesde: string | null,
  agora: Date = new Date(),
  isento = false,
): string | null {
  // Empresa de cortesia nunca vê aviso de cobrança.
  if (isento) return null;
  if (status === "bloqueada" || status === "cancelada") {
    return "Sua assinatura está bloqueada. Regularize para voltar a usar o Kambio.";
  }
  if (status !== "inadimplente") return null;
  const horas = horasDeInadimplencia(inadimplenteDesde, agora);
  if (horas >= HORAS_BLOQUEIO) {
    return "Pagamento em atraso: acesso bloqueado. Atualize o cartão para liberar.";
  }
  return "Não conseguimos cobrar sua assinatura. Você tem 24h para atualizar o cartão antes do bloqueio.";
}
