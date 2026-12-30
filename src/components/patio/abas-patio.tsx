"use client";

import { useState } from "react";
import Link from "next/link";
import { Car, FileText, ListFilter, Loader2 } from "lucide-react";

import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { rotuloNumeroOS } from "@/lib/formato";
import { classeStatus, rotuloStatus } from "@/lib/rotulos";
import { cn } from "@/lib/utils";
import type { StatusOS } from "@/types";

export interface ItemPatio {
  id: string;
  numero?: number | null;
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
  // "Stretched link" (PLAN-3 Fase 7b): o cartão todo navega pro detalhe, mas o
  // botão "Gerar PDF" fica POR CIMA (z-10) do link que cobre o cartão — assim o
  // botão não fica aninhado num <a> (HTML inválido) nem dispara a navegação.
  return (
    <div className="relative space-y-2 rounded-2xl border border-linha bg-superficie p-4 transition-colors hover:border-principal focus-within:ring-2 focus-within:ring-principal">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-texto">
            {item.placa} · {item.modelo}
          </p>
          {item.numero != null ? (
            <p className="text-legenda font-medium text-texto">
              {rotuloNumeroOS(item.numero, item.status === "orcamento")}
            </p>
          ) : null}
          {item.autor ? (
            <p className="text-legenda text-texto-secundario">
              Registrado por {item.autor}
            </p>
          ) : null}
        </div>
        {/* Tag de status e, abaixo dela, o botão de PDF — no canto superior
            direito. `relative z-10` deixa o botão clicável acima do link. */}
        <div className="relative z-10 flex shrink-0 flex-col items-end gap-2">
          <span
            className={cn(
              "rounded-full px-3 py-1 text-legenda font-medium",
              classeStatus[item.status],
            )}
          >
            {rotuloStatus[item.status]}
          </span>
          <BotaoPdfOS osId={item.id} placa={item.placa} />
        </div>
      </div>
      <p className="text-corpo text-texto">
        {item.itens.join(" · ") || "Sem itens"}
      </p>
      {item.criadoEm ? (
        <p className="text-legenda text-texto-secundario">
          Criada em {item.criadoEm}
        </p>
      ) : null}

      {item.href ? (
        <Link
          href={item.href}
          aria-label={`Abrir ${item.placa}`}
          className="absolute inset-0 z-0 rounded-2xl outline-none"
        />
      ) : null}
    </div>
  );
}

/**
 * Gera o PDF (orçamento/OS) de uma OS já salva (PLAN-3 Fase 7b). Chama
 * /api/pdf com { osId } — o servidor reconstrói e recalcula SÓ com valores de
 * venda; o funcionário lê a OS pelas views sem dinheiro. A logo da oficina sai
 * no PDF mesmo quando quem gera é o funcionário.
 */
function BotaoPdfOS({ osId, placa }: { osId: string; placa: string }) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState(false);

  async function gerar() {
    setGerando(true);
    setErro(false);
    try {
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ osId }),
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
      a.download = `${placa || "comprovante"}.pdf`;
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
    <button
      type="button"
      onClick={gerar}
      disabled={gerando}
      aria-label={`Gerar PDF de ${placa}`}
      className="inline-flex items-center gap-1.5 rounded-full border border-linha bg-superficie px-3 py-1 text-legenda font-medium text-principal outline-none transition-colors hover:border-principal hover:bg-principal/5 focus-visible:ring-2 focus-visible:ring-principal disabled:opacity-60"
    >
      {gerando ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {erro ? "Repetir" : gerando ? "Gerando…" : "PDF"}
    </button>
  );
}
