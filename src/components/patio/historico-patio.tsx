"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { History, Loader2, X } from "lucide-react";

import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { Esqueleto } from "@/components/ui/esqueleto";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import type { EdicaoOS } from "@/lib/dados";
import { rotuloStatus } from "@/lib/rotulos";
import { historicoOs } from "@/server/historico";
import { cn } from "@/lib/utils";

const ACAO_ROTULO: Record<EdicaoOS["acao"], string> = {
  criada: "Criada",
  alterada: "Alterada",
  excluida: "Excluída",
};

// Cor por ação (CLAUDE.md §9 — cor de ESTADO, não de marca): verde = criada,
// âmbar = alterada, vermelho = excluída.
const ACAO_CLASSE: Record<EdicaoOS["acao"], string> = {
  criada: "bg-confirmado/10 text-confirmado",
  alterada: "bg-atencao-fundo text-atencao",
  excluida: "bg-erro-fundo text-erro",
};

/** Data em "YYYY-MM-DD" no fuso de São Paulo (para o filtro por dia). */
function diaSP(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", {
    timeZone: "America/Sao_Paulo",
  });
}

function dataHoraSP(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function rotuloSt(s: EdicaoOS["statusAntes"]): string {
  return s ? (rotuloStatus[s] ?? s) : "—";
}

/**
 * Janela "Histórico" do Pátio (PLAN-5 Fase 5): lista as edições de OS/orçamento
 * (criada/alterada/excluída) com cores, antes→depois e filtros (autor, dia,
 * placa). Os dados vêm da RPC `historico_os` (segurança no banco). DINHEIRO só
 * aparece para o patrão (`mostrarValor`); o funcionário vê o histórico sem valor
 * nem custo — a própria RPC já devolve esses campos como null.
 */
export function HistoricoPatio({ mostrarValor }: { mostrarValor: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(false);
  const [lista, setLista] = useState<EdicaoOS[]>([]);

  const [fAutor, setFAutor] = useState("");
  const [fDia, setFDia] = useState("");
  const [fPlaca, setFPlaca] = useState("");

  const painelRef = useRef<HTMLDivElement>(null);

  async function carregar() {
    setCarregando(true);
    setErro(false);
    try {
      const dados = await historicoOs();
      setLista(dados);
      setCarregado(true);
    } catch {
      setErro(true);
    } finally {
      setCarregando(false);
    }
  }

  // Carrega na primeira abertura (lazy).
  useEffect(() => {
    if (aberto && !carregado && !carregando) void carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  // Fecha no Esc.
  useEffect(() => {
    if (!aberto) return;
    function onTecla(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("keydown", onTecla);
    return () => document.removeEventListener("keydown", onTecla);
  }, [aberto]);

  const autores = useMemo(
    () => Array.from(new Set(lista.map((e) => e.autor))).sort(),
    [lista],
  );

  const filtrada = useMemo(() => {
    const placa = fPlaca.trim().toUpperCase();
    return lista.filter((e) => {
      if (fAutor && e.autor !== fAutor) return false;
      if (fDia && diaSP(e.dataISO) !== fDia) return false;
      if (placa && !(e.placa ?? "").toUpperCase().includes(placa)) return false;
      return true;
    });
  }, [lista, fAutor, fDia, fPlaca]);

  const temFiltro = Boolean(fAutor || fDia || fPlaca);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label="Histórico de edições"
        className="flex items-center gap-1.5 rounded-full border border-linha bg-superficie px-3 py-2 text-legenda font-medium text-texto-secundario outline-none transition-colors hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
      >
        <History className="h-4 w-4" aria-hidden="true" />
        Histórico
      </button>

      {aberto ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Histórico de edições"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={() => setAberto(false)}
        >
          <div
            ref={painelRef}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-linha bg-superficie shadow-xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-linha px-4 py-3">
              <p className="font-grotesk font-bold text-principal">
                Histórico de edições
              </p>
              <button
                type="button"
                onClick={() => setAberto(false)}
                aria-label="Fechar"
                className="grid h-9 w-9 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Filtros */}
            <div className="grid grid-cols-2 gap-2 border-b border-linha px-4 py-3">
              <label className="col-span-2 block space-y-1">
                <span className="block text-legenda font-medium text-texto">
                  Buscar placa
                </span>
                <input
                  value={fPlaca}
                  onChange={(e) => setFPlaca(e.target.value)}
                  placeholder="ABC1D23"
                  aria-label="Buscar por placa"
                  className="h-11 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto uppercase outline-none placeholder:text-texto-secundario placeholder:normal-case focus-visible:ring-2 focus-visible:ring-principal"
                />
              </label>
              <label className="block space-y-1">
                <span className="block text-legenda font-medium text-texto">
                  Quem editou
                </span>
                <select
                  value={fAutor}
                  onChange={(e) => setFAutor(e.target.value)}
                  aria-label="Filtrar por quem editou"
                  className="h-11 w-full rounded-xl border border-linha bg-superficie px-2 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
                >
                  <option value="">Todos</option>
                  {autores.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="block text-legenda font-medium text-texto">
                  Dia
                </span>
                <input
                  type="date"
                  value={fDia}
                  onChange={(e) => setFDia(e.target.value)}
                  aria-label="Filtrar por dia"
                  className="h-11 w-full rounded-xl border border-linha bg-superficie px-2 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
                />
              </label>
              {temFiltro ? (
                <button
                  type="button"
                  onClick={() => {
                    setFAutor("");
                    setFDia("");
                    setFPlaca("");
                  }}
                  className="col-span-2 justify-self-start text-legenda font-medium text-principal underline underline-offset-2"
                >
                  Limpar filtros
                </button>
              ) : null}
            </div>

            {/* Conteúdo */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {carregando ? (
                <ul className="space-y-3" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <li key={i} className="space-y-2 rounded-xl border border-linha p-3">
                      <Esqueleto className="h-4 w-2/3" />
                      <Esqueleto className="h-3 w-1/2" />
                    </li>
                  ))}
                </ul>
              ) : erro ? (
                <div className="space-y-3 text-center">
                  <p className="text-corpo text-texto-secundario">
                    Não foi possível carregar o histórico.
                  </p>
                  <button
                    type="button"
                    onClick={() => void carregar()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-linha px-3 py-2 text-legenda font-medium text-principal outline-none hover:bg-principal/5 focus-visible:ring-2 focus-visible:ring-principal"
                  >
                    <Loader2 className="h-4 w-4" aria-hidden="true" />
                    Tentar de novo
                  </button>
                </div>
              ) : filtrada.length === 0 ? (
                <EstadoVazio
                  titulo={temFiltro ? "Nada com esse filtro" : "Sem edições ainda"}
                  mensagem={
                    temFiltro
                      ? "Troque ou limpe os filtros acima."
                      : "As alterações de OS e orçamento aparecem aqui."
                  }
                  icone={History}
                />
              ) : (
                <ul className="space-y-3">
                  {filtrada.map((e) => (
                    <li key={e.id}>
                      <LinhaEdicao edicao={e} mostrarValor={mostrarValor} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function LinhaEdicao({
  edicao: e,
  mostrarValor,
}: {
  edicao: EdicaoOS;
  mostrarValor: boolean;
}) {
  const veiculo =
    e.placa || e.modelo
      ? [e.placa, e.modelo].filter(Boolean).join(" · ")
      : "Venda no balcão";

  const mudouStatus =
    e.acao === "alterada" &&
    e.statusAntes !== null &&
    e.statusDepois !== null &&
    e.statusAntes !== e.statusDepois;

  const mudouValor =
    mostrarValor &&
    e.totalDepois !== null &&
    (e.acao !== "alterada" || e.totalAntes !== e.totalDepois);

  return (
    <div className="space-y-2 rounded-xl border border-linha bg-superficie p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium text-texto">{veiculo}</p>
          <p className="text-legenda text-texto-secundario">
            por {e.autor} · {dataHoraSP(e.dataISO)}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-legenda font-medium",
            ACAO_CLASSE[e.acao],
          )}
        >
          {ACAO_ROTULO[e.acao]}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {e.autorFuncionario ? (
          <span className="rounded-full bg-fundo px-2 py-0.5 text-[11px] font-medium text-texto-secundario">
            editado por funcionário
          </span>
        ) : null}
        {e.depoisDoServico ? (
          <span className="rounded-full bg-atencao-fundo px-2 py-0.5 text-[11px] font-medium text-atencao">
            após início do serviço
          </span>
        ) : null}
      </div>

      {mudouStatus ? (
        <p className="text-legenda text-texto">
          <span className="text-texto-secundario">Status: </span>
          {rotuloSt(e.statusAntes)} → {rotuloSt(e.statusDepois)}
        </p>
      ) : e.acao === "criada" && e.statusDepois ? (
        <p className="text-legenda text-texto">
          <span className="text-texto-secundario">Status: </span>
          {rotuloSt(e.statusDepois)}
        </p>
      ) : null}

      {mudouValor ? (
        <p className="text-legenda text-texto">
          <span className="text-texto-secundario">Valor: </span>
          {e.acao === "alterada" && e.totalAntes !== null ? (
            <>
              <ValorReais centavos={e.totalAntes} className="text-texto" /> →{" "}
            </>
          ) : null}
          <ValorReais
            centavos={e.totalDepois ?? 0}
            className="font-medium text-texto"
          />
        </p>
      ) : null}
    </div>
  );
}
