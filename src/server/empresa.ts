"use server";

import { revalidatePath } from "next/cache";

import { membroAtual } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  empresaSchema,
  type EntradaAtualizarEmpresa,
} from "@/lib/validacao/empresa";

// Editar o cadastro da empresa (PLAN-5 Fase 4). Escrita sensível (CLAUDE.md §3):
// roda no SERVIDOR, só o PATRÃO pode — checado aqui E pela RLS (empresas_update
// usa e_patrao(id)). A alteração entra na auditoria pelo trigger (migração 0028).

type Resultado = { ok: true } | { ok: false; erro: string };

/**
 * Atualiza o cadastro da empresa e os dados que saem nos PDFs. Só o patrão.
 * CNPJ e endereço moram em `fiscal_config` (um lugar só): grava apenas essas
 * colunas, sem ligar a integração fiscal nem mexer no resto da configuração.
 */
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

  const d = parsed.data;
  const ehOutro = d.segmento === "outro";
  const sb = await criarClienteServidor();
  const { error } = await sb
    .from("empresas")
    .update({
      nome: d.nome,
      cidade: d.cidade,
      segmento: d.segmento,
      // Fora do "outro", limpa o texto livre pra não ficar dado órfão.
      segmento_livre: ehOutro ? (d.segmentoLivre?.trim() ?? null) : null,
      telefone: d.telefone,
      garantia_dias: d.garantiaDias,
      garantia_texto: d.garantiaTexto,
      orcamento_validade_dias: d.orcamentoValidadeDias,
    })
    .eq("id", membro.empresaId);

  if (error) return { ok: false, erro: "Não consegui salvar. Tente de novo." };

  const { error: erroFiscal } = await sb.from("fiscal_config").upsert(
    {
      empresa_id: membro.empresaId,
      cnpj: d.cnpj,
      endereco_cep: d.enderecoCep,
      endereco_logradouro: d.enderecoLogradouro,
      endereco_numero: d.enderecoNumero,
      endereco_bairro: d.enderecoBairro,
      endereco_uf: d.enderecoUf,
    },
    { onConflict: "empresa_id" },
  );
  if (erroFiscal) {
    return {
      ok: false,
      erro: "Não consegui salvar o CNPJ e o endereço. Tente de novo.",
    };
  }

  revalidatePath("/patrao/conta");
  revalidatePath("/patrao/conta/nota-fiscal");
  return { ok: true };
}
