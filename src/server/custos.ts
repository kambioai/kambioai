"use server";

import { z } from "zod";

import { garantirEscrita } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";

// Custos fixos do mês (CLAUDE.md §3): escrita sensível no SERVIDOR, só-patrão
// (RLS `custos_patrao`), validada com Zod. Dinheiro em centavos.

type Resultado = { ok: true } | { ok: false; erro: string };

async function empresaDoUsuario(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
): Promise<string | null> {
  const { data } = await sb.from("empresas").select("id").limit(1).maybeSingle();
  return data?.id ?? null;
}

const custoSchema = z.object({
  nome: z.string().min(1, "Informe o nome do custo."),
  valorCentavos: z.number().int().positive("Informe o valor."),
});
const edicaoSchema = custoSchema.extend({ id: z.string().uuid() });

export async function adicionarCustoFixo(
  entrada: z.infer<typeof custoSchema>,
): Promise<Resultado> {
  const parsed = custoSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  const sb = await criarClienteServidor();
  const empresaId = await empresaDoUsuario(sb);
  if (!empresaId) return { ok: false, erro: "Oficina não encontrada." };

  const { error } = await sb.from("custos_fixos").insert({
    nome: parsed.data.nome.trim(),
    valor: parsed.data.valorCentavos,
    empresa_id: empresaId,
  });
  if (error) return { ok: false, erro: "Não consegui adicionar o custo." };
  return { ok: true };
}

export async function atualizarCustoFixo(
  entrada: z.infer<typeof edicaoSchema>,
): Promise<Resultado> {
  const parsed = edicaoSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  const sb = await criarClienteServidor();
  // A RLS garante que só dá para alterar custo da própria oficina.
  const { error } = await sb
    .from("custos_fixos")
    .update({
      nome: parsed.data.nome.trim(),
      valor: parsed.data.valorCentavos,
    })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, erro: "Não consegui salvar o custo." };
  return { ok: true };
}

export async function removerCustoFixo(id: string): Promise<Resultado> {
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, erro: "Custo inválido." };
  }
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  const sb = await criarClienteServidor();
  const { error } = await sb.from("custos_fixos").delete().eq("id", id);
  if (error) return { ok: false, erro: "Não consegui excluir o custo." };
  return { ok: true };
}
