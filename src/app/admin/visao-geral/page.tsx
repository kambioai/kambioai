import { CartaoEstatistica } from "@/components/admin/cartao-estatistica";
import { GraficoMrr } from "@/components/admin/grafico-mrr";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { lerVisaoGeralAdmin } from "@/lib/dados/admin";

export default async function VisaoGeralAdmin() {
  const dados = await lerVisaoGeralAdmin();

  return (
    <section className="space-y-6">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Visão geral
      </h1>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          legenda="Soma de todas as oficinas"
        />
        <CartaoEstatistica
          rotulo="Margem (MRR − IA)"
          valor={<ValorReais centavos={dados.margemCentavos} tamanho="painel" />}
          legenda="Antes dos demais custos"
        />
      </div>

      <Cartao>
        <CartaoTitulo>Receita recorrente por mês</CartaoTitulo>
        <GraficoMrr dados={dados.mrrPorMes} />
      </Cartao>
    </section>
  );
}
