"use server";

import { z } from "zod";

import { criarClienteServidor } from "@/lib/supabase/server";

// Ações do funcionário que escrevem (CLAUDE.md §11). O funcionário NÃO ajusta
// estoque (catálogo é só-patrão na RLS) — ele apenas **avisa falta**, o que
// vira um lembrete pro patrão. A RLS de `lembretes` já permite o membro criar.

type Resultado = { ok: true } | { ok: false; erro: string };

const faltaSchema = z.object({
  nome: z.string().min(1, "Informe o item."),
});

/** Avisa o patrão que um item está faltando (não mexe no estoque). */
export async function avisarFalta(
  entrada: z.infer<typeof faltaSchema>,
): Promise<Resultado> {
  const parsed = faltaSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Dados inválidos." };

  const sb = await criarClienteServidor();
  const { data: emp } = await sb.from("empresas").select("id").limit(1).maybeSingle();
  if (!emp) return { ok: false, erro: "Oficina não encontrada." };

  const { error } = await sb.from("lembretes").insert({
    texto: `Falta no estoque: ${parsed.data.nome.trim()}`,
    data_hora: new Date().toISOString(),
    tipo: "falta",
    empresa_id: emp.id,
  });
  if (error) return { ok: false, erro: "Não consegui avisar o patrão." };
  return { ok: true };
}

// PLAN-4 Fase 1b: o funcionário cadastra o SKU da peça (aplicação, código,
// PREÇO DE VENDA, estoque) — nunca custo/lucro. A escrita passa pelo RPC
// `salvar_variante_funcionario` (SECURITY DEFINER), que grava sem tocar no
// custo (0 ao criar, preservado ao editar).
const varianteFuncSchema = z.object({
  id: z.string().uuid().nullable().default(null),
  itemId: z.string().uuid(),
  marca: z.string().min(1, "Informe a marca."),
  modelo: z.string().min(1, "Informe o modelo."),
  anoDe: z.number().int().min(1900).max(2100).nullable().default(null),
  anoAte: z.number().int().min(1900).max(2100).nullable().default(null),
  motorVersao: z.string().nullable().default(null),
  codigo: z.string().nullable().default(null),
  precoCentavos: z.number().int().min(0),
  estoque: z.number().int().min(0),
  estoqueMinimo: z.number().int().min(0),
});

export async function salvarVarianteFuncionario(
  entrada: z.infer<typeof varianteFuncSchema>,
): Promise<Resultado> {
  const parsed = varianteFuncSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Dados da peça inválidos." };
  const d = parsed.data;
  // Normaliza a faixa de anos (de ≤ até; um só preenche os dois).
  const a = d.anoDe ?? d.anoAte;
  const b = d.anoAte ?? d.anoDe;
  const anoDe = a !== null && b !== null ? Math.min(a, b) : null;
  const anoAte = a !== null && b !== null ? Math.max(a, b) : null;

  const sb = await criarClienteServidor();
  const { error } = await sb.rpc("salvar_variante_funcionario", {
    p_id: d.id,
    p_item_id: d.itemId,
    p_marca: d.marca.trim(),
    p_modelo: d.modelo.trim(),
    p_ano_de: anoDe,
    p_ano_ate: anoAte,
    p_motor_versao: d.motorVersao,
    p_codigo: d.codigo,
    p_preco: d.precoCentavos,
    p_estoque: d.estoque,
    p_estoque_minimo: d.estoqueMinimo,
  });
  if (error) return { ok: false, erro: "Não consegui salvar a peça." };
  return { ok: true };
}
