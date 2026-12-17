"use server";

import { z } from "zod";

import { garantirEscrita, membroAtual } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";

// PLAN-8 Fase 2: confirmação da importação de planilha. A tela já roda a lib
// pura (lib/importacao) e manda só os itens VÁLIDOS, em centavos. Aqui é a
// escrita sensível (CLAUDE.md §3/§13.2): só patrão/gerente, uma transação única
// no banco (RPC importar_catalogo), empresa vinda da sessão.

const varianteSchema = z.object({
  marca: z.string().min(1),
  modelo: z.string().min(1),
  anoDe: z.number().int().nullable(),
  anoAte: z.number().int().nullable(),
  motorVersao: z.string().nullable(),
  codigo: z.string().nullable(),
  custoCentavos: z.number().int().min(0),
  precoCentavos: z.number().int().min(0),
  estoque: z.number().int().min(0),
  estoqueMinimo: z.number().int().min(0),
});

const itemSchema = z.object({
  nome: z.string().min(1),
  tipo: z.enum(["produto", "servico"]),
  custoCentavos: z.number().int().min(0),
  precoCentavos: z.number().int().min(0),
  estoque: z.number().int().min(0),
  estoqueMinimo: z.number().int().min(0),
  variantes: z.array(varianteSchema).default([]),
});

// Mesmo teto da lib (LIMITE_LINHAS); aqui no total de itens prontos.
const entradaSchema = z.array(itemSchema).min(1).max(2000);

export type ItemParaImportar = z.infer<typeof itemSchema>;

export interface ResultadoImportacao {
  ok: boolean;
  erro?: string;
  inseridos?: number;
  ignorados?: number;
  variantes?: number;
  ignoradosNomes?: string[];
}

export async function importarCatalogo(
  itens: ItemParaImportar[],
): Promise<ResultadoImportacao> {
  const parsed = entradaSchema.safeParse(itens);
  if (!parsed.success) {
    return { ok: false, erro: "Nenhum item válido para importar." };
  }

  // Papel checado no servidor (além da RLS/RPC): só patrão/gerente.
  const membro = await membroAtual();
  if (!membro || (membro.papel !== "patrao" && membro.papel !== "gerente")) {
    return { ok: false, erro: "Só o patrão ou gerente pode importar planilha." };
  }

  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  // Converte para o formato jsonb do RPC (chaves do banco, em snake_case).
  const payload = parsed.data.map((it) => ({
    nome: it.nome,
    tipo: it.tipo,
    custo: it.custoCentavos,
    preco: it.precoCentavos,
    estoque: it.estoque,
    estoque_minimo: it.estoqueMinimo,
    variantes: it.variantes.map((v) => ({
      marca: v.marca,
      modelo: v.modelo,
      ano_de: v.anoDe,
      ano_ate: v.anoAte,
      motor_versao: v.motorVersao,
      codigo: v.codigo,
      custo: v.custoCentavos,
      preco: v.precoCentavos,
      estoque: v.estoque,
      estoque_minimo: v.estoqueMinimo,
    })),
  }));

  const sb = await criarClienteServidor();
  const { data, error } = await sb.rpc("importar_catalogo", { p_itens: payload });
  if (error) {
    return { ok: false, erro: "Não consegui salvar a importação. Tente de novo." };
  }

  const r = (data ?? {}) as {
    inseridos?: number;
    ignorados?: number;
    variantes?: number;
    ignorados_nomes?: string[];
  };
  return {
    ok: true,
    inseridos: r.inseridos ?? 0,
    ignorados: r.ignorados ?? 0,
    variantes: r.variantes ?? 0,
    ignoradosNomes: r.ignorados_nomes ?? [],
  };
}
