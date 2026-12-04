import { GerenciarEstoque } from "@/components/estoque/gerenciar-estoque";
import { lerSkuAtivo, listarCatalogo, listarVariantesPorItem } from "@/lib/dados";

export default async function Estoque() {
  const [itens, skuAtivo, variantesPorItem] = await Promise.all([
    listarCatalogo(),
    lerSkuAtivo(),
    listarVariantesPorItem(),
  ]);

  return (
    <section className="space-y-5">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Estoque e catálogo
      </h1>
      <p className="text-corpo text-texto-secundario">
        Adicione, edite ou remova itens a qualquer momento — tudo é salvo na
        hora.
      </p>
      <GerenciarEstoque
        itens={itens}
        skuAtivo={skuAtivo}
        variantesPorItem={variantesPorItem}
      />
    </section>
  );
}
