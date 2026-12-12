"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Link2,
  Lock,
  Mail,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao } from "@/components/ui/cartao";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import {
  alterarPapelMembro,
  cancelarConvite,
  criarConvite,
  definirAtivoFuncionario,
  excluirFuncionario,
  reenviarConvite,
} from "@/server/equipe";
import { atualizarParaPro } from "@/server/assinatura";
import type { ConvitePendente, FuncionarioResumo } from "@/lib/dados";
import type { Plano } from "@/lib/stripe/planos";

/** Ação da equipe aguardando confirmação no modal do app. */
type Confirmacao =
  | { tipo: "alternar"; id: string; nome: string; ativo: boolean }
  | { tipo: "excluir"; id: string; nome: string }
  | {
      tipo: "papel";
      id: string;
      nome: string;
      para: "funcionario" | "gerente";
    };

/** Selo do papel na lista da equipe. Gerente em marinho; funcionário discreto. */
function SeloPapel({ papel }: { papel: "funcionario" | "gerente" }) {
  if (papel === "gerente") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-principal/10 px-2.5 py-0.5 text-legenda font-medium text-principal">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Gerente
      </span>
    );
  }
  return (
    <span className="rounded-full bg-fundo px-2.5 py-0.5 text-legenda font-medium text-texto-secundario">
      Funcionário
    </span>
  );
}

/**
 * Gestão da equipe (PLAN-5 Fase 6). Patrão e gerente usam esta tela; o `souPatrao`
 * decide o que aparece: só o patrão convida gerente e troca o papel da equipe
 * (funcionário↔gerente). O gerente gerencia apenas funcionários.
 */
