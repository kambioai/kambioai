"use client";

import { useState } from "react";
import Link from "next/link";
import { Car } from "lucide-react";

import { Cartao } from "@/components/ui/cartao";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { rotuloStatus } from "@/lib/rotulos";
import { cn } from "@/lib/utils";
import type { StatusOS } from "@/types";

export interface ItemPatio {
  id: string;
  placa: string;
  modelo: string;
  status: StatusOS;
  itens: string[];
  autor?: string;
  /** Se informado, o cartão vira link (patrão → detalhe da OS). */
  href?: string;
}

type Aba = "os" | "orcamento";

/**
 * Pátio com duas abas (PLAN-2 M2.8): "OS" (serviços em andamento) e
 * "Orçamento" (ainda não aprovados). A IA já roteia pelo status ao registrar,
 * então aqui é só separar e mostrar cada um na sua aba, em ordem.
 */
export function AbasPatio({
  os,
  orcamentos,
}: {
  os: ItemPatio[];
  orcamentos: ItemPatio[];
}) {
  const [aba, setAba] = useState<Aba>("os");
  const lista = aba === "os" ? os : orcamentos;

  return (
    <div className="space-y-4">
      <div
        className="flex gap-2"
        role="tablist"
        aria-label="Pátio: OS e Orçamento"
      >
        <BotaoAba
          ativo={aba === "os"}
          onClick={() => setAba("os")}
          rotulo="OS"
          contagem={os.length}
        />
        <BotaoAba
          ativo={aba === "orcamento"}
          onClick={() => setAba("orcamento")}
          rotulo="Orçamento"
          contagem={orcamentos.length}
        />
      </div>

      {lista.length === 0 ? (
        <EstadoVazio
          titulo={aba === "os" ? "Nenhuma OS aberta" : "Nenhum orçamento"}
          mensagem={
            aba === "os"
              ? "Toque em Falar pra registrar um serviço."
              : "Toque em Falar pra registrar um orçamento."
          }
          icone={Car}
        />
      ) : (
        <ul className="space-y-3">
          {lista.map((item) => (
            <li key={item.id}>
              <CartaoPatio item={item} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BotaoAba({
  ativo,
  onClick,
  rotulo,
  contagem,
}: {
  ativo: boolean;
  onClick: () => void;
  rotulo: string;
  contagem: number;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativo}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 rounded-full px-4 py-2 text-corpo font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-principal",
        ativo
          ? "bg-principal text-white"
          : "border border-linha bg-superficie text-texto-secundario hover:text-principal",
      )}
    >
      {rotulo}
      <span
        className={cn(
          "grid h-5 min-w-5 place-items-center rounded-full px-1 text-legenda font-bold",
          ativo ? "bg-white/20 text-white" : "bg-fundo text-texto-secundario",
        )}
      >
        {contagem}
      </span>
    </button>
  );
}

function CartaoPatio({ item }: { item: ItemPatio }) {
  const corpo = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-texto">
            {item.placa} · {item.modelo}
          </p>
          {item.autor ? (
            <p className="text-legenda text-texto-secundario">
              Registrado por {item.autor}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 rounded-full bg-fundo px-3 py-1 text-legenda font-medium text-principal">
          {rotuloStatus[item.status]}
        </span>
      </div>
      <p className="text-corpo text-texto">
        {item.itens.join(" · ") || "Sem itens"}
      </p>
    </>
  );

  if (item.href) {
    return (
      <Link
        href={item.href}
        className="block space-y-2 rounded-2xl border border-linha bg-superficie p-4 outline-none transition-colors hover:border-principal focus-visible:ring-2 focus-visible:ring-principal"
      >
        {corpo}
      </Link>
    );
  }
  return <Cartao className="space-y-2">{corpo}</Cartao>;
}
