"use client";

import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";

import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import type { Aviso } from "@/lib/dados";

const CHAVE = "kambio_avisos_vistos";

function lerVistos(): Set<string> {
  try {
    const cru = localStorage.getItem(CHAVE);
    if (!cru) return new Set();
    return new Set(JSON.parse(cru) as string[]);
  } catch {
    return new Set();
  }
}

function salvarVistos(ids: string[]): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(ids));
  } catch {
    // Sem localStorage (aba privada/bloqueado): o sino segue funcionando.
  }
}

function quando(dias: number): string {
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

/** Sino de avisos do admin (PLAN-2 M2.4). O não-lido é por dispositivo. */
export function SinoComunicados({ avisos }: { avisos: Aviso[] }) {
  const [aberto, setAberto] = useState(false);
  const [naoLidos, setNaoLidos] = useState(0);
  const painelRef = useRef<HTMLDivElement>(null);

  // Conta os não lidos só no cliente (localStorage não existe no servidor).
  useEffect(() => {
    const vistos = lerVistos();
    setNaoLidos(avisos.filter((a) => !vistos.has(a.id)).length);
  }, [avisos]);

  // Fecha ao clicar fora ou apertar Esc.
  useEffect(() => {
    if (!aberto) return;
    function onClique(e: MouseEvent) {
      if (painelRef.current && !painelRef.current.contains(e.target as Node)) {
        setAberto(false);
      }
    }
    function onTecla(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", onClique);
    document.addEventListener("keydown", onTecla);
    return () => {
      document.removeEventListener("mousedown", onClique);
      document.removeEventListener("keydown", onTecla);
    };
  }, [aberto]);

  function alternar() {
    const abrindo = !aberto;
    setAberto(abrindo);
    if (abrindo) {
      // Abriu = leu tudo: zera o badge e guarda os ids vistos.
      salvarVistos(avisos.map((a) => a.id));
      setNaoLidos(0);
    }
  }

  return (
    <div className="relative" ref={painelRef}>
      <button
        type="button"
        onClick={alternar}
        aria-label={
          naoLidos > 0 ? `Avisos (${naoLidos} não lidos)` : "Avisos"
        }
        aria-expanded={aberto}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-linha text-texto-secundario outline-none transition-colors hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
      >
        <Bell className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        {naoLidos > 0 ? (
          <span
            className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-destaque px-1 text-[11px] font-bold text-white"
            aria-hidden="true"
          >
            {naoLidos > 9 ? "9+" : naoLidos}
          </span>
        ) : null}
      </button>

      {aberto ? (
        <div
          role="dialog"
          aria-label="Avisos"
          // Celular: painel fixo enquadrado na tela (16px de cada lado), logo
          // abaixo do topo — o `right-0` ancorado no sino (ícone do meio) fazia
          // vazar pra esquerda. Computador (sm+): volta a ser um dropdown do sino.
          className="fixed inset-x-4 top-[3.75rem] z-50 overflow-hidden rounded-2xl border border-linha bg-superficie shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-80 sm:max-w-[calc(100vw-2rem)]"
        >
          <div className="border-b border-linha px-4 py-3">
            <p className="font-grotesk font-bold text-principal">Avisos</p>
          </div>
          {avisos.length === 0 ? (
            <div className="p-4">
              <EstadoVazio
                titulo="Nenhum aviso"
                mensagem="Comunicados da Kambio aparecem aqui."
              />
            </div>
          ) : (
            <ul className="max-h-96 divide-y divide-linha overflow-y-auto">
              {avisos.map((a) => (
                <li key={a.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-texto">{a.titulo}</p>
                    <span className="shrink-0 text-legenda text-texto-secundario">
                      {quando(a.diasAtras)}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-legenda text-texto-secundario">
                    {a.corpo}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
