"use client";

import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Recibo de entrega (PLAN-4 Fase 4): só aparece quando a OS está ENTREGUE/paga.
 * Gera o PDF no servidor (`/api/pdf` com `recibo: true`) — só valores de venda +
 * código da peça, NUNCA custo/taxa/lucro. O funcionário também gera.
 */
export function BotaoReciboOS({ osId, placa }: { osId: string; placa: string }) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState(false);

  async function gerar() {
    setGerando(true);
    setErro(false);
    try {
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ osId, recibo: true }),
      });
      if (!res.ok) {
        setErro(true);
        setGerando(false);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `recibo-${placa || "entrega"}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setGerando(false);
    } catch {
      setErro(true);
      setGerando(false);
    }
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
