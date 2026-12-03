"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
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
  rotulo: string;
}

/**
 * Modal de correção da OS (PLAN-2 M4): edita placa/modelo/cliente/pagamento e
 * os itens (quantidade/remover) SEM apagar o que a IA entendeu. Ao aplicar, o
 * servidor recalcula o dinheiro — aqui não se calcula nada.
 */
export function ModalCorrigir({
  intent,
  rotulos,
  mostrarDinheiro,
  ocupado = false,
  catalogo,
  erro,
  textoAplicar = "Aplicar",
  textoOcupado = "Recalculando...",
  onAplicar,
  onFechar,
}: {
  intent: IntentOS;
  /** Nome resolvido de cada item (do cartão), alinhado a intent.itens. */
  rotulos: string[];
  mostrarDinheiro: boolean;
  ocupado?: boolean;
  /** Catálogo para o seletor "adicionar item" (quando dá pra adicionar). */
  catalogo?: ItemCatalogoEdit[];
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
  const [total, setTotal] = useState(
    intent.totalFaladoReais != null ? String(intent.totalFaladoReais) : "",
  );
  const [itens, setItens] = useState<ItemEdit[]>(
    intent.itens.map((it, i) => ({
      itemId: it.itemId,
      descricao: it.descricao,
      quantidade: it.quantidade,
      custoAvulsoReais: it.custoAvulsoReais,
      precoAvulsoReais: it.precoAvulsoReais,
      rotulo: rotulos[i] || it.descricao || "Item",
    })),
  );
  const [novoItem, setNovoItem] = useState("");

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
        rotulo: cat.nome,
      },
    ]);
    setNovoItem("");
  }

  function aplicar() {
    const soDigitos = (s: string) => {
      const n = Number(s.replace(/\D/g, ""));
      return s.trim() && Number.isFinite(n) && n > 0 ? n : null;
    };
    const novo: IntentOS = {
      ...intent,
      placa: placa.trim() ? placa.trim().toUpperCase() : null,
      modelo: modelo.trim() || null,
      marca: marca.trim() || null,
      ano: soDigitos(ano),
      km: soDigitos(km),
      clienteNome: cliente.trim() || null,
      forma: forma === "" ? null : forma,
      parcelas: forma === "credito" ? Math.max(1, parcelas) : 1,
      totalFaladoReais: mostrarDinheiro
        ? total.trim() === ""
          ? null
          : Number(total.replace(",", ".")) || null
        : intent.totalFaladoReais,
      itens: itens.map((it) => ({
        itemId: it.itemId,
        descricao: it.descricao,
        quantidade: it.quantidade,
        custoAvulsoReais: it.custoAvulsoReais,
        precoAvulsoReais: it.precoAvulsoReais,
      })),
    };
    onAplicar(novo);
  }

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
                {itens.map((it, i) => (
                  <li
                    key={`${it.rotulo}-${i}`}
                    className="flex items-center gap-2 rounded-xl border border-linha bg-superficie p-2"
                  >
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
                  </li>
                ))}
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

          {/* Total (só patrão) */}
          {mostrarDinheiro ? (
            <label className="space-y-1">
              <span className="block text-legenda font-medium text-texto">
                Total (R$)
              </span>
              <input
                inputMode="decimal"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                placeholder="Deixe vazio pra somar pelos itens"
                className={entrada}
              />
            </label>
          ) : null}
        </div>

        <div className="flex gap-2 border-t border-linha px-5 py-4">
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
  );
}
