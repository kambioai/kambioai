import { redirect } from "next/navigation";

import { CascaAuth } from "@/components/auth/casca-auth";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { membroAtual } from "@/lib/permissoes";
import { confirmarCheckoutOnboarding } from "@/server/assinatura";
import type { Plano } from "@/lib/stripe/planos";
import { criarClienteServidor } from "@/lib/supabase/server";

// Onboarding do patrão (CLAUDE.md §5b + PLAN-2 Fase 4): criar a própria oficina,
// ASSINAR (sem acesso grátis) e configurar catálogo/estoque/custos/equipe. O
// wizard retoma no passo certo (prop `inicio`), inclusive depois de voltar do
// Checkout do Stripe.
export default async function Comecar({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const sb = await criarClienteServidor();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) redirect("/entrar");

  const membro = await membroAtual();
  // O onboarding é só do dono. Funcionário e gerente já têm oficina: vão pra
  // área deles (o gerente usa as telas do patrão).
  if (membro?.papel === "funcionario") redirect("/funcionario/patio");
  if (membro?.papel === "gerente") redirect("/patrao/painel");

  // Sem vínculo = conta nova que ainda não criou a oficina → começa no passo 0.
  if (!membro) {
    return (
      <CascaAuth
        titulo="Vamos configurar sua oficina"
        subtitulo="Poucos passos e você já registra a primeira venda."
        largura="larga"
      >
        <OnboardingWizard inicio={0} plano="basico" />
      </CascaAuth>
    );
  }

  // Voltou do Checkout do Stripe: confirma o pagamento na hora (o webhook pode
  // chegar depois do redirect).
  const sp = await searchParams;
  if (sp.session_id) {
    await confirmarCheckoutOnboarding(sp.session_id);
  }

  const { data: emp } = await sb
    .from("empresas")
    .select("status_assinatura, plano, onboarding_completo")
    .eq("id", membro.empresaId)
    .maybeSingle();

  const ativa = emp?.status_assinatura === "ativa";
  if (emp?.onboarding_completo && ativa) redirect("/patrao/painel");

  // Sem assinatura ativa → passo de plano (1). Com assinatura → catálogo (2).
  const inicio = ativa ? 2 : 1;
  const plano = ((emp?.plano as Plano | null) ?? "basico") satisfies Plano;

  return (
    <CascaAuth
      titulo="Vamos configurar sua oficina"
      subtitulo="Poucos passos e você já registra a primeira venda."
      largura="larga"
    >
      <OnboardingWizard inicio={inicio} plano={plano} />
    </CascaAuth>
  );
}
