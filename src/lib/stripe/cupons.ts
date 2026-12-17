import type Stripe from "stripe";

// Cupons do Kambio (PLAN-6 Fase 7). Helpers PUROS (sem rede, sem banco) para
// montar os parâmetros do Stripe a partir do formulário do admin, rotular o
// desconto para a tela e extrair os cupons usados numa sessão de checkout.
// A chamada à API do Stripe e a escrita no banco ficam no servidor (admin.ts /
// webhook) — aqui é só lógica testável.

export type TipoDesconto = "percentual" | "valor";
export type DuracaoCupom = "once" | "repeating" | "forever";

export interface EntradaCupom {
  codigo: string;
  descricao: string;
  tipo: TipoDesconto;
  /** Quando tipo = "percentual": 1..100. */
  percentual?: number | null;
  /** Quando tipo = "valor": desconto fixo em centavos (> 0). */
  valorCentavos?: number | null;
  duracao: DuracaoCupom;
  /** Quando duracao = "repeating": nº de meses (>= 1). */
  meses?: number | null;
  /** Validade do código (YYYY-MM-DD) ou null para sem validade. */
  validade?: string | null;
  /** Limite de usos (quantas assinaturas podem aplicar). null = ilimitado. */
  maxUsos?: number | null;
}

export interface ParamsCupomStripe {
  coupon: Stripe.CouponCreateParams;
  /** Código que o cliente digita no checkout (sempre em MAIÚSCULAS). */
  code: string;
  /** Unix (segundos) de expiração do código, quando há validade. */
  expiresAt?: number;
  /** Limite de resgates do promotion code (quando há teto de usos). */
  maxRedemptions?: number;
}

/**
 * Normaliza o código do cupom: tira acentos (Ç→C, Á→A), põe em MAIÚSCULAS e
 * remove tudo que não for letra ou número. O Stripe só aceita promotion codes
 * alfanuméricos (A–Z e 0–9) — "DEGRAÇA" vira "DEGRACA", senão o Stripe recusa.
 */
export function normalizarCodigo(codigo: string): string {
  return codigo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // remove os acentos decompostos
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/**
 * Monta os parâmetros do coupon + promotion code do Stripe a partir do que o
 * admin preencheu. PURO — não chama o Stripe. O servidor usa isto e só então
 * cria no Stripe. Lança se os dados forem incoerentes (defesa extra; o schema
 * Zod do servidor já barra antes).
 */
export function montarParamsCupom(e: EntradaCupom): ParamsCupomStripe {
  const coupon: Stripe.CouponCreateParams = {
    name: e.descricao.trim(),
    duration: e.duracao,
  };

  if (e.tipo === "percentual") {
    const p = e.percentual ?? 0;
    if (p < 1 || p > 100) throw new Error("Percentual deve ficar entre 1 e 100.");
    coupon.percent_off = p;
  } else {
    const v = e.valorCentavos ?? 0;
    if (v <= 0) throw new Error("O valor do desconto deve ser maior que zero.");
    coupon.amount_off = v;
    coupon.currency = "brl";
  }

  if (e.duracao === "repeating") {
    const m = e.meses ?? 0;
    if (m < 1) throw new Error("Diga por quantos meses o desconto vale.");
    coupon.duration_in_months = m;
  }

  const params: ParamsCupomStripe = {
    coupon,
    code: normalizarCodigo(e.codigo),
  };

  if (e.validade) {
    // Fim do dia da validade no fuso de Brasília (o código vale até o fim do dia).
    const ts = Math.floor(new Date(`${e.validade}T23:59:59-03:00`).getTime() / 1000);
    if (!Number.isNaN(ts)) params.expiresAt = ts;
  }

  if (e.maxUsos != null) {
    if (e.maxUsos < 1) throw new Error("A quantidade de usos deve ser pelo menos 1.");
    params.maxRedemptions = Math.floor(e.maxUsos);
  }

  return params;
}

/** Rótulo curto do desconto para a tela, ex.: "50% no 1º mês", "R$ 30 por 3 meses". */
export function rotuloDesconto(c: {
  percentual?: number | null;
  valorCentavos?: number | null;
  duracao: DuracaoCupom;
  meses?: number | null;
}): string {
  const desconto =
    c.percentual != null
      ? `${c.percentual}%`
      : c.valorCentavos != null
        ? new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
          }).format(c.valorCentavos / 100)
        : "desconto";

  let quando: string;
  if (c.duracao === "once") quando = "no 1º mês";
  else if (c.duracao === "repeating")
    quando = `por ${c.meses ?? 0} ${(c.meses ?? 0) === 1 ? "mês" : "meses"}`;
  else quando = "pra sempre";

  return `${desconto} ${quando}`;
}

/**
 * Extrai os IDs de promotion code usados numa sessão de checkout concluída.
 * O webhook usa isto para achar o cupom e incrementar `usos`. PURO.
 */
export function promosUsadosNaSessao(
  sessao: Pick<Stripe.Checkout.Session, "discounts">,
): string[] {
  const ids: string[] = [];
  for (const d of sessao.discounts ?? []) {
    const promo = d.promotion_code;
    const id = typeof promo === "string" ? promo : promo?.id;
    if (id) ids.push(id);
  }
  return ids;
}
