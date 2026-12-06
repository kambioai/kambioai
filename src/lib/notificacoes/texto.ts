import { formatarReais } from "@/lib/dinheiro/calculo";
import { rotuloStatus } from "@/lib/rotulos";
import type { StatusOS } from "@/types";

// Textos dos avisos de OS (PLAN-5 Fase 2). Puros e sem dependência de servidor,
// pra serem testados sozinhos. O envio (urgência/TTL) fica em `src/server/notificacoes.ts`.

/** Identifica o veículo da OS no texto do aviso (modelo + placa). */
export interface VeiculoOS {
  placa: string | null;
  modelo: string | null;
}

/** "Corsa ABC1D23" (modelo + placa), só placa, ou null se for venda de balcão. */
export function rotuloVeiculo(veiculo: VeiculoOS): string | null {
  if (!veiculo.placa) return null;
  const modelo = veiculo.modelo?.trim();
  return modelo ? `${modelo} ${veiculo.placa}` : veiculo.placa;
}

/**
 * Texto do aviso de OS paga (aprovado):
 * - com veículo: "Corsa ABC1D23 — recebido R$ 350,00"
 * - venda de balcão (sem veículo): "Venda no balcão — R$ 350,00"
 */
export function textoOsPaga(veiculo: VeiculoOS, totalCentavos: number): string {
  const v = rotuloVeiculo(veiculo);
  const valor = formatarReais(totalCentavos);
  return v ? `${v} — recebido ${valor}` : `Venda no balcão — ${valor}`;
}

/**
 * Texto do aviso de mudança de status (aprovado):
 * - com veículo: "Corsa ABC1D23 agora está Pronto"
 * - sem veículo: "Uma OS agora está Pronto"
 */
export function textoStatus(veiculo: VeiculoOS, status: StatusOS): string {
  const v = rotuloVeiculo(veiculo) ?? "Uma OS";
  return `${v} agora está ${rotuloStatus[status]}`;
}
