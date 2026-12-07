"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { segmentoLivreValido } from "@/lib/onboarding/segmento";
import { rotuloSegmento } from "@/lib/rotulos";
import { atualizarEmpresa } from "@/server/empresa";
import type { Segmento } from "@/types";

const SEGMENTOS = Object.keys(rotuloSegmento) as Segmento[];

const entradaClasse =
  "h-[52px] w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

export interface EmpresaCard {
  nome: string;
  cidade: string;
  segmento: Segmento;
  segmentoLivre: string | null;
}

/** Rótulo do segmento pra exibição: no "outro", mostra o texto digitado. */
function rotuloSegmentoCard(e: EmpresaCard): string {
  if (e.segmento === "outro") return e.segmentoLivre?.trim() || "Outro";
  return rotuloSegmento[e.segmento];
}

/**
 * Card da Empresa na Conta (PLAN-5 Fase 4): só leitura por padrão, com botão
 * "Editar" que abre o formulário. Só o patrão vê esta tela; a edição ainda é
 * barrada no servidor e na RLS. Grava a alteração na auditoria (trigger 0028).
 */
export function EmpresaEditavel({
  empresa,
  editavel = true,
}: {
  empresa: EmpresaCard;
  // Só o patrão edita (PLAN-5 Fase 4). O gerente vê o card só de leitura.
  editavel?: boolean;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);

  if (!editando) {
    return (
      <Cartao>
        <div className="flex items-start justify-between gap-3">
          <CartaoTitulo>Empresa</CartaoTitulo>
          {editavel ? (
            <Button
              variant="secundario"
              size="sm"
              onClick={() => setEditando(true)}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Editar
            </Button>
          ) : null}
        </div>
        <dl className="mt-1 space-y-1 text-corpo">
          <Linha rotulo="Nome" valor={empresa.nome} />
          <Linha rotulo="Cidade" valor={empresa.cidade} />
          <Linha rotulo="Segmento" valor={rotuloSegmentoCard(empresa)} />
        </dl>
      </Cartao>
    );
  }

  return (
    <FormularioEmpresa
      empresa={empresa}
      onCancelar={() => setEditando(false)}
      onSalvo={() => {
        setEditando(false);
        router.refresh();
      }}
    />
  );
}

function FormularioEmpresa({
  empresa,
  onCancelar,
  onSalvo,
}: {
  empresa: EmpresaCard;
  onCancelar: () => void;
  onSalvo: () => void;
}) {
  const [nome, setNome] = useState(empresa.nome);
  const [cidade, setCidade] = useState(empresa.cidade);
  const [segmento, setSegmento] = useState<Segmento>(empresa.segmento);
  const [segmentoLivre, setSegmentoLivre] = useState(empresa.segmentoLivre ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function salvar() {
    setErro(null);
    if (nome.trim().length < 2) {
      setErro("Informe o nome da oficina.");
      return;
    }
    if (cidade.trim().length < 2) {
      setErro("Informe a cidade.");
      return;
    }
    if (segmento === "outro" && !segmentoLivreValido(segmentoLivre)) {
      setErro("Digite o segmento da sua oficina.");
      return;
    }

    setOcupado(true);
    const r = await atualizarEmpresa({
      nome: nome.trim(),
      cidade: cidade.trim(),
      segmento,
      segmentoLivre: segmento === "outro" ? segmentoLivre.trim() : undefined,
    });
    setOcupado(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    onSalvo();
  }

  return (
    <Cartao>
      <CartaoTitulo>Editar empresa</CartaoTitulo>
      <div className="mt-2 space-y-4">
        <Campo label="Nome da oficina">
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className={entradaClasse}
          />
        </Campo>
        <Campo label="Cidade">
          <input
            value={cidade}
            onChange={(e) => setCidade(e.target.value)}
            className={entradaClasse}
          />
        </Campo>
        <Campo label="Segmento">
          <select
            value={segmento}
            onChange={(e) => setSegmento(e.target.value as Segmento)}
            className={entradaClasse}
          >
            {SEGMENTOS.map((sg) => (
              <option key={sg} value={sg}>
                {rotuloSegmento[sg]}
              </option>
            ))}
          </select>
        </Campo>
        {segmento === "outro" ? (
          <Campo label="Qual o segmento da sua oficina?">
            <input
              value={segmentoLivre}
              onChange={(e) => setSegmentoLivre(e.target.value)}
              placeholder="Ex.: Retífica de motores"
              maxLength={60}
              aria-label="Segmento da oficina"
              className={entradaClasse}
            />
          </Campo>
        ) : null}

        {erro ? (
          <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
            {erro}
          </p>
        ) : null}

        <div className="flex gap-2">
          <Button onClick={salvar} disabled={ocupado} className="flex-1">
            {ocupado ? "Salvando…" : "Salvar"}
          </Button>
          <Button
            variant="secundario"
            onClick={onCancelar}
            disabled={ocupado}
            className="flex-1"
          >
            Cancelar
          </Button>
        </div>
      </div>
    </Cartao>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-texto-secundario">{rotulo}</dt>
      <dd className="font-medium text-texto">{valor}</dd>
    </div>
  );
}

function Campo({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-legenda font-medium text-texto">{label}</span>
      {children}
    </label>
  );
}
