"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PlugZap, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { desconectarBling } from "@/server/fiscal";

// PLAN-10 Fase 4 — Card "Conectar com Bling" (o caminho fácil). Conectado = o
// provedor da oficina é "bling". O OAuth acontece na rota /api/fiscal/bling/*;
// aqui só mandamos o gestor pra lá e mostramos o estado. Desconectar volta pro
// canal "aberto" (integração própria).
export function ConectarBling({ conectado }: { conectado: boolean }) {
  const router = useRouter();
  const resultado = useSearchParams().get("bling"); // "conectado" | "erro" | null
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function desconectar() {
    if (
      !window.confirm(
        "Desconectar a Bling? As OS entregues deixam de virar nota até você reconectar.",
      )
    ) {
      return;
    }
    setErro(null);
    iniciar(async () => {
      const r = await desconectarBling();
      if (!r.ok) {
        setErro(r.erro);
        return;
      }
      router.refresh();
    });
  }

  return (
    <Cartao>
      <CartaoTitulo>Conectar com a Bling</CartaoTitulo>
      <p className="mt-1 text-legenda text-texto-secundario">
        O jeito fácil: o Kambio envia os dados da OS pronta (só valores de venda)
        e a <strong className="text-texto">Bling emite</strong> a nota, na conta
        da sua oficina. É um clique — você autoriza na tela da Bling.
      </p>

      {resultado === "conectado" ? (
        <p className="mt-3 rounded-xl bg-confirmado/10 px-3 py-2 text-legenda text-confirmado">
          Bling conectada com sucesso.
        </p>
      ) : null}
      {resultado === "erro" ? (
        <p className="mt-3 rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          Não deu pra conectar com a Bling. Tente de novo.
        </p>
      ) : null}
      {erro ? (
        <p className="mt-3 rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}

      {conectado ? (
        <div className="mt-3 space-y-3">
          <p className="flex items-center gap-2 text-corpo text-texto">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-confirmado"
              aria-hidden="true"
            />
            Conectada — as notas das OS entregues saem pela Bling.
          </p>
          <Button variant="secundario" onClick={desconectar} disabled={pendente}>
            {pendente ? "Desconectando…" : "Desconectar"}
          </Button>
        </div>
      ) : (
        <Button asChild className="mt-3">
          <a href="/api/fiscal/bling/conectar">
            <PlugZap className="h-4 w-4" aria-hidden="true" />
            Conectar com a Bling
          </a>
        </Button>
      )}
    </Cartao>
  );
}
