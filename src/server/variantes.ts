"use server";

import { z } from "zod";

import { garantirEscrita } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";

// PLAN-4 Fase 1: toggle do SKU + CRUD de variantes (peça por carro/ano).
// Escrita sensível no SERVIDOR, só-patrão (garantido pela RLS + garantirEscrita),
// validada com Zod. Dinheiro em centavos. A IA nunca encosta aqui — isto é
// cadastro; a resolução por voz vem na Fase 2.

type Resultado = { ok: true } | { ok: false; erro: string };
type ResultadoComId = { ok: true; id: string } | { ok: false; erro: string };

/** Liga/desliga o controle por peça/aplicação (SKU) da oficina. */
export async function definirSkuAtivo(ativo: boolean): Promise<Resultado> {
  if (typeof ativo !== "boolean") {
    return { ok: false, erro: "Valor inválido." };
  }
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (!emp) return { ok: false, erro: "Oficina não encontrada." };

  const { error } = await sb
    .from("empresas")
    .update({ sku_ativo: ativo })
    .eq("id", emp.id);
  if (error) return { ok: false, erro: "Não consegui salvar a configuração." };
  return { ok: true };
}

const varianteSchema = z.object({
  itemId: z.string().uuid(),
  marca: z.string().min(1, "Informe a marca."),
  modelo: z.string().min(1, "Informe o modelo."),
  // Faixa de anos (um único ano preenche os dois iguais). Null = qualquer ano.
  anoDe: z.number().int().min(1900).max(2100).nullable().default(null),
  anoAte: z.number().int().min(1900).max(2100).nullable().default(null),
  motorVersao: z.string().nullable().default(null),
  codigo: z.string().nullable().default(null),
  custoCentavos: z.number().int().min(0),
  precoCentavos: z.number().int().min(0),
  estoque: z.number().int().min(0),
  estoqueMinimo: z.number().int().min(0),
});
const atualizarVarianteSchema = varianteSchema.extend({ id: z.string().uuid() });

export type EntradaVariante = z.infer<typeof varianteSchema>;
export type EntradaVarianteEdicao = z.infer<typeof atualizarVarianteSchema>;

function limpar(texto: string | null): string | null {
  const t = texto?.trim();
  return t ? t : null;
}

/** Ordena a faixa de anos (de ≤ até); se só um foi informado, usa nos dois. */
function faixaAnos(
  anoDe: number | null,
  anoAte: number | null,
): { ano_de: number | null; ano_ate: number | null } {
  const a = anoDe ?? anoAte;
  const b = anoAte ?? anoDe;
  if (a === null || b === null) return { ano_de: null, ano_ate: null };
  return { ano_de: Math.min(a, b), ano_ate: Math.max(a, b) };
}

export async function adicionarVariante(
  entrada: EntradaVariante,
): Promise<ResultadoComId> {
  const parsed = varianteSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Dados da peça inválidos." };
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (!emp) return { ok: false, erro: "Oficina não encontrada." };

  const d = parsed.data;
  const anos = faixaAnos(d.anoDe, d.anoAte);
  const { data, error } = await sb
    .from("catalogo_variantes")
    .insert({
      item_id: d.itemId,
      marca: d.marca.trim(),
      modelo: d.modelo.trim(),
      ano_de: anos.ano_de,
      ano_ate: anos.ano_ate,
      motor_versao: limpar(d.motorVersao),
      codigo: limpar(d.codigo),
      custo: d.custoCentavos,
      preco: d.precoCentavos,
      estoque: d.estoque,
      estoque_minimo: d.estoqueMinimo,
      empresa_id: emp.id,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, erro: "Não consegui salvar a peça." };
  return { ok: true, id: data.id };
}

export async function atualizarVariante(
  entrada: EntradaVarianteEdicao,
): Promise<Resultado> {
  const parsed = atualizarVarianteSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Dados da peça inválidos." };
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  const sb = await criarClienteServidor();
  const d = parsed.data;
  const anos = faixaAnos(d.anoDe, d.anoAte);
  // A RLS garante que só dá para alterar variante da própria oficina (só-patrão).
  const { error } = await sb
    .from("catalogo_variantes")
    .update({
      marca: d.marca.trim(),
      modelo: d.modelo.trim(),
      ano_de: anos.ano_de,
      ano_ate: anos.ano_ate,
      motor_versao: limpar(d.motorVersao),
      codigo: limpar(d.codigo),
      custo: d.custoCentavos,
      preco: d.precoCentavos,
      estoque: d.estoque,
      estoque_minimo: d.estoqueMinimo,
    })
    .eq("id", d.id);
  if (error) return { ok: false, erro: "Não consegui salvar a peça." };
  return { ok: true };
}

export async function removerVariante(id: string): Promise<Resultado> {
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, erro: "Peça inválida." };
  }
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;
  const sb = await criarClienteServidor();
  const { error } = await sb.from("catalogo_variantes").delete().eq("id", id);
  if (error) return { ok: false, erro: "Não consegui excluir a peça." };
  return { ok: true };
}
