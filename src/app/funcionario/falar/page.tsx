import { TelaFalar } from "@/components/tela-falar";
import {
  listarCatalogoFuncionario,
  listarVariantesPorItemFuncionario,
} from "@/lib/dados";

// O funcionário não gerencia a logo (CLAUDE.md §11) — por isso `logoUrl={null}`
// e `podeEditarLogo` fica desligado. A logo que o patrão subiu continua saindo
// no PDF que o funcionário gera (o /api/pdf lê a logo da empresa).
export default async function FalarFuncionario() {
  const [catalogoRaw, variantesPorItem] = await Promise.all([
    listarCatalogoFuncionario(),
    listarVariantesPorItemFuncionario(),
  ]);
  const catalogo = catalogoRaw.map((c) => ({
    id: c.id,
    nome: c.nome,
    tipo: c.tipo,
  }));
  return (
    <TelaFalar
      logoUrl={null}
      catalogo={catalogo}
      variantesPorItem={variantesPorItem}
      exemplos={[
        {
          tipo: "OS",
          frase:
            "Yamaha Fazer placa XYZ9K88, ano 2019, 30 mil km, troquei o óleo e a vela",
        },
        {
          tipo: "Orçamento",
          frase:
            "Orçamento: Honda placa ABC1D23, ano 2018, troca de kit relação",
        },
        {
          tipo: "Lembrete",
          frase: "Me lembra sexta de avisar o cliente da XYZ9K88",
        },
      ]}
    />
  );
}
