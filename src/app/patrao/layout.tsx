import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AssinaturaBloqueada } from "@/components/assinatura/assinatura-bloqueada";
import { AvisoCobranca } from "@/components/assinatura/aviso-cobranca";
import { AppShell } from "@/components/navegacao/app-shell";
import { membroAtual } from "@/lib/permissoes";
import { avisoCobranca, nivelAcesso, type StatusAssinatura } from "@/lib/stripe/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";

// Área do patrão. Exige vínculo ATIVO de patrão; funcionário é mandado pra área
// dele. Conta logada sem vínculo = ainda não criou a oficina → vai pro
// onboarding (o middleware já garantiu que está logado; se não estivesse,
// /comecar devolve pro login). Só libera com o onboarding completo
// (CLAUDE.md §5b). Aplica a régua de cobrança (CLAUDE.md §7).
export default async function LayoutPatrao({
  children,
}: {
  children: ReactNode;
}) {
  const membro = await membroAtual();
  if (!membro) redirect("/comecar");
  if (membro.papel === "funcionario") redirect("/funcionario/patio");
  // Gerente usa estas telas (vê dinheiro), mas quem configura/assina é o dono.
  const ehPatrao = membro.papel === "patrao";

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("onboarding_completo, status_assinatura, inadimplente_desde, isento")
    .limit(1)
    .maybeSingle();

  // Cortesia (PLAN-7 Fase 3): empresa isenta tem acesso total sem assinatura.
  const isento = emp?.isento === true;

  // O onboarding e a escolha de plano são do DONO. O gerente nunca é mandado
  // pro /comecar (ele não pode onboardar — e isso evitaria um loop de redirect).
  if (ehPatrao && (!emp || !emp.onboarding_completo)) redirect("/comecar");
  // Sem acesso grátis (PLAN-2 Fase 4): status `pendente` = ainda não assinou →
  // volta pro onboarding pra escolher o plano e pagar. A conta de cortesia pula
  // essa barreira (não paga).
  if (ehPatrao && !isento && emp?.status_assinatura === "pendente")
    redirect("/comecar");

  // Para o patrão, `emp` já é garantida (redireciona acima); para o gerente,
  // caímos num default seguro se faltar algo (não deveria, mas evita quebrar).
  const status = (emp?.status_assinatura ?? "ativa") as StatusAssinatura;
  const nivel = nivelAcesso(status, emp?.inadimplente_desde ?? null, undefined, isento);
  const aviso = avisoCobranca(status, emp?.inadimplente_desde ?? null, undefined, isento);

  // O gerente usa as telas do patrão, mas o menu mostra "Gerente" (PLAN-5 Fase 6).
  const rotuloMenu = ehPatrao ? undefined : "Gerente";

  if (nivel === "bloqueado") {
    return (
      <AppShell perfil="patrao" rotulo={rotuloMenu}>
        <AssinaturaBloqueada papel="patrao" status={status} />
      </AppShell>
    );
  }

  return (
    <AppShell perfil="patrao" rotulo={rotuloMenu}>
      {aviso ? (
        <div className="mb-4">
          <AvisoCobranca texto={aviso} podeResolver={ehPatrao} />
        </div>
      ) : null}
      {children}
    </AppShell>
  );
}
