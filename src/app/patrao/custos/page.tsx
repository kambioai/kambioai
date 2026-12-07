import { GerenciarCustos } from "@/components/custos/gerenciar-custos";
import { listarCustosFixos } from "@/lib/dados";
import { membroAtual } from "@/lib/permissoes";

// Tela de custos do mês (PLAN-2 Fase 6, M2.2): aberta pelo "Editar custos" do
// cartão "Contas do mês" no Painel. Lista, adiciona, edita e exclui custos fixos.
// Só o patrão edita (PLAN-5 Fase 6); o gerente vê só a lista e o total.
export default async function Custos() {
  const [custos, membro] = await Promise.all([
    listarCustosFixos(),
    membroAtual(),
  ]);
  return (
    <GerenciarCustos custos={custos} editavel={membro?.papel === "patrao"} />
  );
}
