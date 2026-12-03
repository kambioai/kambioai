"use client";

import { useState } from "react";
import Link from "next/link";
import { Car, ListFilter } from "lucide-react";

import { Cartao } from "@/components/ui/cartao";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { classeStatus, rotuloStatus } from "@/lib/rotulos";
import { cn } from "@/lib/utils";
import type { StatusOS } from "@/types";

export interface ItemPatio {
  id: string;
  placa: string;
  modelo: string;
  status: StatusOS;
  itens: string[];
  autor?: string;
  /** Data de criação formatada (DD/MM/AAAA) — tag "Criada em". */
  criadoEm?: string;
  /** Se informado, o cartão vira link (patrão → detalhe da OS). */
  href?: string;
}

type Aba = "os" | "orcamento";
type FiltroOS = "andamento" | StatusOS;

// "Em andamento" = as OS ativas (padrão do Pátio). O filtro permite puxar um
// status específico, inclusive os terminais (entregue/cancelada).
const ATIVOS: StatusOS[] = ["em_servico", "aguardando_peca", "pronto"];

const OPCOES_FILTRO: { v: FiltroOS; rotulo: string }[] = [
  { v: "andamento", rotulo: "Em andamento" },
  { v: "em_servico", rotulo: "Em serviço" },
  { v: "aguardando_peca", rotulo: "Aguardando peça" },
  { v: "pronto", rotulo: "Pronto" },
  { v: "entregue", rotulo: "Entregue" },
  { v: "cancelado", rotulo: "Cancelada" },
];

/**
 * Pátio com duas abas (PLAN-2 M2.8): "OS" e "Orçamento". A IA roteia pelo status
 * ao registrar. PLAN-3 Fase 3: cada cartão mostra autor + "Criada em", a tag tem
 * cor por status, e a aba OS ganha um filtro por status (#3.5).
 */
export function AbasPatio({
  os,
  orcamentos,
}: {
  os: ItemPatio[];
  orcamentos: ItemPatio[];
}) {
  const [aba, setAba] = useState<Aba>("os");
  const [filtro, setFiltro] = useState<FiltroOS>("andamento");
  const [filtroAberto, setFiltroAberto] = useState(false);

  const osMostrados =
    filtro === "andamento"
      ? os.filter((o) => ATIVOS.includes(o.status))
      : os.filter((o) => o.status === filtro);

  const lista = aba === "os" ? osMostrados : orcamentos;
  const rotuloFiltro =
    OPCOES_FILTRO.find((o) => o.v === filtro)?.rotulo ?? "Em andamento";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div
          className="flex gap-2"
          role="tablist"
          aria-label="Pátio: OS e Orçamento"
        >
          <BotaoAba
            ativo={aba === "os"}
            onClick={() => setAba("os")}
            rotulo="OS"
            contagem={osMostrados.length}
          />
          <BotaoAba
            ativo={aba === "orcamento"}
            onClick={() => setAba("orcamento")}
            rotulo="Orçamento"
            contagem={orcamentos.length}
          />
        </div>

        {aba === "os" ? (
          <div className="relative ml-auto">
            <button
              type="button"
              onClick={() => setFiltroAberto((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={filtroAberto}
              aria-label="Filtrar OS por status"
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-2 text-legenda font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-principal",
                filtro === "andamento"
                  ? "border-linha bg-superficie text-texto-secundario hover:text-principal"
                  : "border-principal bg-principal/5 text-principal",
              )}
            >
              <ListFilter className="h-4 w-4" aria-hidden="true" />
              {rotuloFiltro}
            </button>

            {filtroAberto ? (
              <>
                <button
                  type="button"
                  aria-hidden="true"
                  tabIndex={-1}
                  onClick={() => setFiltroAberto(false)}
                  className="fixed inset-0 z-10 cursor-default"
                />
                <ul
                  role="menu"
                  className="absolute right-0 z-20 mt-2 w-48 overflow-hidden rounded-xl border border-linha bg-superficie py-1 shadow-xl"
                >
                  {OPCOES_FILTRO.map((o) => (
                    <li key={o.v} role="none">
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={filtro === o.v}
                        onClick={() => {
                          setFiltro(o.v);
                          setFiltroAberto(false);
                        }}
                        className={cn(
                          "block w-full px-4 py-2.5 text-left text-corpo outline-none hover:bg-fundo focus-visible:bg-fundo",
                          filtro === o.v
                            ? "font-medium text-principal"
                            : "text-texto",
                        )}
                      >
                        {o.rotulo}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {lista.length === 0 ? (
        <EstadoVazio
          titulo={
            aba === "orcamento"
              ? "Nenhum orçamento"
              : filtro === "andamento"
                ? "Nenhuma OS em andamento"
                : `Nenhuma OS: ${rotuloFiltro}`
          }
          mensagem={
            aba === "os" && filtro === "andamento"
              ? "Toque em Falar pra registrar um serviço."
              : aba === "orcamento"
                ? "Toque em Falar pra registrar um orçamento."
                : "Nenhuma OS com esse status. Troque o filtro acima."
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
        <span
          className={cn(
            "shrink-0 rounded-full px-3 py-1 text-legenda font-medium",
            classeStatus[item.status],
          )}
        >
          {rotuloStatus[item.status]}
        </span>
      </div>
      <p className="text-corpo text-texto">
        {item.itens.join(" · ") || "Sem itens"}
      </p>
      {item.criadoEm ? (
        <p className="text-legenda text-texto-secundario">
          Criada em {item.criadoEm}
        </p>
      ) : null}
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
