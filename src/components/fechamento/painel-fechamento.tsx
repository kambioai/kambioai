"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

import { FechamentoForm } from "@/components/fechamento-form";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { rotuloPagamento } from "@/lib/rotulos";
import { cn } from "@/lib/utils";
import type {
  ContasDoMes,
  Fechamento,
  FechamentoHistorico,
} from "@/lib/dados";
import type { FormaPagamento } from "@/types";

const CORES_BARRA = [
  "bg-principal",
  "bg-principal/75",
  "bg-principal/55",
  "bg-destaque",
  "bg-destaque/70",
];

const FORMAS: FormaPagamento[] = ["dinheiro", "pix", "credito", "debito"];

type Aba = "dia" | "contas" | "historico";

/** Converte "YYYY-MM-DD" em "DD/MM/AAAA" sem depender de fuso. */
function dataBR(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/**
 * Painel do Fechamento em abas (PLAN-2 Fase 7b): "Fechamento do dia",
 * "Contas do mês" e "Histórico" — uma janela do lado da outra.
 */
export function PainelFechamento({
  fechamento,
  contas,
  historico,
}: {
  fechamento: Fechamento;
  contas: ContasDoMes;
  historico: FechamentoHistorico[];
}) {
  const [aba, setAba] = useState<Aba>("dia");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Fechamento">
        <BotaoAba ativo={aba === "dia"} onClick={() => setAba("dia")}>
          Fechamento do dia
        </BotaoAba>
        <BotaoAba ativo={aba === "contas"} onClick={() => setAba("contas")}>
          Contas do mês
        </BotaoAba>
        <BotaoAba
          ativo={aba === "historico"}
          onClick={() => setAba("historico")}
        >
          Histórico
        </BotaoAba>
      </div>

      {aba === "dia" ? (
        <AbaDia fechamento={fechamento} />
      ) : aba === "contas" ? (
        <AbaContas contas={contas} />
      ) : (
        <AbaHistorico historico={historico} />
      )}
    </div>
  );
}

function BotaoAba({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativo}
      onClick={onClick}
      className={cn(
        "rounded-full px-4 py-2 text-corpo font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-principal",
        ativo
          ? "bg-principal text-white"
          : "border border-linha bg-superficie text-texto-secundario hover:text-principal",
      )}
    >
      {children}
    </button>
  );
}

// ----- Aba: Fechamento do dia -----
function AbaDia({ fechamento }: { fechamento: Fechamento }) {
  return (
    <div className="space-y-4">
      <Cartao variante="lucro">
        <CartaoTitulo className="text-white/80">
          Total do dia (sistema)
        </CartaoTitulo>
        <ValorReais centavos={fechamento.totalCentavos} tamanho="painel" />
      </Cartao>

      {fechamento.porForma.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma venda hoje"
          mensagem="Quando houver vendas no dia, a conferência do caixa aparece aqui."
        />
      ) : (
        <div className="space-y-3">
          <h2 className="font-grotesk text-titulo font-bold text-principal">
            Confira o caixa
          </h2>
          <p className="text-legenda text-texto-secundario">
            Digite quanto você contou em cada forma de pagamento.
          </p>
          <FechamentoForm linhas={fechamento.porForma} />
        </div>
      )}

      <Cartao>
        <CartaoTitulo>Por quem registrou</CartaoTitulo>
        <ul className="mt-2 space-y-2">
          {fechamento.porAutor.map((a) => (
            <li
              key={a.autor}
              className="flex items-center justify-between gap-3 text-corpo"
            >
              <span className="text-texto">
                {a.autor}
                <span className="ml-2 text-legenda text-texto-secundario">
                  {a.quantidade} OS
                </span>
              </span>
              <ValorReais centavos={a.totalCentavos} className="text-texto" />
            </li>
          ))}
        </ul>
      </Cartao>
    </div>
  );
}

// ----- Aba: Contas do mês -----
function AbaContas({ contas }: { contas: ContasDoMes }) {
  return (
    <Cartao>
      <div className="mb-3 flex items-center justify-between gap-3">
        <CartaoTitulo>Contas do mês</CartaoTitulo>
        <Button asChild variant="secundario" size="sm">
          <Link href="/patrao/custos">Editar custos</Link>
        </Button>
      </div>
      <p className="mb-2 font-grotesk text-titulo font-bold text-principal">
        <ValorReais centavos={contas.totalCentavos} />
      </p>
      {contas.totalCentavos > 0 ? (
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-fundo">
          {contas.itens.map((item, i) => (
            <div
              key={item.nome}
              className={CORES_BARRA[i % CORES_BARRA.length]}
              style={{
                width: `${(item.valorCentavos / contas.totalCentavos) * 100}%`,
              }}
              title={item.nome}
            />
          ))}
        </div>
      ) : null}
      {contas.itens.length === 0 ? (
        <p className="mt-2 text-corpo text-texto-secundario">
          Nenhum custo cadastrado ainda.
        </p>
      ) : (
        <ul className="mt-3 space-y-1">
          {contas.itens.map((item) => (
            <li
              key={item.nome}
              className="flex items-center justify-between gap-3 text-corpo"
            >
              <span className="text-texto-secundario">{item.nome}</span>
              <ValorReais centavos={item.valorCentavos} className="text-texto" />
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

// ----- Aba: Histórico -----
function AbaHistorico({ historico }: { historico: FechamentoHistorico[] }) {
  const [dia, setDia] = useState("");

  const lista = useMemo(
    () => (dia ? historico.filter((f) => f.data === dia) : historico),
    [dia, historico],
  );

  return (
    <div className="space-y-4">
      {/* Filtro por dia (calendário) */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-linha bg-superficie p-4">
        <label className="space-y-1">
          <span className="flex items-center gap-1.5 text-legenda font-medium text-texto">
            <CalendarDays
              className="h-4 w-4 text-texto-secundario"
              aria-hidden="true"
            />
            Ver um dia
          </span>
          <input
            type="date"
            value={dia}
            onChange={(e) => setDia(e.target.value)}
            aria-label="Filtrar fechamento por dia"
            className="h-11 rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
          />
        </label>
        {dia ? (
          <Button variant="secundario" size="sm" onClick={() => setDia("")}>
            Limpar
          </Button>
        ) : null}
      </div>

      {historico.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum fechamento ainda"
          mensagem="Quando você fechar o caixa, o dia fica guardado aqui para sempre."
        />
      ) : lista.length === 0 ? (
        <EstadoVazio
          titulo="Nada nesse dia"
          mensagem={`Não há fechamento registrado em ${dataBR(dia)}.`}
        />
      ) : (
        <ul className="space-y-3">
          {lista.map((f) => (
            <li key={f.data}>
              <CartaoFechamento fechamento={f} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CartaoFechamento({
  fechamento,
}: {
  fechamento: FechamentoHistorico;
}) {
  return (
    <Cartao className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="font-grotesk font-bold text-principal">
          {dataBR(fechamento.data)}
        </p>
        <div className="text-right">
          <p className="text-legenda text-texto-secundario">Entrou</p>
          <ValorReais
            centavos={fechamento.totalCentavos}
            tamanho="titulo"
            className="text-principal"
          />
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {FORMAS.map((forma) => (
          <li
            key={forma}
            className="flex items-center justify-between gap-2 rounded-xl bg-fundo px-3 py-2"
          >
            <span className="text-legenda text-texto-secundario">
              {rotuloPagamento[forma]}
            </span>
            <ValorReais
              centavos={fechamento.valores[forma] ?? 0}
              className="text-texto"
            />
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
