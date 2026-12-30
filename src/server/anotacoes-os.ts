"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { garantirEscrita } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";
import { anotacoesSchema, type AnotacoesForm } from "@/lib/validacao/anotacoes";

/**
 * Grava o relato do cliente e as observações da OS (PLAN-11 Fase 4). Gestor em
 * qualquer OS; funcionário só nas próprias e fora de dia fechado. Quem barra é o
 * banco: a RPC salvar_anotacoes_os e o trigger bloquear_dia_fechado.
 */
export async function salvarAnotacoesOS(
  osId: string,
  form: AnotacoesForm,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const bloqueio = await garantirEscrita();
  if (!bloqueio.ok) return bloqueio;

  if (!z.string().uuid().safeParse(osId).success) {
    return { ok: false, erro: "OS inválida." };
  }
  const dados = anotacoesSchema.safeParse(form);
  if (!dados.success) {
    return {
      ok: false,
      erro: dados.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const sb = await criarClienteServidor();
  const { error } = await sb.rpc("salvar_anotacoes_os", {
    p_os_id: osId,
    p_relato: dados.data.relato,
    p_observacoes: dados.data.observacoes,
  });
  if (error) {
    const msg = error.message.toLowerCase();
    return {
      ok: false,
      erro: msg.includes("fechado")
        ? "Esse dia já foi fechado. Só o patrão pode alterar este lançamento."
        : msg.includes("lançamentos")
          ? "Você só pode editar os seus lançamentos."
          : "Não consegui salvar. Tente de novo.",
    };
  }

  revalidatePath(`/patrao/os/${osId}`);
  revalidatePath(`/funcionario/os/${osId}`);
  return { ok: true };
}
