// Regra de SENHA FORTE (PLAN-3 Fase 2). Pura e reaproveitável: a mesma função
// alimenta a checklist em tempo real no cadastro (app) e a validação no servidor
// (rota de aceitar convite). A tela nunca é a única barreira (CLAUDE.md §13.2).

export const TAMANHO_MINIMO_SENHA = 8;

export interface RequisitoSenha {
  id: "tamanho" | "maiuscula" | "numero" | "especial";
  rotulo: string;
  ok: boolean;
}

/**
 * Avalia cada requisito da senha. "Especial" = qualquer coisa que NÃO seja
 * letra (inclui acentuadas) nem número — ou seja, símbolo/pontuação de verdade
 * (`\p{L}`/`\p{N}` para não contar "á" como especial).
 */
export function requisitosSenha(senha: string): RequisitoSenha[] {
  return [
    {
      id: "tamanho",
      rotulo: `Pelo menos ${TAMANHO_MINIMO_SENHA} caracteres`,
      ok: senha.length >= TAMANHO_MINIMO_SENHA,
    },
    { id: "maiuscula", rotulo: "Uma letra maiúscula", ok: /\p{Lu}/u.test(senha) },
    { id: "numero", rotulo: "Um número", ok: /\p{Nd}/u.test(senha) },
    {
      id: "especial",
      rotulo: "Um caractere especial (!@#$…)",
      ok: /[^\p{L}\p{N}]/u.test(senha),
    },
  ];
}

/** True quando a senha cumpre TODOS os requisitos. */
export function senhaForte(senha: string): boolean {
  return requisitosSenha(senha).every((r) => r.ok);
}

/** Mensagem única para erro de formulário e de servidor. */
export const MENSAGEM_SENHA_FRACA =
  "A senha precisa de 8+ caracteres, com maiúscula, número e caractere especial.";
