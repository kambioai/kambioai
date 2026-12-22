"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Copy, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import {
  estadoCartaoFiscal,
  type EventoFiscalResumo,
} from "@/lib/fiscal/cartao";
import { enviarParaNotaFiscal, salvarCpfCliente } from "@/server/fiscal";

export type { EventoFiscalResumo } from "@/lib/fiscal/cartao";

// PLAN-9 Fase 6 — cartão de status rico da nota fiscal na OS entregue (os 3
// perfis). O pacote só tem venda, então o funcionário também envia. Só aparece
// com a integração ligada (a página decide). Mostra número, série, chave de
// acesso e os links de PDF e XML quando o sistema da oficina devolve a nota.
export function BotaoNotaFiscal({
  osId,
  ultimo,
  temCliente = false,
  cpfCliente = null,
}: {
  osId: string;
  ultimo: EventoFiscalResumo | null;
  temCliente?: boolean;
  cpfCliente?: string | null;
}) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Feedback imediato no clique (antes do refresh que recarrega o status real).
  const [enviadoAgora, setEnviadoAgora] = useState(false);

  async function enviar() {
    setErro(null);
    setOcupado(true);
    const r = await enviarParaNotaFiscal(osId);
    setOcupado(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setEnviadoAgora(true);
    router.refresh();
  }

  const estado = estadoCartaoFiscal(ultimo, enviadoAgora);
  const mostrarCpf =
    temCliente && estado !== "emitida" && estado !== "cancelada";

  return (
    <Cartao>
      <CartaoTitulo>Nota fiscal</CartaoTitulo>

      {mostrarCpf ? (
        <CampoCpf osId={osId} inicial={cpfCliente} />
      ) : null}

      {estado === "emitida" ? (
        <>
          <AvisoVerde>
            Nota {ultimo?.numero ? `nº ${ultimo.numero} ` : ""}
            {ultimo?.serie ? `(série ${ultimo.serie}) ` : ""}emitida.
          </AvisoVerde>
          {ultimo?.chaveAcesso ? (
            <ChaveAcesso valor={ultimo.chaveAcesso} />
          ) : null}
          <LinksNota linkPdf={ultimo?.linkPdf} linkXml={ultimo?.linkXml} />
        </>
      ) : estado === "cancelada" ? (
        <p className="mt-1 rounded-xl bg-atencao-fundo px-3 py-2 text-corpo text-atencao">
          Cancelamento enviado ao seu sistema fiscal.
        </p>
      ) : estado === "enviado" ? (
        <>
          <AvisoVerde>
            Enviado para o seu sistema fiscal. Aguardando o número da nota.
          </AvisoVerde>
          <BotaoEnviar ocupado={ocupado} onClick={enviar} rotulo="Enviar de novo" />
        </>
      ) : (
        <>
          <p
            className={`mt-1 text-corpo ${
              estado === "erro" ? "text-erro" : "text-texto-secundario"
            }`}
          >
            {estado === "pendente"
              ? "Na fila pro seu sistema buscar."
              : estado === "erro"
                ? "O último envio falhou. Tente de novo."
                : "Ainda não enviada ao seu sistema fiscal."}
          </p>
          {estado === "erro" && ultimo?.mensagem ? (
            <p className="mt-2 rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
              {ultimo.mensagem}
            </p>
          ) : null}
          {erro ? (
            <p className="mt-2 rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
              {erro}
            </p>
          ) : null}
          <BotaoEnviar
            ocupado={ocupado}
            onClick={enviar}
            rotulo={
              estado === "erro" || estado === "pendente"
                ? "Enviar de novo"
                : "Enviar para nota fiscal"
            }
            comIcone={estado === "nao_enviada"}
          />
        </>
      )}
    </Cartao>
  );
}

