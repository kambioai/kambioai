import "server-only";

// Camada de dados do PAINEL ADMIN (Fase 13 — dados REAIS). O admin enxerga
// várias empresas, então aqui usamos a SERVICE ROLE (fura a RLS) SEMPRE atrás da
// checagem de admin — as telas que chamam estas funções já são gated pelo layout
// do /admin (ehAdmin). Dinheiro em centavos. O admin NÃO acessa os dados da
// oficina em si (o modo suporte saiu na PLAN-7 F7; suporte é pelo WhatsApp).

import {
  assentosPagos,
  mrrEmpresaCentavos,
  taxaChurn,
  taxaCorrecao,
} from "@/lib/admin/metricas";
import { custoCentavos } from "@/lib/ia/custo";
import type { FaixaData, Periodo } from "@/lib/periodo";
import { rotuloDesconto, type DuracaoCupom } from "@/lib/stripe/cupons";
import type { Plano } from "@/lib/stripe/planos";
import { PRECOS } from "@/lib/stripe/planos";
import { criarClienteServico } from "@/lib/supabase/service";
import type {
  Comunicado,
  Cupom,
  EmpresaAdmin,
  FraseFalhou,
  PlanoAdmin,
  PontoMrr,
} from "@/lib/mock/admin";
import { SEGMENTOS, rotuloSegmento } from "@/lib/rotulos";
import type { StatusAssinatura } from "@/lib/rotulos";
import type { Segmento } from "@/types";

// Preço de fundador: ainda uma constante (editar/aplicar no Stripe fica p/ depois).
const PRECO_FUNDADOR_CENTAVOS = 9990;

/** Dias (calendário, fuso America/Sao_Paulo) entre uma data e hoje. */
function diasDesde(iso: string): number {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const de = Date.parse(fmt.format(new Date(iso)));
  const hoje = Date.parse(fmt.format(new Date()));
  return Math.round((hoje - de) / 86_400_000);
}

function inicioDoMesISO(): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const ano = partes.find((p) => p.type === "year")?.value;
  const mes = partes.find((p) => p.type === "month")?.value;
  return `${ano}-${mes}-01T00:00:00-03:00`;
}

/** Hoje em "YYYY-MM-DD" no fuso America/Sao_Paulo. */
function hojeYMD(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Soma `n` dias a uma data "YYYY-MM-DD" (via UTC, sem efeito de fuso). */
function addDiasYMD(ymd: string, n: number): string {
  const a = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(5, 7));
  const d = Number(ymd.slice(8, 10));
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 1º dia do mês seguinte ao de "YYYY-MM-DD". */
function proxMesYMD(ymd: string): string {
  const a = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(5, 7));
  const na = m === 12 ? a + 1 : a;
  const nm = m === 12 ? 1 : m + 1;
  return `${na}-${String(nm).padStart(2, "0")}-01`;
}

/**
 * Janela [desde, ate) de um período, em ISO no fuso de Brasília (-03:00). Mesma
 * semântica dos filtros do Painel do patrão (hoje/ontem/mês/personalizado) — o
 * padrão é "Este mês", que casa com as métricas mensais do admin.
 */
function janelaPeriodo(
  periodo: Periodo,
  faixa?: FaixaData,
): { desdeISO: string; ateISO: string } {
  const hoje = hojeYMD();
  const inicioEsteMes = `${hoje.slice(0, 7)}-01`;
  let desde: string;
  let ate: string; // exclusivo
  if (periodo === "personalizado" && faixa?.de && faixa?.ate) {
    desde = faixa.de;
    ate = addDiasYMD(faixa.ate, 1);
  } else if (periodo === "hoje") {
    desde = hoje;
    ate = addDiasYMD(hoje, 1);
  } else if (periodo === "ontem") {
    desde = addDiasYMD(hoje, -1);
    ate = hoje;
  } else if (periodo === "mes_passado") {
    ate = inicioEsteMes;
    desde = addDiasYMD(inicioEsteMes, -1).slice(0, 7) + "-01";
  } else {
    // este_mes (padrão)
    desde = inicioEsteMes;
    ate = proxMesYMD(inicioEsteMes);
  }
  return {
    desdeISO: `${desde}T00:00:00-03:00`,
    ateISO: `${ate}T00:00:00-03:00`,
  };
}

