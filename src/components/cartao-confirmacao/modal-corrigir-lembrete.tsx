"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatarQuando } from "@/lib/datas";

export interface LembreteEdit {
  texto: string;
  quandoISO: string;
  quandoRotulo: string;
  placa: string | null;
}

/** ISO (UTC) → "YYYY-MM-DDTHH:mm" em horário de São Paulo (para o input). */
function isoParaLocalSp(iso: string): string {
  try {
    const s = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso)); // "2026-12-02 09:00"
    return s.replace(" ", "T");
  } catch {
    return "";
  }
}

/** "YYYY-MM-DDTHH:mm" (hora de São Paulo, UTC−3 fixo) → ISO (UTC). */
function localSpParaIso(local: string): string | null {
  const d = new Date(`${local}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Modal de correção do LEMBRETE (PLAN-2 M4/M4.5): edita o texto, a data/hora e
 * a placa sem apagar o que a IA entendeu. Sem dinheiro, sem servidor — é só
 * ajustar o bloco e seguir pra "Criar lembrete".
 */
export function ModalCorrigirLembrete({
  lembrete,
  ocupado = false,
  onAplicar,
  onFechar,
}: {
  lembrete: LembreteEdit;
  ocupado?: boolean;
  onAplicar: (novo: LembreteEdit) => void;
  onFechar: () => void;
}) {
  const [texto, setTexto] = useState(lembrete.texto);
  const [quando, setQuando] = useState(isoParaLocalSp(lembrete.quandoISO));
  const [placa, setPlaca] = useState(lembrete.placa ?? "");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  function aplicar() {
    if (texto.trim() === "") return setErro("Escreva o que você quer lembrar.");
    const iso = localSpParaIso(quando);
    if (!iso) return setErro("Informe uma data e hora válidas.");
    onAplicar({
      texto: texto.trim(),
      quandoISO: iso,
      quandoRotulo: formatarQuando(iso),
      placa: placa.trim() ? placa.trim().toUpperCase() : null,
    });
  }

  const entrada =
    "h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Corrigir lembrete"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={onFechar}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-linha bg-superficie shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-linha px-5 py-4">
          <h2 className="font-grotesk text-titulo font-bold text-principal">
            Corrigir lembrete
          </h2>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="grid h-9 w-9 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <label className="block space-y-1">
            <span className="block text-legenda font-medium text-texto">
              Lembrar de
            </span>
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={2}
              placeholder="Ex.: ligar pro cliente da ABC1D23"
              className="w-full rounded-xl border border-linha bg-superficie p-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
            />
          </label>

          <label className="block space-y-1">
            <span className="block text-legenda font-medium text-texto">
              Quando
            </span>
            <input
              type="datetime-local"
              value={quando}
              onChange={(e) => setQuando(e.target.value)}
              className={entrada}
            />
          </label>

          <label className="block space-y-1">
            <span className="block text-legenda font-medium text-texto">
              Placa (opcional)
            </span>
            <input
              value={placa}
              onChange={(e) => setPlaca(e.target.value)}
              placeholder="ABC1D23"
              className={entrada}
            />
          </label>

          {erro ? (
            <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
              {erro}
            </p>
          ) : null}
        </div>

        <div className="flex gap-2 border-t border-linha px-5 py-4">
          <Button
            variant="secundario"
            className="w-full sm:flex-1"
            onClick={onFechar}
            disabled={ocupado}
          >
            Cancelar
          </Button>
          <Button
            className="w-full sm:flex-1"
            onClick={aplicar}
            disabled={ocupado}
          >
            Aplicar
          </Button>
        </div>
      </div>
    </div>
  );
}
