"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao } from "@/components/ui/cartao";
import type { Cupom } from "@/lib/mock/admin";
import type { DuracaoCupom, TipoDesconto } from "@/lib/stripe/cupons";
import { criarCupom, desativarCupom } from "@/server/admin";

const inputCls =
  "h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

/** Cria cupons de verdade (Stripe) e desativa os existentes (PLAN-6 Fase 7). */
export function GerenciarCupons({ cupons }: { cupons: Cupom[] }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [tipo, setTipo] = useState<TipoDesconto>("percentual");
  const [percentual, setPercentual] = useState("");
  const [valorReais, setValorReais] = useState("");
  const [duracao, setDuracao] = useState<DuracaoCupom>("once");
  const [meses, setMeses] = useState("");
  const [validade, setValidade] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [desativando, setDesativando] = useState<string | null>(null);

  function limpar() {
    setCodigo("");
    setDescricao("");
    setTipo("percentual");
    setPercentual("");
    setValorReais("");
    setDuracao("once");
    setMeses("");
    setValidade("");
  }

  async function criar() {
    setOcupado(true);
    setErro(null);
    const r = await criarCupom({
      codigo,
      descricao,
      tipo,
      percentual: tipo === "percentual" ? Number(percentual) : null,
      valorCentavos:
        tipo === "valor" ? Math.round(Number(valorReais.replace(",", ".")) * 100) : null,
      duracao,
      meses: duracao === "repeating" ? Number(meses) : null,
      validade: validade || null,
    });
    setOcupado(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    limpar();
    setAberto(false);
    router.refresh();
  }

  async function desativar(id: string) {
    setDesativando(id);
    const r = await desativarCupom(id);
    setDesativando(null);
    if (r.ok) router.refresh();
  }

  const podeSalvar =
    codigo.trim().length >= 2 &&
    descricao.trim().length >= 2 &&
    (tipo === "percentual"
      ? Number(percentual) >= 1 && Number(percentual) <= 100
      : Number(valorReais.replace(",", ".")) > 0) &&
    (duracao !== "repeating" || Number(meses) >= 1);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-grotesk text-corpo font-bold text-principal">Cupons</h2>
        {!aberto ? (
          <Button variant="secundario" size="sm" onClick={() => setAberto(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo cupom
          </Button>
        ) : null}
      </div>

      {aberto ? (
        <Cartao className="space-y-3">
          {erro ? (
            <p className="rounded-lg bg-erro-fundo px-3 py-2 text-legenda text-erro">
              {erro}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="cup-codigo" className="block text-legenda font-medium text-texto">
                Código (o cliente digita)
              </label>
              <input
                id="cup-codigo"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="Ex.: FUNDADOR"
                className={inputCls}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="cup-descricao" className="block text-legenda font-medium text-texto">
                Descrição (interna)
              </label>
              <input
                id="cup-descricao"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex.: Oficinas do piloto"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="cup-tipo" className="block text-legenda font-medium text-texto">
                Tipo de desconto
              </label>
              <select
                id="cup-tipo"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoDesconto)}
                className={inputCls}
              >
                <option value="percentual">Porcentagem (%)</option>
                <option value="valor">Valor em reais (R$)</option>
              </select>
            </div>
            {tipo === "percentual" ? (
              <div className="space-y-1.5">
                <label htmlFor="cup-pct" className="block text-legenda font-medium text-texto">
                  Desconto (%)
                </label>
                <input
                  id="cup-pct"
                  type="number"
                  min={1}
                  max={100}
                  value={percentual}
                  onChange={(e) => setPercentual(e.target.value)}
                  placeholder="Ex.: 50"
                  className={inputCls}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="cup-valor" className="block text-legenda font-medium text-texto">
                  Desconto (R$)
                </label>
                <input
                  id="cup-valor"
                  type="number"
                  min={0}
                  step="0.01"
                  value={valorReais}
                  onChange={(e) => setValorReais(e.target.value)}
                  placeholder="Ex.: 30,00"
                  className={inputCls}
                />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="cup-duracao" className="block text-legenda font-medium text-texto">
                Por quanto tempo
              </label>
              <select
                id="cup-duracao"
                value={duracao}
                onChange={(e) => setDuracao(e.target.value as DuracaoCupom)}
                className={inputCls}
              >
                <option value="once">Só o 1º mês</option>
                <option value="repeating">Alguns meses</option>
                <option value="forever">Pra sempre</option>
              </select>
            </div>
            {duracao === "repeating" ? (
              <div className="space-y-1.5">
                <label htmlFor="cup-meses" className="block text-legenda font-medium text-texto">
                  Nº de meses
                </label>
                <input
                  id="cup-meses"
                  type="number"
                  min={1}
                  max={36}
                  value={meses}
                  onChange={(e) => setMeses(e.target.value)}
                  placeholder="Ex.: 3"
                  className={inputCls}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="cup-validade" className="block text-legenda font-medium text-texto">
                  Validade do código (opcional)
                </label>
                <input
                  id="cup-validade"
                  type="date"
                  value={validade}
                  onChange={(e) => setValidade(e.target.value)}
                  className={inputCls}
                />
              </div>
            )}
          </div>

          {duracao === "repeating" ? (
            <div className="space-y-1.5">
              <label htmlFor="cup-validade2" className="block text-legenda font-medium text-texto">
                Validade do código (opcional)
              </label>
              <input
                id="cup-validade2"
                type="date"
                value={validade}
                onChange={(e) => setValidade(e.target.value)}
                className={inputCls}
              />
            </div>
          ) : null}

          <div className="flex gap-2">
            <Button className="flex-1" onClick={criar} disabled={ocupado || !podeSalvar}>
              {ocupado ? "Criando no Stripe..." : "Criar cupom"}
            </Button>
            <Button
              variant="secundario"
              className="flex-1"
              onClick={() => {
                setAberto(false);
                setErro(null);
              }}
              disabled={ocupado}
            >
              Cancelar
            </Button>
          </div>
        </Cartao>
      ) : null}

      <ul className="space-y-2">
        {cupons.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-linha bg-superficie p-4"
          >
            <div>
              <p className="font-grotesk font-bold text-principal">{c.codigo}</p>
              <p className="text-legenda text-texto-secundario">
                {c.desconto} · {c.descricao}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right text-legenda text-texto-secundario">
                <p>{c.usos} usos</p>
                <p>Validade: {c.validade}</p>
              </div>
              <Button
                variant="secundario"
                size="sm"
                onClick={() => desativar(c.id)}
                disabled={desativando === c.id}
                aria-label={`Desativar cupom ${c.codigo}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                {desativando === c.id ? "..." : "Desativar"}
              </Button>
            </div>
          </li>
        ))}
        {cupons.length === 0 ? (
          <li className="rounded-xl border border-linha bg-superficie p-4 text-legenda text-texto-secundario">
            Nenhum cupom ativo. Crie um para dar desconto às primeiras oficinas.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
