import "server-only";

import {
  montarOSDocumento,
  type LinhaOSDocumento,
  type OSDocumento,
} from "@/lib/os/documento";
import { criarClienteServico } from "@/lib/supabase/service";

// Só colunas de VENDA. Nunca acrescente custo, custo_total ou taxa aqui: o
// funcionário também gera PDF e envia nota (CLAUDE.md §11).
const COLUNAS_VENDA =
  "id, numero, status, criado_em, entregue_em, forma_pagamento, parcelas, total, relato, observacoes, " +
  "veiculos(placa, marca, modelo, ano, km, clientes(nome, cpf, telefone)), " +
  "os_itens(descricao, quantidade, preco, tipo, catalogo_variantes(codigo))";

/**
 * Lê a OS salva pro PDF e pra nota — leitor único dos dois (PLAN-11 Fase 1).
 *
 * Usa a service role porque o funcionário não lê as tabelas-base; o isolamento
 * fica no filtro por `empresaId`, que TEM que vir da sessão (carregarContexto /
 * membroAtual), nunca do corpo da requisição.
 */
export async function lerOSParaDocumento(
  osId: string,
  empresaId: string,
): Promise<OSDocumento | null> {
  const { data } = await criarClienteServico()
    .from("ordens_servico")
    .select(COLUNAS_VENDA)
    .eq("id", osId)
    .eq("empresa_id", empresaId)
    .maybeSingle();
  return data ? montarOSDocumento(data as unknown as LinhaOSDocumento) : null;
}
