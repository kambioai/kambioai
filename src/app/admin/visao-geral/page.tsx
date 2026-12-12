import { CartaoEstatistica } from "@/components/admin/cartao-estatistica";
import { GraficoMrr } from "@/components/admin/grafico-mrr";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { lerVisaoGeralAdmin } from "@/lib/dados/admin";

/** Churn em texto pt-BR: "0%" quando não há cancelamento; senão com 1 casa. */
function rotuloChurn(churn: number): string {
  if (churn <= 0) return "0%";
  return `${(churn * 100).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  })}%`;
}

export default async function VisaoGeralAdmin() {
  const dados = await lerVisaoGeralAdmin();

  const legendaChurn =
    dados.canceladosNoMes === 0
      ? "Nenhum cancelamento este mês"
      : `${dados.canceladosNoMes} ${
          dados.canceladosNoMes === 1 ? "cliente cancelou" : "clientes cancelaram"
        } este mês`;

  return (
    <section className="space-y-6">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Visão geral
      </h1>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <CartaoEstatistica
          rotulo="Receita recorrente (MRR)"
          valor={<ValorReais centavos={dados.mrrCentavos} tamanho="painel" />}
          legenda="Assinaturas ativas"
          variante="lucro"
        />
        <CartaoEstatistica
          rotulo="Empresas ativas"
          valor={`${dados.ativas}`}
          legenda={`de ${dados.totalEmpresas} no total`}
        />
        <CartaoEstatistica
          rotulo="Custo de IA / mês"
          valor={
            <ValorReais centavos={dados.custoIaMesCentavos} tamanho="painel" />
          }
          legenda="Soma dos clientes pagantes"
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
          pra não inflar a receita.{" "}
          <span className="font-medium text-texto">A taxa de churn</span> é
          quantos clientes cancelaram neste mês dividido pelos que estavam ativos
          no começo do mês. Vem dos cancelamentos confirmados pela Stripe; quanto
          menor, melhor.
        </p>
      </Cartao>

      <Cartao>
        <CartaoTitulo>Receita recorrente por mês</CartaoTitulo>
        <GraficoMrr dados={dados.mrrPorMes} />
      </Cartao>
    </section>
  );
}