interface AgregadoEmpresa extends EmpresaAdmin {
  planoChave: Plano;
  /** Tem patrão ativo (conta real, com dono/e-mail). Filtro PLAN-7 Fase 5. */
  temPatrao: boolean;
  /** Já passou pelo checkout do Stripe (tem customer). Filtro PLAN-7 Fase 5. */
  temStripe: boolean;
  /** Quando a assinatura foi cancelada (webhook Stripe). Base do churn. */
  canceladaEmISO: string | null;
}

/**
 * Empresa "real" para o painel (PLAN-7 Fase 5): tem dono (patrão com e-mail) e
 * ou assinou no Stripe ou é cortesia. Esconde as órfãs / de teste.
 */
function empresaReal(e: AgregadoEmpresa): boolean {
  return e.temPatrao && (e.temStripe || e.isento);
}

/**
 * Empresa CLIENTE pagante, base das métricas de negócio (MRR, churn, margem):
 * tem dono, passou pelo Stripe e NÃO é isenta (cortesia/demo). Assim a conta de
 * cortesia e as órfãs nunca inflam a receita nem o churn — o painel só reflete
 * cliente de verdade.
 */
function empresaCliente(e: AgregadoEmpresa): boolean {
  return e.temPatrao && e.temStripe && !e.isento;
}

/**
 * Carrega todas as empresas com os agregados do admin em poucas consultas
 * (sem N+1): funcionários ativos, custo/correção de IA no mês e última atividade.
 */
async function carregarEmpresas(): Promise<AgregadoEmpresa[]> {
  const svc = criarClienteServico();
  const inicioMes = inicioDoMesISO();

  const [{ data: empresas }, { data: membros }, { data: uso }, { data: oss }] =
    await Promise.all([
      svc
        .from("empresas")
        .select(
          "id, nome, segmento, segmento_livre, cidade, plano, status_assinatura, inadimplente_desde, isento, stripe_customer_id, criado_em, cancelada_em",
        )
        .order("criado_em"),
      svc
        .from("membros")
        .select("empresa_id, papel")
        .in("papel", ["patrao", "funcionario", "gerente"])
        .eq("ativo", true),
      svc
        .from("uso_ia")
        .select("empresa_id, tokens_entrada, tokens_saida, segundos_audio, corrigido")
        .gte("criado_em", inicioMes),
      svc.from("ordens_servico").select("empresa_id, criado_em"),
    ]);

  // Assentos pagos = funcionários + gerentes (PLAN-6 F2). Contamos separado por
  // papel: o MRR/adicionais usam a soma (igual ao Stripe); a ficha exibe cada um.
  const funcPorEmpresa = new Map<string, number>();
  const gerPorEmpresa = new Map<string, number>();
  // Empresas que têm um PATRÃO ativo (= conta real, com dono/e-mail). Usado no
  // filtro de "empresa real" (PLAN-7 Fase 5) — o patrão não entra no assento.
  const patraoSet = new Set<string>();
  for (const m of membros ?? []) {
    if (m.papel === "patrao") {
      patraoSet.add(m.empresa_id);
      continue;
    }
    const mapa = m.papel === "gerente" ? gerPorEmpresa : funcPorEmpresa;
    mapa.set(m.empresa_id, (mapa.get(m.empresa_id) ?? 0) + 1);
  }

  // Custo da IA (PLAN-6 F1): some os INSUMOS do mês e calcula o custo UMA vez no
  // fim (cada chamada custa fração de centavo — ver src/lib/ia/custo.ts).
  const iaPorEmpresa = new Map<
    string,
    {
      tokensEntrada: number;
      tokensSaida: number;
      segundos: number;
      total: number;
      corrigidas: number;
    }
  >();
  for (const u of uso ?? []) {
    const a = iaPorEmpresa.get(u.empresa_id) ?? {
      tokensEntrada: 0,
      tokensSaida: 0,
      segundos: 0,
      total: 0,
      corrigidas: 0,
    };
    a.tokensEntrada += u.tokens_entrada;
    a.tokensSaida += u.tokens_saida;
    a.segundos += u.segundos_audio;
    a.total += 1;
    if (u.corrigido) a.corrigidas += 1;
    iaPorEmpresa.set(u.empresa_id, a);
  }

  const ultimaOS = new Map<string, number>();
  for (const o of oss ?? []) {
    const t = new Date(o.criado_em).getTime();
    if (t > (ultimaOS.get(o.empresa_id) ?? 0)) ultimaOS.set(o.empresa_id, t);
  }

  return (empresas ?? []).map((e) => {
    const planoChave: Plano = e.plano === "pro" ? "pro" : "basico";
    const status = (e.status_assinatura ?? "pendente") as StatusAssinatura;
    const funcionarios = funcPorEmpresa.get(e.id) ?? 0;
    const gerentes = gerPorEmpresa.get(e.id) ?? 0;
    const assentos = assentosPagos(funcionarios, gerentes);
    const ia = iaPorEmpresa.get(e.id);
    const ultima = ultimaOS.get(e.id);
    return {
      id: e.id,
      nome: e.nome,
      segmento: (e.segmento ?? "oficina_moto") as Segmento,
      segmentoLivre: e.segmento_livre ?? null,
      cidade: e.cidade ?? "",
      plano: planoChave === "pro" ? "PRO" : "Básico",
      status,
      funcionarios,
      gerentes,
      mrrCentavos: mrrEmpresaCentavos(planoChave, status, assentos),
      custoIaMesCentavos: ia
        ? custoCentavos({
            tokensEntrada: ia.tokensEntrada,
            tokensSaida: ia.tokensSaida,
            segundosAudio: ia.segundos,
          })
        : 0,
      taxaCorrecao: taxaCorrecao(ia?.corrigidas ?? 0, ia?.total ?? 0),
      criadoEmISO: e.criado_em,
      ultimoAcessoDias: ultima
        ? diasDesde(new Date(ultima).toISOString())
        : diasDesde(e.criado_em),
      inadimplenteDesde: e.inadimplente_desde ?? null,
      isento: e.isento === true,
      planoChave,
      temPatrao: patraoSet.has(e.id),
      temStripe: e.stripe_customer_id != null,
      canceladaEmISO: e.cancelada_em ?? null,
    };
  });
}

