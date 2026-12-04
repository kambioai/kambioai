import type { ReactNode } from "react";
import { Plus, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { cn } from "@/lib/utils";

/**
 * Cartão de confirmação de voz (CLAUDE.md §6). Nada salva sem passar por aqui.
 * Para o PATRÃO mostra custo e lucro; para o FUNCIONÁRIO esses campos somem
 * (`mostrarDinheiro=false`) — a tela nunca revela custo/lucro ao funcionário.
 */
export interface DadosConfirmacao {
  placa: string;
  modelo: string;
  marca: string | null;
  ano: number | null;
  km: number | null;
  cliente: string | null;
  pagamento: string;
  itens: {
    descricao: string;
    quantidade: number;
    precoCentavos: number;
    foraDoCatalogo?: boolean;
    // SKU (PLAN-4 Fase 2):
    codigo?: string | null;
    aplicacaoRotulo?: string | null;
    opcoes?: { varianteId: string; rotulo: string; precoCentavos: number }[] | null;
    semVariante?: boolean;
  }[];
  totalCentavos: number;
  custoCentavos: number;
  taxaCentavos: number;
}

export function CartaoConfirmacao({
  dados,
  mostrarDinheiro = true,
  campoCustoPeca = false,
  onConfirmar,
  onCorrigir,
  onCadastrarItem,
  onEscolherVariante,
  onGerarPdf,
  gerandoPdf = false,
  salvando = false,
}: {
  dados: DadosConfirmacao;
  mostrarDinheiro?: boolean;
  /** Ação do "Cadastrar agora" (quando ausente, botão fica só visual). */
  onConfirmar?: () => void;
  /** Ação do "Corrigir". */
  onCorrigir?: () => void;
  /** M4.7: abre o cadastro do item fora do catálogo (índice do item). */
  onCadastrarItem?: (index: number) => void;
  /** SKU (Fase 2): usuário escolhe a versão quando há mais de uma variante. */
  onEscolherVariante?: (index: number, varianteId: string) => void;
  /** Fase 7: gera o PDF do orçamento/OS (só valores de venda). */
  onGerarPdf?: () => void;
  gerandoPdf?: boolean;
  salvando?: boolean;
  /**
   * Campo onde o FUNCIONÁRIO informa quanto pagou numa peça que ele mesmo
   * comprou (CLAUDE.md §11). É um valor que ele digita — não revela custo nem
   * lucro do catálogo. Só o patrão enxerga esse número depois.
   */
  campoCustoPeca?: boolean;
}) {
  const lucroCentavos =
    dados.totalCentavos - dados.custoCentavos - dados.taxaCentavos;
  const prejuizo = lucroCentavos < 0;
  // SKU: enquanto houver item com mais de uma variante pro carro, o usuário
  // precisa escolher a versão antes de salvar (o preço depende disso).
  const precisaEscolher = dados.itens.some(
    (it) => it.opcoes && it.opcoes.length > 0,
  );

  // Linha do veículo: marca+modelo · ano · km · cliente (só o que tem).
  const linhaVeiculo = [
    [dados.marca, dados.modelo].filter(Boolean).join(" ").trim(),
    dados.ano ? String(dados.ano) : "",
    dados.km != null ? `${dados.km.toLocaleString("pt-BR")} km` : "",
    dados.cliente ?? "",
  ]
    .filter((p) => p !== "")
    .join(" · ");

  return (
    <div className="space-y-4 rounded-2xl border border-linha bg-superficie p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-grotesk text-titulo font-bold text-principal">
            {dados.placa}
          </p>
          {linhaVeiculo ? (
            <p className="text-corpo text-texto-secundario">{linhaVeiculo}</p>
          ) : null}
        </div>
        <span className="rounded-full bg-fundo px-3 py-1 text-legenda font-medium text-principal">
          {dados.pagamento}
        </span>
      </div>

      <ul className="divide-y divide-linha rounded-xl border border-linha">
        {dados.itens.map((item, i) => (
          <li key={`${item.descricao}-${i}`} className="px-3 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-corpo text-texto">
                {item.quantidade > 1 ? `${item.quantidade}× ` : ""}
                {item.descricao}
              </span>
              <ValorReais
                centavos={item.precoCentavos * item.quantidade}
                className="text-texto"
              />
            </div>
            {onCadastrarItem && item.foraDoCatalogo ? (
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-legenda text-atencao">
                  Fora do catálogo
                </span>
                <button
                  type="button"
                  onClick={() => onCadastrarItem(i)}
                  className="inline-flex items-center gap-1 rounded-lg border border-destaque px-2.5 py-1 text-legenda font-medium text-destaque outline-none hover:bg-destaque/5 focus-visible:ring-2 focus-visible:ring-destaque"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Cadastrar item
                </button>
              </div>
            ) : null}

            {/* SKU: peça resolvida (aplicação + código) */}
            {item.aplicacaoRotulo ? (
              <p className="mt-1 text-legenda text-texto-secundario">
                {item.aplicacaoRotulo}
                {item.codigo ? ` · cód. ${item.codigo}` : ""}
              </p>
            ) : null}

            {/* SKU: mais de uma versão pro carro → escolher */}
            {item.opcoes && item.opcoes.length > 0 ? (
              <div className="mt-1.5 space-y-1">
                <span className="block text-legenda text-atencao">
                  Qual versão do veículo?
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {item.opcoes.map((op) => (
                    <button
                      key={op.varianteId}
                      type="button"
                      onClick={() => onEscolherVariante?.(i, op.varianteId)}
                      disabled={salvando}
                      className="inline-flex items-center gap-1 rounded-full border border-principal px-2.5 py-1 text-legenda font-medium text-principal outline-none hover:bg-principal/5 focus-visible:ring-2 focus-visible:ring-principal disabled:opacity-60"
                    >
                      {op.rotulo} ·{" "}
                      <ValorReais centavos={op.precoCentavos} />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* SKU: sem peça cadastrada pro carro → preço padrão */}
            {item.semVariante ? (
              <p className="mt-1 text-legenda text-atencao">
                Sem peça cadastrada pro veículo — usando o preço padrão.
              </p>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="space-y-2">
        <Linha rotulo="Total" destaque>
          <ValorReais centavos={dados.totalCentavos} tamanho="titulo" />
        </Linha>
        {mostrarDinheiro ? (
          <>
            <Linha rotulo="Custo">
              <ValorReais centavos={dados.custoCentavos} />
            </Linha>
            <Linha rotulo="Taxa">
              <ValorReais centavos={dados.taxaCentavos} />
            </Linha>
            <Linha rotulo="Lucro" destaque>
              <ValorReais
                centavos={lucroCentavos}
                tamanho="titulo"
                className={prejuizo ? "text-erro" : "text-confirmado"}
              />
            </Linha>
          </>
        ) : null}
      </div>

      {mostrarDinheiro && prejuizo ? (
        <div className="flex items-center gap-2 rounded-xl bg-atencao-fundo px-3 py-2 text-legenda text-atencao">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          Atenção: esse serviço está dando prejuízo.
        </div>
      ) : null}

      {campoCustoPeca ? (
        <div className="space-y-1.5 rounded-xl border border-linha bg-fundo p-3">
          <label
            htmlFor="custo-peca-comprada"
            className="block text-legenda font-medium text-texto"
          >
            Comprou alguma peça pra esse serviço?
          </label>
          <p className="text-legenda text-texto-secundario">
            Informe quanto você pagou. Só o patrão vê esse valor.
          </p>
          <div className="flex items-center gap-2">
            <span className="text-corpo text-texto-secundario">R$</span>
            <input
              id="custo-peca-comprada"
              inputMode="decimal"
              placeholder="0,00"
              className="h-12 flex-1 rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
            />
          </div>
        </div>
      ) : null}

      {precisaEscolher ? (
        <div className="flex items-center gap-2 rounded-xl bg-atencao-fundo px-3 py-2 text-legenda text-atencao">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          Escolha a versão da peça acima para fechar a conta.
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="principal"
          className="w-full sm:flex-1"
          onClick={onConfirmar}
          disabled={salvando || gerandoPdf || precisaEscolher}
        >
          {salvando ? "Salvando..." : "Cadastrar agora"}
        </Button>
        <Button
          variant="secundario"
          className="w-full sm:flex-1"
          onClick={onCorrigir}
          disabled={salvando || gerandoPdf}
        >
          Corrigir
        </Button>
        {onGerarPdf ? (
          <Button
            variant="secundario"
            className="w-full sm:flex-1"
            onClick={onGerarPdf}
            disabled={salvando || gerandoPdf}
          >
            {gerandoPdf ? "Gerando..." : "Gerar PDF"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Linha({
  rotulo,
  children,
  destaque = false,
}: {
  rotulo: string;
  children: ReactNode;
  destaque?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span
        className={cn(
          "text-corpo",
          destaque ? "font-medium text-texto" : "text-texto-secundario",
        )}
      >
        {rotulo}
      </span>
      {children}
    </div>
  );
}
