import { z } from "zod";

import { segmentoLivreValido } from "@/lib/onboarding/segmento";
import { cnpjOpcional, textoOpcional, ufOpcional } from "@/lib/validacao/fiscal";

// Cadastro da empresa (card "Empresa" da Conta). Os dados de contato, garantia e
// validade saem nos PDFs (PLAN-11). Campo vazio vira null e some do documento.

/** Só os dígitos do telefone, sem o 55 do Brasil. */
function digitosTelefone(valor: string | undefined): string | null {
  let d = (valor ?? "").replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  return d || null;
}

const telefoneOpcional = z
  .string()
  .optional()
  .transform(digitosTelefone)
  .refine((v) => v === null || v.length === 10 || v.length === 11, {
    message: "Telefone precisa ter DDD e número.",
  });

const cepOpcional = z
  .string()
  .optional()
  .transform((v) => (v ?? "").replace(/\D/g, "") || null)
  .refine((v) => v === null || v.length === 8, {
    message: "CEP precisa ter 8 dígitos.",
  });

/** Quantidade de dias digitada num campo de texto; vazio vira null. */
const diasOpcional = (maximo: number, campo: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .refine(
      (v) => v === null || (Number.isInteger(v) && v >= 1 && v <= maximo),
      { message: `${campo}: informe de 1 a ${maximo} dias.` },
    );

export const empresaSchema = z
  .object({
    nome: z.string().trim().min(2, "Informe o nome da oficina."),
    cidade: z.string().trim().min(2, "Informe a cidade."),
    segmento: z.enum([
      "oficina_moto",
      "mecanica",
      "funilaria",
      "estetica",
      "troca_oleo",
      "borracharia",
      "auto_center",
      "autoeletrica",
      "mecanica_diesel",
      "ar_condicionado",
      "outro",
    ]),
    // Só vale quando segmento = "outro": o patrão digita o próprio segmento.
    segmentoLivre: z.string().trim().max(60).optional(),
    telefone: telefoneOpcional,
    cnpj: cnpjOpcional,
    enderecoCep: cepOpcional,
    enderecoLogradouro: textoOpcional,
    enderecoNumero: textoOpcional,
    enderecoBairro: textoOpcional,
    enderecoUf: ufOpcional,
    garantiaDias: diasOpcional(3650, "Garantia"),
    garantiaTexto: z
      .string()
      .trim()
      .max(300, "O texto da garantia pode ter até 300 letras.")
      .optional()
      .transform((v) => v || null),
    orcamentoValidadeDias: diasOpcional(365, "Validade do orçamento"),
  })
  .refine((d) => d.segmento !== "outro" || segmentoLivreValido(d.segmentoLivre), {
    message: "Digite o segmento da sua oficina.",
    path: ["segmentoLivre"],
  });

export type EntradaAtualizarEmpresa = z.input<typeof empresaSchema>;
