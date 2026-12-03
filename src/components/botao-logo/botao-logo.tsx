"use client";

import { useRef, useState } from "react";
import { ImageIcon, X } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Logo da oficina (PLAN-3 Fase 7). Botão ao lado de "Prefiro digitar" que abre
 * um modal pra enviar/trocar/excluir um PNG. A logo vai no PDF do orçamento/OS.
 */
export function BotaoLogo({ logoUrlInicial }: { logoUrlInicial: string | null }) {
  const [aberto, setAberto] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(logoUrlInicial);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function enviar(file: File) {
    setOcupado(true);
    setErro(null);
    try {
      const fd = new FormData();
      fd.append("logo", file);
      const res = await fetch("/api/logo", { method: "POST", body: fd });
      const json = await res.json();
      setOcupado(false);
      if (!res.ok) return setErro(json.erro ?? "Não consegui enviar.");
      // cache-buster pra a miniatura atualizar na hora.
      setLogoUrl(`${json.url}?t=${Date.now()}`);
    } catch {
      setOcupado(false);
      setErro("Falha de conexão. Tente de novo.");
    }
  }

  async function excluir() {
    setOcupado(true);
    setErro(null);
    try {
      const res = await fetch("/api/logo", { method: "DELETE" });
      setOcupado(false);
      if (!res.ok) return setErro("Não consegui excluir a logo.");
      setLogoUrl(null);
    } catch {
      setOcupado(false);
      setErro("Falha de conexão. Tente de novo.");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErro(null);
          setAberto(true);
        }}
        className="inline-flex items-center gap-2 text-corpo font-medium text-principal outline-none hover:underline focus-visible:underline"
      >
        <ImageIcon className="h-5 w-5" aria-hidden="true" />
        {logoUrl ? "Logo da oficina" : "Adicionar logo"}
      </button>

      {aberto ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Logo da oficina"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={() => setAberto(false)}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-2xl border border-linha bg-superficie p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-grotesk text-titulo font-bold text-principal">
                Logo da oficina
              </h2>
              <button
                type="button"
                onClick={() => setAberto(false)}
                aria-label="Fechar"
                className="grid h-9 w-9 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-legenda text-texto-secundario">
              Ela aparece no PDF do orçamento/OS. Envie um PNG (fundo
              transparente fica melhor). Máximo 2 MB.
            </p>

            {erro ? (
              <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
                {erro}
              </p>
            ) : null}

            {logoUrl ? (
              <div className="grid place-items-center rounded-xl border border-linha bg-fundo p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt="Logo da oficina"
                  className="max-h-24 object-contain"
                />
              </div>
            ) : (
              <div className="grid place-items-center rounded-xl border border-dashed border-linha bg-fundo p-6 text-legenda text-texto-secundario">
                Nenhuma logo ainda
              </div>
            )}

            <input
              ref={inputRef}
              type="file"
              accept="image/png"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) enviar(f);
                e.target.value = "";
              }}
            />

            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={() => inputRef.current?.click()}
                disabled={ocupado}
              >
                {ocupado ? "Enviando..." : logoUrl ? "Trocar" : "Escolher PNG"}
              </Button>
              {logoUrl ? (
                <Button
                  variant="secundario"
                  className="flex-1 text-erro"
                  onClick={excluir}
                  disabled={ocupado}
                >
                  Excluir
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
