import { NextResponse } from "next/server";
import type Stripe from "stripe";

import { notificarPagamentoRecusado } from "@/server/notificacoes";
import { obterStripe } from "@/lib/stripe/cliente";
import { promosUsadosNaSessao } from "@/lib/stripe/cupons";
import { planoDaAssinatura } from "@/lib/stripe/planos";
import { criarClienteServico } from "@/lib/supabase/service";
import type { Database } from "@/types/supabase";

// Webhook do Stripe (CLAUDE.md §7). SEMPRE verifica a assinatura antes de mudar
// status. Roda com service role (não há usuário logado). Precisa do corpo cru.
export const runtime = "nodejs";

type AtualizacaoEmpresa = Database["public"]["Tables"]["empresas"]["Update"];

async function acharEmpresaId(
  service: ReturnType<typeof criarClienteServico>,
  customerId: string | null | undefined,
  metaEmpresaId: string | null | undefined,
): Promise<string | null> {
  if (metaEmpresaId) return metaEmpresaId;
  if (!customerId) return null;
  const { data } = await service
    .from("empresas")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  return data?.id ?? null;
}

async function aplicar(
  service: ReturnType<typeof criarClienteServico>,
  empresaId: string,
  campos: AtualizacaoEmpresa,
): Promise<void> {
  await service.from("empresas").update(campos).eq("id", empresaId);
}

/** Empresa de cortesia (PLAN-7 Fase 3): o Stripe nunca mexe no status dela. */
async function empresaIsenta(
  service: ReturnType<typeof criarClienteServico>,
  empresaId: string,
): Promise<boolean> {
  const { data } = await service
    .from("empresas")
    .select("isento")
    .eq("id", empresaId)
    .maybeSingle();
  return data?.isento === true;
}

