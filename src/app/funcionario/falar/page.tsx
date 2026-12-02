import { TelaFalar } from "@/components/tela-falar";

export default function FalarFuncionario() {
  return (
    <TelaFalar
      exemplos={[
        {
          tipo: "OS",
          frase: "Yamaha placa XYZ9K88, troquei o óleo e a vela",
        },
        {
          tipo: "Orçamento",
          frase: "Orçamento pra Honda placa ABC1D23: troca de kit relação",
        },
        {
          tipo: "Lembrete",
          frase: "Me lembra sexta de avisar o cliente da XYZ9K88",
        },
      ]}
    />
  );
}
