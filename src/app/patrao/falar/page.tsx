import { TelaFalar } from "@/components/tela-falar";
import {
  lerLogoUrl,
  listarCatalogo,
  listarVariantesPorItemFuncionario,
} from "@/lib/dados";

export default async function FalarPatrao() {
  const [logoUrl, catalogoRaw, variantesPorItem] = await Promise.all([
    lerLogoUrl(),
    listarCatalogo(),
    listarVariantesPorItemFuncionario(),
  ]);
  const catalogo = catalogoRaw.map((c) => ({
    id: c.id,
    nome: c.nome,
    tipo: c.tipo,
  }));
  return (
    <TelaFalar
      logoUrl={logoUrl}
      podeEditarLogo
      catalogo={catalogo}
      variantesPorItem={variantesPorItem}
      exemplos={[
        {
          tipo: "OS",
          frase:
            "Honda CG 160, placa ABC1D23, ano 2015, 45 mil km, troquei a pastilha, 150 no crédito em 2x",
        },
        {
          tipo: "Orçamento",
          frase:
            "Orçamento: Gol placa XYZ9K88, marca Volkswagen, ano 2012, alinhamento e troca de óleo",
        },
        {
          tipo: "Lembrete",
          frase: "Me lembra amanhã às 9 de ligar pro cliente da ABC1D23",
        },
      ]}
    />
  );
}
