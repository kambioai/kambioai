"use server";

import { headers } from "next/headers";

import { membroAtual } from "@/lib/permissoes";
import { obterStripe } from "@/lib/stripe/cliente";
import {
  itensAssinatura,
  itensDoPlano,
  planoDaAssinatura,
  planoPorFuncionarios,
  priceBasico,
  pricePro,
  type Plano,
} from "@/lib/stripe/planos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteServico } from "@/lib/supabase/service";

// Cobrança (CLAUDE.md §7). Tudo no SERVIDOR: cria cliente/checkout/portal no
// Stripe e sincroniza a assinatura com o nº de funcionários. A ativação de
// verdade acontece pelo WEBHOOK (rota separada), nunca aqui.

type Resultado<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : T))
  | { ok: false; erro: string };

async function baseUrl(): Promise<string> {
  const h = await headers();
  const origem = h.get("origin");
  if (origem) return origem;
  const host = h.get("host");
  if (host) return `https://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

async function contarFuncionariosAtivos(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
  empresaId: string,
): Promise<number> {
  const { count } = await sb
    .from("membros")
    .select("id", { count: "exact", head: true })
    .eq("empresa_id", empresaId)
    .eq("papel", "funcionario")
    .eq("ativo", true);
  return count ?? 0;
}

/**
 * Abre o Checkout do Stripe para assinar (só o patrão).
 * - `plano`: plano escolhido no onboarding (Básico/PRO). Sem ele, deriva do nº
 *   de funcionários ativos (usado na re-assinatura pela Conta).
 * - `retorno`: caminho de volta depois do pagamento (onboarding usa `/comecar`).
 */
export async function criarAssinatura(opcoes?: {
  plano?: Plano;
  retorno?: string;
}): Promise<Resultado<{ url: string }>> {
  const membro = await membroAtual();
  if (!membro || membro.papel !== "patrao") {
    return { ok: false, erro: "Só o dono pode assinar." };
  }

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("id, nome, stripe_customer_id")
    .eq("id", membro.empresaId)
    .maybeSingle();
  if (!emp) return { ok: false, erro: "Oficina não encontrada." };

  const {
    data: { user },
  } = await sb.auth.getUser();

  let stripe;
  try {
    stripe = obterStripe();
  } catch {
    return { ok: false, erro: "Pagamento indisponível no momento." };
  }

  // Garante um cliente no Stripe para a empresa.
  let customerId = emp.stripe_customer_id;
  if (!customerId) {
    const customer = await stripe.customers.create({
      name: emp.nome,
      email: user?.email ?? undefined,
      metadata: { empresa_id: emp.id },
    });
    customerId = customer.id;
    await criarClienteServico()
      .from("empresas")
      .update({ stripe_customer_id: customerId })
      .eq("id", emp.id);
  }

  // No onboarding o patrão ESCOLHE o plano (Básico/PRO). Fora dele, deriva do
  // nº de funcionários ativos.
  const itens = opcoes?.plano
    ? itensDoPlano(opcoes.plano)
    : itensAssinatura(await contarFuncionariosAtivos(sb, emp.id));
  if (itens.length === 0) {
    return { ok: false, erro: "Planos ainda não configurados. Fale com o suporte." };
  }

  const url = await baseUrl();
  const retorno = opcoes?.retorno ?? "/patrao/conta";
  // Assinatura é só cartão (Stripe BR não faz Pix recorrente). Em modo
  // subscription o Checkout já usa cartão; os métodos ativos vêm do Dashboard.
  const sessao = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: itens,
    // O `session_id` permite confirmar o pagamento no retorno (o webhook pode
    // chegar depois do redirect).
    success_url: `${url}${retorno}?assinatura=ok&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${url}${retorno}?assinatura=cancelada`,
    metadata: { empresa_id: emp.id },
    subscription_data: { metadata: { empresa_id: emp.id } },
  });

  if (!sessao.url) return { ok: false, erro: "Não consegui abrir o pagamento." };
  return { ok: true, url: sessao.url };
}

/**
 * Confirma o pagamento ao VOLTAR do Checkout (success_url com session_id). O
 * webhook pode chegar depois do redirect, então aqui verificamos a sessão
 * direto no Stripe e já ativamos a empresa. Idempotente (o webhook faz o mesmo).
 */
export async function confirmarCheckoutOnboarding(
  sessionId: string,
): Promise<void> {
  const membro = await membroAtual();
  if (!membro || membro.papel !== "patrao") return;

  let stripe;
  try {
    stripe = obterStripe();
  } catch {
    return;
  }

  let sessao;
  try {
    sessao = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["subscription"],
    });
  } catch {
    return;
  }

  // A sessão precisa ser DESTA empresa (metadata) e estar paga.
  if (sessao.metadata?.empresa_id !== membro.empresaId) return;
  if (sessao.payment_status !== "paid") return;
  const sub = sessao.subscription;
  if (!sub || typeof sub === "string") return;

  await criarClienteServico()
    .from("empresas")
    .update({
      status_assinatura: "ativa",
      plano: planoDaAssinatura(sub),
      stripe_subscription_id: sub.id,
      stripe_customer_id:
        typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      inadimplente_desde: null,
    })
    .eq("id", membro.empresaId);
}

/**
 * Troca a assinatura de Básico para PRO (upgrade no passo de equipe). Atualiza
 * o item da assinatura com proração no cartão já cadastrado. O webhook
 * `subscription.updated` confirma o `plano` no banco.
 */
export async function atualizarParaPro(): Promise<Resultado> {
  const membro = await membroAtual();
  if (!membro || membro.papel !== "patrao") {
    return { ok: false, erro: "Só o dono pode mudar o plano." };
  }

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("stripe_subscription_id")
    .eq("id", membro.empresaId)
    .maybeSingle();
  if (!emp?.stripe_subscription_id) {
    return { ok: false, erro: "Você ainda não tem uma assinatura ativa." };
  }

  const pPro = pricePro();
  const pBasico = priceBasico();
  if (!pPro) return { ok: false, erro: "Plano PRO indisponível no momento." };

  let stripe;
  try {
    stripe = obterStripe();
  } catch {
    return { ok: false, erro: "Pagamento indisponível no momento." };
  }

  const sub = await stripe.subscriptions.retrieve(emp.stripe_subscription_id);
  if (sub.items.data.some((i) => i.price.id === pPro)) {
    // Já é PRO.
    await criarClienteServico()
      .from("empresas")
      .update({ plano: "pro" })
      .eq("id", membro.empresaId);
    return { ok: true };
  }

  // Troca o item Básico pelo PRO (remove o Básico, adiciona o PRO).
  const updates: { id?: string; price?: string; quantity?: number; deleted?: boolean }[] =
    sub.items.data.map((it) =>
      it.price.id === pBasico
        ? { id: it.id, deleted: true }
        : { id: it.id, quantity: it.quantity ?? 1 },
    );
  updates.push({ price: pPro, quantity: 1 });

  await stripe.subscriptions.update(emp.stripe_subscription_id, {
    items: updates,
    proration_behavior: "create_prorations",
  });
  await criarClienteServico()
    .from("empresas")
    .update({ plano: "pro" })
    .eq("id", membro.empresaId);
  return { ok: true };
}

/** Abre o portal do cliente do Stripe (trocar cartão, cancelar, ver faturas). */
export async function abrirPortal(): Promise<Resultado<{ url: string }>> {
  const membro = await membroAtual();
  if (!membro || membro.papel !== "patrao") {
    return { ok: false, erro: "Só o dono pode gerenciar a assinatura." };
  }

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("stripe_customer_id")
    .eq("id", membro.empresaId)
    .maybeSingle();
  if (!emp?.stripe_customer_id) {
    return { ok: false, erro: "Você ainda não tem uma assinatura ativa." };
  }

  let stripe;
  try {
    stripe = obterStripe();
  } catch {
    return { ok: false, erro: "Pagamento indisponível no momento." };
  }

  const url = await baseUrl();
  const portal = await stripe.billingPortal.sessions.create({
    customer: emp.stripe_customer_id,
    return_url: `${url}/patrao/conta`,
  });
  return { ok: true, url: portal.url };
}

/**
 * Sincroniza a assinatura com o nº de funcionários ativos (Básico↔PRO e
 * adicionais). Chamada quando um funcionário é ativado/desativado ou aceita o
 * convite. Sem assinatura (ainda em teste) ou sem Stripe configurado, não faz
 * nada — não pode quebrar o fluxo da equipe.
 */
export async function sincronizarAssinaturaFuncionarios(
  empresaId: string,
): Promise<void> {
  const service = criarClienteServico();
  const { data: emp } = await service
    .from("empresas")
    .select("id, stripe_subscription_id")
    .eq("id", empresaId)
    .maybeSingle();
  if (!emp?.stripe_subscription_id) return;

  let stripe;
  try {
    stripe = obterStripe();
  } catch {
    return;
  }

  // "Vagas" = funcionários ATIVOS + convites PENDENTES (ainda não aceitos e não
  // expirados). Assim convidar o 3º já cobra o extra na hora — não espera o
  // funcionário aceitar. Cancelar o convite ou desativar o funcionário baixa.
  const [ativosRes, pendentesRes] = await Promise.all([
    service
      .from("membros")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", empresaId)
      .eq("papel", "funcionario")
      .eq("ativo", true),
    service
      .from("convites")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", empresaId)
      .eq("papel", "funcionario")
      .eq("usado", false)
      .gt("expira_em", new Date().toISOString()),
  ]);
  const vagas = (ativosRes.count ?? 0) + (pendentesRes.count ?? 0);

  const alvo = itensAssinatura(vagas);
  if (alvo.length === 0) return;

  const sub = await stripe.subscriptions.retrieve(emp.stripe_subscription_id);
  const alvoPorPreco = new Map(alvo.map((i) => [i.price, i.quantity]));

  const updates: {
    id?: string;
    price?: string;
    quantity?: number;
    deleted?: boolean;
  }[] = [];

  // Ajusta/zera os itens existentes.
  for (const it of sub.items.data) {
    const precoId = it.price.id;
    if (alvoPorPreco.has(precoId)) {
      updates.push({ id: it.id, quantity: alvoPorPreco.get(precoId) });
      alvoPorPreco.delete(precoId);
    } else {
      updates.push({ id: it.id, deleted: true });
    }
  }
  // Adiciona os que faltam.
  for (const [price, quantity] of alvoPorPreco) {
    updates.push({ price, quantity });
  }

  await stripe.subscriptions.update(emp.stripe_subscription_id, {
    items: updates,
    proration_behavior: "create_prorations",
  });

  await service
    .from("empresas")
    .update({ plano: planoPorFuncionarios(vagas) })
    .eq("id", empresaId);
}
