"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Trash2, X } from "lucide-react";

import { EscolhaTipo } from "@/components/cartao-confirmacao/escolha-tipo";
import { Button } from "@/components/ui/button";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import type { VarianteFuncionario } from "@/lib/dados";
import { rotuloPagamento } from "@/lib/rotulos";
import type { IntentOS } from "@/server/voz-core";
import type { FormaPagamento, TipoItem } from "@/types";

const FORMAS: FormaPagamento[] = ["dinheiro", "pix", "debito", "credito"];

/** Item do catálogo para o seletor "adicionar item" (sem dinheiro). */
export interface ItemCatalogoEdit {
  id: string;
  nome: string;
  tipo: TipoItem;
}

interface ItemEdit {
  itemId: string | null;
  descricao: string;
  quantidade: number;
  custoAvulsoReais: number | null;
  precoAvulsoReais: number | null;
  varianteId: string | null;
  /** Peça ou serviço do avulso; null = a definir. */
  tipo: TipoItem | null;
  rotulo: string;
}

/** Rótulo "Marca Modelo · ano · motor" de uma variante. */
function rotuloVar(v: VarianteFuncionario): string {
  const anos =
    v.anoDe && v.anoAte
      ? v.anoDe === v.anoAte
        ? `${v.anoDe}`
        : `${v.anoDe}–${v.anoAte}`
      : null;
  return [`${v.marca} ${v.modelo}`, anos, v.motorVersao]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Modal de correção da OS (PLAN-2 M4): edita placa/modelo/cliente/pagamento e
 * os itens (quantidade/remover) SEM apagar o que a IA entendeu. Ao aplicar, o
 * servidor recalcula o dinheiro — aqui não se calcula nada.
 */
export function ModalCorrigir({
  intent,
  rotulos,
  ocupado = false,
  catalogo,
  variantesPorItem,
  erro,
  textoAplicar = "Aplicar",
  textoOcupado = "Recalculando...",
  onAplicar,
  onFechar,
}: {
  intent: IntentOS;
  /** Nome resolvido de cada item (do cartão), alinhado a intent.itens. */
  rotulos: string[];
  ocupado?: boolean;
  /** Catálogo para o seletor "adicionar item" (quando dá pra adicionar). */
  catalogo?: ItemCatalogoEdit[];
  /** SKU (Fase 2b): variantes por item, pra escolher a peça por carro/ano. */
  variantesPorItem?: Record<string, VarianteFuncionario[]>;
  /** Erro vindo do servidor (ex.: dia fechado), mostrado dentro do modal. */
  erro?: string | null;
  textoAplicar?: string;
  textoOcupado?: string;
  onAplicar: (novo: IntentOS) => void;
  onFechar: () => void;
}) {
  const [placa, setPlaca] = useState(intent.placa ?? "");
  const [modelo, setModelo] = useState(intent.modelo ?? "");
  const [marca, setMarca] = useState(intent.marca ?? "");
  const [ano, setAno] = useState(intent.ano != null ? String(intent.ano) : "");
  const [km, setKm] = useState(intent.km != null ? String(intent.km) : "");
  const [cliente, setCliente] = useState(intent.clienteNome ?? "");
  const [forma, setForma] = useState<FormaPagamento | "">(intent.forma ?? "");
  const [parcelas, setParcelas] = useState(intent.parcelas);
  const [itens, setItens] = useState<ItemEdit[]>(
    intent.itens.map((it, i) => ({
      itemId: it.itemId,
      descricao: it.descricao,
      quantidade: it.quantidade,
      custoAvulsoReais: it.custoAvulsoReais,
      precoAvulsoReais: it.precoAvulsoReais,
      varianteId: it.varianteId,
      tipo: it.tipo,
      rotulo: rotulos[i] || it.descricao || "Item",
    })),
  );
  const [novoItem, setNovoItem] = useState("");
  // SKU: qual item está escolhendo a variante (+ busca da variante).
  const [escolhendo, setEscolhendo] = useState<number | null>(null);
  const [buscaVar, setBuscaVar] = useState("");

  function variantesDoItem(itemId: string | null): VarianteFuncionario[] {
    if (!itemId || !variantesPorItem) return [];
    return variantesPorItem[itemId] ?? [];
  }

  function escolherVariante(i: number, varianteId: string | null) {
    setItens((prev) =>
      prev.map((it, idx) => (idx === i ? { ...it, varianteId } : it)),
    );
    setEscolhendo(null);
    setBuscaVar("");
  }

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  function mudarQtd(i: number, delta: number) {
    setItens((prev) =>
      prev.map((it, idx) =>
        idx === i
          ? { ...it, quantidade: Math.max(1, it.quantidade + delta) }
          : it,
      ),
    );
  }

  function remover(i: number) {
    setItens((prev) => prev.filter((_, idx) => idx !== i));
  }

  // PLAN-4 Fase 3: custo pago na peça (compra sob demanda). Item do
  // catálogo só se for produto; avulso, a menos que seja serviço (se já veio com
  // custo, o campo continua à vista pra dar pra corrigir). O funcionário também
  // informa (CLAUDE.md §11) — nunca vê lucro, só digita o que pagou.
  function ehPeca(it: ItemEdit): boolean {
    if (!it.itemId) return it.tipo !== "servico" || it.custoAvulsoReais != null;
    const cat = catalogo?.find((c) => c.id === it.itemId);
    return cat ? cat.tipo === "produto" : true;
  }

  function setTipo(i: number, tipo: TipoItem) {
    setItens((prev) =>
      prev.map((it, idx) => (idx === i ? { ...it, tipo } : it)),
    );
  }

  function setCusto(i: number, reais: number | null) {
    setItens((prev) =>
      prev.map((it, idx) =>
        idx === i ? { ...it, custoAvulsoReais: reais } : it,
      ),
    );
  }

  function adicionar() {
    const cat = catalogo?.find((c) => c.id === novoItem);
    if (!cat) return;
    setItens((prev) => [
      ...prev,
      {
        itemId: cat.id,
        descricao: cat.nome,
        quantidade: 1,
        custoAvulsoReais: null,
        precoAvulsoReais: null,
        varianteId: null,
        tipo: cat.tipo,
        rotulo: cat.nome,
      },
    ]);
    // Se o item tem variantes, já abre o seletor da peça por carro/ano.
    if (variantesDoItem(cat.id).length > 0) {
      setEscolhendo(itens.length);
      setBuscaVar("");
    }
    setNovoItem("");
  }

  const construirIntent = useCallback((): IntentOS => {
    const soDigitos = (s: string) => {
      const n = Number(s.replace(/\D/g, ""));
      return s.trim() && Number.isFinite(n) && n > 0 ? n : null;
    };
    return {
      ...intent,
      placa: placa.trim() ? placa.trim().toUpperCase() : null,
      modelo: modelo.trim() || null,
      marca: marca.trim() || null,
      ano: soDigitos(ano),
      km: soDigitos(km),
      clienteNome: cliente.trim() || null,
      forma: forma === "" ? null : forma,
      parcelas: forma === "credito" ? Math.max(1, parcelas) : 1,
      // Sem campo de total manual (Fase 2f): o total é SEMPRE a soma dos itens.
      totalFaladoReais: null,
      itens: itens.map((it) => ({
        itemId: it.itemId,
        descricao: it.descricao,
        quantidade: it.quantidade,
        custoAvulsoReais: it.custoAvulsoReais,
        precoAvulsoReais: it.precoAvulsoReais,
        // Mantém a variante escolhida (SKU — Fase 2b). Null = servidor re-resolve.
        varianteId: it.varianteId,
        tipo: it.tipo,
      })),
    };
  }, [intent, placa, modelo, marca, ano, km, cliente, forma, parcelas, itens]);

  function aplicar() {
    onAplicar(construirIntent());
  }

  // Preview do total AO VIVO — recalculado no SERVIDOR (nunca na tela, CLAUDE.md
  // §3). Ao trocar a variante/quantidade, o total da venda atualiza na hora.
  const [previewTotal, setPreviewTotal] = useState<number | null>(null);
  useEffect(() => {
    if (itens.length === 0) {
      setPreviewTotal(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/voz/recalcular", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intent: construirIntent() }),
          signal: ctrl.signal,
        });
        if (!res.ok) return;
        const json = await res.json();
        setPreviewTotal(json?.cartao?.totalCentavos ?? null);
      } catch {
        /* preview é só informativo — ignora falha */
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [construirIntent, itens.length]);

  const entrada =
    "h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Corrigir OS"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={onFechar}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-linha bg-superficie shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-linha px-5 py-4">
          <h2 className="font-grotesk text-titulo font-bold text-principal">
            Corrigir
          </h2>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="grid h-9 w-9 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {erro ? (
            <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
              {erro}
            </p>
          ) : null}

          {/* Veículo */}
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2 space-y-1">
              <span className="block text-legenda font-medium text-texto">
                Placa
              </span>
              <input
                value={placa}
                onChange={(e) => setPlaca(e.target.value)}
                placeholder="ABC1D23"
                className={entrada}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-legenda font-medium text-texto">
                Marca
              </span>
              <input
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                placeholder="Honda"
                className={entrada}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-legenda font-medium text-texto">
                Modelo
              </span>
              <input
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                placeholder="CG 160"
                className={entrada}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-legenda font-medium text-texto">
                Ano
              </span>
              <input
                value={ano}
                onChange={(e) => setAno(e.target.value)}
                inputMode="numeric"
                placeholder="2015"
                className={entrada}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-legenda font-medium text-texto">
                Km
              </span>
              <input
                value={km}
                onChange={(e) => setKm(e.target.value)}
                inputMode="numeric"
                placeholder="45000"
                className={entrada}
              />
            </label>
            <label className="col-span-2 space-y-1">
              <span className="block text-legenda font-medium text-texto">
                Cliente
              </span>
              <input
                value={cliente}
                onChange={(e) => setCliente(e.target.value)}
                placeholder="Opcional"
                className={entrada}
              />
            </label>
          </div>

          {/* Itens */}
          <div className="space-y-2">
            <span className="block text-legenda font-medium text-texto">
              Itens
            </span>
            {itens.length === 0 ? (
              <p className="rounded-xl bg-atencao-fundo px-3 py-2 text-legenda text-atencao">
                Sem itens — adicione pela fala/digitação ou cancele.
              </p>
            ) : (
              <ul className="space-y-2">
                {itens.map((it, i) => {
                  const vars = variantesDoItem(it.itemId);
                  const escolhida = it.varianteId
                    ? vars.find((v) => v.id === it.varianteId)
                    : undefined;
                  const filtradas =
                    escolhendo === i
                      ? vars.filter((v) => {
                          const t = buscaVar.trim().toLowerCase();
                          if (!t) return true;
                          return `${rotuloVar(v)} ${v.codigo ?? ""}`
                            .toLowerCase()
                            .includes(t);
                        })
                      : [];
                  return (
                    <li
                      key={`${it.rotulo}-${i}`}
                      className="space-y-2 rounded-xl border border-linha bg-superficie p-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-corpo text-texto">
                          {it.rotulo}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => mudarQtd(i, -1)}
                            aria-label={`Diminuir ${it.rotulo}`}
                            className="grid h-9 w-9 place-items-center rounded-lg border border-linha text-principal outline-none hover:bg-fundo focus-visible:ring-2 focus-visible:ring-principal"
                          >
                            −
                          </button>
                          <span className="w-7 text-center text-corpo font-medium text-texto">
                            {it.quantidade}
                          </span>
                          <button
                            type="button"
                            onClick={() => mudarQtd(i, 1)}
                            aria-label={`Aumentar ${it.rotulo}`}
                            className="grid h-9 w-9 place-items-center rounded-lg border border-linha text-principal outline-none hover:bg-fundo focus-visible:ring-2 focus-visible:ring-principal"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => remover(i)}
                          aria-label={`Remover ${it.rotulo}`}
                          className="grid h-9 w-9 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-erro focus-visible:ring-2 focus-visible:ring-principal"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      {it.itemId === null ? (
                        <EscolhaTipo
                          valor={it.tipo}
                          descricao={it.rotulo}
                          onEscolher={(tipo) => setTipo(i, tipo)}
                        />
                      ) : null}

                      {/* Custo pago na peça (compra sob demanda — Fase 3) */}
                      {ehPeca(it) ? (
                        <label className="flex items-center gap-2 rounded-lg bg-fundo px-2 py-1.5">
                          <span className="shrink-0 text-legenda text-texto-secundario">
                            Paguei na peça R$
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            value={it.custoAvulsoReais ?? ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              setCusto(
                                i,
                                v.trim() === ""
                                  ? null
                                  : Math.max(
                                      0,
                                      Number(v.replace(",", ".")) || 0,
                                    ),
                              );
                            }}
                            placeholder="opcional"
                            aria-label={`Custo pago na peça ${it.rotulo}`}
                            className="h-9 w-24 rounded-lg border border-linha bg-superficie px-2 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
                          />
                        </label>
                      ) : null}

                      {/* SKU: escolher a peça por carro/ano (quando o item tem variantes) */}
                      {vars.length > 0 ? (
                        <div className="rounded-lg bg-fundo p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`min-w-0 flex-1 truncate text-legenda ${escolhida ? "text-texto-secundario" : "text-atencao"}`}
                            >
                              {escolhida
                                ? `Peça: ${rotuloVar(escolhida)}${escolhida.codigo ? ` · cód. ${escolhida.codigo}` : ""}`
                                : "Escolha a peça por carro/ano"}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEscolhendo(escolhendo === i ? null : i);
                                setBuscaVar("");
                              }}
                              className="shrink-0 rounded-lg border border-principal px-2.5 py-1 text-legenda font-medium text-principal outline-none hover:bg-principal/5 focus-visible:ring-2 focus-visible:ring-principal"
                            >
                              {escolhida ? "Trocar" : "Escolher"}
                            </button>
                          </div>

                          {escolhendo === i ? (
                            <div className="mt-2 space-y-2">
                              <div className="relative">
                                <Search
                                  className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-texto-secundario"
                                  aria-hidden="true"
                                />
                                <input
                                  value={buscaVar}
                                  onChange={(e) => setBuscaVar(e.target.value)}
                                  autoFocus
                                  placeholder="Buscar carro, ano ou código..."
                                  aria-label="Buscar peça"
                                  className="h-11 w-full rounded-lg border border-linha bg-superficie pl-8 pr-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
                                />
                              </div>
                              <ul className="max-h-44 space-y-1 overflow-y-auto">
                                {filtradas.length === 0 ? (
                                  <li className="px-2 py-1.5 text-legenda text-texto-secundario">
                                    Nenhuma peça encontrada.
                                  </li>
                                ) : (
                                  filtradas.map((v) => (
                                    <li key={v.id}>
                                      <button
                                        type="button"
                                        onClick={() => escolherVariante(i, v.id)}
                                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left outline-none hover:bg-principal/5 focus-visible:ring-2 focus-visible:ring-principal ${v.id === it.varianteId ? "bg-principal/5" : ""}`}
                                      >
                                        <span className="min-w-0">
                                          <span className="block truncate text-corpo text-texto">
                                            {rotuloVar(v)}
                                          </span>
                                          {v.codigo ? (
                                            <span className="block text-legenda text-texto-secundario">
                                              cód. {v.codigo}
                                            </span>
                                          ) : null}
                                        </span>
                                        <ValorReais
                                          centavos={v.precoCentavos}
                                          className="shrink-0 text-legenda text-texto"
                                        />
                                      </button>
                                    </li>
                                  ))
                                )}
                              </ul>
                              {escolhida ? (
                                <button
                                  type="button"
                                  onClick={() => escolherVariante(i, null)}
                                  className="text-legenda text-texto-secundario underline-offset-2 hover:underline"
                                >
                                  Usar o preço padrão (sem variante)
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Adicionar item do catálogo (edição manual) */}
            {catalogo && catalogo.length > 0 ? (
              <div className="flex gap-2">
                <select
                  value={novoItem}
                  onChange={(e) => setNovoItem(e.target.value)}
                  aria-label="Escolher item do catálogo"
                  className={`${entrada} flex-1`}
                >
                  <option value="">Adicionar item…</option>
                  {catalogo.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
                <Button
                  variant="secundario"
                  size="sm"
                  onClick={adicionar}
                  disabled={novoItem === ""}
                  aria-label="Adicionar item"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Adicionar
                </Button>
              </div>
            ) : null}
          </div>

          {/* Pagamento */}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="block text-legenda font-medium text-texto">
                Pagamento
              </span>
              <select
                value={forma}
                onChange={(e) =>
                  setForma(e.target.value as FormaPagamento | "")
                }
                className={entrada}
              >
                <option value="">—</option>
                {FORMAS.map((f) => (
                  <option key={f} value={f}>
                    {rotuloPagamento[f]}
                  </option>
                ))}
              </select>
            </label>
            {forma === "credito" ? (
              <label className="space-y-1">
                <span className="block text-legenda font-medium text-texto">
                  Parcelas
                </span>
                <select
                  value={parcelas}
                  onChange={(e) => setParcelas(Number(e.target.value))}
                  className={entrada}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}×
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        </div>

        <div className="space-y-3 border-t border-linha px-5 py-4">
          {previewTotal != null ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-corpo font-medium text-texto">
                Total da venda
              </span>
              <ValorReais
                centavos={previewTotal}
                tamanho="titulo"
                className="text-principal"
              />
            </div>
          ) : null}
          <div className="flex gap-2">
            <Button
              variant="secundario"
              className="w-full sm:flex-1"
              onClick={onFechar}
              disabled={ocupado}
            >
              Cancelar
            </Button>
            <Button
              className="w-full sm:flex-1"
              onClick={aplicar}
              disabled={ocupado}
            >
              {ocupado ? textoOcupado : textoAplicar}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
