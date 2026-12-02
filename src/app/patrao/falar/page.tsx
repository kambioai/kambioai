import { TelaFalar } from "@/components/tela-falar";

export default function FalarPatrao() {
  return (
    <TelaFalar
      exemplos={[
        {
          tipo: "OS",
          frase: "Honda CG placa ABC1D23, troquei a pastilha, 150 no crédito em 2x",
        },
        {
          tipo: "Orçamento",
          frase: "Orçamento pro Gol placa XYZ9K88: alinhamento e troca de óleo",
        },
        {
          tipo: "Lembrete",
          frase: "Me lembra amanhã às 9 de ligar pro cliente da ABC1D23",
        },
      ]}
    />
  );
}
