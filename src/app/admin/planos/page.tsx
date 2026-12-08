import { GerenciarCupons } from "@/components/admin/gerenciar-cupons";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { lerPlanosAdmin } from "@/lib/dados/admin";

export default async function PlanosAdmin() {
  const { planos, cupons, precoFundadorCentavos } = await lerPlanosAdmin();

  return (
    <section className="space-y-6">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Planos
      </h1>

      <div className="grid gap-3 sm:grid-cols-3">
        {planos.map((p) => (
          <Cartao key={p.nome}>
            <CartaoTitulo>{p.nome}</CartaoTitulo>
            <p>
              <ValorReais
                centavos={p.precoCentavos}
                tamanho="titulo"
                className="text-texto"
              />
              <span className="text-corpo text-texto-secundario">/mês</span>
            </p>
            <p className="mt-2 text-legenda text-texto-secundario">
              {p.descricao}
            </p>
            <p className="mt-3 text-corpo text-texto">
              <strong>{p.assinantes}</strong> assinando
            </p>
          </Cartao>
        ))}
      </div>

      <Cartao>
        <CartaoTitulo>Preço de fundador</CartaoTitulo>
        <p>
          <ValorReais
            centavos={precoFundadorCentavos}
            tamanho="titulo"
            className="text-texto"
          />
          <span className="text-corpo text-texto-secundario">/mês</span>
        </p>
        <p className="mt-1 text-legenda text-texto-secundario">
          Referência do preço especial das primeiras oficinas. Para dar esse
          desconto hoje, crie um cupom abaixo (ex.: 1º mês com desconto).
        </p>
      </Cartao>

      <GerenciarCupons cupons={cupons} />
    </section>
  );
}