// ----- Listagens / ficha -----
export async function listarEmpresasAdmin(): Promise<EmpresaAdmin[]> {
  const empresas = await carregarEmpresas();
  // Só clientes reais (PLAN-7 Fase 5): esconde órfãs e contas de teste.
  return empresas.filter(empresaReal);
}

export async function buscarEmpresaAdmin(
  id: string,
): Promise<EmpresaAdmin | null> {
  const empresas = await carregarEmpresas();
  return empresas.find((e) => e.id === id) ?? null;
}

// ----- Visão geral -----
export interface VisaoGeralAdmin {
  mrrCentavos: number;
  /** Custo de IA das chamadas dentro do período selecionado. */
  custoIaPeriodoCentavos: number;
  margemCentavos: number;
  totalEmpresas: number;
  ativas: number;
  mrrPorMes: PontoMrr[];
  /** Taxa de churn do período (0..1) — ver taxaChurn em src/lib/admin/metricas.ts. */
  churn: number;
  /** Quantos clientes cancelaram dentro do período (numerador do churn). */
  canceladosNoPeriodo: number;
}

const fmtMes = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  month: "short",
});

/** MRR dos últimos 6 meses (aprox.): soma do que as empresas ATIVAS criadas até
 * o fim de cada mês pagam hoje. Sem histórico de status, é uma curva de adesão. */
function mrrPorMes(empresas: AgregadoEmpresa[]): PontoMrr[] {
  const agora = new Date();
  const pontos: PontoMrr[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const fimMes = new Date(
      Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - i + 1, 1),
    ).getTime();
    const valor = empresas
      .filter(
        (e) =>
          e.status === "ativa" && new Date(e.criadoEmISO).getTime() < fimMes,
      )
      .reduce((s, e) => s + e.mrrCentavos, 0);
    const rotulo = fmtMes
      .format(new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - i, 1)))
      .replace(".", "");
    pontos.push({ rotulo, valorCentavos: valor });
  }
  return pontos;
}

