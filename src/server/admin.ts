"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  empresaNoPublico,
  publicoValido,
  type PublicoComunicado,
} from "@/lib/admin/comunicado";
import { adminAtual } from "@/lib/permissoes";
import { enviarPushPatrao } from "@/lib/push/servidor";
import { obterStripe } from "@/lib/stripe/cliente";
import {
  montarParamsCupom,
  type DuracaoCupom,
  type TipoDesconto,
} from "@/lib/stripe/cupons";
import { criarClienteServico } from "@/lib/supabase/service";

// Ações do ADMIN do SaaS (Fase 13). Toda ação checa `adminAtual()` de novo
// (defesa em profundidade — a tela já é gated, mas o servidor não confia na
// tela) e usa a service role para agir entre empresas.

type Resultado = { ok: true } | { ok: false; erro: string };

async function exigirAdmin(): Promise<{ id: string } | null> {
  return adminAtual();
}

// Bloquear/desbloquear manual saíram na PLAN-7 Fase 5 (a régua de cobrança é
// automática — ver src/lib/stripe/acesso.ts). A ficha do admin não tem mais
// "Ações".

// Modo suporte REMOVIDO na PLAN-7 Fase 7: o admin não acessa mais os dados da
// oficina (LGPD). O suporte é 100% pelo WhatsApp (card na Conta — PLAN-6 F3).

// ----- Comunicados -----
const comunicadoSchema = z.object({
  titulo: z.string().min(3).max(120),
  corpo: z.string().min(3).max(500),
  // "todas", um plano (basico/pro) ou um segmento (PLAN-6 Fase 5).
  publico: z.string().refine(publicoValido, "Público inválido."),
});

/** Cria e ENVIA um comunicado: push para os patrões das empresas-alvo. */
export async function criarEnviarComunicado(entrada: {
  titulo: string;
  corpo: string;
  publico: PublicoComunicado;
}): Promise<{ ok: true; alcance: number } | { ok: false; erro: string }> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };
  const parsed = comunicadoSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Preencha título e texto." };
  const { titulo, corpo, publico } = parsed.data;

  const svc = criarClienteServico();

  // Empresas-alvo (com acesso — não manda pra bloqueada/cancelada), filtradas
  // por plano/segmento (mesma regra da RLS 0018). Push + contagem no helper.
  const alcance = await dispararComunicado(svc, { titulo, corpo, publico });

  const { error } = await svc.from("comunicados").insert({
    titulo,
    corpo,
    publico,
    status: "enviado",
    alcance,
    criado_por: adm.id,
    enviado_em: new Date().toISOString(),
  });
  if (error) return { ok: false, erro: "Não consegui salvar o comunicado." };

  revalidatePath("/admin/comunicados");
  return { ok: true, alcance };
}

/** Envia o push de um comunicado às empresas-alvo COM acesso. Retorna o alcance
 * (aparelhos avisados). Reusado por criar e reenviar. */
async function dispararComunicado(
  svc: ReturnType<typeof criarClienteServico>,
  com: { titulo: string; corpo: string; publico: string },
): Promise<number> {
  const { data: todas } = await svc
    .from("empresas")
    .select("id, plano, segmento")
    .not("status_assinatura", "in", "(bloqueada,cancelada)");
  const empresas = (todas ?? []).filter((e) =>
    empresaNoPublico(com.publico, {
      plano: e.plano ?? "",
      segmento: e.segmento ?? "",
    }),
  );
  let alcance = 0;
  for (const e of empresas) {
    alcance += await enviarPushPatrao(svc, e.id, {
      titulo: com.titulo,
      corpo: com.corpo,
      url: "/patrao/painel",
      tag: "comunicado",
    });
  }
  return alcance;
}

/** Edita título/texto/público de um comunicado. NÃO reenvia push nem mexe no
 * `enviado_em` (quem já viu continua vendo; a régua de data não muda). */
export async function editarComunicado(entrada: {
  id: string;
  titulo: string;
  corpo: string;
  publico: PublicoComunicado;
}): Promise<Resultado> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };
  if (!z.string().uuid().safeParse(entrada.id).success) {
    return { ok: false, erro: "Comunicado inválido." };
  }
  const parsed = comunicadoSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Preencha título e texto." };

  const { error } = await criarClienteServico()
    .from("comunicados")
    .update({
      titulo: parsed.data.titulo,
      corpo: parsed.data.corpo,
      publico: parsed.data.publico,
    })
    .eq("id", entrada.id);
  if (error) return { ok: false, erro: "Não consegui salvar a edição." };

  revalidatePath("/admin/comunicados");
  return { ok: true };
}

