import { z } from "zod";

// Relato do cliente e observações da OS (PLAN-11 Fase 4). Vazio vira null e some
// do PDF. O limite também existe no banco (migração 0056).

export const LIMITE_ANOTACAO = 1000;

/** O navegador conta a quebra de linha como 1 caractere; por isso \r\n vira \n. */
const texto = (campo: string) =>
  z
    .string()
    .transform((v) => v.replace(/\r\n?/g, "\n").trim() || null)
    .refine((v) => v === null || v.length <= LIMITE_ANOTACAO, {
      message: `Texto muito longo em "${campo}": o limite é ${LIMITE_ANOTACAO} letras.`,
    });

export const anotacoesSchema = z.object({
  relato: texto("Relato do cliente"),
  observacoes: texto("Observações"),
});

export type AnotacoesForm = z.input<typeof anotacoesSchema>;
