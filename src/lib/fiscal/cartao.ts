// PLAN-9 Fase 6 — Estado do cartão "Nota fiscal" na OS (função PURA).
//
// Decide, a partir do último evento fiscal da OS, qual cara o cartão mostra.
// Lógica pura e testável (tests/fiscal-cartao.test.ts); o componente client só
// renderiza. Não é server-only de propósito — o cartão (client) importa daqui.

export interface EventoFiscalResumo {
  status: "pendente" | "enviado" | "confirmado" | "erro" | "cancelado";
  tipo: "emissao" | "cancelamento";
  numero: string | null;
  serie: string | null;
  chaveAcesso: string | null;
  linkPdf: string | null;
  linkXml: string | null;
  /** Última resposta do sistema externo (motivo do erro, mensagem da nota). */
  mensagem: string | null;
}

export type EstadoCartaoFiscal =
  | "emitida" // emissão confirmada: tem número/chave/links
  | "cancelada" // a nota foi cancelada (evento de cancelamento)
  | "enviado" // foi pro sistema; aguardando o número
  | "pendente" // na fila pro sistema buscar (pull)
  | "erro" // o último envio falhou
  | "nao_enviada"; // ainda não foi enviada

/**
 * Estado do cartão a partir do último evento. `enviadoAgora` é o feedback
 * otimista do clique (antes do refresh trazer o status real do banco): mostra
 * "enviado" na hora, a menos que a nota já esteja emitida.
 */
export function estadoCartaoFiscal(
  ultimo: EventoFiscalResumo | null,
  enviadoAgora: boolean,
): EstadoCartaoFiscal {
  const jaEmitida = ultimo?.tipo === "emissao" && ultimo.status === "confirmado";
  if (enviadoAgora && !jaEmitida) return "enviado";
  if (!ultimo) return "nao_enviada";

  if (ultimo.tipo === "cancelamento") {
    return ultimo.status === "confirmado" || ultimo.status === "enviado"
      ? "cancelada"
      : "nao_enviada";
  }

  // tipo === "emissao"
  switch (ultimo.status) {
    case "confirmado":
      return "emitida";
    case "enviado":
      return "enviado";
    case "pendente":
      return "pendente";
    case "erro":
      return "erro";
    case "cancelado":
      return "cancelada";
    default:
      return "nao_enviada";
  }
}
