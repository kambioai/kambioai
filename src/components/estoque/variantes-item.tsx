"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import type { VarianteCatalogo } from "@/lib/dados";
import {
  adicionarVariante,
  atualizarVariante,
  removerVariante,
} from "@/server/variantes";

// PLAN-4 Fase 1: aplicações (peças por carro/ano) de um item do catálogo.
// Só aparece quando o SKU está ligado e o item é PRODUTO já salvo (tem id, pois
// a variante referencia o item). Cadastro por digitação — a IA não encosta aqui.

interface VarForm {
  id: string | null;
  marca: string;
  modelo: string;
  anoDe: string;
  anoAte: string;
  motorVersao: string;
  codigo: string;
  custoCentavos: number;
  precoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
}

function formVazio(): VarForm {
  return {
    id: null,
    marca: "",
    modelo: "",
    anoDe: "",
    anoAte: "",
    motorVersao: "",
    codigo: "",
    custoCentavos: 0,
    precoCentavos: 0,
    estoque: 0,
    estoqueMinimo: 0,
  };
}

function rotuloAplicacao(v: VarianteCatalogo): string {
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

export function VariantesItem({
  itemId,
  variantes,
}: {
  itemId: string;
  variantes: VarianteCatalogo[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<VarForm | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [paraExcluir, setParaExcluir] = useState<VarianteCatalogo | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  function abrirNovo() {
    setErro(null);
    setForm(formVazio());
  }

  function abrirEdicao(v: VarianteCatalogo) {
    setErro(null);
    setForm({
      id: v.id,
      marca: v.marca,
      modelo: v.modelo,
      anoDe: v.anoDe ? String(v.anoDe) : "",
      anoAte: v.anoAte ? String(v.anoAte) : "",
      motorVersao: v.motorVersao ?? "",
      codigo: v.codigo ?? "",
      custoCentavos: v.custoCentavos,
      precoCentavos: v.precoCentavos,
      estoque: v.estoque,
      estoqueMinimo: v.estoqueMinimo,
    });
  }

  async function salvar() {
    if (!form) return;
    if (form.marca.trim() === "" || form.modelo.trim() === "") {
      setErro("Informe marca e modelo.");
      return;
    }
    setSalvando(true);
    setErro(null);
    const anoDe = form.anoDe ? Number(form.anoDe) : null;
    const anoAte = form.anoAte ? Number(form.anoAte) : null;
    const dados = {
      itemId,
      marca: form.marca,
      modelo: form.modelo,
      anoDe,
      anoAte,
      motorVersao: form.motorVersao,
      codigo: form.codigo,
      custoCentavos: form.custoCentavos,
      precoCentavos: form.precoCentavos,
      estoque: form.estoque,
      estoqueMinimo: form.estoqueMinimo,
    };
    const r = form.id
      ? await atualizarVariante({ ...dados, id: form.id })
      : await adicionarVariante(dados);
    setSalvando(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setForm(null);
    router.refresh();
  }

  async function confirmarExcluir() {
    if (!paraExcluir) return;
    setExcluindo(true);
    const r = await removerVariante(paraExcluir.id);
    setExcluindo(false);
    setParaExcluir(null);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-2 rounded-xl border border-linha bg-fundo p-3">
      <div className="flex items-center justify-between">
        <span className="text-legenda font-medium text-texto">
          Peças por carro/ano
        </span>
        {form === null ? (
          <button
            type="button"
            onClick={abrirNovo}
            className="inline-flex items-center gap-1.5 rounded-full border border-linha bg-superficie px-3 py-1 text-legenda font-medium text-principal outline-none hover:border-principal focus-visible:ring-2 focus-visible:ring-principal"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Adicionar peça
          </button>
        ) : null}
      </div>

      {erro ? (
        <p className="rounded-lg bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}

      {variantes.length === 0 && form === null ? (
        <p className="text-legenda text-texto-secundario">
          Nenhuma peça cadastrada. Toque em “Adicionar peça” para cadastrar
          código, preço e estoque por carro/ano.
        </p>
      ) : null}

      {variantes.length > 0 ? (
        <ul className="space-y-2">
          {variantes.map((v) =>
            form?.id === v.id ? (
              <li key={v.id}>
                <VarForm
                  form={form}
                  salvando={salvando}
                  onChange={setForm}
                  onSalvar={salvar}
                  onCancelar={() => setForm(null)}
                />
              </li>
            ) : (
              <li
                key={v.id}
                className="flex items-start justify-between gap-2 rounded-lg bg-superficie px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-corpo font-medium text-texto">
                    {rotuloAplicacao(v)}
                  </p>
                  <p className="text-legenda text-texto-secundario">
                    {v.codigo ? `Cód. ${v.codigo} · ` : ""}
                    <ValorReais centavos={v.precoCentavos} /> · {v.estoque} em
                    estoque
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => abrirEdicao(v)}
                    aria-label={`Editar ${rotuloAplicacao(v)}`}
                    className="grid h-8 w-8 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setParaExcluir(v)}
                    aria-label={`Excluir ${rotuloAplicacao(v)}`}
                    className="grid h-8 w-8 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-erro focus-visible:ring-2 focus-visible:ring-principal"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      ) : null}

      {form && form.id === null ? (
        <VarForm
          form={form}
          salvando={salvando}
          onChange={setForm}
          onSalvar={salvar}
          onCancelar={() => setForm(null)}
        />
      ) : null}

      <ModalConfirmacao
        aberto={paraExcluir !== null}
        titulo="Excluir peça?"
        mensagem={`"${paraExcluir ? rotuloAplicacao(paraExcluir) : ""}" será removida. Essa ação não dá pra desfazer.`}
        textoConfirmar="Excluir"
        perigo
        ocupado={excluindo}
        onConfirmar={confirmarExcluir}
        onCancelar={() => setParaExcluir(null)}
      />
    </div>
  );
}

function VarForm({
  form,
  salvando,
  onChange,
  onSalvar,
  onCancelar,
}: {
  form: VarForm;
  salvando: boolean;
  onChange: (f: VarForm) => void;
  onSalvar: () => void;
  onCancelar: () => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-principal bg-superficie p-3">
      <div className="grid grid-cols-2 gap-2">
        <Campo texto="Marca">
          <input
            value={form.marca}
            onChange={(e) => onChange({ ...form, marca: e.target.value })}
            placeholder="Ex.: Chevrolet"
            className={entrada}
          />
        </Campo>
        <Campo texto="Modelo">
          <input
            value={form.modelo}
            onChange={(e) => onChange({ ...form, modelo: e.target.value })}
            placeholder="Ex.: Onix"
            className={entrada}
          />
        </Campo>
        <Campo texto="Ano (de)">
          <EntradaAno
            valor={form.anoDe}
            onChange={(v) => onChange({ ...form, anoDe: v })}
          />
        </Campo>
        <Campo texto="Ano (até)">
          <EntradaAno
            valor={form.anoAte}
            onChange={(v) => onChange({ ...form, anoAte: v })}
          />
        </Campo>
        <Campo texto="Motor/versão (opcional)">
          <input
            value={form.motorVersao}
            onChange={(e) => onChange({ ...form, motorVersao: e.target.value })}
            placeholder="Ex.: 1.0 / 1.4"
            className={entrada}
          />
        </Campo>
        <Campo texto="Código da peça">
          <input
            value={form.codigo}
            onChange={(e) => onChange({ ...form, codigo: e.target.value })}
            placeholder="Ex.: 7701-205-447"
            className={entrada}
          />
        </Campo>
        <Campo texto="Custo (R$)">
          <EntradaReais
            centavos={form.custoCentavos}
            onChange={(c) => onChange({ ...form, custoCentavos: c })}
          />
        </Campo>
        <Campo texto="Preço de venda (R$)">
          <EntradaReais
            centavos={form.precoCentavos}
            onChange={(c) => onChange({ ...form, precoCentavos: c })}
          />
        </Campo>
        <Campo texto="Estoque atual">
          <EntradaInteiro
            valor={form.estoque}
            onChange={(v) => onChange({ ...form, estoque: v })}
          />
        </Campo>
        <Campo texto="Avisar reposição em">
          <EntradaInteiro
            valor={form.estoqueMinimo}
            onChange={(v) => onChange({ ...form, estoqueMinimo: v })}
          />
        </Campo>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={onSalvar} disabled={salvando}>
          {salvando ? "Salvando..." : "Salvar peça"}
        </Button>
        <Button variant="secundario" onClick={onCancelar} disabled={salvando}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

const entrada =
  "h-11 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

function Campo({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="block text-legenda font-medium text-texto">{texto}</span>
      {children}
    </label>
  );
}

function EntradaAno({
  valor,
  onChange,
}: {
  valor: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      type="number"
      min={1900}
      max={2100}
      step="1"
      inputMode="numeric"
      value={valor}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Ex.: 2012"
      aria-label="Ano"
      className={entrada}
    />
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
