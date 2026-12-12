"use server";

import { headers } from "next/headers";

import { membroAtual } from "@/lib/permissoes";
import { obterStripe } from "@/lib/stripe/cliente";
import {
  adicionaisPorFuncionarios,
  itensAssinatura,
  itensDoPlano,
  planoDaAssinatura,
  priceBasico,
  priceFuncionario,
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

// Assentos pagos = funcionários + gerentes (PLAN-5 Fase 6). O gerente conta
// como um funcionário adicional (2 inclusos no PRO; extras R$ 29,90/mês).
const PAPEIS_PAGOS = ["funcionario", "gerente"] as const;

async function contarFuncionariosAtivos(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
  empresaId: string,
): Promise<number> {
  const { count } = await sb
    .from("membros")
    .select("id", { count: "exact", head: true })
    .eq("empresa_id", empresaId)
    .in("papel", PAPEIS_PAGOS)
    .eq("ativo", true);
  return count ?? 0;
}

/**
 * `true` quando o erro do Stripe é "recurso não existe" (code `resource_missing`)
 * — ex.: a assinatura foi cancelada/apagada no Stripe, mas o id ficou guardado
 * no banco. Serve pra o app se curar sozinho em vez de quebrar.
 */
function assinaturaSumiu(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "resource_missing"
  );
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

  // As chamadas ao Stripe (criar cliente + abrir Checkout) ficam num try: se
  // qualquer uma falhar (ex.: PRICE ID errado na config, chave inválida), a
  // ação RETORNA um erro amigável em vez de estourar — senão o botão do app
  // fica preso em "Abrindo..." pra sempre, sem explicação.
  let checkoutUrl: string | null;
  try {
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

    // Assinatura é só cartão (Stripe BR não faz Pix recorrente). Em modo
    // subscription o Checkout já usa cartão; os métodos ativos vêm do Dashboard.
    const sessao = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: itens,
      // Mostra o campo "Código promocional" no checkout — o cliente digita o
      // cupom que o admin criou (PLAN-6 Fase 7). Aceita qualquer promotion code
      // ativo do Stripe; o desconto é aplicado conforme a duração do cupom.
      allow_promotion_codes: true,
      // O `session_id` permite confirmar o pagamento no retorno (o webhook pode
      // chegar depois do redirect).
      success_url: `${url}${retorno}?assinatura=ok&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${url}${retorno}?assinatura=cancelada`,
      metadata: { empresa_id: emp.id },
      subscription_data: { metadata: { empresa_id: emp.id } },
    });
    checkoutUrl = sessao.url;
  } catch (err) {
    console.error("criarAssinatura: falha ao abrir o Checkout do Stripe", err);
    return {
      ok: false,
      erro:
        "Não consegui abrir o pagamento. Confira a configuração dos planos no Stripe e tente de novo.",
    };
  }

  if (!checkoutUrl) return { ok: false, erro: "Não consegui abrir o pagamento." };
  return { ok: true, url: checkoutUrl };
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

  let sub;
  try {
    sub = await stripe.subscriptions.retrieve(emp.stripe_subscription_id);
  } catch (err) {
    if (assinaturaSumiu(err)) {
      // A assinatura não existe mais no Stripe: limpa o id órfão pra não quebrar
      // de novo e pede pra assinar.
      await criarClienteServico()
        .from("empresas")
        .update({ stripe_subscription_id: null })
        .eq("id", membro.empresaId);
      return {
        ok: false,
        erro: "Sua assinatura não está mais ativa no Stripe. Assine de novo pra mudar de plano.",
      };
    }
    console.error("atualizarParaPro: falha ao ler a assinatura no Stripe", err);
    return { ok: false, erro: "Não consegui mudar o plano agora. Tente de novo." };
  }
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

/**
 * Rebaixa a assinatura de PRO para Básico (só na Conta, com confirmação). Troca
 * o item PRO (e os adicionais) pelo Básico no Stripe com proração, marca
 * `plano=basico` e DESATIVA toda a equipe na hora — o acesso dos funcionários é
 * cortado, mas o HISTÓRICO fica intacto (só vira `ativo=false`; as OS que eles
 * registraram continuam no Pátio e nos relatórios). Convites pendentes são
 * cancelados (não fazem sentido no Básico).
 */
