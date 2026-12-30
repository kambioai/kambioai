"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { LIMITE_ANOTACAO } from "@/lib/validacao/anotacoes";
import { salvarAnotacoesOS } from "@/server/anotacoes-os";

/**
 * Relato do cliente e observações da OS (PLAN-11 Fase 4), nos 3 perfis. Os dois
 * são opcionais e saem no PDF, por isso a tela avisa que o cliente lê.
 */
export function AnotacoesOS({
  osId,
  relato,
  observacoes,
  editavel,
}: {
  osId: string;
  relato: string | null;
  observacoes: string | null;
  /** Funcionário só edita a OS que ele registrou (o banco também barra). */
  editavel: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const vazio = !relato && !observacoes;

  if (editando) {
    return (
      <Formulario
        osId={osId}
        relato={relato ?? ""}
        observacoes={observacoes ?? ""}
        onFechar={() => setEditando(false)}
      />
    );
  }
  if (vazio && !editavel) return null;

  return (
    <Cartao>
      <div className="flex items-start justify-between gap-3">
        <CartaoTitulo>Relato e observações</CartaoTitulo>
        {editavel ? (
          <Button
            variant="secundario"
            size="sm"
            onClick={() => setEditando(true)}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {vazio ? "Escrever" : "Editar"}
          </Button>
        ) : null}
      </div>
      {vazio ? (
        <p className="mt-1 text-legenda text-texto-secundario">
          Anote o que o cliente reclamou e o que a oficina quer deixar
          registrado. Sai no PDF.
        </p>
      ) : (
        <dl className="mt-1 space-y-3">
          <Texto rotulo="Relato do cliente" valor={relato} />
          <Texto rotulo="Observações" valor={observacoes} />
        </dl>
      )}
    </Cartao>
  );
}

function Texto({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  if (!valor) return null;
  return (
    <div>
      <dt className="text-legenda text-texto-secundario">{rotulo}</dt>
      <dd className="whitespace-pre-line break-words text-corpo text-texto">
        {valor}
      </dd>
    </div>
  );
}

function Formulario({
  osId,
  relato: relatoInicial,
  observacoes: observacoesInicial,
  onFechar,
}: {
  osId: string;
  relato: string;
  observacoes: string;
  onFechar: () => void;
}) {
  const router = useRouter();
  const [relato, setRelato] = useState(relatoInicial);
  const [observacoes, setObservacoes] = useState(observacoesInicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      const r = await salvarAnotacoesOS(osId, { relato, observacoes });
      if (!r.ok) return setErro(r.erro);
      onFechar();
      router.refresh();
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Cartao>
      <CartaoTitulo>Relato e observações</CartaoTitulo>
      <form onSubmit={salvar} className="mt-2 space-y-4">
        <Campo
          label="Relato do cliente (opcional)"
          valor={relato}
          onChange={setRelato}
          placeholder="Ex.: Barulho ao frear."
          ajuda="Sai no orçamento e na OS."
        />
        <Campo
          label="Observações (opcional)"
          valor={observacoes}
          onChange={setObservacoes}
          placeholder="Ex.: Pneu traseiro gasto, recomendada a troca."
          ajuda="Sai no orçamento, na OS e no recibo. O cliente vai ler."
        />
        {erro ? (
          <p
            role="alert"
            className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro"
          >
            {erro}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={salvando}>
            {salvando ? "Salvando..." : "Salvar"}
          </Button>
          <Button
            type="button"
            variant="secundario"
            onClick={onFechar}
            disabled={salvando}
          >
            Cancelar
          </Button>
        </div>
      </form>
    </Cartao>
  );
}

function Campo({
  label,
  valor,
  onChange,
  placeholder,
  ajuda,
}: {
  label: string;
  valor: string;
  onChange: (v: string) => void;
  placeholder: string;
  ajuda: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-legenda font-medium text-texto">{label}</span>
      <textarea
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        maxLength={LIMITE_ANOTACAO}
        rows={3}
        placeholder={placeholder}
        className="w-full rounded-xl border border-linha bg-superficie px-3 py-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
      />
      <span className="block text-legenda text-texto-secundario">{ajuda}</span>
    </label>
  );
}
