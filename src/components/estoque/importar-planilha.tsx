"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, FileUp, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import {
  importarPlanilha,
  type ErroLinha,
  type ResultadoImportacao,
} from "@/lib/importacao/parse";
import { importarCatalogo, type ResultadoImportacao as ResultadoGravacao } from "@/server/importacao";

// PLAN-8 Fase 3: folha "Importar planilha" (Estoque do patrão/gerente). Lê o CSV
// no navegador com a lib pura, mostra a PRÉVIA (itens prontos + erros por linha)
// e só grava ao confirmar — a gravação é a Server Action (transação no banco).

type Fase = "escolher" | "previa" | "gravando" | "fim";

export function ImportarPlanilha() {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [fase, setFase] = useState<Fase>("escolher");
  const [nomeArquivo, setNomeArquivo] = useState("");
  const [previa, setPrevia] = useState<ResultadoImportacao | null>(null);
  const [resultado, setResultado] = useState<ResultadoGravacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const reiniciar = useCallback(() => {
    setFase("escolher");
    setNomeArquivo("");
    setPrevia(null);
    setResultado(null);
    setErro(null);
    if (inputRef.current) inputRef.current.value = "";
  }, []);

  const fechar = useCallback(() => {
    setAberto(false);
    reiniciar();
  }, [reiniciar]);

  useEffect(() => {
    if (!aberto) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") fechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto, fechar]);

  async function aoEscolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    setErro(null);
    setNomeArquivo(arquivo.name);
    let texto: string;
    try {
      texto = await arquivo.text();
    } catch {
      setErro("Não consegui ler o arquivo. Tente de novo.");
      return;
    }
    const r = importarPlanilha(texto);
    setPrevia(r);
    setFase("previa");
  }

  async function confirmar() {
    if (!previa || previa.itens.length === 0) return;
    setFase("gravando");
    setErro(null);
    const r = await importarCatalogo(
      previa.itens.map((it) => ({
        nome: it.nome,
        tipo: it.tipo,
        custoCentavos: it.custoCentavos,
        precoCentavos: it.precoCentavos,
        estoque: it.estoque,
        estoqueMinimo: it.estoqueMinimo,
        variantes: it.variantes.map((v) => ({
          marca: v.marca,
          modelo: v.modelo,
          anoDe: v.anoDe,
          anoAte: v.anoAte,
          motorVersao: v.motorVersao,
          codigo: v.codigo,
          custoCentavos: v.custoCentavos,
          precoCentavos: v.precoCentavos,
          estoque: v.estoque,
          estoqueMinimo: v.estoqueMinimo,
        })),
      })),
    );
    if (!r.ok) {
      setErro(r.erro ?? "Não consegui salvar. Tente de novo.");
      setFase("previa");
      return;
    }
    setResultado(r);
    setFase("fim");
    router.refresh();
  }

  return (
    <>
      <Button
        variant="secundario"
        className="h-12 shrink-0"
        onClick={() => setAberto(true)}
      >
        <Upload className="h-5 w-5" aria-hidden="true" />
        Importar planilha
      </Button>

      {aberto ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Importar planilha"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={fechar}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-linha bg-superficie shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-linha px-5 py-4">
              <h2 className="font-grotesk text-titulo font-bold text-principal">
                Importar planilha
              </h2>
              <button
                type="button"
                aria-label="Fechar"
                onClick={fechar}
                className="rounded-lg p-1 text-texto-secundario outline-none hover:bg-fundo focus-visible:ring-2 focus-visible:ring-principal"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {erro ? (
                <p className="mb-4 rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
                  {erro}
                </p>
              ) : null}

              {fase === "escolher" ? (
                <PassoEscolher
                  nomeArquivo={nomeArquivo}
                  inputRef={inputRef}
                  onEscolher={aoEscolherArquivo}
                />
              ) : null}

              {fase === "previa" && previa ? (
                <PassoPrevia previa={previa} />
              ) : null}

              {fase === "gravando" ? (
                <p className="py-8 text-center text-corpo text-texto-secundario">
                  Cadastrando os itens...
                </p>
              ) : null}

              {fase === "fim" && resultado ? (
                <PassoFim resultado={resultado} />
              ) : null}
            </div>

            <div className="flex gap-2 border-t border-linha px-5 py-4">
              {fase === "previa" && previa ? (
                <>
                  <Button
                    variant="secundario"
                    className="flex-1"
                    onClick={reiniciar}
                  >
                    Trocar arquivo
                  </Button>
                  <Button
                    className="flex-1"
                    disabled={previa.itens.length === 0}
                    onClick={confirmar}
                  >
                    {previa.itens.length === 0
                      ? "Nada para cadastrar"
                      : `Cadastrar ${previa.itens.length} ${previa.itens.length === 1 ? "item" : "itens"}`}
                  </Button>
                </>
              ) : null}
              {fase === "fim" ? (
                <Button className="flex-1" onClick={fechar}>
                  Concluir
                </Button>
              ) : null}
              {fase === "escolher" ? (
                <Button variant="secundario" className="flex-1" onClick={fechar}>
                  Cancelar
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function PassoEscolher({
  nomeArquivo,
  inputRef,
  onEscolher,
}: {
  nomeArquivo: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onEscolher: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <p className="font-medium text-texto">1. Baixe um modelo</p>
        <p className="mb-3 text-legenda text-texto-secundario">
          Preencha a planilha no Excel ou no Google Planilhas. Não mude o nome
          das colunas.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <a
            href="/modelos/kambio-produtos-simples.csv"
            download
            className="flex items-center gap-2 rounded-xl border border-linha bg-fundo px-3 py-3 text-legenda font-medium text-principal outline-none hover:bg-linha/40 focus-visible:ring-2 focus-visible:ring-principal"
          >
            <Download className="h-5 w-5 shrink-0" aria-hidden="true" />
            Produtos e serviços
          </a>
          <a
            href="/modelos/kambio-pecas-por-carro.csv"
            download
            className="flex items-center gap-2 rounded-xl border border-linha bg-fundo px-3 py-3 text-legenda font-medium text-principal outline-none hover:bg-linha/40 focus-visible:ring-2 focus-visible:ring-principal"
          >
            <Download className="h-5 w-5 shrink-0" aria-hidden="true" />
            Peças por carro/ano
          </a>
        </div>
        <ul className="mt-3 space-y-1 rounded-xl bg-fundo px-3 py-3 text-legenda text-texto-secundario">
          <li>
            A coluna <strong className="text-texto">tipo</strong> decide onde o
            item entra: escreva <strong className="text-texto">produto</strong> ou{" "}
            <strong className="text-texto">servico</strong> em cada linha (em
            branco vira produto). Serviço não usa estoque.
          </li>
          <li>Preço pode ser 35,00 ou 35 — do jeito que você escreve no dia a dia.</li>
          <li>Item com nome que já existe no seu catálogo é ignorado (não apaga o atual).</li>
          <li>Não mude o nome das colunas nem apague a primeira linha.</li>
        </ul>
      </div>

      <div>
        <p className="font-medium text-texto">2. Suba o arquivo preenchido</p>
        <p className="mb-3 text-legenda text-texto-secundario">
          Aceita arquivo <strong>.csv</strong>. Você confere tudo antes de
          salvar.
        </p>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-linha bg-fundo px-4 py-8 text-center outline-none hover:border-principal focus-within:ring-2 focus-within:ring-principal">
          <FileUp className="h-8 w-8 text-texto-secundario" aria-hidden="true" />
          <span className="text-corpo font-medium text-principal">
            Escolher arquivo CSV
          </span>
          {nomeArquivo ? (
            <span className="text-legenda text-texto-secundario">
              {nomeArquivo}
            </span>
          ) : null}
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={onEscolher}
          />
        </label>
      </div>
    </div>
  );
}

/** Gera e baixa um CSV com as linhas que deram problema (para corrigir e subir de novo). */
function baixarRelatorioErros(erros: ErroLinha[]) {
  const linhas = [
    ["linha", "coluna", "problema"],
    ...erros.map((e) => [String(e.linha), e.coluna ?? "", e.mensagem]),
  ];
  const csv = linhas
    .map((cols) => cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
  // ﻿ (BOM) para o Excel abrir os acentos corretamente.
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "relatorio-importacao.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function PassoPrevia({ previa }: { previa: ResultadoImportacao }) {
  const prontos = previa.itens.length;
  const problemas = previa.erros.length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1 rounded-lg bg-confirmado/10 px-3 py-1 text-legenda font-medium text-confirmado">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {prontos} {prontos === 1 ? "item pronto" : "itens prontos"}
        </span>
        {problemas > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-atencao-fundo px-3 py-1 text-legenda font-medium text-atencao">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {problemas} {problemas === 1 ? "linha com problema" : "linhas com problema"}
          </span>
        ) : null}
      </div>

      {previa.modelo === "variantes" ? (
        <p className="rounded-xl bg-atencao-fundo px-3 py-2 text-legenda text-atencao">
          Esta planilha tem peças por carro/ano. Importar vai ligar o controle
          por peça/aplicação da sua oficina.
        </p>
      ) : null}

      {prontos > 0 ? (
        <div>
          <p className="mb-2 text-legenda font-medium text-texto-secundario">
            Itens que vão ser cadastrados
          </p>
          <ul className="divide-y divide-linha overflow-hidden rounded-xl border border-linha">
            {previa.itens.slice(0, 50).map((it, i) => (
              <li
                key={`${it.nome}-${i}`}
                className="flex items-center justify-between gap-3 px-3 py-2"
              >
                <span className="min-w-0 truncate text-corpo text-texto">
                  {it.nome}
                  {it.variantes.length > 0 ? (
                    <span className="text-texto-secundario">
                      {" "}
                      · {it.variantes.length}{" "}
                      {it.variantes.length === 1 ? "variação" : "variações"}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-legenda font-medium text-principal">
                  <ValorReais centavos={it.precoCentavos} />
                </span>
              </li>
            ))}
          </ul>
          {prontos > 50 ? (
            <p className="mt-2 text-legenda text-texto-secundario">
              …e mais {prontos - 50}.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          Nenhum item válido nesta planilha. Confira as colunas e tente de novo.
        </p>
      )}

      {problemas > 0 ? (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-legenda font-medium text-texto-secundario">
              Linhas com problema (vão ser ignoradas)
            </p>
            <button
              type="button"
              onClick={() => baixarRelatorioErros(previa.erros)}
              className="inline-flex shrink-0 items-center gap-1 text-legenda font-medium text-principal underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-principal"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Baixar relatório
            </button>
          </div>
          <ul className="space-y-1">
            {previa.erros.slice(0, 50).map((er, i) => (
              <li key={i} className="text-legenda text-texto-secundario">
                <span className="font-medium text-atencao">Linha {er.linha}:</span>{" "}
                {er.mensagem}
              </li>
            ))}
          </ul>
          {problemas > 50 ? (
            <p className="mt-1 text-legenda text-texto-secundario">
              …e mais {problemas - 50}.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PassoFim({ resultado }: { resultado: ResultadoGravacao }) {
  const inseridos = resultado.inseridos ?? 0;
  const ignorados = resultado.ignorados ?? 0;
  const nomes = resultado.ignoradosNomes ?? [];
  return (
    <div className="space-y-4 py-2">
      <div className="flex flex-col items-center gap-2 text-center">
        <CheckCircle2 className="h-10 w-10 text-confirmado" aria-hidden="true" />
        <p className="font-grotesk text-titulo font-bold text-principal">
          {inseridos} {inseridos === 1 ? "item cadastrado" : "itens cadastrados"}
        </p>
        {resultado.variantes ? (
          <p className="text-legenda text-texto-secundario">
            {resultado.variantes}{" "}
            {resultado.variantes === 1 ? "variação" : "variações"} por carro/ano.
          </p>
        ) : null}
      </div>

      {ignorados > 0 ? (
        <div className="rounded-xl bg-atencao-fundo px-3 py-3">
          <p className="text-legenda font-medium text-atencao">
            {ignorados} {ignorados === 1 ? "item já existia" : "itens já existiam"} e
            {ignorados === 1 ? " foi ignorado" : " foram ignorados"}:
          </p>
          <p className="mt-1 text-legenda text-texto-secundario">
            {nomes.slice(0, 30).join(", ")}
            {nomes.length > 30 ? `…e mais ${nomes.length - 30}.` : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}