export async function lerVisaoGeralAdmin(
  periodo: Periodo = "este_mes",
  faixa?: FaixaData,
): Promise<VisaoGeralAdmin> {
  const empresas = await carregarEmpresas();
  // Só clientes pagantes (fora conta isenta/cortesia e órfãs): a receita, a
  // margem e o churn nunca inflam com a demo nem com sobras de contas removidas.
  const clientes = empresas.filter(empresaCliente);
  const ativas = clientes.filter((e) => e.status === "ativa");
  // MRR e empresas ativas são "agora" (foto do estado atual) — não há histórico
  // de status pra reconstruir o MRR de uma data passada.
  const mrrCentavos = ativas.reduce((s, e) => s + e.mrrCentavos, 0);

  const { desdeISO, ateISO } = janelaPeriodo(periodo, faixa);
  const idsClientes = new Set(clientes.map((e) => e.id));

  // Custo de IA DO PERÍODO: soma os insumos (tokens/segundos) das chamadas das
  // empresas-cliente dentro da janela e calcula o custo por empresa (como nas
  // demais telas). "Este mês" (padrão) bate com o custo que carregarEmpresas traz.
  const svc = criarClienteServico();
  const { data: usoPeriodo } = await svc
    .from("uso_ia")
    .select("empresa_id, tokens_entrada, tokens_saida, segundos_audio")
    .gte("criado_em", desdeISO)
    .lt("criado_em", ateISO);
  const insumosPorEmpresa = new Map<
    string,
    { tokensEntrada: number; tokensSaida: number; segundos: number }
  >();
  for (const u of usoPeriodo ?? []) {
    if (!idsClientes.has(u.empresa_id)) continue;
    const a = insumosPorEmpresa.get(u.empresa_id) ?? {
      tokensEntrada: 0,
      tokensSaida: 0,
      segundos: 0,
    };
    a.tokensEntrada += u.tokens_entrada;
    a.tokensSaida += u.tokens_saida;
    a.segundos += u.segundos_audio;
    insumosPorEmpresa.set(u.empresa_id, a);
  }
  let custoIaPeriodoCentavos = 0;
  for (const a of insumosPorEmpresa.values()) {
    custoIaPeriodoCentavos += custoCentavos({
      tokensEntrada: a.tokensEntrada,
      tokensSaida: a.tokensSaida,
      segundosAudio: a.segundos,
    });
  }

  // Churn do período: clientes com cancelamento (cancelada_em) dentro da janela.
  const desdeMs = Date.parse(desdeISO);
  const ateMs = Date.parse(ateISO);
  const canceladosNoPeriodo = clientes.filter((e) => {
    if (e.canceladaEmISO == null) return false;
    const t = Date.parse(e.canceladaEmISO);
    return t >= desdeMs && t < ateMs;
  }).length;

  return {
    mrrCentavos,
    custoIaPeriodoCentavos,
    margemCentavos: mrrCentavos - custoIaPeriodoCentavos,
    totalEmpresas: clientes.length,
    ativas: ativas.length,
    mrrPorMes: mrrPorMes(clientes),
    churn: taxaChurn(canceladosNoPeriodo, ativas.length),
    canceladosNoPeriodo,
  };
}

// ----- Uso da IA -----
export interface UsoIaEmpresa {
  id: string;
  nome: string;
  custoMesCentavos: number;
  taxaCorrecao: number;
}

export interface UsoIaAdmin {
  custoMesCentavos: number;
  taxaCorrecaoMedia: number;
  porEmpresa: UsoIaEmpresa[];
  frasesFalharam: FraseFalhou[];
}

export async function lerUsoIaAdmin(): Promise<UsoIaAdmin> {
  // Só empresas reais (PLAN-7 F6 reusa o filtro da F5): os totais/lista não
  // somam órfãs nem contas de teste.
  const empresas = (await carregarEmpresas()).filter(empresaReal);
  const custoMesCentavos = empresas.reduce(
    (s, e) => s + e.custoIaMesCentavos,
    0,
  );
  const comUso = empresas.filter((e) => e.custoIaMesCentavos > 0 || e.taxaCorrecao > 0);
  const taxaCorrecaoMedia =
    comUso.length > 0
      ? comUso.reduce((s, e) => s + e.taxaCorrecao, 0) / comUso.length
      : 0;

  const porEmpresa: UsoIaEmpresa[] = empresas
    .map((e) => ({
      id: e.id,
      nome: e.nome,
      custoMesCentavos: e.custoIaMesCentavos,
      taxaCorrecao: e.taxaCorrecao,
    }))
    .sort((a, b) => b.custoMesCentavos - a.custoMesCentavos);

  // Frases que a IA não entendeu (PLAN-7 F6): capturadas pela rota de voz em
  // `frases_nao_entendidas`. Lê as mais recentes e só de empresa real.
  const nomePorId = new Map(empresas.map((e) => [e.id, e.nome]));
  const svc = criarClienteServico();
  const { data: frasesRaw } = await svc
    .from("frases_nao_entendidas")
    .select("id, empresa_id, transcricao, motivo, criado_em")
    .order("criado_em", { ascending: false })
    .limit(50);
  const frasesFalharam: FraseFalhou[] = (frasesRaw ?? [])
    .filter((f) => nomePorId.has(f.empresa_id))
    .map((f) => ({
      id: f.id,
      empresa: nomePorId.get(f.empresa_id) ?? "—",
      frase: f.transcricao,
      motivo: f.motivo,
      diasAtras: diasDesde(f.criado_em),
    }));

  return { custoMesCentavos, taxaCorrecaoMedia, porEmpresa, frasesFalharam };
}

