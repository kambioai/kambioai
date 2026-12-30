"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { formatarCep, formatarCnpj, formatarTelefone } from "@/lib/formato";
import { segmentoLivreValido } from "@/lib/onboarding/segmento";
import { rotuloSegmento } from "@/lib/rotulos";
import { cn } from "@/lib/utils";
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
  telefone: string | null;
  cnpj: string | null;
  enderecoCep: string | null;
  enderecoLogradouro: string | null;
  enderecoNumero: string | null;
  enderecoBairro: string | null;
  enderecoUf: string | null;
  garantiaDias: number | null;
  garantiaTexto: string | null;
  orcamentoValidadeDias: number | null;
}

/** Endereço numa linha só, com o que estiver preenchido. */
function enderecoCard(e: EmpresaCard): string {
  const rua = [e.enderecoLogradouro, e.enderecoNumero].filter(Boolean).join(", ");
  return [rua, e.enderecoBairro, e.enderecoCep ? formatarCep(e.enderecoCep) : null]
    .filter(Boolean)
    .join(" · ");
}

const dias = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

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
          {empresa.telefone ? (
            <Linha rotulo="Telefone" valor={formatarTelefone(empresa.telefone)} />
          ) : null}
          {empresa.cnpj ? (
            <Linha rotulo="CNPJ" valor={formatarCnpj(empresa.cnpj)} />
          ) : null}
          {enderecoCard(empresa) ? (
            <Linha rotulo="Endereço" valor={enderecoCard(empresa)} />
          ) : null}
          {empresa.garantiaDias ? (
            <Linha rotulo="Garantia" valor={dias(empresa.garantiaDias)} />
          ) : null}
          {empresa.orcamentoValidadeDias ? (
            <Linha
              rotulo="Validade do orçamento"
              valor={dias(empresa.orcamentoValidadeDias)}
            />
          ) : null}
        </dl>
        {editavel && (!empresa.telefone || !empresa.garantiaDias) ? (
          <p className="mt-3 text-legenda text-texto-secundario">
            Toque em Editar pra completar telefone, endereço e garantia. Eles vão
            sair nos orçamentos, OS e recibos.
          </p>
        ) : null}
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
  const [telefone, setTelefone] = useState(
    empresa.telefone ? formatarTelefone(empresa.telefone) : "",
  );
  const [cnpj, setCnpj] = useState(
    empresa.cnpj ? formatarCnpj(empresa.cnpj) : "",
  );
  const [cep, setCep] = useState(
    empresa.enderecoCep ? formatarCep(empresa.enderecoCep) : "",
  );
  const [rua, setRua] = useState(empresa.enderecoLogradouro ?? "");
  const [numero, setNumero] = useState(empresa.enderecoNumero ?? "");
  const [bairro, setBairro] = useState(empresa.enderecoBairro ?? "");
  const [uf, setUf] = useState(empresa.enderecoUf ?? "");
  const [garantiaDias, setGarantiaDias] = useState(
    empresa.garantiaDias?.toString() ?? "",
  );
  const [garantiaTexto, setGarantiaTexto] = useState(empresa.garantiaTexto ?? "");
  const [validade, setValidade] = useState(
    empresa.orcamentoValidadeDias?.toString() ?? "",
  );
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
      telefone,
      cnpj,
      enderecoCep: cep,
      enderecoLogradouro: rua,
      enderecoNumero: numero,
      enderecoBairro: bairro,
      enderecoUf: uf,
      garantiaDias,
      garantiaTexto,
      orcamentoValidadeDias: validade,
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

        <Grupo titulo="Contato e endereço">
          <Campo label="Telefone ou WhatsApp">
            <input
              type="tel"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
              placeholder="(17) 99999-9999"
              className={entradaClasse}
            />
          </Campo>
          <Campo label="CNPJ">
            <input
              inputMode="numeric"
              value={cnpj}
              onChange={(e) => setCnpj(e.target.value)}
              className={entradaClasse}
            />
          </Campo>
          <Campo label="Rua">
            <input
              value={rua}
              onChange={(e) => setRua(e.target.value)}
              maxLength={200}
              className={entradaClasse}
            />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Número">
              <input
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                className={entradaClasse}
              />
            </Campo>
            <Campo label="CEP">
              <input
                inputMode="numeric"
                value={cep}
                onChange={(e) => setCep(e.target.value)}
                className={entradaClasse}
              />
            </Campo>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Bairro">
              <input
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
                className={entradaClasse}
              />
            </Campo>
            <Campo label="Estado (UF)">
              <input
                value={uf}
                onChange={(e) => setUf(e.target.value.toUpperCase())}
                maxLength={2}
                placeholder="SP"
                className={entradaClasse}
              />
            </Campo>
          </div>
        </Grupo>

        <Grupo titulo="Garantia e orçamento">
          <Campo label="Garantia do serviço (dias)">
            <input
              inputMode="numeric"
              value={garantiaDias}
              onChange={(e) => setGarantiaDias(e.target.value)}
              placeholder="Sugestão: 90"
              className={entradaClasse}
            />
          </Campo>
          <p className="text-legenda text-texto-secundario">
            Por lei, o cliente já tem 90 dias pra reclamar de defeito aparente em
            serviço ou peça durável. A sua garantia não diminui esse direito.
          </p>
          <Campo label="Condições da garantia (opcional)">
            <textarea
              value={garantiaTexto}
              onChange={(e) => setGarantiaTexto(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder="Ex.: Não cobre mau uso nem peça trazida pelo cliente."
              className={cn(entradaClasse, "h-auto py-3")}
            />
          </Campo>
          <Campo label="Orçamento vale por (dias)">
            <input
              inputMode="numeric"
              value={validade}
              onChange={(e) => setValidade(e.target.value)}
              placeholder="Ex.: 7"
              className={entradaClasse}
            />
          </Campo>
        </Grupo>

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
      <dt className="shrink-0 text-texto-secundario">{rotulo}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-texto">{valor}</dd>
    </div>
  );
}

function Grupo({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4 border-t border-linha pt-4">
      <p className="text-corpo font-medium text-principal">{titulo}</p>
      {children}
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
