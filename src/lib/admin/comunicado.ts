import { SEGMENTOS } from "@/lib/rotulos";
import type { Segmento } from "@/types";

// Alvo do comunicado do admin (PLAN-6 Fase 5), PURO e testável. O público pode
// ser "todas", um plano (basico/pro) ou um SEGMENTO. A regra aqui espelha a RLS
// da migração 0018 (comunicados_select_membro): a empresa recebe quando o
// público é "todas", bate o plano dela, ou bate o segmento dela.

/** Públicos que não são segmento (todas as oficinas ou por plano). */
export const PUBLICOS_PLANO = ["todas", "basico", "pro"] as const;

export type PublicoComunicado = (typeof PUBLICOS_PLANO)[number] | Segmento;

/** Conjunto de todos os públicos válidos (plano + segmentos). */
const PUBLICOS_VALIDOS: ReadonlySet<string> = new Set<string>([
  ...PUBLICOS_PLANO,
  ...SEGMENTOS,
]);

/** `true` se `publico` é um alvo aceito (todas/plano/segmento). */
export function publicoValido(publico: string): publico is PublicoComunicado {
  return PUBLICOS_VALIDOS.has(publico);
}

/** `true` se a empresa deve receber um comunicado desse público. */
export function empresaNoPublico(
  publico: string,
  empresa: { plano: string; segmento: string },
): boolean {
  if (publico === "todas") return true;
  if (publico === "basico" || publico === "pro") {
    return empresa.plano === publico;
  }
  // Qualquer outro valor é tratado como segmento.
  return empresa.segmento === publico;
}
