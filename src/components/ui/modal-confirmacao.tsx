"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

/**
 * Modal de confirmação do app (Regras de UX): substitui o `confirm()` do
 * navegador. Reutilizável (estoque, equipe…). Fecha no Esc, no X e no fundo.
 */
export function ModalConfirmacao({
  aberto,
  titulo,
  mensagem,
  textoConfirmar = "Confirmar",
  perigo = false,
  ocupado = false,
  onConfirmar,
  onCancelar,
}: {
  aberto: boolean;
  titulo: string;
  mensagem: string;
  textoConfirmar?: string;
  perigo?: boolean;
  ocupado?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  useEffect(() => {
    if (!aberto) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") onCancelar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto, onCancelar]);

  if (!aberto) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={onCancelar}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-linha bg-superficie p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-grotesk text-titulo font-bold text-principal">
          {titulo}
        </h2>
        <p className="mt-2 text-corpo text-texto-secundario">{mensagem}</p>
        <div className="mt-5 flex gap-2">
          <Button
            variant="secundario"
            className="flex-1"
            onClick={onCancelar}
            disabled={ocupado}
          >
            Cancelar
          </Button>
          <Button
            className={`flex-1 ${perigo ? "bg-erro hover:bg-erro/90 focus-visible:ring-erro" : ""}`}
            onClick={onConfirmar}
            disabled={ocupado}
          >
            {ocupado ? "..." : textoConfirmar}
          </Button>
        </div>
      </div>
    </div>
  );
}