// ----- Planos / Cupons -----
export interface PlanosAdmin {
  planos: PlanoAdmin[];
  cupons: Cupom[];
  precoFundadorCentavos: number;
}

export async function lerPlanosAdmin(): Promise<PlanosAdmin> {
  const svc = criarClienteServico();
  const empresas = await carregarEmpresas();

  const ativas = empresas.filter((e) => e.status === "ativa");
  const assinantesBasico = ativas.filter((e) => e.planoChave === "basico").length;
  const assinantesPro = ativas.filter((e) => e.planoChave === "pro").length;
  const adicionais = ativas.reduce(
    (s, e) => s + Math.max(0, assentosPagos(e.funcionarios, e.gerentes) - 2),
    0,
  );

  const planos: PlanoAdmin[] = [
    {
      nome: "Básico",
      precoCentavos: PRECOS.basico,
      descricao: "1 patrão, registro por voz",
      assinantes: assinantesBasico,
    },
    {
      nome: "PRO",
      precoCentavos: PRECOS.pro,
      descricao: "2 funcionários inclusos",
      assinantes: assinantesPro,
    },
    {
      nome: "Funcionário adicional",
      precoCentavos: PRECOS.funcionarioAdicional,
      descricao: "A partir do 3º funcionário, cada um",
      assinantes: adicionais,
    },
  ];

  // Traz ATIVOS e INATIVOS: o admin pode reativar um cupom desligado (ou
  // excluí-lo de vez). A tela mostra o estado de cada um.
  const { data: cuponsRaw } = await svc
    .from("cupons")
    .select(
      "id, codigo, descricao, percentual, valor_centavos, meses, duracao, usos, max_usos, validade, ativo",
    )
    .order("ativo", { ascending: false })
    .order("criado_em", { ascending: false });
  const cupons: Cupom[] = (cuponsRaw ?? []).map((c) => ({
    id: c.id,
    codigo: c.codigo,
    descricao: c.descricao,
    desconto: rotuloDesconto({
      percentual: c.percentual,
      valorCentavos: c.valor_centavos,
      duracao: (c.duracao ?? "once") as DuracaoCupom,
      meses: c.meses,
    }),
    usos: c.usos,
    maxUsos: c.max_usos ?? null,
    validade: c.validade
      ? new Date(c.validade).toLocaleDateString("pt-BR")
      : "Sem validade",
    ativo: c.ativo ?? true,
  }));

  return { planos, cupons, precoFundadorCentavos: PRECO_FUNDADOR_CENTAVOS };
}

// Suporte/chamados REMOVIDOS na PLAN-7 Fase 7 (suporte 100% no WhatsApp).

// ----- Comunicados -----
export async function listarComunicados(): Promise<Comunicado[]> {
  const svc = criarClienteServico();
  const { data } = await svc
    .from("comunicados")
    .select("id, titulo, corpo, publico, status, alcance, criado_em, enviado_em")
    .order("criado_em", { ascending: false });
  return (data ?? []).map((c) => ({
    id: c.id,
    titulo: c.titulo,
    corpo: c.corpo,
    publico: rotuloPublico(c.publico),
    publicoRaw: c.publico,
    status: c.status === "enviado" ? "enviado" : "rascunho",
    alcance: c.alcance,
    diasAtras: diasDesde(c.enviado_em ?? c.criado_em),
  }));
}

export function rotuloPublico(publico: string): string {
  if (publico === "todas") return "Todas as oficinas";
  if (publico === "basico") return "Plano Básico";
  if (publico === "pro") return "Plano PRO";
  // Segmento: mostra o nome amigável quando conhecido (senão o valor cru).
  const seg = (SEGMENTOS as readonly string[]).includes(publico)
    ? rotuloSegmento[publico as Segmento]
    : publico;
  return `Segmento: ${seg}`;
}
