// Dados fictícios do PAINEL ADMIN (Fase 5). Visão do dono do SaaS, cruzando
// várias empresas — é o único lugar que enxerga mais de uma oficina.
// Dinheiro em centavos. Será substituído por dados reais na Fase 13.

import type { StatusAssinatura } from "@/lib/rotulos";
import type { Segmento } from "@/types";

export interface EmpresaAdmin {
  id: string;
  nome: string;
  segmento: Segmento;
  /** Texto livre do segmento quando `segmento = 'outro'` (senão null). */
  segmentoLivre: string | null;
  cidade: string;
  plano: "Básico" | "PRO";
  status: StatusAssinatura;
  /** Só funcionários ativos (para exibição). */
  funcionarios: number;
  /** Só gerentes ativos (para exibição). Assentos pagos = funcionários + gerentes. */
  gerentes: number;
  /** Valor mensal da assinatura (0 se pendente, bloqueada ou cancelada). */
  mrrCentavos: number;
  custoIaMesCentavos: number;
  /** Fração das OS em que o patrão corrigiu o cartão da IA (0..1). */
  taxaCorrecao: number;
  /** Quando a empresa foi criada (ISO) — "Cliente desde" mostra a data. */
  criadoEmISO: string;
  /** Dias desde a última OS registrada (proxy de atividade, NÃO login). */
  ultimoAcessoDias: number;
  /** Desde quando a assinatura está inadimplente (ISO) — null se não está. */
  inadimplenteDesde: string | null;
  /** Cortesia (PLAN-7 Fase 3): acesso total sem cobrança, sem assinatura. */
  isento: boolean;
}

/** Receita recorrente (MRR) dos últimos 6 meses, em centavos. */
export interface PontoMrr {
  rotulo: string;
  valorCentavos: number;
}

export const mrrPorMesMock: PontoMrr[] = [
  { rotulo: "Jun", valorCentavos: 31960 },
  { rotulo: "Jul", valorCentavos: 42900 },
  { rotulo: "Ago", valorCentavos: 51890 },
  { rotulo: "Set", valorCentavos: 60880 },
  { rotulo: "Out", valorCentavos: 69870 },
  { rotulo: "Nov", valorCentavos: 75930 },
];

/** Frases que a IA não entendeu — alimentam o ajuste do vocabulário. Agora
 * capturadas de verdade em `frases_nao_entendidas` (PLAN-7 F6); o tipo segue
 * aqui porque a camada de dados do admin o reusa. */
export interface FraseFalhou {
  id: string;
  empresa: string;
  frase: string;
  motivo: string;
  diasAtras: number;
}

// Chamado/chamadosMock REMOVIDOS na PLAN-7 Fase 7 (suporte 100% no WhatsApp).

export interface Comunicado {
  id: string;
  titulo: string;
  /** Texto do comunicado — usado pra preencher o editor (PLAN-7 F8). */
  corpo: string;
  /** Rótulo amigável do público (ex.: "Plano Básico", "Segmento: Mecânica"). */
  publico: string;
  /** Chave crua do público (todas/basico/pro/<segmento>) — pro editor (F8). */
  publicoRaw: string;
  status: "enviado" | "rascunho";
  alcance: number;
  diasAtras: number;
}

// comunicadosMock REMOVIDO na PLAN-7 Fase 8 (dados reais em dados/admin.ts).

export interface Cupom {
  id: string;
  codigo: string;
  descricao: string;
  desconto: string;
  usos: number;
  /** Teto de usos definido pelo admin; null = ilimitado. */
  maxUsos: number | null;
  validade: string;
  /** Cupom ligado (vale no checkout) ou desligado. */
  ativo: boolean;
}

export const cuponsMock: Cupom[] = [
  {
    id: "cupom-mock-1",
    codigo: "FUNDADOR50",
    descricao: "50% nos 3 primeiros meses",
    desconto: "50% por 3 meses",
    usos: 8,
    maxUsos: 30,
    validade: "31/12/2026",
    ativo: true,
  },
  {
    id: "cupom-mock-2",
    codigo: "INDICACAO",
    descricao: "1 mês grátis por indicação",
    desconto: "100% no 1º mês",
    usos: 3,
    maxUsos: null,
    validade: "Sem validade",
    ativo: true,
  },
];

export interface PlanoAdmin {
  nome: string;
  precoCentavos: number;
  descricao: string;
  assinantes: number;
}

export const planosAdminMock: PlanoAdmin[] = [
  {
    nome: "Básico",
    precoCentavos: 12990,
    descricao: "1 patrão, registro por voz ilimitado",
    assinantes: 4,
  },
  {
    nome: "PRO",
    precoCentavos: 17990,
    descricao: "2 funcionários inclusos",
    assinantes: 3,
  },
  {
    nome: "Funcionário adicional",
    precoCentavos: 2990,
    descricao: "A partir do 3º funcionário, cada um",
    assinantes: 5,
  },
];

export const precoFundadorCentavos = 9990;
