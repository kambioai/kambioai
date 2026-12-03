import { TelaFalar } from "@/components/tela-falar";

export default function FalarFuncionario() {
  return (
    <TelaFalar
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
