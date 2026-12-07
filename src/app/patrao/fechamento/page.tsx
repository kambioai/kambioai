import { PainelFechamento } from "@/components/fechamento/painel-fechamento";
import { lerContasDoMes, lerFechamentoHoje, listarFechamentos } from "@/lib/dados";
import { membroAtual } from "@/lib/permissoes";

export default async function Fechamento() {
  const [fechamento, contas, historico, membro] = await Promise.all([
    lerFechamentoHoje(),
    lerContasDoMes(),
    listarFechamentos(),
    membroAtual(),
  ]);
  // Só o patrão edita os custos (PLAN-5 Fase 6); o gerente vê, sem o atalho.
  const podeEditarCustos = membro?.papel === "patrao";

  return (
    <section className="space-y-5">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Fechamento
      </h1>

      <PainelFechamento
        fechamento={fechamento}
        contas={contas}
        historico={historico}
        podeEditarCustos={podeEditarCustos}
      />
    </section>
  );
}