export function GerenciarEquipe({
  funcionarios,
  convites,
  plano,
  souPatrao,
}: {
  funcionarios: FuncionarioResumo[];
  convites: ConvitePendente[];
  plano: Plano;
  souPatrao: boolean;
}) {
  const router = useRouter();
  const [abrindo, setAbrindo] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [papelNovo, setPapelNovo] = useState<"funcionario" | "gerente">(
    "funcionario",
  );
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);

  async function upgradePro() {
    setErro(null);
    setOcupado(true);
    try {
      const r = await atualizarParaPro();
      if (!r.ok) setErro(r.erro);
      else router.refresh();
    } catch {
      setErro("Não consegui concluir agora. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function enviarConvite() {
    setErro(null);
    setOcupado(true);
    // Só o patrão pode convidar gerente; se não for, cai pra funcionário.
    const papel = souPatrao ? papelNovo : "funcionario";
    try {
      const r = await criarConvite({ nome, email, papel });
      if (!r.ok) return setErro(r.erro);
      setNome("");
      setEmail("");
      setPapelNovo("funcionario");
      setAbrindo(false);
      router.refresh();
    } catch {
      setErro("Não consegui concluir agora. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function removerConvite(id: string) {
    setOcupado(true);
    try {
      await cancelarConvite(id);
      router.refresh();
    } catch {
      setErro("Não consegui concluir agora. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function reenviar(id: string) {
    setErro(null);
    setOcupado(true);
    try {
      const r = await reenviarConvite(id);
      if (!r.ok) return setErro(r.erro);
      router.refresh();
    } catch {
      setErro("Não consegui concluir agora. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  // Desativar/reativar, excluir e mudar papel passam pelo modal de confirmação.
  async function confirmar() {
    if (!confirmacao) return;
    setErro(null);
    setOcupado(true);
    // try/finally: qualquer erro inesperado da ação (ex.: Stripe) NUNCA pode
    // deixar o modal travado no "..." — o botão sempre destrava e o erro aparece.
    try {
      const r =
        confirmacao.tipo === "excluir"
          ? await excluirFuncionario(confirmacao.id)
          : confirmacao.tipo === "papel"
            ? await alterarPapelMembro(confirmacao.id, confirmacao.para)
            : await definirAtivoFuncionario(confirmacao.id, !confirmacao.ativo);
      if (!r.ok) setErro(r.erro);
      else router.refresh();
    } catch {
      setErro("Não consegui concluir agora. Tente de novo.");
    } finally {
      setOcupado(false);
      setConfirmacao(null);
    }
  }

  const temConteudo = funcionarios.length > 0 || convites.length > 0;

  // Texto do modal conforme a ação pendente.
  const txtConf =
    confirmacao === null
      ? null
      : confirmacao.tipo === "excluir"
        ? {
            titulo: `Excluir ${confirmacao.nome}?`,
            mensagem:
              "A conta dele é apagada e o acesso some na hora. As OS que ele registrou continuam no histórico. Isso não dá pra desfazer.",
            confirmar: "Excluir",
            perigo: true,
          }
        : confirmacao.tipo === "papel"
          ? confirmacao.para === "gerente"
            ? {
                titulo: `Tornar ${confirmacao.nome} gerente?`,
                mensagem:
                  "O gerente vê lucro, custo, painel, fechamento e gerencia funcionários. Não mexe na assinatura, não exclui a oficina e não cria outros gerentes.",
                confirmar: "Tornar gerente",
                perigo: false,
              }
            : {
                titulo: `Tornar ${confirmacao.nome} funcionário?`,
                mensagem:
                  "Ele deixa de ver dinheiro: passa a registrar OS sem custo nem lucro, como funcionário.",
                confirmar: "Tornar funcionário",
                perigo: false,
              }
          : confirmacao.ativo
            ? {
                titulo: `Desativar ${confirmacao.nome}?`,
                mensagem:
                  "O acesso dele é cortado na hora. Você pode reativar quando quiser.",
                confirmar: "Desativar",
                perigo: true,
              }
            : {
                titulo: `Reativar ${confirmacao.nome}?`,
                mensagem: "Ele volta a registrar OS pela conta dele.",
                confirmar: "Reativar",
                perigo: false,
              };

  // Plano Básico: equipe bloqueada, com upgrade pro PRO (PLAN-2 Fase 4).
  if (plano === "basico") {
    return (
      <section className="space-y-5">
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Equipe
        </h1>
        {erro ? (
          <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
            {erro}
          </p>
        ) : null}
        <Cartao className="space-y-3 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-fundo text-texto-secundario">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-grotesk text-titulo font-bold text-principal">
            Equipe é do plano PRO
          </p>
          <p className="text-corpo text-texto-secundario">
            Cada funcionário registra OS por voz e nunca vê custo nem lucro. Para
            ter equipe, assine o PRO.
          </p>
          <ul className="space-y-1.5 text-left">
            {[
              "2 pessoas inclusas (funcionário ou gerente)",
              "Pessoa a mais por R$ 29,90/mês",
              "Convite por link e por e-mail",
            ].map((it) => (
              <li
                key={it}
                className="flex items-start gap-2 text-corpo text-texto"
              >
                <Check
                  className="mt-0.5 h-5 w-5 shrink-0 text-confirmado"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                {it}
              </li>
            ))}
          </ul>
          {souPatrao ? (
            <>
              <Button className="w-full" onClick={upgradePro} disabled={ocupado}>
                {ocupado ? "Atualizando..." : "Assine o PRO para liberar"}
              </Button>
              <p className="text-legenda text-texto-secundario">
                A troca é proporcional, cobrada no cartão já cadastrado. Você vira
                PRO na hora.
              </p>
            </>
          ) : (
            <p className="text-legenda text-texto-secundario">
              Fale com o dono da oficina para liberar a equipe.
            </p>
          )}
        </Cartao>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Equipe
        </h1>
        <Button size="sm" onClick={() => setAbrindo((v) => !v)}>
          <UserPlus className="h-5 w-5" aria-hidden="true" />
          Convidar
        </Button>
      </div>

      {erro && !abrindo ? (
        <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}

      {abrindo ? (
        <Cartao className="space-y-3 border-principal">
          <p className="font-grotesk font-bold text-principal">
            Convidar {souPatrao && papelNovo === "gerente" ? "gerente" : "funcionário"}
          </p>
          {erro ? (
            <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
              {erro}
            </p>
          ) : null}

          {/* Só o patrão escolhe convidar como gerente (PLAN-5 Fase 6). */}
          {souPatrao ? (
            <div className="space-y-1.5">
              <span className="block text-legenda font-medium text-texto">
                Papel
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { v: "funcionario", t: "Funcionário" },
                    { v: "gerente", t: "Gerente" },
                  ] as const
                ).map((op) => (
                  <button
                    key={op.v}
                    type="button"
                    onClick={() => setPapelNovo(op.v)}
                    className={
                      papelNovo === op.v
                        ? "h-11 rounded-xl border border-principal bg-principal/10 text-corpo font-medium text-principal"
                        : "h-11 rounded-xl border border-linha bg-superficie text-corpo text-texto-secundario"
                    }
                  >
                    {op.t}
                  </button>
                ))}
              </div>
              <p className="text-legenda text-texto-secundario">
                {papelNovo === "gerente"
                  ? "O gerente vê dinheiro (lucro, custo, painel) e gerencia funcionários — mas não mexe na assinatura."
                  : "O funcionário registra OS e nunca vê custo nem lucro."}
              </p>
            </div>
          ) : null}

          <label className="block space-y-1.5">
            <span className="block text-legenda font-medium text-texto">
              Nome
            </span>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Carlos"
              className="h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-legenda font-medium text-texto">
              E-mail (opcional)
            </span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="voce@email.com"
              className="h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
            />
          </label>
          <p className="text-legenda text-texto-secundario">
            Você vai gerar um link pra enviar à pessoa. Ela cria a senha e já
            entra na equipe.
          </p>
          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={enviarConvite}
              disabled={ocupado || nome.trim().length < 2}
            >
              {ocupado ? "Gerando..." : "Gerar link do convite"}
            </Button>
            <Button
              variant="secundario"
              onClick={() => setAbrindo(false)}
              disabled={ocupado}
            >
              Cancelar
            </Button>
          </div>
        </Cartao>
      ) : null}

      {!temConteudo && !abrindo ? (
        <EstadoVazio
          titulo="Ninguém na equipe ainda"
          mensagem="Convide alguém para registrar OS por você. Cada pessoa tem o próprio login; o funcionário não vê custo nem lucro."
          icone={UserPlus}
          acao={
            <Button variant="principal" onClick={() => setAbrindo(true)}>
              Convidar
            </Button>
          }
        />
      ) : null}

      {convites.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-legenda font-medium text-texto-secundario">
            Convites pendentes
          </h2>
          <ul className="space-y-3">
            {convites.map((c) => (
              <ConviteCard
                key={c.id}
                convite={c}
                ocupado={ocupado}
                aoCancelar={() => removerConvite(c.id)}
                aoReenviar={() => reenviar(c.id)}
              />
            ))}
          </ul>
        </div>
      ) : null}

      {funcionarios.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-legenda font-medium text-texto-secundario">
            Equipe
          </h2>
          <ul className="space-y-3">
            {funcionarios.map((f) => (
              <Cartao key={f.id} className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-medium text-texto">{f.nome}</p>
                      <SeloPapel papel={f.papel} />
                    </div>
                    {f.email ? (
                      <p className="truncate text-legenda text-texto-secundario">
                        {f.email}
                      </p>
                    ) : null}
                    <p className="text-legenda text-texto-secundario">
                      {f.osNoMes} OS no mês
                    </p>
                  </div>
                  <span
                    className={
                      f.ativo
                        ? "shrink-0 rounded-full bg-confirmado/10 px-3 py-1 text-legenda font-medium text-confirmado"
                        : "shrink-0 rounded-full bg-fundo px-3 py-1 text-legenda font-medium text-texto-secundario"
                    }
                  >
                    {f.ativo ? "Ativo" : "Inativo"}
                  </span>
                </div>

                {/* Só o patrão troca o papel (funcionário↔gerente). */}
                {souPatrao ? (
                  <Button
                    variant="secundario"
                    size="sm"
                    className="w-full"
                    onClick={() =>
                      setConfirmacao({
                        tipo: "papel",
                        id: f.id,
                        nome: f.nome,
                        para: f.papel === "gerente" ? "funcionario" : "gerente",
                      })
                    }
                    disabled={ocupado}
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    {f.papel === "gerente"
                      ? "Tornar funcionário"
                      : "Tornar gerente"}
                  </Button>
                ) : null}

                <div className="flex gap-2">
                  <Button
                    variant="secundario"
                    size="sm"
                    className="flex-1"
                    onClick={() =>
                      setConfirmacao({
                        tipo: "alternar",
                        id: f.id,
                        nome: f.nome,
                        ativo: f.ativo,
                      })
                    }
                    disabled={ocupado}
                  >
                    {f.ativo ? "Desativar" : "Reativar"}
                  </Button>
                  <Button
                    variant="secundario"
                    size="sm"
                    className="flex-1 text-erro"
                    onClick={() =>
                      setConfirmacao({
                        tipo: "excluir",
                        id: f.id,
                        nome: f.nome,
                      })
                    }
                    disabled={ocupado}
                    aria-label={`Excluir ${f.nome}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Excluir
                  </Button>
                </div>
              </Cartao>
            ))}
          </ul>
        </div>
      ) : null}
      <ModalConfirmacao
        aberto={txtConf !== null}
        titulo={txtConf?.titulo ?? ""}
        mensagem={txtConf?.mensagem ?? ""}
        textoConfirmar={txtConf?.confirmar}
        perigo={txtConf?.perigo}
        ocupado={ocupado}
        onConfirmar={confirmar}
        onCancelar={() => setConfirmacao(null)}
      />
    </section>
  );
}

function ConviteCard({
  convite,
  ocupado,
  aoCancelar,
  aoReenviar,
}: {
  convite: ConvitePendente;
  ocupado: boolean;
  aoCancelar: () => void;
  aoReenviar: () => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const link =
    typeof window !== "undefined"
      ? `${window.location.origin}/convite/${convite.token}`
      : `/convite/${convite.token}`;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <Cartao className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link2 className="h-5 w-5 shrink-0 text-destaque" aria-hidden="true" />
          <p className="truncate font-medium text-texto">{convite.nome}</p>
          <SeloPapel papel={convite.papel} />
        </div>
        <Button
          variant="secundario"
          size="sm"
          onClick={aoCancelar}
          disabled={ocupado}
          aria-label={`Cancelar convite de ${convite.nome}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
          Cancelar
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <input
          readOnly
          value={link}
          className="h-11 min-w-0 flex-1 rounded-xl border border-linha bg-fundo px-3 text-legenda text-texto-secundario outline-none"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button
          variant={copiado ? "principal" : "secundario"}
          size="sm"
          onClick={copiar}
          aria-label="Copiar link do convite"
        >
          {copiado ? (
            <>
              <Check className="h-4 w-4" aria-hidden="true" />
              Copiado
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copiar
            </>
          )}
        </Button>
      </div>
      {convite.temEmail ? (
        <Button
          variant="secundario"
          size="sm"
          className="w-full"
          onClick={aoReenviar}
          disabled={ocupado}
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
          Reenviar e-mail do convite
        </Button>
      ) : null}
    </Cartao>
  );
}
