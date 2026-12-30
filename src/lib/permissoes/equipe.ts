import type { Papel } from "@/types";

/**
 * Quem gerencia quem na equipe (CLAUDE.md §11). Função PURA. O patrão gerencia
 * funcionário e gerente; o gerente, só funcionário. No patrão ninguém mexe.
 */
export function podeGerenciar(quem: Papel, alvo: Papel): boolean {
  if (alvo === "patrao") return false;
  if (quem === "patrao") return true;
  return quem === "gerente" && alvo === "funcionario";
}
