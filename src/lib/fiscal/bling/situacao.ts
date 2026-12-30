// PLAN-11 — Situação da nota na Bling → o que o Kambio faz com ela (puro).
//
// "Enviar" responder 200 NÃO quer dizer nota autorizada: a SEFAZ pode rejeitar ou
// demorar. Quem decide é a `situacao` lida da própria nota.

export type DestinoNota =
  | "autorizada"
  | "processando" // na fila da SEFAZ: consultar depois, nunca reenviar
  | "recusada" // rejeitada: pode corrigir e enviar de novo
  | "encerrada" // cancelada, denegada ou bloqueada: não dá pra reaproveitar
  | "rascunho"; // pendente: criada e ainda não enviada

export function destinoDaNota(situacao: number | null): DestinoNota {
  switch (situacao) {
    case 5: // Autorizada
    case 6: // Emitida DANFE
      return "autorizada";
    case 1: // Pendente
      return "rascunho";
    case 4: // Rejeitada
      return "recusada";
    case 2: // Cancelada
    case 9: // Denegada
    case 11: // Bloqueada
      return "encerrada";
    default: // 3, 7, 8, 10 ou desconhecida: não afirmar nem reenviar
      return "processando";
  }
}
