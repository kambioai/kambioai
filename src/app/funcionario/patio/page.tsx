import { BuscaPlaca } from "@/components/busca-placa";
import { AbasPatio, type ItemPatio } from "@/components/patio/abas-patio";
import { listarOrdensAbertasFuncionario } from "@/lib/dados";

// Área do funcionário: NUNCA mostra custo, lucro ou financeiro (CLAUDE.md §11).
// Os dados já chegam sem valores (listarOrdensAbertasFuncionario).
export default async function PatioFuncionario() {
  const ordens = await listarOrdensAbertasFuncionario();

  const paraItem = (o: (typeof ordens)[number]): ItemPatio => ({
    id: o.id,
    placa: o.placa,
    modelo: o.modelo,
    status: o.status,
    itens: o.itens.map((i) => i.nome),
    autor: o.autor,
  });

  const os = ordens.filter((o) => o.status !== "orcamento").map(paraItem);
  const orcamentos = ordens
    .filter((o) => o.status === "orcamento")
    .map(paraItem);

  return (
    <section className="space-y-5">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Pátio
      </h1>

      <BuscaPlaca base="/funcionario" />

      <AbasPatio os={os} orcamentos={orcamentos} />
    </section>
  );
}
