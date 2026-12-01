import { GerenciarCustos } from "@/components/custos/gerenciar-custos";
import { listarCustosFixos } from "@/lib/dados";

// Tela de custos do mês (PLAN-2 Fase 6, M2.2): aberta pelo "Editar custos" do
// cartão "Contas do mês" no Painel. Lista, adiciona, edita e exclui custos fixos.
export default async function Custos() {
  const custos = await listarCustosFixos();
  return <GerenciarCustos custos={custos} />;
}
