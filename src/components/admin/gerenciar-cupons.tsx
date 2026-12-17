"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Power, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao } from "@/components/ui/cartao";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import type { Cupom } from "@/lib/mock/admin";
import type { DuracaoCupom, TipoDesconto } from "@/lib/stripe/cupons";
import { ativarCupom, criarCupom, desativarCupom, excluirCupom } from "@/server/admin";

const inputCls =
  "h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

/**
 * Cria cupons de verdade (Stripe), liga/desliga os existentes e exclui de vez
 * (com confirmação). PLAN-6 Fase 7.
 */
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
  const [maxUsos, setMaxUsos] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [processando, setProcessando] = useState<string | null>(null);
  const [confirmarExcluir, setConfirmarExcluir] = useState<Cupom | null>(null);

  function limpar() {
    setCodigo("");
    setDescricao("");
    setTipo("percentual");
    setPercentual("");
    setValorReais("");
    setDuracao("once");
    setMeses("");
    setValidade("");
    setMaxUsos("");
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
      maxUsos: maxUsos.trim() ? Number(maxUsos) : null,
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

  async function alternar(c: Cupom) {
    setProcessando(c.id);
    try {
      const r = c.ativo ? await desativarCupom(c.id) : await ativarCupom(c.id);
      if (r.ok) router.refresh();
    } finally {
      setProcessando(null);
    }
  }

  async function confirmarExclusao() {
    if (!confirmarExcluir) return;
    setProcessando(confirmarExcluir.id);
    try {
      const r = await excluirCupom(confirmarExcluir.id);
      if (r.ok) {
        setConfirmarExcluir(null);
        router.refresh();
      }
    } finally {
      setProcessando(null);
    }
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

          <div className="space-y-1.5">
            <label htmlFor="cup-maxusos" className="block text-legenda font-medium text-texto">
              Quantidade de usos (opcional)
            </label>
            <input
              id="cup-maxusos"
              type="number"
              min={1}
              step="1"
              value={maxUsos}
              onChange={(e) => setMaxUsos(e.target.value)}
              placeholder="Ex.: 30 — deixe vazio para ilimitado"
              className={inputCls}
            />
            <p className="text-[11px] text-texto-secundario">
              Quantas assinaturas podem usar este cupom. Ao atingir o total, ele
              para de valer sozinho. Vazio = sem limite.
            </p>
          </div>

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
              <div className="flex items-center gap-2">
                <p className="font-grotesk font-bold text-principal">
                  {c.codigo}
                </p>
                <span
                  className={
                    c.ativo
                      ? "rounded-full bg-confirmado/10 px-2 py-0.5 text-[11px] font-medium text-confirmado"
                      : "rounded-full bg-linha px-2 py-0.5 text-[11px] font-medium text-texto-secundario"
                  }
                >
                  {c.ativo ? "Ativo" : "Desativado"}
                </span>
              </div>
              <p className="text-legenda text-texto-secundario">
                {c.desconto} · {c.descricao}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right text-legenda text-texto-secundario">
                <p>
                  {c.maxUsos != null ? `${c.usos} / ${c.maxUsos} usos` : `${c.usos} usos`}
                </p>
                <p>Validade: {c.validade}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secundario"
                  size="sm"
                  onClick={() => alternar(c)}
                  disabled={processando === c.id}
                  aria-label={`${c.ativo ? "Desativar" : "Ativar"} cupom ${c.codigo}`}
                >
                  <Power className="h-4 w-4" aria-hidden="true" />
                  {processando === c.id ? "..." : c.ativo ? "Desativar" : "Ativar"}
                </Button>
                <Button
                  variant="secundario"
                  size="sm"
                  onClick={() => setConfirmarExcluir(c)}
                  disabled={processando === c.id}
                  aria-label={`Excluir cupom ${c.codigo}`}
                  className="text-erro hover:text-erro"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Excluir
                </Button>
              </div>
            </div>
          </li>
        ))}
        {cupons.length === 0 ? (
          <li className="rounded-xl border border-linha bg-superficie p-4 text-legenda text-texto-secundario">
            Nenhum cupom criado. Crie um para dar desconto às primeiras oficinas.
          </li>
        ) : null}
      </ul>

      <ModalConfirmacao
        aberto={confirmarExcluir !== null}
        titulo="Excluir cupom"
        mensagem={
          confirmarExcluir
            ? `O cupom ${confirmarExcluir.codigo} vai sumir da lista e parar de valer no checkout. Quem já tem o desconto numa assinatura não é afetado. Essa ação não tem volta.`
            : ""
        }
        textoConfirmar="Excluir"
        perigo
        ocupado={processando !== null && processando === confirmarExcluir?.id}
        onConfirmar={confirmarExclusao}
        onCancelar={() => setConfirmarExcluir(null)}
      />
    </div>
  );
}
