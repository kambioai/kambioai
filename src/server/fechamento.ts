"use server";

import { z } from "zod";

import { lerOsDoDia, type OsFechada } from "@/lib/dados";

// Detalhe do dia no Histórico do Fechamento (PLAN-5 Fase 3b): o patrão filtra um
// dia e vê, abaixo do filtro, cada ordem entregue daquele dia (placa, modelo,
// autor, forma e valor). Server Action porque o filtro roda no client.

const dataSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** OS entregues do dia (YYYY-MM-DD). Valida o formato e lê sob a RLS do patrão. */
export async function osDoDia(data: string): Promise<OsFechada[]> {
  if (!dataSchema.safeParse(data).success) return [];
  return lerOsDoDia(data);
}
