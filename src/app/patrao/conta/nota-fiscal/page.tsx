import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { ConectarBling } from "@/components/conta/conectar-bling";
import { DocumentacaoApiFiscal } from "@/components/conta/documentacao-api-fiscal";
import { NotaFiscalConfig } from "@/components/conta/nota-fiscal-config";
import { lerConfigFiscal } from "@/lib/fiscal/dados";
import { membroAtual } from "@/lib/permissoes";

// PLAN-9 Fase 3 — Tela de configuração da nota fiscal. Aberta pelo card
// "Nota fiscal" da Conta. Só GESTOR (patrão/gerente) — a RLS repete no banco.
export default async function NotaFiscalPage() {
  const membro = await membroAtual();
  if (!membro || (membro.papel !== "patrao" && membro.papel !== "gerente")) {
    redirect("/patrao/conta");
  }

  const inicial = await lerConfigFiscal();

  return (
    <section className="space-y-5">
      <Link
        href="/patrao/conta"
        className="inline-flex items-center gap-1 text-legenda text-texto-secundario outline-none hover:text-principal focus-visible:text-principal"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar
      </Link>

      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Nota fiscal
      </h1>

      <p className="text-corpo text-texto-secundario">
        O Kambio <strong className="text-texto">não emite</strong> a nota — ele
        entrega os dados da OS entregue (só valores de venda) pro sistema que
        emite. Conecte a Bling num clique, ou use outro sistema pela integração
        aberta.
      </p>

      <Suspense fallback={null}>
        <ConectarBling conectado={inicial.provedor === "bling"} />
      </Suspense>

      <details className="rounded-2xl border border-linha bg-superficie">
        <summary className="cursor-pointer select-none px-4 py-3 text-corpo font-medium text-texto">
          Outro sistema (integração avançada)
        </summary>
        <div className="space-y-5 px-4 pb-4">
          <p className="text-legenda text-texto-secundario">
            Pra quem usa outro sistema de nota (ou o do contador): o Kambio
            expõe webhook + API. É técnico — feito pra quem integra o seu
            sistema, não precisa ser você.
          </p>
          <NotaFiscalConfig inicial={inicial} />
          <DocumentacaoApiFiscal
            baseUrl={process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}
          />
        </div>
      </details>
    </section>
  );
}
