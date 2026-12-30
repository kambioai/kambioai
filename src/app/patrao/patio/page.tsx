import { BuscaPlaca } from "@/components/busca-placa";
import { AbasPatio, type ItemPatio } from "@/components/patio/abas-patio";
import { HistoricoPatio } from "@/components/patio/historico-patio";
import { listarOrdensPatio } from "@/lib/dados";

// Pátio do patrão (PLAN-2 M2.6/M2.8 + PLAN-3 Fase 3): OS e Orçamento em abas,
// cada cartão com autor + "Criada em" e tag colorida; a aba OS tem filtro por
// status. "Últimos lançamentos" saiu (PLAN-3 #3.3).
export default async function PatioPatrao() {
  const ordens = await listarOrdensPatio();

  const paraItem = (o: (typeof ordens)[number]): ItemPatio => ({
    id: o.id,
    numero: o.numero,
    placa: o.placa,
    modelo: o.modelo,
    status: o.status,
    itens: o.itens.map((i) => i.nome),
    autor: o.autor,
    criadoEm: o.criadoEmRotulo,
    href: `/patrao/os/${o.id}`,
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
        <HistoricoPatio mostrarValor />
      </div>

      <BuscaPlaca />

      <AbasPatio os={os} orcamentos={orcamentos} />
    </section>
  );
}
