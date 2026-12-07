"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import {
  adicionarCustoFixo,
  atualizarCustoFixo,
  removerCustoFixo,
} from "@/server/custos";
import type { CustoFixo } from "@/lib/dados";

interface Form {
  id: string | null;
  nome: string;
  valorCentavos: number;
}

/**
 * Custos do mês: listar, adicionar, editar e excluir (grava no banco). Só o
 * patrão edita (PLAN-5 Fase 6); o gerente vê a lista e o total, sem controles —
 * a RLS `custos_patrao` também barra a escrita dele no banco.
 */
export function GerenciarCustos({
  custos,
  editavel = true,
}: {
  custos: CustoFixo[];
  editavel?: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [paraExcluir, setParaExcluir] = useState<CustoFixo | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const total = custos.reduce((s, c) => s + c.valorCentavos, 0);

  async function salvar() {
    if (!form) return;
    if (form.nome.trim() === "") return setErro("Informe o nome do custo.");
    if (form.valorCentavos <= 0) return setErro("Informe o valor.");
    setSalvando(true);
    setErro(null);
    const r = form.id
      ? await atualizarCustoFixo({
          id: form.id,
          nome: form.nome,
          valorCentavos: form.valorCentavos,
        })
      : await adicionarCustoFixo({
          nome: form.nome,
          valorCentavos: form.valorCentavos,
        });
    setSalvando(false);
    if (!r.ok) return setErro(r.erro);
    setForm(null);
    router.refresh();
  }

  async function confirmarExcluir() {
    if (!paraExcluir) return;
    setExcluindo(true);
    const r = await removerCustoFixo(paraExcluir.id);
    setExcluindo(false);
    setParaExcluir(null);
    if (!r.ok) return setErro(r.erro);
    router.refresh();
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Custos do mês
        </h1>
        {editavel ? (
          <Button
            size="sm"
            onClick={() => {
              setErro(null);
              setForm({ id: null, nome: "", valorCentavos: 0 });
            }}
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            Adicionar
          </Button>
        ) : null}
      </div>

      <Cartao>
        <CartaoTitulo>Total por mês</CartaoTitulo>
        <ValorReais centavos={total} tamanho="titulo" className="text-principal" />
      </Cartao>

      {erro ? (
        <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}

      {form && form.id === null ? (
        <CustoForm
          form={form}
          salvando={salvando}
          onChange={setForm}
          onSalvar={salvar}
          onCancelar={() => setForm(null)}
        />
      ) : null}

      {custos.length === 0 ? (
        <EstadoVazio
          titulo="Sem custos ainda"
          mensagem="Toque em Adicionar para incluir aluguel, luz, internet…"
        />
      ) : (
        <ul className="space-y-3">
          {custos.map((c) =>
            form?.id === c.id ? (
              <li key={c.id}>
                <CustoForm
                  form={form}
                  salvando={salvando}
                  onChange={setForm}
                  onSalvar={salvar}
                  onCancelar={() => setForm(null)}
                />
              </li>
            ) : (
              <li
                key={c.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-linha bg-superficie p-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-texto">{c.nome}</p>
                  <ValorReais
                    centavos={c.valorCentavos}
                    className="text-texto-secundario"
                  />
                </div>
                {editavel ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setErro(null);
                        setForm({
                          id: c.id,
                          nome: c.nome,
                          valorCentavos: c.valorCentavos,
                        });
                      }}
                      aria-label={`Editar ${c.nome}`}
                      className="grid h-9 w-9 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setParaExcluir(c)}
                      aria-label={`Excluir ${c.nome}`}
                      className="grid h-9 w-9 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-erro focus-visible:ring-2 focus-visible:ring-principal"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </li>
            ),
          )}
        </ul>
      )}

      <ModalConfirmacao
        aberto={paraExcluir !== null}
        titulo="Excluir custo?"
        mensagem={`"${paraExcluir?.nome ?? ""}" será removido dos custos do mês.`}
        textoConfirmar="Excluir"
        perigo
        ocupado={excluindo}
        onConfirmar={confirmarExcluir}
        onCancelar={() => setParaExcluir(null)}
      />
    </section>
  );
}

function CustoForm({
  form,
  salvando,
  onChange,
  onSalvar,
  onCancelar,
}: {
  form: Form;
  salvando: boolean;
  onChange: (f: Form) => void;
  onSalvar: () => void;
  onCancelar: () => void;
}) {
  const entrada =
    "h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";
  return (
    <div className="space-y-3 rounded-2xl border border-principal bg-superficie p-4">
      <p className="font-grotesk font-bold text-principal">
        {form.id ? "Editar custo" : "Novo custo"}
      </p>
      <label className="block space-y-1.5">
        <span className="block text-legenda font-medium text-texto">Nome</span>
        <input
          value={form.nome}
          onChange={(e) => onChange({ ...form, nome: e.target.value })}
          placeholder="Ex.: Aluguel"
          className={entrada}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="block text-legenda font-medium text-texto">
          Valor por mês (R$)
        </span>
        <input
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={form.valorCentavos > 0 ? form.valorCentavos / 100 : ""}
          onChange={(e) =>
            onChange({
              ...form,
              valorCentavos: Math.round((parseFloat(e.target.value) || 0) * 100),
            })
          }
          aria-label="Valor em reais"
          className={entrada}
        />
      </label>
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
