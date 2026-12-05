// Regra única do segmento "Outro" (PLAN-5 Fase 1): quando o patrão escolhe
// "Outro" no onboarding, ele precisa digitar o próprio segmento (2+ caracteres,
// sem contar espaços). Reusada na validação do formulário (cliente), na
// validação do servidor (`criarEmpresa`) e nos testes — assim a regra não
// diverge entre as camadas.

export const MIN_SEGMENTO_LIVRE = 2;

/** True quando o segmento escolhido é o "Outro" (exige texto livre). */
export function ehSegmentoOutro(segmento: string): boolean {
  return segmento === "outro";
}

/** True quando o texto livre do segmento é suficiente para avançar. */
export function segmentoLivreValido(texto: string | null | undefined): boolean {
  return (texto?.trim().length ?? 0) >= MIN_SEGMENTO_LIVRE;
}