export async function rebaixarParaBasico(): Promise<Resultado> {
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

  const pBasico = priceBasico();
  const pPro = pricePro();
  if (!pBasico) return { ok: false, erro: "Plano Básico indisponível no momento." };

  let stripe;
  try {
    stripe = obterStripe();
  } catch {
    return { ok: false, erro: "Pagamento indisponível no momento." };
  }

  const svc = criarClienteServico();
  let sub;
  try {
    sub = await stripe.subscriptions.retrieve(emp.stripe_subscription_id);
  } catch (err) {
    if (assinaturaSumiu(err)) {
      await svc
        .from("empresas")
        .update({ stripe_subscription_id: null })
        .eq("id", membro.empresaId);
      return {
        ok: false,
        erro: "Sua assinatura não está mais ativa no Stripe. Assine de novo pra mudar de plano.",
      };
    }
    console.error("rebaixarParaBasico: falha ao ler a assinatura no Stripe", err);
    return { ok: false, erro: "Não consegui mudar o plano agora. Tente de novo." };
  }
  const temBasico = sub.items.data.some((i) => i.price.id === pBasico);
  const temPro = pPro ? sub.items.data.some((i) => i.price.id === pPro) : false;

  // Se ainda não está no Básico puro, troca os itens: mantém/adiciona o Básico e
  // remove PRO + adicionais.
  if (temPro || !temBasico) {
    const updates: {
      id?: string;
      price?: string;
      quantity?: number;
      deleted?: boolean;
    }[] = sub.items.data.map((it) =>
      it.price.id === pBasico
        ? { id: it.id, quantity: 1 }
        : { id: it.id, deleted: true },
    );
    if (!temBasico) updates.push({ price: pBasico, quantity: 1 });

    await stripe.subscriptions.update(emp.stripe_subscription_id, {
      items: updates,
      proration_behavior: "create_prorations",
    });
  }

  // Equipe perde o acesso na hora (histórico preservado: só `ativo=false`).
  // Inclui gerentes — no Básico não há assentos pagos.
  await svc
    .from("membros")
    .update({ ativo: false })
    .eq("empresa_id", membro.empresaId)
    .in("papel", PAPEIS_PAGOS);
  // Convites pendentes não valem no Básico.
  await svc
    .from("convites")
    .delete()
    .eq("empresa_id", membro.empresaId)
    .eq("usado", false);

  await svc
    .from("empresas")
    .update({ plano: "basico" })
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
 * Mantém só a quantidade de "funcionário adicional" (3º em diante) em dia com o
 * nº de vagas (funcionários ATIVOS + convites pendentes). NUNCA troca o plano
 * (Básico↔PRO) nem escreve `empresas.plano`: isso é decisão EXPLÍCITA do patrão
 * na tela Conta (`atualizarParaPro` / `rebaixarParaBasico`). Assim desativar ou
 * excluir funcionário não rebaixa o plano nem bloqueia a seção Equipe — só
 * ajusta o valor dos adicionais. Sem assinatura ou sem Stripe, não faz nada.
 */
export async function sincronizarAssinaturaFuncionarios(
  empresaId: string,
): Promise<void> {
  const service = criarClienteServico();
  const { data: emp } = await service
    .from("empresas")
    .select("id, stripe_subscription_id, isento")
    .eq("id", empresaId)
    .maybeSingle();
  if (!emp?.stripe_subscription_id) return;
  // Conta de cortesia (isenta) não paga assinatura — o Stripe nunca é mexido por
  // ela (igual ao webhook, PLAN-7 F3). Também evita quebrar a tela Equipe de uma
  // conta demo cujo `stripe_subscription_id` é de teste.
  if (emp.isento) return;

  const pPro = pricePro();
  const pAdd = priceFuncionario();
  if (!pPro || !pAdd) return;

  let stripe;
  try {
    stripe = obterStripe();
  } catch {
    return;
  }

  // "Vagas" = funcionários ATIVOS + convites PENDENTES (ainda não aceitos e não
  // expirados). Assim convidar o 3º já cobra o extra na hora; cancelar o convite
  // ou desativar o funcionário baixa o extra — mas o PLANO não muda.
  const [ativosRes, pendentesRes] = await Promise.all([
    service
      .from("membros")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", empresaId)
      .in("papel", PAPEIS_PAGOS)
      .eq("ativo", true),
    service
      .from("convites")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", empresaId)
      .in("papel", PAPEIS_PAGOS)
      .eq("usado", false)
      .gt("expira_em", new Date().toISOString()),
  ]);
  const vagas = (ativosRes.count ?? 0) + (pendentesRes.count ?? 0);
  const adicionais = adicionaisPorFuncionarios(vagas);

  // Best-effort: um erro do Stripe (assinatura inexistente/de teste, rede, chave
  // trocada) NUNCA pode quebrar ativar/desativar/excluir funcionário. Se falhar,
  // o webhook `subscription.updated` reconcilia a quantidade depois.
  try {
    const sub = await stripe.subscriptions.retrieve(emp.stripe_subscription_id);
    // Só mexe em assinatura PRO. No Básico não há adicionais, e o plano só troca
    // na Conta — nunca por conta do nº de funcionários.
    if (!sub.items.data.some((i) => i.price.id === pPro)) return;

    const itemAdd = sub.items.data.find((i) => i.price.id === pAdd);

    if (adicionais > 0) {
      if (itemAdd) {
        if ((itemAdd.quantity ?? 0) !== adicionais) {
          await stripe.subscriptions.update(emp.stripe_subscription_id, {
            items: [{ id: itemAdd.id, quantity: adicionais }],
            proration_behavior: "create_prorations",
          });
        }
      } else {
        await stripe.subscriptions.update(emp.stripe_subscription_id, {
          items: [{ price: pAdd, quantity: adicionais }],
          proration_behavior: "create_prorations",
        });
      }
    } else if (itemAdd) {
      await stripe.subscriptions.update(emp.stripe_subscription_id, {
        items: [{ id: itemAdd.id, deleted: true }],
        proration_behavior: "create_prorations",
      });
    }
    // Não escreve `empresas.plano`: o item PRO fica intacto, então o webhook
    // `subscription.updated` mantém `plano = "pro"`.
  } catch {
    // ignora — a operação de equipe segue normalmente.
  }
}
