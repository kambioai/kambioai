import { EstoqueFuncionario } from "@/components/estoque-funcionario";
import {
  lerSkuAtivo,
  listarCatalogoFuncionario,
  listarVariantesPorItemFuncionario,
} from "@/lib/dados";

// Consulta de estoque do funcionário: só quantidade e preço de venda, sem custo
// nem lucro. Com o SKU ligado (configurado pelo patrão), ele também cadastra a
// peça por carro/ano — código, preço de venda e estoque, nunca custo (§11).
export default async function EstoqueFuncionarioPage() {
  const [itens, skuAtivo, variantesPorItem] = await Promise.all([
    listarCatalogoFuncionario(),
    lerSkuAtivo(),
    listarVariantesPorItemFuncionario(),
  ]);

  return (
    <section className="space-y-5">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Estoque
      </h1>
      <p className="text-corpo text-texto-secundario">
        Veja o que tem e o preço de venda. Faltando algo? Toque em “Avisar
        falta”.
      </p>
      <EstoqueFuncionario
        itens={itens}
        skuAtivo={skuAtivo}
        variantesPorItem={variantesPorItem}
      />
    </section>
  );
}
