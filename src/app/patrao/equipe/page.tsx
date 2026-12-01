import { GerenciarEquipe } from "@/components/equipe/gerenciar-equipe";
import { listarConvitesPendentes, listarFuncionarios } from "@/lib/dados";
import type { Plano } from "@/lib/stripe/planos";
import { criarClienteServidor } from "@/lib/supabase/server";

// Equipe (patrão): convidar por link/e-mail, cancelar convite, ativar/desativar.
// No plano Básico a tela fica BLOQUEADA com o upgrade pro PRO (PLAN-2 Fase 4).
export default async function Equipe() {
  const [funcionarios, convites] = await Promise.all([
    listarFuncionarios(),
    listarConvitesPendentes(),
  ]);

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("plano")
    .limit(1)
    .maybeSingle();
  const plano = ((emp?.plano as Plano | null) ?? "basico") satisfies Plano;

  return (
    <GerenciarEquipe
      funcionarios={funcionarios}
      convites={convites}
      plano={plano}
    />
  );
}