export async function POST(req: Request) {
  const segredo = process.env.STRIPE_WEBHOOK_SECRET;
  if (!segredo) {
    return NextResponse.json({ erro: "Webhook não configurado." }, { status: 500 });
  }

  const assinatura = req.headers.get("stripe-signature");
  if (!assinatura) {
    return NextResponse.json({ erro: "Sem assinatura." }, { status: 400 });
  }

  const corpo = await req.text();

  let evento: Stripe.Event;
  try {
    evento = obterStripe().webhooks.constructEvent(corpo, assinatura, segredo);
  } catch {
    // Assinatura inválida → nunca muda nada.
    return NextResponse.json({ erro: "Assinatura inválida." }, { status: 400 });
  }

  const service = criarClienteServico();

  switch (evento.type) {
    case "checkout.session.completed": {
      const s = evento.data.object as Stripe.Checkout.Session;

      // Cupom usado? Incrementa `usos` do cupom (PLAN-6 Fase 7). Independe da
      // empresa/assinatura — só conta o uso real do promotion code.
      for (const promoId of promosUsadosNaSessao(s)) {
        await service.rpc("incrementar_uso_cupom", { p_promo: promoId });
      }

      const empresaId = await acharEmpresaId(
        service,
        typeof s.customer === "string" ? s.customer : s.customer?.id,
        s.metadata?.empresa_id,
      );
      if (empresaId && s.subscription) {
        const subId =
          typeof s.subscription === "string" ? s.subscription : s.subscription.id;
        const sub = await obterStripe().subscriptions.retrieve(subId);
        await aplicar(service, empresaId, {
          status_assinatura: "ativa",
          plano: planoDaAssinatura(sub),
          stripe_subscription_id: sub.id,
          stripe_customer_id:
            typeof sub.customer === "string" ? sub.customer : sub.customer.id,
          inadimplente_desde: null,
          cancelada_em: null,
        });
      }
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const sub = evento.data.object as Stripe.Subscription;
      const empresaId = await acharEmpresaId(
        service,
        typeof sub.customer === "string" ? sub.customer : sub.customer.id,
        sub.metadata?.empresa_id,
      );
      if (empresaId) {
        if (await empresaIsenta(service, empresaId)) break; // cortesia: Stripe não mexe
        const campos: AtualizacaoEmpresa = {
          plano: planoDaAssinatura(sub),
          stripe_subscription_id: sub.id,
        };
        if (sub.cancel_at_period_end) {
          // Política do dono: cancelar CORTA NA HORA. Mesmo quando o painel do
          // Stripe agenda o cancelamento "ao fim do período" (status segue
          // `active` + `cancel_at_period_end=true`), bloqueamos já — à prova de
          // clique errado. (Reativar no Stripe limpa o flag e volta a ativa.)
          campos.status_assinatura = "cancelada";
          campos.cancelada_em = new Date().toISOString(); // base do churn
        } else if (sub.status === "active" || sub.status === "trialing") {
          campos.status_assinatura = "ativa";
          campos.inadimplente_desde = null;
          campos.cancelada_em = null; // reativou: limpa o churn
        } else if (sub.status === "past_due" || sub.status === "unpaid") {
          campos.status_assinatura = "inadimplente";
        } else if (sub.status === "canceled") {
          campos.status_assinatura = "cancelada";
          campos.cancelada_em = new Date().toISOString(); // base do churn
        }
        await aplicar(service, empresaId, campos);
      }
      break;
    }

    case "customer.subscription.deleted": {
      const sub = evento.data.object as Stripe.Subscription;
      const empresaId = await acharEmpresaId(
        service,
        typeof sub.customer === "string" ? sub.customer : sub.customer.id,
        sub.metadata?.empresa_id,
      );
      if (empresaId && !(await empresaIsenta(service, empresaId))) {
        await aplicar(service, empresaId, {
          status_assinatura: "cancelada",
          cancelada_em: new Date().toISOString(), // base do churn do admin
        });
      }
      break;
    }

    case "invoice.paid": {
      const inv = evento.data.object as Stripe.Invoice;
      const empresaId = await acharEmpresaId(
        service,
        typeof inv.customer === "string" ? inv.customer : inv.customer?.id,
        inv.metadata?.empresa_id,
      );
      if (empresaId) {
        await aplicar(service, empresaId, {
          status_assinatura: "ativa",
          inadimplente_desde: null,
          cancelada_em: null,
        });
      }
      break;
    }

    case "invoice.payment_failed": {
      const inv = evento.data.object as Stripe.Invoice;
      const empresaId = await acharEmpresaId(
        service,
        typeof inv.customer === "string" ? inv.customer : inv.customer?.id,
        inv.metadata?.empresa_id,
      );
      if (empresaId && !(await empresaIsenta(service, empresaId))) {
        // Marca o começo da inadimplência só se ainda não estava marcada
        // (a régua conta os dias a partir daí).
        const { data: atual } = await service
          .from("empresas")
          .select("inadimplente_desde")
          .eq("id", empresaId)
          .maybeSingle();
        await aplicar(service, empresaId, {
          status_assinatura: "inadimplente",
          inadimplente_desde:
            atual?.inadimplente_desde ?? new Date().toISOString(),
        });
        // Na PRIMEIRA recusa (ainda não estava inadimplente), avisa o patrão na
        // hora: tem 24h antes do bloqueio (PLAN-7 Fase 4). Nas retentativas do
        // Stripe não repete o push.
        if (!atual?.inadimplente_desde) {
          await notificarPagamentoRecusado(empresaId);
        }
      }
      break;
    }

    case "charge.refunded": {
      const ch = evento.data.object as Stripe.Charge;
      // Só reembolso TOTAL corta o acesso (reembolso parcial não cancela).
      const totalmenteReembolsado =
        ch.refunded === true ||
        (typeof ch.amount === "number" &&
          typeof ch.amount_refunded === "number" &&
          ch.amount_refunded >= ch.amount &&
          ch.amount > 0);
      if (!totalmenteReembolsado) break;

      const empresaId = await acharEmpresaId(
        service,
        typeof ch.customer === "string" ? ch.customer : ch.customer?.id,
        ch.metadata?.empresa_id,
      );
      if (!empresaId || (await empresaIsenta(service, empresaId))) break;

      // Cancela a assinatura no Stripe (se ainda houver uma ativa) — best-effort:
      // o `subscription.deleted` que isso dispara reconfirma o status. Marcamos
      // `cancelada` já aqui pra cortar o acesso na hora (política do dono).
      const { data: emp } = await service
        .from("empresas")
        .select("stripe_subscription_id")
        .eq("id", empresaId)
        .maybeSingle();
      if (emp?.stripe_subscription_id) {
        try {
          await obterStripe().subscriptions.cancel(emp.stripe_subscription_id);
        } catch {
          // Já cancelada/sumida no Stripe: segue e marca cancelada no banco.
        }
      }
      await aplicar(service, empresaId, {
        status_assinatura: "cancelada",
        cancelada_em: new Date().toISOString(),
      });
      break;
    }

    default:
      // Ignora os demais eventos.
      break;
  }

  return NextResponse.json({ recebido: true });
}
