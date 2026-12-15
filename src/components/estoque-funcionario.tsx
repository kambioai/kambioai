"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { VariantesItemFuncionario } from "@/components/estoque/variantes-item-funcionario";
import type {
  ItemCatalogoFuncionario,
  VarianteFuncionario,
} from "@/lib/dados";
import {
  adicionarItemFuncionario,
  avisarFalta as avisarFaltaAcao,
} from "@/server/funcionario";
import { cn } from "@/lib/utils";
import type { TipoItem } from "@/types";

interface NovoItemForm {
  nome: string;
  precoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
  descricao: string;
}

function itemVazio(): NovoItemForm {
  return { nome: "", precoCentavos: 0, estoque: 0, estoqueMinimo: 0, descricao: "" };
}

/**
 * Estoque do FUNCIONÁRIO: consulta de quantidade e preço de venda — nunca custo
 * nem lucro (CLAUDE.md §11). O funcionário não ajusta estoque; só **avisa falta**
 * pro patrão. Os dados chegam já sem as colunas de dinheiro (ver src/lib/dados).
 */
export function EstoqueFuncionario({
  itens,
  skuAtivo = false,
  variantesPorItem = {},
}: {
  itens: ItemCatalogoFuncionario[];
  skuAtivo?: boolean;
  variantesPorItem?: Record<string, VarianteFuncionario[]>;
}) {
  const router = useRouter();
  const [aba, setAba] = useState<TipoItem>("produto");
  const [busca, setBusca] = useState("");
  const [avisados, setAvisados] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [form, setForm] = useState<NovoItemForm | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const termo = busca.trim().toLowerCase();
  const lista = itens
    .filter((i) => i.tipo === aba)
    .filter((i) => i.nome.toLowerCase().includes(termo));

  async function avisarFalta(id: string, nome: string) {
    setOcupado(id);
    const r = await avisarFaltaAcao({ nome });
    setOcupado(null);
    if (r.ok) setAvisados((s) => new Set(s).add(id));
  }

  // Trocar de aba fecha o formulário aberto (o tipo do item segue a aba).
  function trocarAba(nova: TipoItem) {
    setAba(nova);
    setForm(null);
    setErro(null);
  }

  function abrirNovo() {
    setErro(null);
    setForm(itemVazio());
  }

  async function salvarItem() {
    if (!form) return;
    if (form.nome.trim() === "") {
      setErro("Informe o nome do item.");
      return;
    }
    setSalvando(true);
    setErro(null);
    const r = await adicionarItemFuncionario({
      nome: form.nome,
      tipo: aba,
      precoCentavos: form.precoCentavos,
      estoque: form.estoque,
      estoqueMinimo: form.estoqueMinimo,
      descricao: form.descricao,
    });
    setSalvando(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setForm(null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="tablist" aria-label="Tipo de item">
        <Aba ativa={aba === "produto"} onClick={() => trocarAba("produto")}>
          Produtos
        </Aba>
        <Aba ativa={aba === "servico"} onClick={() => trocarAba("servico")}>
          Serviços
        </Aba>
      </div>

      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-texto-secundario"
            aria-hidden="true"
          />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar no estoque"
            placeholder="Buscar..."
            className="h-12 w-full rounded-xl border border-linha bg-superficie pl-10 pr-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
          />
        </div>
        <Button className="h-12 shrink-0" onClick={abrirNovo}>
          <Plus className="h-5 w-5" aria-hidden="true" />
          Adicionar
        </Button>
      </div>

      {erro ? (
        <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}

      {form ? (
        <NovoItem
          form={form}
          tipo={aba}
          salvando={salvando}
          onChange={setForm}
          onSalvar={salvarItem}
          onCancelar={() => setForm(null)}
        />
      ) : null}

      {lista.length === 0 ? (
        <EstadoVazio
          titulo="Nada encontrado"
          mensagem="Ajuste a busca para ver os itens."
        />
      ) : (
        <ul className="space-y-3">
          {lista.map((item) => (
            <ItemLinha
              key={item.id}
              item={item}
              avisado={avisados.has(item.id)}
              ocupado={ocupado === item.id}
              skuAtivo={skuAtivo}
              variantes={variantesPorItem[item.id] ?? []}
              onAvisar={() => avisarFalta(item.id, item.nome)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ItemLinha({
  item,
  avisado,
  ocupado,
  skuAtivo,
  variantes,
  onAvisar,
}: {
  item: ItemCatalogoFuncionario;
  avisado: boolean;
  ocupado: boolean;
  skuAtivo: boolean;
  variantes: VarianteFuncionario[];
  onAvisar: () => void;
}) {
  const baixo = item.tipo === "produto" && item.estoque <= item.estoqueMinimo;
  const [pecasAbertas, setPecasAbertas] = useState(false);
  // Peças por carro/ano: só com SKU ligado, em produto. O funcionário cadastra
  // código/preço/estoque — nunca custo (CLAUDE.md §11).
  const mostrarPecas = skuAtivo && item.tipo === "produto";

  return (
    <li className="rounded-2xl border border-linha bg-superficie p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium text-texto">{item.nome}</p>
        {item.tipo === "produto" ? (
          <span
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-legenda font-medium",
              baixo
                ? "bg-atencao-fundo text-atencao"
                : "bg-fundo text-principal",
            )}
          >
            {item.estoque} em estoque
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-legenda text-texto-secundario">Preço de venda</p>
          <ValorReais
            centavos={item.precoCentavos}
            tamanho="titulo"
            className="text-principal"
          />
        </div>
        {item.tipo === "produto" ? (
          avisado ? (
            <span className="inline-flex items-center gap-1 text-legenda font-medium text-confirmado">
              <Check className="h-4 w-4" aria-hidden="true" />
              Falta avisada
            </span>
          ) : (
            <Button
              variant="secundario"
              size="sm"
              onClick={onAvisar}
              disabled={ocupado}
            >
              {ocupado ? "Avisando..." : "Avisar falta"}
            </Button>
          )
        ) : null}
      </div>

      {mostrarPecas ? (
        <div className="mt-3 border-t border-linha pt-3">
          <button
            type="button"
            onClick={() => setPecasAbertas((v) => !v)}
            aria-expanded={pecasAbertas}
            className="flex w-full items-center justify-between gap-2 text-legenda font-medium text-principal outline-none focus-visible:underline"
          >
            Peças por carro/ano
            {variantes.length ? ` (${variantes.length})` : ""}
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform",
                pecasAbertas ? "rotate-180" : "",
              )}
              aria-hidden="true"
            />
          </button>
          {pecasAbertas ? (
            <div className="mt-2">
              <VariantesItemFuncionario itemId={item.id} variantes={variantes} />
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Aba({
  ativa,
  onClick,
  children,
}: {
  ativa: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativa}
      onClick={onClick}
      className={cn(
        "rounded-lg px-4 py-2 text-corpo font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-principal",
        ativa
          ? "bg-principal text-white"
          : "border border-linha bg-superficie text-texto-secundario hover:text-principal",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Formulário de NOVO item do funcionário: mesmo modal do patrão, mas SEM custo
 * (CLAUDE.md §11). O tipo vem da aba (Produtos/Serviços). Só inclusão — o
 * funcionário não edita preço de item existente nem exclui.
 */
function NovoItem({
  form,
  tipo,
  salvando,
  onChange,
  onSalvar,
  onCancelar,
}: {
  form: NovoItemForm;
  tipo: TipoItem;
  salvando: boolean;
  onChange: (f: NovoItemForm) => void;
  onSalvar: () => void;
  onCancelar: () => void;
}) {
  const ehProduto = tipo === "produto";
  return (
    <div className="space-y-3 rounded-2xl border border-principal bg-superficie p-4">
      <p className="font-grotesk font-bold text-principal">
        {ehProduto ? "Novo produto" : "Novo serviço"}
      </p>
      <Rotulo texto="Nome">
        <input
          value={form.nome}
          onChange={(e) => onChange({ ...form, nome: e.target.value })}
          placeholder={ehProduto ? "Nome do produto" : "Nome do serviço"}
          className={entrada}
        />
      </Rotulo>
      <div className="grid grid-cols-2 gap-3">
        <Rotulo texto="Preço de venda (R$)">
          <EntradaReais
            centavos={form.precoCentavos}
            onChange={(c) => onChange({ ...form, precoCentavos: c })}
          />
        </Rotulo>
        {ehProduto ? (
          <>
            <Rotulo texto="Estoque atual">
              <EntradaInteiro
                valor={form.estoque}
                onChange={(v) => onChange({ ...form, estoque: v })}
              />
            </Rotulo>
            <Rotulo texto="Avisar reposição em">
              <EntradaInteiro
                valor={form.estoqueMinimo}
                onChange={(v) => onChange({ ...form, estoqueMinimo: v })}
              />
            </Rotulo>
          </>
        ) : null}
      </div>
      {!ehProduto ? (
        <Rotulo texto="Descrição do serviço (opcional)">
          <textarea
            value={form.descricao}
            onChange={(e) => onChange({ ...form, descricao: e.target.value })}
            rows={3}
            placeholder="Ex.: Alinhamento com confirmação de folgas e teste de rodagem."
            className={`${entrada} h-auto py-2`}
          />
        </Rotulo>
      ) : null}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={onSalvar} disabled={salvando}>
          {salvando ? "Salvando..." : "Salvar"}
        </Button>
        <Button variant="secundario" onClick={onCancelar} disabled={salvando}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

const entrada =
  "h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

function Rotulo({ texto, children }: { texto: string; children: ReactNode }) {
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
