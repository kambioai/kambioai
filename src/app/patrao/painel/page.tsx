import { Package, TriangleAlert } from "lucide-react";

import { BuscaPlaca } from "@/components/busca-placa";
import { FiltrosPeriodo } from "@/components/filtros-periodo";
import { GraficoLucro } from "@/components/grafico-lucro";
import { BlocoMeta } from "@/components/painel/bloco-meta";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import {
  lerMetaMes,
  lerResumoPainel,
  listarAlertas,
  listarLucroPorDia,
  periodos,
  type FaixaData,
  type Periodo,
} from "@/lib/dados";

export default async function Painel({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; de?: string; ate?: string }>;
}) {
  const sp = await searchParams;
  // M2.9: o padrão é "Hoje" (não mais 7 dias).
  const ehPersonalizado = sp.periodo === "personalizado" && !!sp.de && !!sp.ate;
  const periodo: Periodo = ehPersonalizado
    ? "personalizado"
    : periodos.some((p) => p.chave === sp.periodo)
      ? (sp.periodo as Periodo)
      : "hoje";
  const faixa: FaixaData | undefined = ehPersonalizado
    ? { de: sp.de as string, ate: sp.ate as string }
    : undefined;

  const [resumo, lucroDia, alertas, meta] = await Promise.all([
    lerResumoPainel(periodo, faixa),
    listarLucroPorDia(),
    listarAlertas(),
    lerMetaMes(periodo, faixa),
  ]);

  return (
    <section className="space-y-5">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Painel
      </h1>

      <BuscaPlaca />
      <FiltrosPeriodo
        atual={periodo}
        base="/patrao/painel"
        de={faixa?.de}
        ate={faixa?.ate}
      />

      <Cartao variante="lucro">
        <CartaoTitulo className="text-white/80">Lucro no período</CartaoTitulo>
        <ValorReais centavos={resumo.lucroCentavos} tamanho="painel" />
      </Cartao>

      <BlocoMeta meta={meta} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Numero rotulo="Entrou" centavos={resumo.faturamentoCentavos} />
        <Numero rotulo="Custos" centavos={resumo.custosCentavos} />
        <Numero rotulo="Taxas" centavos={resumo.taxasCentavos} />
        <Cartao className="overflow-hidden">
          <CartaoTitulo>OS pagas</CartaoTitulo>
          <p className="truncate font-grotesk text-[clamp(1rem,4.8vw,1.5rem)] font-bold leading-tight text-principal">
            {resumo.numeroOS}
          </p>
        </Cartao>
      </div>

      <Cartao>
        <CartaoTitulo>Lucro por dia (últimos 7 dias)</CartaoTitulo>
        <GraficoLucro dados={lucroDia} />
      </Cartao>

      {/* Alertas */}
      <div className="space-y-2">
        <h2 className="font-grotesk text-titulo font-bold text-principal">
          Alertas
        </h2>
        {alertas.length === 0 ? (
          <EstadoVazio titulo="Sem alertas" mensagem="Tudo em dia por aqui." />
        ) : (
          <ul className="space-y-2">
            {alertas.map((a, i) => (
              <li
                key={i}
                className="flex items-center gap-3 rounded-xl bg-atencao-fundo px-4 py-3 text-corpo text-atencao"
              >
                {a.tipo === "estoque" ? (
                  <Package className="h-5 w-5 shrink-0" aria-hidden="true" />
                ) : (
                  <TriangleAlert
                    className="h-5 w-5 shrink-0"
                    aria-hidden="true"
                  />
                )}
                {a.texto}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Numero({ rotulo, centavos }: { rotulo: string; centavos: number }) {
  return (
    <Cartao className="overflow-hidden">
      <CartaoTitulo>{rotulo}</CartaoTitulo>
      {/* Tamanho responsivo (clamp) + truncate: números grandes (6-7+ dígitos)
          encolhem e nunca passam da borda do card. */}
      <ValorReais
        centavos={centavos}
        className="block truncate font-grotesk text-[clamp(1rem,4.8vw,1.5rem)] font-bold leading-tight text-principal"
      />
    </Cartao>
  );
}
