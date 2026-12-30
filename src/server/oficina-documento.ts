import "server-only";

import type { OficinaDocumento } from "@/lib/pdf/comprovante";
import { criarClienteServidor } from "@/lib/supabase/server";

/**
 * Cadastro da oficina pro cabeçalho do PDF + a logo. Lido com a identidade do
 * usuário (RLS: qualquer membro lê). CNPJ e endereço moram em `fiscal_config`.
 */
export async function lerOficinaDocumento(
  empresaId: string,
): Promise<{ oficina: OficinaDocumento; logoPath: string | null }> {
  const sb = await criarClienteServidor();
  const [{ data: emp }, { data: fiscal }] = await Promise.all([
    sb
      .from("empresas")
      .select(
        "nome, cidade, telefone, garantia_dias, garantia_texto, orcamento_validade_dias, logo_path",
      )
      .eq("id", empresaId)
      .maybeSingle(),
    sb
      .from("fiscal_config")
      .select(
        "cnpj, endereco_cep, endereco_logradouro, endereco_numero, endereco_bairro, endereco_uf",
      )
      .eq("empresa_id", empresaId)
      .maybeSingle(),
  ]);
  return {
    oficina: {
      nome: emp?.nome ?? "Oficina",
      telefone: emp?.telefone ?? null,
      cnpj: fiscal?.cnpj ?? null,
      cidade: emp?.cidade ?? null,
      uf: fiscal?.endereco_uf ?? null,
      cep: fiscal?.endereco_cep ?? null,
      logradouro: fiscal?.endereco_logradouro ?? null,
      numero: fiscal?.endereco_numero ?? null,
      bairro: fiscal?.endereco_bairro ?? null,
      garantiaDias: emp?.garantia_dias ?? null,
      garantiaTexto: emp?.garantia_texto ?? null,
      orcamentoValidadeDias: emp?.orcamento_validade_dias ?? null,
    },
    logoPath: emp?.logo_path ?? null,
  };
}
