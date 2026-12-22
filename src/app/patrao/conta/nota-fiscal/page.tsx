import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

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

      <NotaFiscalConfig inicial={inicial} />

      <DocumentacaoApiFiscal
        baseUrl={process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}
      />
    </section>
  );
}
