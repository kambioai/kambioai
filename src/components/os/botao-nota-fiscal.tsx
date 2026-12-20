"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { enviarParaNotaFiscal } from "@/server/fiscal";

export interface EventoFiscalResumo {
  status: "pendente" | "enviado" | "confirmado" | "erro" | "cancelado";
  tipo: "emissao" | "cancelamento";
  numero: string | null;
  linkPdf: string | null;
}

// PLAN-9 Fase 4 — botão "Enviar para nota fiscal" na OS entregue (os 3 perfis).
// O pacote só tem venda, então o funcionário também envia. Só aparece com a
// integração ligada (a página decide). O cartão de status rico vem na Fase 6.
export function BotaoNotaFiscal({
  osId,
  ultimo,
}: {
  osId: string;
  ultimo: EventoFiscalResumo | null;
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

  const emitida = ultimo?.tipo === "emissao" && ultimo.status === "confirmado";
  const enviado =
    enviadoAgora ||
    (ultimo?.tipo === "emissao" && ultimo.status === "enviado");
  const pendente = !enviadoAgora && ultimo?.status === "pendente";
  const falhou = !enviadoAgora && ultimo?.status === "erro";

  return (
    <Cartao>
      <CartaoTitulo>Nota fiscal</CartaoTitulo>

      {/* Nota já emitida (o sistema devolveu o número) — verde, com PDF. */}
      {emitida ? (
        <AvisoVerde>
          Nota {ultimo?.numero ? `nº ${ultimo.numero} ` : ""}emitida.
          {ultimo?.linkPdf ? (
            <>
              {" "}
              <a
                href={ultimo.linkPdf}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                Ver PDF
              </a>
            </>
          ) : null}
        </AvisoVerde>
      ) : enviado ? (
        /* Enviado com sucesso pro sistema da oficina — VERDE. */
        <>
          <AvisoVerde>
            Enviado para o seu sistema fiscal. Aguardando o número da nota.
          </AvisoVerde>
          <Button
            variant="secundario"
            size="sm"
            onClick={enviar}
            disabled={ocupado}
            className="mt-3"
          >
            {ocupado ? "Enviando…" : "Enviar de novo"}
          </Button>
        </>
      ) : (
        /* Pendente (pull), falha, ou ainda não enviada. */
        <>
          <p
            className={`mt-1 text-corpo ${falhou ? "text-erro" : "text-texto-secundario"}`}
          >
            {pendente
              ? "Na fila pro seu sistema buscar."
              : falhou
                ? "O último envio falhou. Tente de novo."
                : "Ainda não enviada ao seu sistema fiscal."}
          </p>
          {erro ? (
            <p className="mt-2 rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
              {erro}
            </p>
          ) : null}
          <Button
            variant="secundario"
            onClick={enviar}
            disabled={ocupado}
            className="mt-3"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            {ocupado
              ? "Enviando…"
              : falhou || pendente
                ? "Enviar de novo"
                : "Enviar para nota fiscal"}
          </Button>
        </>
      )}
    </Cartao>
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
