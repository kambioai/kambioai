// Tipos e listas de período do Painel. Módulo CLIENT-SAFE (sem next/headers),
// pra poder ser importado tanto pelo filtro (client) quanto pela camada de
// dados (server). A lógica de filtrar por data fica em src/lib/dados.

export type Periodo = "hoje" | "ontem" | "7dias" | "personalizado";

/** Os filtros de chip fixos (personalizado é tratado à parte, com calendário). */
export const periodos: { chave: Periodo; rotulo: string }[] = [
  { chave: "hoje", rotulo: "Hoje" },
  { chave: "ontem", rotulo: "Ontem" },
  { chave: "7dias", rotulo: "7 dias" },
];

/** Faixa de datas (YYYY-MM-DD, fuso local) do filtro "personalizado". */
export interface FaixaData {
  de: string;
  ate: string;
}