/** Exclui um comunicado (some do admin e do sino das oficinas). */
export async function excluirComunicado(id: string): Promise<Resultado> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, erro: "Comunicado inválido." };
  }
  const { error } = await criarClienteServico()
    .from("comunicados")
    .delete()
    .eq("id", id);
  if (error) return { ok: false, erro: "Não consegui excluir." };

  revalidatePath("/admin/comunicados");
  return { ok: true };
}

/** Reenvia um comunicado: dispara o push de novo e atualiza `enviado_em = agora`.
 * Com a RLS da 0042, quem entrou depois do 1º envio passa a ver (criado_em <=
 * novo enviado_em). Vira 'enviado' se ainda era rascunho. */
export async function reenviarComunicado(
  id: string,
): Promise<{ ok: true; alcance: number } | { ok: false; erro: string }> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, erro: "Comunicado inválido." };
  }
  const svc = criarClienteServico();
  const { data: com } = await svc
    .from("comunicados")
    .select("titulo, corpo, publico")
    .eq("id", id)
    .single();
  if (!com) return { ok: false, erro: "Comunicado não encontrado." };

  const alcance = await dispararComunicado(svc, {
    titulo: com.titulo,
    corpo: com.corpo,
    publico: com.publico,
  });

  const { error } = await svc
    .from("comunicados")
    .update({
      status: "enviado",
      alcance,
      enviado_em: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { ok: false, erro: "Não consegui reenviar." };

  revalidatePath("/admin/comunicados");
  return { ok: true, alcance };
}

// ----- Cupons (PLAN-6 Fase 7) -----
const cupomSchema = z
  .object({
    codigo: z.string().trim().min(2, "Dê um código ao cupom.").max(40),
    descricao: z.string().trim().min(2, "Descreva o cupom.").max(120),
    tipo: z.enum(["percentual", "valor"]),
    percentual: z.number().int().min(1).max(100).nullable().optional(),
    valorCentavos: z.number().int().positive().nullable().optional(),
    duracao: z.enum(["once", "repeating", "forever"]),
    meses: z.number().int().min(1).max(36).nullable().optional(),
    validade: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    maxUsos: z.number().int().min(1).max(100000).nullable().optional(),
  })
  .refine((e) => e.tipo !== "percentual" || (e.percentual ?? 0) >= 1, {
    message: "Informe o percentual do desconto.",
  })
  .refine((e) => e.tipo !== "valor" || (e.valorCentavos ?? 0) > 0, {
    message: "Informe o valor do desconto.",
  })
  .refine((e) => e.duracao !== "repeating" || (e.meses ?? 0) >= 1, {
    message: "Diga por quantos meses o desconto vale.",
  });

export interface EntradaCupomAcao {
  codigo: string;
  descricao: string;
  tipo: TipoDesconto;
  percentual?: number | null;
  valorCentavos?: number | null;
  duracao: DuracaoCupom;
  meses?: number | null;
  validade?: string | null;
  maxUsos?: number | null;
}

/**
 * Cria um cupom DE VERDADE: coupon + promotion code no Stripe e a linha em
 * `cupons`. O cliente digita o código no checkout (allow_promotion_codes). O
 * `usos` começa em 0 e sobe pelo webhook quando o cupom é usado.
 */
export async function criarCupom(entrada: EntradaCupomAcao): Promise<Resultado> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };

  const parsed = cupomSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const e = parsed.data;

  let params;
  try {
    params = montarParamsCupom({
      codigo: e.codigo,
      descricao: e.descricao,
      tipo: e.tipo,
      percentual: e.percentual,
      valorCentavos: e.valorCentavos,
      duracao: e.duracao,
      meses: e.meses,
      validade: e.validade,
      maxUsos: e.maxUsos,
    });
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : "Dados inválidos." };
  }

  let stripe;
  try {
    stripe = obterStripe();
  } catch {
    return { ok: false, erro: "Pagamento indisponível no momento." };
  }

  // Cria no Stripe: primeiro o coupon (a regra), depois o promotion code (a
  // palavra que o cliente digita). Se o código já existir, o Stripe recusa.
  let couponId: string;
  let promoId: string;
  try {
    const coupon = await stripe.coupons.create(params.coupon);
    couponId = coupon.id;
    try {
      const promo = await stripe.promotionCodes.create({
        promotion: { type: "coupon", coupon: coupon.id },
        code: params.code,
        ...(params.expiresAt ? { expires_at: params.expiresAt } : {}),
        ...(params.maxRedemptions ? { max_redemptions: params.maxRedemptions } : {}),
      });
      promoId = promo.id;
    } catch (errPromo) {
      // O coupon já foi criado; remove pra não deixar cupom órfão no Stripe
      // (senão cada tentativa que falha empilha lixo lá). Depois repropaga.
      try {
        await stripe.coupons.del(coupon.id);
      } catch {
        /* best effort */
      }
      throw errPromo;
    }
  } catch (err) {
    console.error("criarCupom: falha ao criar no Stripe", err);
    // Mostra o motivo REAL do Stripe pro admin (ele é o dono) — ex.: "código só
    // pode ter letras e números" ou "já existe um código assim".
    const motivo = err instanceof Error ? err.message : "";
    return {
      ok: false,
      erro: motivo
        ? `Não consegui criar o cupom no Stripe: ${motivo}`
        : "Não consegui criar o cupom no Stripe (o código já pode existir).",
    };
  }

  const svc = criarClienteServico();
  const { error } = await svc.from("cupons").insert({
    codigo: params.code,
    descricao: e.descricao.trim(),
    percentual: e.tipo === "percentual" ? e.percentual : null,
    valor_centavos: e.tipo === "valor" ? e.valorCentavos : null,
    meses: e.duracao === "repeating" ? e.meses : null,
    duracao: e.duracao,
    validade: e.validade ?? null,
    max_usos: e.maxUsos ?? null,
    stripe_coupon_id: couponId,
    stripe_promo_id: promoId,
  });
  if (error) {
    // A linha não gravou: tira o cupom órfão do Stripe pra não ficar lixo.
    try {
      await stripe.coupons.del(couponId);
    } catch {
      /* best effort */
    }
    return { ok: false, erro: "Não consegui salvar o cupom." };
  }

  revalidatePath("/admin/planos");
  return { ok: true };
}

