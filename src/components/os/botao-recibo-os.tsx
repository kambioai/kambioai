"use client";

import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { baixarPdf } from "@/lib/pdf/baixar";

/**
 * Recibo de entrega (PLAN-4 Fase 4): só aparece quando a OS está ENTREGUE/paga.
 * Gera o PDF no servidor (`/api/pdf` com `recibo: true`) — só valores de venda +
 * código da peça, NUNCA custo/taxa/lucro. O funcionário também gera.
 */
export function BotaoReciboOS({ osId }: { osId: string }) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState(false);

  async function gerar() {
    setGerando(true);
    setErro(!(await baixarPdf({ osId, recibo: true })));
    setGerando(false);
  }

  return (
    <Button
      variant="secundario"
      className="w-full"
      onClick={gerar}
      disabled={gerando}
    >
      {gerando ? (
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
      ) : (
        <FileText className="h-5 w-5" aria-hidden="true" />
      )}
      {erro
        ? "Erro — tentar de novo"
        : gerando
          ? "Gerando..."
          : "Recibo de entrega"}
    </Button>
  );
}
