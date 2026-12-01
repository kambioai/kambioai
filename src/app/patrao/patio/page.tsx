import Link from "next/link";

import { BuscaPlaca } from "@/components/busca-placa";
import { AbasPatio, type ItemPatio } from "@/components/patio/abas-patio";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { listarOrdensAbertas, listarUltimosLancamentos } from "@/lib/dados";
import { rotuloStatus } from "@/lib/rotulos";

// Pátio do patrão (PLAN-2 M2.6/M2.7/M2.8): veículos em aberto separados em
// "OS" e "Orçamento", mais os últimos lançamentos em ordem.
export default async function PatioPatrao() {
  const [abertas, ultimos] = await Promise.all([
    listarOrdensAbertas(),
    listarUltimosLancamentos(8),
  ]);

  const paraItem = (o: (typeof abertas)[number]): ItemPatio => ({
    id: o.id,
    placa: o.placa,
    modelo: o.modelo,
    status: o.status,
    itens: o.itens.map((i) => i.nome),
    href: `/patrao/os/${o.id}`,
  });

  const os = abertas.filter((o) => o.status !== "orcamento").map(paraItem);
  const orcamentos = abertas
    .filter((o) => o.status === "orcamento")
    .map(paraItem);

  return (
    <section className="space-y-5">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Pátio
      </h1>

      <BuscaPlaca />

      <AbasPatio os={os} orcamentos={orcamentos} />

      <div className="space-y-2">
        <h2 className="font-grotesk text-titulo font-bold text-principal">
          Últimos lançamentos
        </h2>
        {ultimos.length === 0 ? (
          <EstadoVazio
            titulo="Nada lançado ainda"
            mensagem="Toque em Falar pra registrar a primeira OS."
          />
        ) : (
          <ul className="space-y-2">
            {ultimos.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/patrao/os/${o.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-linha bg-superficie px-4 py-3 outline-none transition-colors hover:border-principal focus-visible:ring-2 focus-visible:ring-principal"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-texto">
                      {o.placa} · {o.modelo}
                    </p>
                    <p className="text-legenda text-texto-secundario">
                      {o.itens.map((i) => i.nome).join(" · ") || "Sem itens"}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-fundo px-3 py-1 text-legenda font-medium text-principal">
                    {rotuloStatus[o.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