/**
 * Liga/desliga um cupom. Desligado (`ativo = false`), o código para de valer no
 * checkout mas continua na lista do admin (dá pra reativar). Ligado volta a
 * valer. Mantém o promotion code do Stripe em sincronia (best effort).
 */
async function alternarCupom(id: string, ativo: boolean): Promise<Resultado> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, erro: "Cupom inválido." };
  }

  const svc = criarClienteServico();
  const { data: cupom } = await svc
    .from("cupons")
    .select("stripe_promo_id")
    .eq("id", id)
    .maybeSingle();

  // Sincroniza o promotion code no Stripe (não mexe em quem já usou). Best
  // effort — se o Stripe falhar, o estado no admin ainda muda.
  if (cupom?.stripe_promo_id) {
    try {
      await obterStripe().promotionCodes.update(cupom.stripe_promo_id, {
        active: ativo,
      });
    } catch {
      /* best effort */
    }
  }

  const { error } = await svc.from("cupons").update({ ativo }).eq("id", id);
  if (error) {
    return {
      ok: false,
      erro: ativo
        ? "Não consegui reativar o cupom."
        : "Não consegui desativar o cupom.",
    };
  }

  revalidatePath("/admin/planos");
  return { ok: true };
}

/** Desliga um cupom (segue na lista, dá pra reativar). */
export async function desativarCupom(id: string): Promise<Resultado> {
  return alternarCupom(id, false);
}

/** Religa um cupom desativado: o código volta a valer no checkout. */
export async function ativarCupom(id: string): Promise<Resultado> {
  return alternarCupom(id, true);
}

/**
 * Exclui um cupom DE VEZ: apaga o coupon no Stripe (o promotion code vai junto)
 * e remove a linha de `cupons`. Some da lista do admin. Quem já estava com o
 * desconto ativo numa assinatura não é afetado.
 */
export async function excluirCupom(id: string): Promise<Resultado> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, erro: "Cupom inválido." };
  }

  const svc = criarClienteServico();
  const { data: cupom } = await svc
    .from("cupons")
    .select("stripe_coupon_id")
    .eq("id", id)
    .maybeSingle();

  // Apaga o coupon no Stripe (isso já remove o promotion code atrelado). Best
  // effort — se falhar, ainda removemos a linha pra sumir do admin.
  if (cupom?.stripe_coupon_id) {
    try {
      await obterStripe().coupons.del(cupom.stripe_coupon_id);
    } catch {
      /* best effort */
    }
  }

  const { error } = await svc.from("cupons").delete().eq("id", id);
  if (error) return { ok: false, erro: "Não consegui excluir o cupom." };

  revalidatePath("/admin/planos");
  return { ok: true };
}
