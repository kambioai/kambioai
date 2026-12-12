import { CartaoEstatistica } from "@/components/admin/cartao-estatistica";
import { GraficoMrr } from "@/components/admin/grafico-mrr";
import { FiltrosPeriodo } from "@/components/filtros-periodo";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { lerVisaoGeralAdmin } from "@/lib/dados/admin";
import { periodos, type FaixaData, type Periodo } from "@/lib/periodo";

/** Churn em texto pt-BR: "0%" quando não há cancelamento; senão com 1 casa. */
function rotuloChurn(churn: number): string {
  if (churn <= 0) return "0%";
  return `${(churn * 100).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  })}%`;
}

export default async function VisaoGeralAdmin({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; de?: string; ate?: string }>;
}) {
  const sp = await searchParams;
  // Padrão "Este mês": as métricas do admin (MRR, custo de IA, churn) são
  // mensais por natureza.
  const ehPersonalizado = sp.periodo === "personalizado" && !!sp.de && !!sp.ate;
  const periodo: Periodo = ehPersonalizado
    ? "personalizado"
    : periodos.some((p) => p.chave === sp.periodo)
      ? (sp.periodo as Periodo)
      : "este_mes";
  const faixa: FaixaData | undefined = ehPersonalizado
    ? { de: sp.de as string, ate: sp.ate as string }
    : undefined;

  const dados = await lerVisaoGeralAdmin(periodo, faixa);

  const legendaChurn =
    dados.canceladosNoPeriodo === 0
      ? "Nenhum cancelamento no período"
      : `${dados.canceladosNoPeriodo} ${
          dados.canceladosNoPeriodo === 1
            ? "cliente cancelou"
            : "clientes cancelaram"
        } no período`;

  return (
    <section className="space-y-6">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Visão geral
      </h1>

      <FiltrosPeriodo
        atual={periodo}
        base="/admin/visao-geral"
        de={faixa?.de}
        ate={faixa?.ate}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <CartaoEstatistica
          rotulo="Receita recorrente (MRR)"
          valor={<ValorReais centavos={dados.mrrCentavos} tamanho="painel" />}
          legenda="Assinaturas ativas agora"
          variante="lucro"
        />
        <CartaoEstatistica
          rotulo="Empresas ativas"
          valor={`${dados.ativas}`}
          legenda={`de ${dados.totalEmpresas} no total (agora)`}
        />
        <CartaoEstatistica
          rotulo="Custo de IA"
          valor={
            <ValorReais
              centavos={dados.custoIaPeriodoCentavos}
              tamanho="painel"
            />
          }
          legenda="No período selecionado"
        />
        <CartaoEstatistica
          rotulo="Margem (MRR − IA)"
          valor={<ValorReais centavos={dados.margemCentavos} tamanho="painel" />}
          legenda="Antes dos demais custos"
        />
        <CartaoEstatistica
          rotulo="Taxa de churn"
          valor={rotuloChurn(dados.churn)}
          legenda={legendaChurn}
        />
      </div>

      <Cartao className="bg-fundo">
        <p className="text-legenda text-texto-secundario">
          <span className="font-medium text-texto">
            As métricas contam só clientes pagantes
          </span>{" "}
          — a conta de cortesia (acesso livre) e contas sem dono ficam de fora,
          pra não inflar a receita. O{" "}
          <span className="font-medium text-texto">filtro de período</span> muda
          o <span className="font-medium text-texto">Custo de IA</span> e a{" "}
          <span className="font-medium text-texto">Taxa de churn</span> (quantos
          cancelaram no período, pelos cancelamentos confirmados pela Stripe). O{" "}
          <span className="font-medium text-texto">MRR</span> e as{" "}
          <span className="font-medium text-texto">empresas ativas</span> são
          sempre a foto de agora — não há histórico pra reconstruir o MRR de uma
          data passada.
        </p>
      </Cartao>

      <Cartao>
        <CartaoTitulo>Receita recorrente por mês</CartaoTitulo>
        <GraficoMrr dados={dados.mrrPorMes} />
      </Cartao>
    </section>
  );
}
