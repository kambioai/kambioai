"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { adicionarItem } from "@/server/catalogo";
import type { TipoItem } from "@/types";
import { cn } from "@/lib/utils";

const entrada =
  "h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

/**
 * Cadastra no catálogo um item que a IA não reconheceu (PLAN-2 M4.7), sem sair
 * da tela de confirmação. Ao salvar, devolve o id pra OS re-casar com o preço
 * do catálogo. Mesmos campos do onboarding/estoque (patrão vê custo/preço).
 */
export function ModalCadastrarItem({
  nomeInicial,
  onCadastrado,
  onFechar,
}: {
  nomeInicial: string;
  onCadastrado: (id: string) => void;
  onFechar: () => void;
}) {
  const [nome, setNome] = useState(nomeInicial);
  const [tipo, setTipo] = useState<TipoItem>("produto");
  const [custoCentavos, setCusto] = useState(0);
  const [precoCentavos, setPreco] = useState(0);
  const [estoque, setEstoque] = useState(0);
  const [estoqueMinimo, setMinimo] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  async function salvar() {
    if (nome.trim() === "") return setErro("Informe o nome do item.");
    if (precoCentavos <= 0) return setErro("Informe o preço de venda.");
    setSalvando(true);
    setErro(null);
    const ehProduto = tipo === "produto";
    const r = await adicionarItem({
      nome: nome.trim(),
      tipo,
      custoCentavos: ehProduto ? custoCentavos : 0,
      precoCentavos,
      estoque: ehProduto ? estoque : 0,
      estoqueMinimo: ehProduto ? estoqueMinimo : 0,
      descricao: null,
    });
    setSalvando(false);
    if (!r.ok) return setErro(r.erro);
    onCadastrado(r.id);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cadastrar item"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={onFechar}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-linha bg-superficie shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-linha px-5 py-4">
          <h2 className="font-grotesk text-titulo font-bold text-principal">
            Cadastrar item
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

        <div className="space-y-3 px-5 py-4">
          {/* Tipo */}
          <div className="flex gap-2" role="tablist" aria-label="Tipo do item">
            <BotaoTipo ativo={tipo === "produto"} onClick={() => setTipo("produto")}>
              Produto
            </BotaoTipo>
            <BotaoTipo ativo={tipo === "servico"} onClick={() => setTipo("servico")}>
              Serviço
            </BotaoTipo>
          </div>

          <Rotulo texto="Nome">
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome do item"
              className={entrada}
            />
          </Rotulo>

          <div className="grid grid-cols-2 gap-3">
            {tipo === "produto" ? (
              <>
                <Rotulo texto="Custo (R$)">
                  <EntradaReais centavos={custoCentavos} onChange={setCusto} />
                </Rotulo>
                <Rotulo texto="Preço de venda (R$)">
                  <EntradaReais centavos={precoCentavos} onChange={setPreco} />
                </Rotulo>
                <Rotulo texto="Estoque atual">
                  <EntradaInteiro valor={estoque} onChange={setEstoque} />
                </Rotulo>
                <Rotulo texto="Avisar reposição em">
                  <EntradaInteiro valor={estoqueMinimo} onChange={setMinimo} />
                </Rotulo>
              </>
            ) : (
              <Rotulo texto="Preço de venda (R$)">
                <EntradaReais centavos={precoCentavos} onChange={setPreco} />
              </Rotulo>
            )}
          </div>

          {erro ? (
            <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
              {erro}
            </p>
          ) : null}
        </div>

        <div className="flex gap-2 border-t border-linha px-5 py-4">
          <Button
            variant="secundario"
            className="w-full sm:flex-1"
            onClick={onFechar}
            disabled={salvando}
          >
            Cancelar
          </Button>
          <Button
            className="w-full sm:flex-1"
            onClick={salvar}
            disabled={salvando}
          >
            {salvando ? "Salvando..." : "Cadastrar"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function BotaoTipo({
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
        "flex-1 rounded-lg px-4 py-2 text-corpo font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-principal",
        ativo
          ? "bg-principal text-white"
          : "border border-linha bg-superficie text-texto-secundario hover:text-principal",
      )}
    >
      {children}
    </button>
  );
}

function Rotulo({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-legenda font-medium text-texto">{texto}</span>
      {children}
    </label>
  );
}

function EntradaReais({
  centavos,
  onChange,
}: {
  centavos: number;
  onChange: (centavos: number) => void;
}) {
  return (
    <input
      type="number"
      min={0}
      step="0.01"
      inputMode="decimal"
      value={centavos > 0 ? centavos / 100 : ""}
      onChange={(e) =>
        onChange(Math.round((parseFloat(e.target.value) || 0) * 100))
      }
      aria-label="Valor em reais"
      className={entrada}
    />
  );
}

function EntradaInteiro({
  valor,
  onChange,
}: {
  valor: number;
  onChange: (valor: number) => void;
}) {
  return (
    <input
      type="number"
      min={0}
      step="1"
      inputMode="numeric"
      value={valor > 0 ? valor : ""}
      onChange={(e) =>
        onChange(Math.max(0, Math.floor(Number(e.target.value) || 0)))
      }
      className={entrada}
    />
  );
}
