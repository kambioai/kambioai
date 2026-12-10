import type { FormaPagamento, Segmento, StatusOS } from "@/types";

/** Rótulos em pt-BR para exibição (Regras de UX §5: linguagem de oficina). */
export const rotuloStatus: Record<StatusOS, string> = {
  orcamento: "Orçamento",
  em_servico: "Em serviço",
  aguardando_peca: "Aguardando peça",
  pronto: "Pronto",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

/**
 * Cor da tag por status (PLAN-3 Fase 3 / #3.4): `entregue` verde, `cancelado`
 * vermelho (cor de ESTADO, não de marca — CLAUDE.md §9), demais cinza. Usado no
 * Pátio e no detalhe da OS.
 */
export const classeStatus: Record<StatusOS, string> = {
  orcamento: "bg-fundo text-principal",
  em_servico: "bg-fundo text-principal",
  aguardando_peca: "bg-fundo text-principal",
  pronto: "bg-fundo text-principal",
  entregue: "bg-confirmado/10 text-confirmado",
  cancelado: "bg-erro-fundo text-erro",
};

export const rotuloPagamento: Record<FormaPagamento, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  debito: "Débito",
  credito: "Crédito",
};

/**
 * Forma de pagamento com o nº de parcelas no crédito ("Crédito 3x"); as demais
 * são à vista ("Pix", "Dinheiro", "Débito"). `null` → "—". Usado no Fechamento.
 */
export function rotuloFormaCompleta(
  forma: FormaPagamento | null,
  parcelas: number | null,
): string {
  if (!forma) return "—";
  if (forma === "credito") {
    const n = parcelas && parcelas > 0 ? parcelas : 1;
    return `Crédito ${n}x`;
  }
  return rotuloPagamento[forma];
}

/** Lista canônica dos segmentos, na ordem de exibição (fonte única). */
export const SEGMENTOS: Segmento[] = [
  "oficina_moto",
  "mecanica",
  "funilaria",
  "estetica",
  "troca_oleo",
  "borracharia",
  "auto_center",
  "autoeletrica",
  "mecanica_diesel",
  "ar_condicionado",
  "outro",
];

export const rotuloSegmento: Record<Segmento, string> = {
  oficina_moto: "Oficina de moto",
  mecanica: "Mecânica",
  funilaria: "Funilaria",
  estetica: "Estética",
  troca_oleo: "Troca de óleo",
  borracharia: "Borracharia",
  auto_center: "Auto center",
  autoeletrica: "Autoelétrica",
  mecanica_diesel: "Mecânica diesel",
  ar_condicionado: "Ar-condicionado automotivo",
  outro: "Outro",
};

/**
 * Rótulo do segmento com fallback para o texto livre do "Outro" (PLAN-6 Fase 4).
 * Quando o segmento é "outro" e a oficina digitou um nome próprio, mostra esse
 * texto em vez do genérico "Outro".
 */
export function rotuloSegmentoCom(
  segmento: Segmento,
  segmentoLivre?: string | null,
): string {
  if (segmento === "outro") {
    const livre = segmentoLivre?.trim();
    if (livre) return livre;
  }
  return rotuloSegmento[segmento];
}

export type StatusAssinatura =
  | "ativa"
  | "pendente"
  | "inadimplente"
  | "bloqueada"
  | "cancelada";

export const rotuloStatusAssinatura: Record<StatusAssinatura, string> = {
  ativa: "Ativa",
  pendente: "Aguardando pagamento",
  inadimplente: "Inadimplente",
  bloqueada: "Bloqueada",
  cancelada: "Cancelada",
};
