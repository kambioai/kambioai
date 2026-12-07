import { GerenciarEquipe } from "@/components/equipe/gerenciar-equipe";
import { listarConvitesPendentes, listarFuncionarios } from "@/lib/dados";
import { membroAtual } from "@/lib/permissoes";
import type { Plano } from "@/lib/stripe/planos";
import { criarClienteServidor } from "@/lib/supabase/server";

// Equipe (patrão e gerente): convidar por link/e-mail, cancelar/reenviar convite,
// ativar/desativar, excluir. Só o PATRÃO convida gerente e troca o papel da
// equipe (funcionário↔gerente). O gerente gerencia só FUNCIONÁRIOS — por isso a
// lista dele esconde os gerentes. No plano Básico a tela fica BLOQUEADA com o
// upgrade pro PRO (PLAN-2 Fase 4).
export default async function Equipe() {
  const [membro, funcionarios, convites] = await Promise.all([
    membroAtual(),
    listarFuncionarios(),
    listarConvitesPendentes(),
  ]);

  const souPatrao = membro?.papel === "patrao";

  // O gerente só mexe em funcionários: esconde gerentes da lista e dos convites.
  const equipeVisivel = souPatrao
    ? funcionarios
    : funcionarios.filter((f) => f.papel === "funcionario");
  const convitesVisiveis = souPatrao
    ? convites
    : convites.filter((c) => c.papel === "funcionario");

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("plano")
    .limit(1)
    .maybeSingle();
  const plano = ((emp?.plano as Plano | null) ?? "basico") satisfies Plano;

  return (
    <GerenciarEquipe
      funcionarios={equipeVisivel}
      convites={convitesVisiveis}
      plano={plano}
      souPatrao={souPatrao}
    />
  );
}
