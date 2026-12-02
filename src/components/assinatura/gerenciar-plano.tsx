"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownCircle, ArrowUpCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { atualizarParaPro, rebaixarParaBasico } from "@/server/assinatura";

/**
 * Troca de plano pela tela Conta (PLAN-2 Fase 11b). O plano SÓ muda aqui —
 * ativar/desativar funcionário nunca rebaixa sozinho.
 * - Básico → botão de upgrade pro PRO (libera a Equipe).
 * - PRO → downgrade pro Básico, com modal de aviso e confirmação pela
 *   palavra-chave "confirmar" (a equipe perde o acesso na hora; o histórico fica).
 */
export function GerenciarPlano({ plano }: { plano: "PRO" | "Básico" }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [palavra, setPalavra] = useState("");

  async function upgrade() {
    setErro(null);
    setOcupado(true);
    const r = await atualizarParaPro();
    setOcupado(false);
    if (!r.ok) return setErro(r.erro);
    router.refresh();
  }

  async function downgrade() {
    setErro(null);
    setOcupado(true);
    const r = await rebaixarParaBasico();
    setOcupado(false);
    if (!r.ok) {
      setConfirmando(false);
      setPalavra("");
      return setErro(r.erro);
    }
    setConfirmando(false);
    setPalavra("");
    router.refresh();
  }

  if (plano === "Básico") {
    return (
      <div className="mt-3">
        {erro ? (
          <p className="mb-2 rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
            {erro}
          </p>
        ) : null}
        <Button onClick={upgrade} disabled={ocupado} className="w-full">
          <ArrowUpCircle className="h-5 w-5" aria-hidden="true" />
          {ocupado ? "Atualizando..." : "Fazer upgrade para o PRO"}
        </Button>
        <p className="mt-2 text-legenda text-texto-secundario">
          O PRO libera a seção Equipe (2 funcionários inclusos; a mais por R$
          29,90/mês cada). A diferença entra proporcional no cartão.
        </p>
      </div>
    );
  }

  // PRO
  return (
    <div className="mt-3">
      {erro ? (
        <p className="mb-2 rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}
      <Button
        variant="secundario"
        onClick={() => setConfirmando(true)}
        disabled={ocupado}
        className="w-full"
      >
        <ArrowDownCircle className="h-5 w-5" aria-hidden="true" />
        Fazer downgrade para o Básico
      </Button>

      {confirmando ? (
        <ModalDowngrade
          ocupado={ocupado}
          palavra={palavra}
          onPalavra={setPalavra}
          onConfirmar={downgrade}
          onCancelar={() => {
            setConfirmando(false);
            setPalavra("");
          }}
        />
      ) : null}
    </div>
  );
}

function ModalDowngrade({
  ocupado,
  palavra,
  onPalavra,
  onConfirmar,
  onCancelar,
}: {
  ocupado: boolean;
  palavra: string;
  onPalavra: (v: string) => void;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") onCancelar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onCancelar]);

  const liberado = palavra.trim().toLowerCase() === "confirmar";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fazer downgrade para o Básico"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={onCancelar}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-linha bg-superficie p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-grotesk text-titulo font-bold text-principal">
          Voltar para o Básico?
        </h2>
        <p className="mt-2 text-corpo text-texto-secundario">
          Toda a sua equipe perde o acesso na hora. O histórico deles fica salvo
          — no app de cada um e nos lançamentos do Pátio. Você pode voltar pro
          PRO quando quiser.
        </p>
        <label className="mt-4 block space-y-1.5">
          <span className="block text-legenda font-medium text-texto">
            Para confirmar, digite{" "}
            <span className="font-grotesk font-bold text-principal">
              confirmar
            </span>
          </span>
          <input
            value={palavra}
            onChange={(e) => onPalavra(e.target.value)}
            autoFocus
            autoComplete="off"
            placeholder="confirmar"
            className="h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-erro"
          />
        </label>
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
            className="flex-1 bg-erro hover:bg-erro/90 focus-visible:ring-erro"
            onClick={onConfirmar}
            disabled={ocupado || !liberado}
          >
            {ocupado ? "..." : "Fazer downgrade"}
          </Button>
        </div>
      </div>
    </div>
  );
}
