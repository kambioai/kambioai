import { PainelFechamento } from "@/components/fechamento/painel-fechamento";
import { lerContasDoMes, lerFechamentoHoje, listarFechamentos } from "@/lib/dados";

export default async function Fechamento() {
  const [fechamento, contas, historico] = await Promise.all([
    lerFechamentoHoje(),
    lerContasDoMes(),
    listarFechamentos(),
  ]);

  return (
    <section className="space-y-5">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Fechamento
      </h1>

      <PainelFechamento
        fechamento={fechamento}
        contas={contas}
        historico={historico}
      />
    </section>
  );
}
