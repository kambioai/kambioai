"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { segmentoLivreValido } from "@/lib/onboarding/segmento";
import { membroAtual } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";

// Editar o cadastro da empresa (PLAN-5 Fase 4). Escrita sensível (CLAUDE.md §3):
// roda no SERVIDOR, só o PATRÃO pode — checado aqui E pela RLS (empresas_update
// usa e_patrao(id)). A alteração entra na auditoria pelo trigger (migração 0028).

const empresaSchema = z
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
  })
  .refine((d) => d.segmento !== "outro" || segmentoLivreValido(d.segmentoLivre), {
    message: "Digite o segmento da sua oficina.",
    path: ["segmentoLivre"],
  });

export type EntradaAtualizarEmpresa = z.infer<typeof empresaSchema>;

type Resultado = { ok: true } | { ok: false; erro: string };

/** Atualiza nome, cidade e segmento da empresa. Só o patrão. */
export async function atualizarEmpresa(
  entrada: EntradaAtualizarEmpresa,
): Promise<Resultado> {
  const parsed = empresaSchema.safeParse(entrada);
  if (!parsed.success) {
    return {
      ok: false,
      erro: parsed.error.issues[0]?.message ?? "Dados da empresa inválidos.",
    };
  }

  // Barreira de servidor (a RLS repete no banco): só o patrão edita a empresa.
  const membro = await membroAtual();
  if (!membro) return { ok: false, erro: "Faça login de novo." };
  if (membro.papel !== "patrao") {
    return { ok: false, erro: "Só o dono pode editar a oficina." };
  }

  const ehOutro = parsed.data.segmento === "outro";
  const sb = await criarClienteServidor();
  const { error } = await sb
    .from("empresas")
    .update({
      nome: parsed.data.nome,
      cidade: parsed.data.cidade,
      segmento: parsed.data.segmento,
      // Fora do "outro", limpa o texto livre pra não ficar dado órfão.
      segmento_livre: ehOutro ? (parsed.data.segmentoLivre?.trim() ?? null) : null,
    })
    .eq("id", membro.empresaId);

  if (error) return { ok: false, erro: "Não consegui salvar. Tente de novo." };

  revalidatePath("/patrao/conta");
  return { ok: true };
}
