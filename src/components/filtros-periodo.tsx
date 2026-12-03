"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";

import { Button } from "@/components/ui/button";
import { periodos, type Periodo } from "@/lib/periodo";
import { cn } from "@/lib/utils";

/**
 * Filtros de período do Painel (Hoje / Ontem / Este mês / Mês passado) + um
 * ícone de calendário pro "personalizado" (abre início e fim, economiza espaço).
 * Os fixos mudam `?periodo=`; o calendário navega com `?periodo=personalizado&de=…&ate=…`.
 */
export function FiltrosPeriodo({
  atual,
  base,
  de,
  ate,
}: {
  atual: Periodo;
  base: string;
  de?: string;
  ate?: string;
}) {
  const router = useRouter();
  const [mostrarCalendario, setMostrarCalendario] = useState(
    atual === "personalizado",
  );
  const [dataDe, setDataDe] = useState(de ?? "");
  const [dataAte, setDataAte] = useState(ate ?? "");

  function irPara(chave: Periodo) {
    if (chave === "personalizado") {
      setMostrarCalendario(true);
      return;
    }
    setMostrarCalendario(false);
    router.push(`${base}?periodo=${chave}`);
  }

  function aplicarPersonalizado() {
    if (!dataDe || !dataAte) return;
    // Garante de ≤ ate.
    const d = dataDe <= dataAte ? dataDe : dataAte;
    const a = dataDe <= dataAte ? dataAte : dataDe;
    router.push(`${base}?periodo=personalizado&de=${d}&ate=${a}`);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
        {periodos.map((p) => (
          <button
            key={p.chave}
            type="button"
            onClick={() => irPara(p.chave)}
            aria-current={atual === p.chave ? "true" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 text-legenda font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-principal",
              atual === p.chave
                ? "bg-principal text-white"
                : "border border-linha bg-superficie text-texto-secundario hover:text-principal",
            )}
          >
            {p.rotulo}
          </button>
        ))}

        {/* Calendário (personalizado) — ícone pra economizar espaço. */}
        <button
          type="button"
          onClick={() => irPara("personalizado")}
          aria-current={atual === "personalizado" ? "true" : undefined}
          aria-label="Escolher um período no calendário"
          title="Escolher no calendário"
          className={cn(
            "grid h-[30px] w-9 place-items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-principal",
            atual === "personalizado"
              ? "bg-principal text-white"
              : "border border-linha bg-superficie text-texto-secundario hover:text-principal",
          )}
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {mostrarCalendario ? (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-linha bg-superficie p-3">
          <label className="space-y-1 text-legenda font-medium text-texto">
            <span className="block">De</span>
            <input
              type="date"
              value={dataDe}
              max={dataAte || undefined}
              onChange={(e) => setDataDe(e.target.value)}
              className="h-11 rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
            />
          </label>
          <label className="space-y-1 text-legenda font-medium text-texto">
            <span className="block">Até</span>
            <input
              type="date"
              value={dataAte}
              min={dataDe || undefined}
              onChange={(e) => setDataAte(e.target.value)}
              className="h-11 rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
            />
          </label>
          <Button
            size="sm"
            onClick={aplicarPersonalizado}
            disabled={!dataDe || !dataAte}
          >
            Aplicar
          </Button>
        </div>
      ) : null}
    </div>
  );
}
