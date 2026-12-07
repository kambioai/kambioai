"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

import { FechamentoForm } from "@/components/fechamento-form";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { rotuloVeiculo } from "@/lib/notificacoes/texto";
import { rotuloFormaCompleta, rotuloPagamento } from "@/lib/rotulos";
import { osDoDia } from "@/server/fechamento";
import { cn } from "@/lib/utils";
import type {
  ContasDoMes,
  Fechamento,
  FechamentoHistorico,
  OsFechada,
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

/** "Corsa ABC1D23" (modelo + placa) ou "Venda no balcão" (sem veículo). */
function rotuloVeiculoFechamento(os: OsFechada): string {
  return rotuloVeiculo({ placa: os.placa, modelo: os.modelo }) ?? "Venda no balcão";
}

/**
 * Uma OS numa lista do Fechamento: à esquerda o veículo (modelo + placa),
 * cliente e quem registrou; à direita o valor e, ABAIXO dele, a forma de
 * pagamento (crédito com nº de parcelas). Cada linha é um bloco próprio (fundo +
 * cantos) pra não ficarem grudadas. — PLAN-5 Fase 3/3c.
 */
function LinhaOsFechada({ os }: { os: OsFechada }) {
  return (
    <li className="flex items-start justify-between gap-3 rounded-xl bg-fundo px-3 py-2">
      <span className="min-w-0">
        <span className="block truncate text-corpo text-texto">
          {rotuloVeiculoFechamento(os)}
        </span>
        {os.cliente ? (
          <span className="block truncate text-legenda text-texto-secundario">
            {os.cliente}
          </span>
        ) : null}
        <span className="block truncate text-legenda text-texto-secundario">
          por {os.autor}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <ValorReais centavos={os.totalCentavos} className="block text-texto" />
        <span className="block text-legenda text-texto-secundario">
          {rotuloFormaCompleta(os.forma, os.parcelas)}
        </span>
      </span>
    </li>
  );
}

/**
 * Painel do Fechamento em abas (PLAN-2 Fase 7b): "Fechamento do dia",
 * "Contas do mês" e "Histórico" — uma janela do lado da outra.
 */
export function PainelFechamento({
  fechamento,
  contas,
  historico,
  podeEditarCustos,
}: {
  fechamento: Fechamento;
  contas: ContasDoMes;
  historico: FechamentoHistorico[];
  // Só o patrão vê o atalho "Editar custos" (PLAN-5 Fase 6); o gerente só lê.
  podeEditarCustos: boolean;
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
        <AbaContas contas={contas} podeEditar={podeEditarCustos} />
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

      {fechamento.osFechadas.length > 0 ? (
        <Cartao>
          <CartaoTitulo>Por quem registrou</CartaoTitulo>
          <ul className="mt-2 space-y-2">
            {fechamento.osFechadas.map((os) => (
              <LinhaOsFechada key={os.osId} os={os} />
            ))}
          </ul>
        </Cartao>
      ) : null}
    </div>
  );
}

// ----- Aba: Contas do mês -----
function AbaContas({
  contas,
  podeEditar,
}: {
  contas: ContasDoMes;
  podeEditar: boolean;
}) {
  return (
    <Cartao>
      <div className="mb-3 flex items-center justify-between gap-3">
        <CartaoTitulo>Contas do mês</CartaoTitulo>
        {podeEditar ? (
          <Button asChild variant="secundario" size="sm">
            <Link href="/patrao/custos">Editar custos</Link>
          </Button>
        ) : null}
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
  // Dia de hoje (fuso SP) — o histórico mostra HOJE por padrão, sem precisar
  // filtrar; só muda pra outro dia quando o patrão escolhe no calendário.
  const hoje = useMemo(
    () =>
      new Date().toLocaleDateString("en-CA", {
        timeZone: "America/Sao_Paulo",
      }),
    [],
  );
  const [dia, setDia] = useState("");
  const alvo = dia || hoje;

  // OS entregues do dia alvo (buscadas sob demanda — o histórico guarda só o
  // total por forma, não as ordens). — PLAN-5 Fase 3c.
  const [osLista, setOsLista] = useState<OsFechada[] | null>(null);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    let cancelado = false;
    setCarregando(true);
    osDoDia(alvo)
      .then((r) => {
        if (!cancelado) setOsLista(r);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [alvo]);

  const fechamentoDoDia = useMemo(
    () => historico.find((f) => f.data === alvo) ?? null,
    [historico, alvo],
  );

  return (
    <div className="space-y-4">
      {/* Filtro por dia (calendário). Vazio = hoje. */}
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
            max={hoje}
            onChange={(e) => setDia(e.target.value)}
            aria-label="Filtrar fechamento por dia"
            className="h-11 rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
          />
        </label>
        {dia ? (
          <Button variant="secundario" size="sm" onClick={() => setDia("")}>
            Voltar pra hoje
          </Button>
        ) : null}
      </div>

      {/* Valores fechados do dia (se o caixa foi fechado nesse dia). */}
      {fechamentoDoDia ? (
        <CartaoFechamento fechamento={fechamentoDoDia} />
      ) : (
        <EstadoVazio
          titulo={dia ? "Caixa não fechado nesse dia" : "Caixa de hoje ainda aberto"}
          mensagem={
            dia
              ? `Não há fechamento registrado em ${dataBR(dia)}. As ordens do dia aparecem abaixo.`
              : "Feche o caixa na aba “Fechamento do dia”. As ordens de hoje já aparecem abaixo."
          }
        />
      )}

      {/* Ordens daquele dia: quem registrou e os dados de cada OS. */}
      <CartaoDetalheDia data={alvo} carregando={carregando} osLista={osLista} />
    </div>
  );
}

/**
 * "Por quem registrou" de um dia (PLAN-5 Fase 3c): o mesmo card da aba do dia,
 * atrelado ao dia escolhido no Histórico. Lista cada OS entregue com veículo,
 * cliente, quem registrou, forma (crédito com parcelas) e valor, mais o total do
 * dia. Dados buscados sob demanda.
 */
function CartaoDetalheDia({
  data,
  carregando,
  osLista,
}: {
  data: string;
  carregando: boolean;
  osLista: OsFechada[] | null;
}) {
  const total = (osLista ?? []).reduce((s, o) => s + o.totalCentavos, 0);
  const temOS = osLista !== null && osLista.length > 0;

  return (
    <Cartao className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <CartaoTitulo>Por quem registrou</CartaoTitulo>
          <p className="text-legenda text-texto-secundario">{dataBR(data)}</p>
        </div>
        {temOS ? (
          <ValorReais
            centavos={total}
            tamanho="titulo"
            className="shrink-0 text-principal"
          />
        ) : null}
      </div>

      {carregando ? (
        <ul className="space-y-2" aria-hidden="true">
          {[0, 1].map((i) => (
            <li key={i} className="h-12 animate-pulse rounded-xl bg-fundo" />
          ))}
        </ul>
      ) : !temOS ? (
        <p className="text-corpo text-texto-secundario">
          Nenhuma ordem entregue nesse dia.
        </p>
      ) : (
        <ul className="space-y-2">
          {osLista.map((os) => (
            <LinhaOsFechada key={os.osId} os={os} />
          ))}
        </ul>
      )}
    </Cartao>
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
        <p className="min-w-0 truncate font-grotesk font-bold text-principal">
          {dataBR(fechamento.data)}
        </p>
        <div className="shrink-0 text-right">
          <p className="text-legenda text-texto-secundario">Entrou</p>
          <ValorReais
            centavos={fechamento.totalCentavos}
            tamanho="titulo"
            className="text-principal"
          />
        </div>
      </div>
      {/* Cada forma empilha rótulo + valor: o número usa a largura toda da
          célula e nunca vaza, mesmo em 360px (PLAN-5 Fase 3). */}
      <ul className="grid grid-cols-2 gap-2">
        {FORMAS.map((forma) => (
          <li
            key={forma}
            className="flex flex-col gap-0.5 rounded-xl bg-fundo px-3 py-2"
          >
            <span className="text-legenda text-texto-secundario">
              {rotuloPagamento[forma]}
            </span>
            <ValorReais
              centavos={fechamento.valores[forma] ?? 0}
              className="truncate text-texto"
            />
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
