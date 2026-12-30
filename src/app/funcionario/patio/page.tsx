import { BuscaPlaca } from "@/components/busca-placa";
import { AbasPatio, type ItemPatio } from "@/components/patio/abas-patio";
import { HistoricoPatio } from "@/components/patio/historico-patio";
import { listarOrdensPatioFuncionario } from "@/lib/dados";

// Área do funcionário: NUNCA mostra custo, lucro ou financeiro (CLAUDE.md §11).
// Os dados já chegam sem valores (listarOrdensPatioFuncionario).
export default async function PatioFuncionario() {
  const ordens = await listarOrdensPatioFuncionario();

  const paraItem = (o: (typeof ordens)[number]): ItemPatio => ({
    id: o.id,
    numero: o.numero,
    placa: o.placa,
    modelo: o.modelo,
    status: o.status,
    itens: o.itens.map((i) => i.nome),
    autor: o.autor,
    criadoEm: o.criadoEmRotulo,
    href: `/funcionario/os/${o.id}`,
  });

  const os = ordens.filter((o) => o.status !== "orcamento").map(paraItem);
  const orcamentos = ordens
    .filter((o) => o.status === "orcamento")
    .map(paraItem);

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Pátio
        </h1>
        <HistoricoPatio mostrarValor={false} />
      </div>

      <BuscaPlaca base="/funcionario" />

      <AbasPatio os={os} orcamentos={orcamentos} />
    </section>
  );
}