function BotaoEnviar({
  ocupado,
  onClick,
  rotulo,
  comIcone = false,
}: {
  ocupado: boolean;
  onClick: () => void;
  rotulo: string;
  comIcone?: boolean;
}) {
  return (
    <Button
      variant="secundario"
      onClick={onClick}
      disabled={ocupado}
      className="mt-3"
    >
      {comIcone ? <FileText className="h-4 w-4" aria-hidden="true" /> : null}
      {ocupado ? "Enviando…" : rotulo}
    </Button>
  );
}

/** Links pro PDF e o XML da nota (lado de venda; nunca custo). */
function LinksNota({
  linkPdf,
  linkXml,
}: {
  linkPdf?: string | null;
  linkXml?: string | null;
}) {
  if (!linkPdf && !linkXml) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {linkPdf ? (
        <Button variant="secundario" size="sm" asChild>
          <a href={linkPdf} target="_blank" rel="noopener noreferrer">
            <FileText className="h-4 w-4" aria-hidden="true" />
            Ver PDF
          </a>
        </Button>
      ) : null}
      {linkXml ? (
        <Button variant="secundario" size="sm" asChild>
          <a href={linkXml} target="_blank" rel="noopener noreferrer">
            Baixar XML
          </a>
        </Button>
      ) : null}
    </div>
  );
}

/** Chave de acesso da nota (44 dígitos) com botão de copiar. */
function ChaveAcesso({ valor }: { valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="mt-3">
      <span className="block text-legenda font-medium text-texto-secundario">
        Chave de acesso
      </span>
      <div className="mt-1 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg border border-linha bg-fundo px-2 py-1 font-mono text-legenda text-texto">
          {valor}
        </code>
        <Button
          variant="secundario"
          size="sm"
          aria-label="Copiar a chave de acesso"
          onClick={async () => {
            await navigator.clipboard.writeText(valor);
            setCopiado(true);
          }}
        >
          {copiado ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          {copiado ? "Copiado" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}

/**
 * CPF/CNPJ do cliente — destinatário da NF-e. Qualquer perfil preenche (é dado
 * cadastral, não dinheiro). Vazio = consumidor não identificado na nota.
 */
function CampoCpf({
  osId,
  inicial,
}: {
  osId: string;
  inicial: string | null;
}) {
  const [valor, setValor] = useState(inicial ?? "");
  const [salvando, setSalvando] = useState(false);
  const [feito, setFeito] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar() {
    setErro(null);
    setFeito(false);
    setSalvando(true);
    const r = await salvarCpfCliente(osId, valor);
    setSalvando(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setFeito(true);
  }

  return (
    <div className="mb-3 rounded-xl border border-linha bg-fundo px-3 py-3">
      <label
        htmlFor={`cpf-${osId}`}
        className="block text-legenda font-medium text-texto-secundario"
      >
        CPF/CNPJ do cliente (na nota)
      </label>
      <div className="mt-1 flex items-center gap-2">
        <input
          id={`cpf-${osId}`}
          inputMode="numeric"
          autoComplete="off"
          value={valor}
          onChange={(e) => {
            setValor(e.target.value);
            setFeito(false);
          }}
          placeholder="Só números (opcional)"
          className="min-w-0 flex-1 rounded-lg border border-linha bg-superficie px-3 py-2 text-corpo text-texto outline-none focus-visible:border-principal"
        />
        <Button
          variant="secundario"
          size="sm"
          onClick={salvar}
          disabled={salvando}
        >
          {salvando ? "Salvando…" : feito ? "Salvo" : "Salvar"}
        </Button>
      </div>
      {erro ? (
        <p className="mt-2 text-legenda text-erro">{erro}</p>
      ) : (
        <p className="mt-2 text-legenda text-texto-secundario">
          Sem CPF/CNPJ a nota sai como consumidor não identificado.
        </p>
      )}
    </div>
  );
}

/** Aviso de sucesso verde, com check. */
function AvisoVerde({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1 flex items-start gap-2 rounded-xl bg-confirmado/10 px-3 py-2 text-corpo text-confirmado">
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
