"use server";

import { lerHistoricoOs, type EdicaoOS } from "@/lib/dados";

// Histórico de edições de OS/orçamento no Pátio (PLAN-5 Fase 5). Server Action
// porque a janela abre e filtra no cliente. A segurança (escopo por empresa e
// dinheiro só pro patrão) mora na RPC `historico_os` (migração 0029).

export async function historicoOs(): Promise<EdicaoOS[]> {
  return lerHistoricoOs();
}
