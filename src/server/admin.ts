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

// ----- Status da empresa (régua/ações da ficha) -----
async function definirStatus(
  empresaId: string,
  status: "ativa" | "teste" | "bloqueada",
): Promise<Resultado> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };
  if (!z.string().uuid().safeParse(empresaId).success) {
    return { ok: false, erro: "Empresa inválida." };
  }

  const svc = criarClienteServico();
  const patch: {
    status_assinatura: "ativa" | "teste" | "bloqueada";
    inadimplente_desde?: null;
  } = {
    status_assinatura: status,
  };
  // Reativar/estender limpa a marca de inadimplência (a régua recomeça do zero).
  if (status !== "bloqueada") patch.inadimplente_desde = null;

  const { error } = await svc
    .from("empresas")
    .update(patch)
    .eq("id", empresaId);
  if (error) return { ok: false, erro: "Não consegui atualizar a empresa." };

  revalidatePath(`/admin/empresas/${empresaId}`);
  revalidatePath("/admin/empresas");
  revalidatePath("/admin/visao-geral");
  return { ok: true };
}

export async function bloquearEmpresa(empresaId: string): Promise<Resultado> {
  return definirStatus(empresaId, "bloqueada");
}

export async function desbloquearEmpresa(empresaId: string): Promise<Resultado> {
  return definirStatus(empresaId, "ativa");
}

export async function estenderTeste(empresaId: string): Promise<Resultado> {
  return definirStatus(empresaId, "teste");
}

// ----- Modo suporte (registrado — LGPD) -----
const suporteSchema = z.object({
  empresaId: z.string().uuid(),
  motivo: z.string().min(5, "Diga o motivo do acesso.").max(300),
});

/** Registra a entrada em modo suporte. A leitura em si é feita na página de
 * suporte (service role, só leitura). Cada entrada vira uma linha em
 * `suporte_acessos` (log de acesso de suporte para a LGPD), não na `auditoria`. */
export async function registrarModoSuporte(entrada: {
  empresaId: string;
  motivo: string;
}): Promise<Resultado> {
  const adm = await exigirAdmin();
  if (!adm) return { ok: false, erro: "Só o admin pode fazer isso." };
  const parsed = suporteSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const svc = criarClienteServico();
  const { error } = await svc.from("suporte_acessos").insert({
    admin_id: adm.id,
    empresa_id: parsed.data.empresaId,
    motivo: parsed.data.motivo.trim(),
  });
  if (error) return { ok: false, erro: "Não consegui registrar o acesso." };
  return { ok: true };
}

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

  // Empresas-alvo (com acesso — não manda pra bloqueada/cancelada). Filtra por
  // plano/segmento com o helper PURO empresaNoPublico (mesma regra da RLS 0018).
  const { data: todas } = await svc
    .from("empresas")
    .select("id, plano, segmento")
    .not("status_assinatura", "in", "(bloqueada,cancelada)");
  const empresas = (todas ?? []).filter((e) =>
    empresaNoPublico(publico, { plano: e.plano ?? "", segmento: e.segmento ?? "" }),
  );

  let alcance = 0;
  for (const e of empresas) {
    alcance += await enviarPushPatrao(svc, e.id, {
      titulo,
      corpo,
      url: "/patrao/painel",
      tag: "comunicado",
    });
  }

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
    const promo = await stripe.promotionCodes.create({
      promotion: { type: "coupon", coupon: coupon.id },
      code: params.code,
      ...(params.expiresAt ? { expires_at: params.expiresAt } : {}),
    });
    promoId = promo.id;
  } catch {
    return {
      ok: false,
      erro: "Não consegui criar o cupom no Stripe (o código já pode existir).",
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

/** Desativa um cupom: some da lista e o código para de valer no checkout. */
export async function desativarCupom(id: string): Promise<Resultado> {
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

  // Desliga o promotion code no Stripe (impede novos usos; não mexe em quem já
  // usou). Best effort — se o Stripe falhar, ainda somem da lista do admin.
  if (cupom?.stripe_promo_id) {
    try {
      await obterStripe().promotionCodes.update(cupom.stripe_promo_id, {
        active: false,
      });
    } catch {
      /* best effort */
    }
  }

  const { error } = await svc.from("cupons").update({ ativo: false }).eq("id", id);
  if (error) return { ok: false, erro: "Não consegui desativar o cupom." };

  revalidatePath("/admin/planos");
  return { ok: true };
}
