// Camada única de acesso a dados — a costura frontend ↔ backend (PLAN.md).
//
// A PARTIR DA FASE 6 esta camada lê do SUPABASE (dados reais), sob RLS, com a
// identidade do usuário logado. As assinaturas e os tipos de retorno NÃO mudam:
// as telas continuam iguais. O patrão lê as tabelas-base; o funcionário lê as
// VIEWS sem colunas de dinheiro (vw_*_funcionario). Dinheiro em centavos.
//
// Ainda fictício (trocado nas fases seguintes): catálogo modelo e custos do
// ONBOARDING (Fase 7) e nomes de autor/funcionário (Fase 10, tabela de perfis).

import {
  montarOsFechadas,
  type LinhaFechamentoOS,
  type OsFechada,
} from "@/lib/dados/fechamento-os";
import { formatarQuando } from "@/lib/datas";
import { calcularMeta, type MetaMes } from "@/lib/dinheiro/meta";
import { type FaixaData, type Periodo } from "@/lib/periodo";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  catalogoMock,
  type ItemCatalogoMock,
  type ItemOrdemMock,
  type OrdemMock,
  type TaxaMock,
  type VeiculoMock,
} from "@/lib/mock";
import type { StatusAssinatura } from "@/lib/stripe/acesso";
import type { IntentOS } from "@/server/voz-core";
import type { FormaPagamento, Segmento, StatusOS, TipoItem } from "@/types";

/** OS existente no formato do editor (intent da voz) + rótulos dos itens. */
export interface OrdemEditavel {
  intent: IntentOS;
  rotulos: string[];
}

// Período vive num módulo client-safe (src/lib/periodo) pra o filtro poder
// importar sem puxar next/headers. Re-exporta aqui por compatibilidade.
export { periodos } from "@/lib/periodo";
export type { FaixaData, Periodo } from "@/lib/periodo";

/** Data (YYYY-MM-DD, fuso America/Sao_Paulo) de um ISO. */
function dataLocal(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

/** Dias (calendário, fuso America/Sao_Paulo) entre uma data e hoje. */
function diasDesde(iso: string): number {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const diaDe = Date.parse(fmt.format(new Date(iso)));
  const hoje = Date.parse(fmt.format(new Date()));
  return Math.round((hoje - diaDe) / 86_400_000);
}

/** Primeiro dia do mês corrente (fuso America/Sao_Paulo) em ISO, para filtros. */
function primeiroDiaDoMesISO(): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const ano = partes.find((p) => p.type === "year")?.value;
  const mes = partes.find((p) => p.type === "month")?.value;
  return `${ano}-${mes}-01T00:00:00-03:00`;
}

/** Data de criação formatada (DD/MM/AAAA, fuso SP) para a tag "Criada em". */
function dataRotulo(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

/**
 * Mapa usuario_id → nome dos membros da empresa, para resolver o AUTOR de cada
 * OS (PLAN-3 Fase 3 / #3). `ordens_servico.autor_id` aponta para auth.users; o
 * nome mora em `membros.nome` (não há FK entre eles pro PostgREST embutir).
 */
async function mapaAutores(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
): Promise<Map<string, string>> {
  const { data } = await sb.from("membros").select("usuario_id, nome, papel");
  const mapa = new Map<string, string>();
  for (const m of data ?? []) {
    if (!m.usuario_id) continue;
    // O membro do patrão costuma ficar sem `nome` (só o do funcionário é
    // gravado no aceite do convite). Cai pro rótulo do papel em vez de "—".
    const nome = m.nome?.trim();
    mapa.set(
      m.usuario_id,
      nome && nome.length > 0
        ? nome
        : m.papel === "patrao"
          ? "Patrão"
          : m.papel === "gerente"
            ? "Gerente"
            : "Funcionário",
    );
  }
  return mapa;
}

/** Mês corrente ("YYYY-MM", fuso SP). */
function mesAtualYM(): string {
  return dataLocal(new Date().toISOString()).slice(0, 7);
}

/** Mês anterior ("YYYY-MM", fuso SP). */
function mesPassadoYM(): string {
  const ym = mesAtualYM();
  const a = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  const pm = m === 1 ? 12 : m - 1;
  const pa = m === 1 ? a - 1 : a;
  return `${pa}-${String(pm).padStart(2, "0")}`;
}

function noPeriodo(iso: string, periodo: Periodo, faixa?: FaixaData): boolean {
  if (periodo === "personalizado") {
    if (!faixa?.de || !faixa?.ate) return false;
    const d = dataLocal(iso);
    return d >= faixa.de && d <= faixa.ate;
  }
  if (periodo === "hoje") return diasDesde(iso) === 0;
  if (periodo === "ontem") return diasDesde(iso) === 1;
  // Mês corrente / mês passado: compara o "YYYY-MM" da data.
  const ym = dataLocal(iso).slice(0, 7);
  if (periodo === "este_mes") return ym === mesAtualYM();
  if (periodo === "mes_passado") return ym === mesPassadoYM();
  return false;
}

// ----- Listagens simples -----
export async function listarCatalogo(): Promise<ItemCatalogoMock[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("catalogo_itens")
    .select("id, nome, tipo, custo, preco, estoque, estoque_minimo, descricao")
    .order("nome");
  return (data ?? []).map((i) => ({
    id: i.id,
    nome: i.nome,
    tipo: i.tipo,
    custoCentavos: i.custo,
    precoCentavos: i.preco,
    estoque: i.estoque,
    estoqueMinimo: i.estoque_minimo,
    descricao: i.descricao,
  }));
}

// ----- SKU: peças por carro/ano (PLAN-4 Fase 1) -----

/** Liga/desliga do controle por peça/aplicação (SKU) da oficina. */
export async function lerSkuAtivo(): Promise<boolean> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("empresas")
    .select("sku_ativo")
    .limit(1)
    .maybeSingle();
  return data?.sku_ativo ?? false;
}

export interface VarianteCatalogo {
  id: string;
  itemId: string;
  marca: string;
  modelo: string;
  anoDe: number | null;
  anoAte: number | null;
  motorVersao: string | null;
  codigo: string | null;
  custoCentavos: number;
  precoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
}

/** Variantes agrupadas por item — leitura do PATRÃO (com custo). */
export async function listarVariantesPorItem(): Promise<
  Record<string, VarianteCatalogo[]>
> {
  // SKU desligado: nenhuma variante participa da tela. O servidor (voz/
  // recalcular/confirmar) também só resolve variante com SKU ligado — então
  // sem isto a tela mostraria um seletor que o servidor ignora. — PLAN-5.
  if (!(await lerSkuAtivo())) return {};
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("catalogo_variantes")
    .select(
      "id, item_id, marca, modelo, ano_de, ano_ate, motor_versao, codigo, custo, preco, estoque, estoque_minimo",
    )
    .order("marca");
  const mapa: Record<string, VarianteCatalogo[]> = {};
  for (const v of data ?? []) {
    (mapa[v.item_id] ??= []).push({
      id: v.id,
      itemId: v.item_id,
      marca: v.marca,
      modelo: v.modelo,
      anoDe: v.ano_de,
      anoAte: v.ano_ate,
      motorVersao: v.motor_versao,
      codigo: v.codigo,
      custoCentavos: v.custo,
      precoCentavos: v.preco,
      estoque: v.estoque,
      estoqueMinimo: v.estoque_minimo,
    });
  }
  return mapa;
}

export interface VarianteFuncionario {
  id: string;
  itemId: string;
  marca: string;
  modelo: string;
  anoDe: number | null;
  anoAte: number | null;
  motorVersao: string | null;
  codigo: string | null;
  precoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
}

/** Variantes pela VIEW do funcionário — SEM custo (CLAUDE.md §4/§11). */
export async function listarVariantesFuncionario(): Promise<
  VarianteFuncionario[]
> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("vw_catalogo_variantes_funcionario")
    .select(
      "id, item_id, marca, modelo, ano_de, ano_ate, motor_versao, codigo, preco, estoque, estoque_minimo",
    )
    .order("marca");
  return (data ?? []).map((v) => ({
    id: v.id ?? "",
    itemId: v.item_id ?? "",
    marca: v.marca ?? "",
    modelo: v.modelo ?? "",
    anoDe: v.ano_de,
    anoAte: v.ano_ate,
    motorVersao: v.motor_versao,
    codigo: v.codigo,
    precoCentavos: v.preco ?? 0,
    estoque: v.estoque ?? 0,
    estoqueMinimo: v.estoque_minimo ?? 0,
  }));
}

/** Variantes do funcionário agrupadas por item (sem custo). */
export async function listarVariantesPorItemFuncionario(): Promise<
  Record<string, VarianteFuncionario[]>
> {
  // SKU desligado: devolve vazio (igual à leitura do patrão) — a tela não mostra
  // seletor de variante que o servidor ignoraria. — PLAN-5.
  if (!(await lerSkuAtivo())) return {};
  const lista = await listarVariantesFuncionario();
  const mapa: Record<string, VarianteFuncionario[]> = {};
  for (const v of lista) (mapa[v.itemId] ??= []).push(v);
  return mapa;
}

export async function listarVeiculos(): Promise<VeiculoMock[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("veiculos")
    .select("id, placa, modelo, ano, cor, clientes(nome, telefone)")
    .order("placa");
  return (data ?? []).map((v) => ({
    id: v.id,
    placa: v.placa,
    modelo: v.modelo ?? "",
    ano: v.ano ?? 0,
    cor: v.cor ?? "",
    dono: v.clientes?.nome ?? "",
    telefone: v.clientes?.telefone ?? "",
  }));
}

// Seleção padrão de uma OS com veículo e itens (para montar OrdemMock).
const SELECT_OS =
  "id, numero, status, total, custo_total, taxa, forma_pagamento, criado_em, entregue_em, relato, observacoes, autor_id, autor_nome, " +
  "veiculos(placa, modelo, km), os_itens(descricao, quantidade, preco, " +
  "catalogo_itens(tipo), " +
  "catalogo_variantes(marca, modelo, ano_de, ano_ate, motor_versao, codigo))";

interface LinhaOS {
  id: string;
  numero: number;
  entregue_em: string | null;
  relato: string | null;
  observacoes: string | null;
  status: StatusOS;
  total: number;
  custo_total: number;
  taxa: number;
  forma_pagamento: FormaPagamento | null;
  criado_em: string;
  autor_id: string | null;
  autor_nome: string | null;
  veiculos: { placa: string; modelo: string | null; km: number | null } | null;
  os_itens: {
    descricao: string;
    quantidade: number;
    preco: number;
    catalogo_itens: { tipo: TipoItem } | null;
    catalogo_variantes: {
      marca: string;
      modelo: string;
      ano_de: number | null;
      ano_ate: number | null;
      motor_versao: string | null;
      codigo: string | null;
    } | null;
  }[];
}

/** Rótulo "Marca Modelo · ano · motor" da variante (null se não tem). */
function rotuloAplicacaoVar(v: {
  marca: string;
  modelo: string;
  ano_de: number | null;
  ano_ate: number | null;
  motor_versao: string | null;
} | null): string | null {
  if (!v) return null;
  const anos =
    v.ano_de && v.ano_ate
      ? v.ano_de === v.ano_ate
        ? `${v.ano_de}`
        : `${v.ano_de}–${v.ano_ate}`
      : null;
  return [`${v.marca} ${v.modelo}`, anos, v.motor_versao]
    .filter(Boolean)
    .join(" · ");
}

function paraOrdem(o: LinhaOS, autores: Map<string, string>): OrdemMock {
  const itens: ItemOrdemMock[] = o.os_itens.map((it) => ({
    nome: it.descricao,
    tipo: it.catalogo_itens?.tipo ?? "produto",
    quantidade: it.quantidade,
    precoCentavos: it.preco,
    codigo: it.catalogo_variantes?.codigo ?? null,
    aplicacaoRotulo: rotuloAplicacaoVar(it.catalogo_variantes),
  }));
  return {
    id: o.id,
    numero: o.numero,
    entregueEmRotulo: o.entregue_em ? dataRotulo(o.entregue_em) : null,
    relato: o.relato,
    observacoes: o.observacoes,
    placa: o.veiculos?.placa ?? "—",
    modelo: o.veiculos?.modelo ?? "",
    km: o.veiculos?.km ?? null,
    status: o.status,
    totalCentavos: o.total,
    custoCentavos: o.custo_total,
    taxaCentavos: o.taxa,
    // Prefere o nome gravado na OS (sobrevive à exclusão da conta); cai pro mapa
    // de membros (nome atual / papel) e só então pro "—".
    autor: o.autor_nome ?? (o.autor_id ? autores.get(o.autor_id) : null) ?? "—",
    formaPagamento: o.forma_pagamento,
    itens,
    diasAtras: diasDesde(o.criado_em),
    criadoEmRotulo: dataRotulo(o.criado_em),
  };
}

export async function listarOrdens(): Promise<OrdemMock[]> {
  const sb = await criarClienteServidor();
  const [{ data }, autores] = await Promise.all([
    sb
      .from("ordens_servico")
      .select(SELECT_OS)
      .order("criado_em", { ascending: false }),
    mapaAutores(sb),
  ]);
  return ((data ?? []) as unknown as LinhaOS[]).map((o) =>
    paraOrdem(o, autores),
  );
}

/**
 * OS do Pátio (PLAN-3 Fase 3): TODAS as OS (inclui entregues/canceladas), em
 * ordem e com teto, pra o filtro por status funcionar. A tela separa em abas
 * (OS/Orçamento) e filtra; o padrão mostra as "em andamento".
 */
export async function listarOrdensPatio(): Promise<OrdemMock[]> {
  const sb = await criarClienteServidor();
  const [{ data }, autores] = await Promise.all([
    sb
      .from("ordens_servico")
      .select(SELECT_OS)
      .order("criado_em", { ascending: false })
      .limit(200),
    mapaAutores(sb),
  ]);
  return ((data ?? []) as unknown as LinhaOS[]).map((o) =>
    paraOrdem(o, autores),
  );
}

/** Um aviso do admin (comunicado enviado) visível à oficina — sino do topo. */
export interface Aviso {
  id: string;
  titulo: string;
  corpo: string;
  diasAtras: number;
}

/**
 * Avisos do admin direcionados a esta oficina (PLAN-2 M2.4). A RLS
 * (migração 0018) já filtra por público/empresa — aqui só lê os enviados.
 */
export async function listarAvisos(): Promise<Aviso[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("comunicados")
    .select("id, titulo, corpo, enviado_em, criado_em")
    .eq("status", "enviado")
    .order("enviado_em", { ascending: false })
    .limit(30);
  return (data ?? []).map((c) => ({
    id: c.id,
    titulo: c.titulo,
    corpo: c.corpo,
    diasAtras: diasDesde(c.enviado_em ?? c.criado_em),
  }));
}

export interface FuncionarioResumo {
  id: string;
  nome: string;
  ativo: boolean;
  osNoMes: number;
  // PLAN-5 Fase 6: a Equipe mostra funcionários E gerentes. O papel vem junto
  // pra exibir o selo e liberar "tornar gerente/funcionário" (só pro patrão).
  papel: "funcionario" | "gerente";
  // E-mail de login da pessoa, exibido na Equipe (patrão e gerente veem) pra
  // identificar quem é quem. Pode faltar em registros antigos sem e-mail.
  email: string | null;
}

/**
 * Lista a equipe (funcionários + gerentes) da empresa, com papel e OS no mês.
 * O patrão vê os dois papeis; o gerente só gerencia funcionários, então a tela
 * dele filtra os gerentes fora (feito na page, pelo papel de quem olha).
 */
export async function listarFuncionarios(): Promise<FuncionarioResumo[]> {
  const sb = await criarClienteServidor();
  const { data: membros } = await sb
    .from("membros")
    .select("id, usuario_id, nome, ativo, papel, email")
    .in("papel", ["funcionario", "gerente"])
    .order("criado_em");

  // OS do mês por funcionário (lançamentos por funcionário — CLAUDE.md §10/§11).
  // Uma consulta só e agrupa em memória (sem N+1).
  const inicioMes = primeiroDiaDoMesISO();
  const { data: oss } = await sb
    .from("ordens_servico")
    .select("autor_id, status")
    .gte("criado_em", inicioMes);
  const contagem = new Map<string, number>();
  for (const o of oss ?? []) {
    if (!o.autor_id || o.status === "cancelado") continue;
    contagem.set(o.autor_id, (contagem.get(o.autor_id) ?? 0) + 1);
  }

  return (membros ?? []).map((m) => ({
    id: m.id,
    nome: m.nome ?? (m.papel === "gerente" ? "Gerente" : "Funcionário"),
    ativo: m.ativo,
    osNoMes: m.usuario_id ? (contagem.get(m.usuario_id) ?? 0) : 0,
    papel: (m.papel === "gerente" ? "gerente" : "funcionario") as
      | "funcionario"
      | "gerente",
    email: m.email ?? null,
  }));
}

export interface ConvitePendente {
  id: string;
  nome: string;
  token: string;
  expiraEm: string;
  papel: "funcionario" | "gerente";
  temEmail: boolean;
}

export async function listarConvitesPendentes(): Promise<ConvitePendente[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("convites")
    .select("id, nome, token, expira_em, papel, email")
    .eq("usado", false)
    .order("criado_em", { ascending: false });
  return (data ?? []).map((c) => ({
    id: c.id,
    nome: c.nome,
    token: c.token,
    expiraEm: c.expira_em,
    papel: (c.papel === "gerente" ? "gerente" : "funcionario") as
      | "funcionario"
      | "gerente",
    temEmail: Boolean(c.email),
  }));
}

export async function listarTaxas(): Promise<TaxaMock[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("taxas_pagamento")
    .select("forma, parcelas, percentual");
  return (data ?? []).map((t) => ({
    forma: t.forma,
    parcelas: t.parcelas,
    percentual: Number(t.percentual),
  }));
}

export async function listarCatalogoModelo(): Promise<ItemCatalogoMock[]> {
  return catalogoMock;
}

/** URL pública da logo da oficina (null se não tem) — tela Falar e PDF. */
export async function lerLogoUrl(): Promise<string | null> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("empresas")
    .select("logo_path")
    .limit(1)
    .maybeSingle();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!data?.logo_path || !base) return null;
  return `${base}/storage/v1/object/public/logos/${data.logo_path}`;
}

// ----- Painel -----
export interface ResumoPainel {
  lucroCentavos: number;
  faturamentoCentavos: number;
  custosCentavos: number;
  taxasCentavos: number;
  numeroOS: number;
}

export async function lerResumoPainel(
  periodo: Periodo,
  faixa?: FaixaData,
): Promise<ResumoPainel> {
  const sb = await criarClienteServidor();
  const { data: osData } = await sb
    .from("ordens_servico")
    .select("total, custo_total, taxa, criado_em")
    .eq("status", "entregue");

  const entregues = (osData ?? []).filter((o) =>
    noPeriodo(o.criado_em, periodo, faixa),
  );
  const faturamentoCentavos = entregues.reduce((s, o) => s + o.total, 0);
  const custosCentavos = entregues.reduce((s, o) => s + o.custo_total, 0);
  const taxasCentavos = entregues.reduce((s, o) => s + o.taxa, 0);

  return {
    faturamentoCentavos,
    custosCentavos,
    taxasCentavos,
    // Despesas saíram do painel (PLAN-2 Fase 6): lucro = entrou − custos − taxas.
    lucroCentavos: faturamentoCentavos - custosCentavos - taxasCentavos,
    numeroOS: entregues.length,
  };
}

export interface MetaMesView extends MetaMes {
  /** Nome do mês de referência (ex.: "novembro"), para o rótulo do bloco. */
  mesRotulo: string;
  /** true quando o mês de referência é o corrente. */
  ehMesCorrente: boolean;
}

/** Início (inclusivo) e fim (exclusivo) de um mês, em ISO com fuso SP. */
function limitesMesRef(ano: number, mes: number): { inicio: string; fim: string } {
  const inicio = `${ano}-${String(mes).padStart(2, "0")}-01T00:00:00-03:00`;
  const pm = mes === 12 ? 1 : mes + 1;
  const pa = mes === 12 ? ano + 1 : ano;
  const fim = `${pa}-${String(pm).padStart(2, "0")}-01T00:00:00-03:00`;
  return { inicio, fim };
}

/**
 * Meta do mês (PLAN-3 Fase 5): contas fixas do mês vs. lucro acumulado no mês
 * (OS entregues). SEGUE o filtro do Painel: "mês passado" olha o mês anterior,
 * "personalizado" olha o mês da data inicial; os demais, o mês corrente. As
 * contas fixas são as mesmas pra qualquer mês. Só patrão (lê custos).
 */
export async function lerMetaMes(
  periodo: Periodo,
  faixa?: FaixaData,
): Promise<MetaMesView> {
  const sb = await criarClienteServidor();

  const ymAtual = mesAtualYM();
  const aAtual = Number(ymAtual.slice(0, 4));
  const mAtual = Number(ymAtual.slice(5, 7));
  let ano = aAtual;
  let mes = mAtual;
  if (periodo === "mes_passado") {
    mes = mAtual === 1 ? 12 : mAtual - 1;
    ano = mAtual === 1 ? aAtual - 1 : aAtual;
  } else if (periodo === "personalizado" && faixa?.de) {
    ano = Number(faixa.de.slice(0, 4));
    mes = Number(faixa.de.slice(5, 7));
  }

  const { inicio, fim } = limitesMesRef(ano, mes);
  const [{ data: custos }, { data: oss }] = await Promise.all([
    sb.from("custos_fixos").select("valor"),
    sb
      .from("ordens_servico")
      .select("total, custo_total, taxa")
      .eq("status", "entregue")
      .gte("criado_em", inicio)
      .lt("criado_em", fim),
  ]);
  const custosFixosCentavos = (custos ?? []).reduce((s, c) => s + c.valor, 0);
  const lucroMesCentavos = (oss ?? []).reduce(
    (s, o) => s + (o.total - o.custo_total - o.taxa),
    0,
  );

  const mesRotulo = new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(
    new Date(ano, mes - 1, 15),
  );
  return {
    ...calcularMeta(custosFixosCentavos, lucroMesCentavos),
    mesRotulo,
    ehMesCorrente: ano === aAtual && mes === mAtual,
  };
}

export interface PontoLucro {
  /** Rótulo completo pro tooltip (ex.: "Hoje", "Ontem", "seg, 01/12"). */
  rotulo: string;
  /** Rótulo do eixo X; "\n" separa dia do mês e dia da semana ("01\nseg"). */
  eixo: string;
  lucroCentavos: number;
}

export async function listarLucroPorDia(): Promise<PontoLucro[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("ordens_servico")
    .select("total, custo_total, taxa, criado_em")
    .eq("status", "entregue");

  const porDia = new Map<number, number>();
  for (const o of data ?? []) {
    const d = diasDesde(o.criado_em);
    if (d < 0 || d > 6) continue;
    porDia.set(d, (porDia.get(d) ?? 0) + o.total - o.custo_total - o.taxa);
  }

  const fmtDia = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
  });
  const fmtMes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    month: "2-digit",
  });
  const fmtSemana = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
  });

  return [6, 5, 4, 3, 2, 1, 0].map((d) => {
    const lucroCentavos = porDia.get(d) ?? 0;
    if (d === 0) return { rotulo: "Hoje", eixo: "Hoje", lucroCentavos };
    if (d === 1) return { rotulo: "Ontem", eixo: "Ontem", lucroCentavos };
    const dt = new Date(Date.now() - d * 86_400_000);
    const dia = fmtDia.format(dt);
    const mes = fmtMes.format(dt);
    const semana = fmtSemana.format(dt).replace(".", "");
    return {
      rotulo: `${semana}, ${dia}/${mes}`,
      eixo: `${dia}\n${semana}`,
      lucroCentavos,
    };
  });
}

export interface ItemRanking {
  nome: string;
  quantidade: number;
}

export async function listarRanking(): Promise<ItemRanking[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("os_itens")
    .select("descricao, quantidade, catalogo_itens(tipo)");

  const contagem = new Map<string, number>();
  for (const item of (data ?? []) as unknown as {
    descricao: string;
    quantidade: number;
    catalogo_itens: { tipo: TipoItem } | null;
  }[]) {
    if (item.catalogo_itens?.tipo === "servico") {
      contagem.set(
        item.descricao,
        (contagem.get(item.descricao) ?? 0) + item.quantidade,
      );
    }
  }
  return [...contagem.entries()]
    .map(([nome, quantidade]) => ({ nome, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade)
    .slice(0, 5);
}

export interface Alerta {
  tipo: "estoque" | "retorno";
  texto: string;
}

export async function listarAlertas(): Promise<Alerta[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("catalogo_itens")
    .select("nome, estoque, estoque_minimo, tipo");
  return (data ?? [])
    .filter((i) => i.tipo === "produto" && i.estoque <= i.estoque_minimo)
    .map((i) => ({
      tipo: "estoque" as const,
      texto: `${i.nome}: ${i.estoque} em estoque (mínimo ${i.estoque_minimo})`,
    }));
}

export interface LembreteView {
  id: string;
  texto: string;
  quandoISO: string;
  quandoRotulo: string;
  tipo: string;
  vencido: boolean;
}

/**
 * Lembretes para o Painel: os pendentes (ainda não disparados) e os que já
 * dispararam nas últimas 48h, mais recentes de prazo primeiro. Sem dinheiro —
 * qualquer membro pode ler (RLS `lembretes_select`).
 */
export async function listarLembretes(): Promise<LembreteView[]> {
  const sb = await criarClienteServidor();
  const limite48h = new Date(Date.now() - 48 * 3_600_000).toISOString();
  const { data } = await sb
    .from("lembretes")
    .select("id, texto, data_hora, tipo, enviado")
    .or(`enviado.eq.false,data_hora.gte.${limite48h}`)
    .order("data_hora", { ascending: true })
    .limit(30);
  const agora = Date.now();
  return (data ?? []).map((l) => ({
    id: l.id,
    texto: l.texto,
    quandoISO: l.data_hora,
    quandoRotulo: formatarQuando(l.data_hora),
    tipo: l.tipo,
    vencido: new Date(l.data_hora).getTime() <= agora,
  }));
}

export interface ContasDoMes {
  itens: { nome: string; valorCentavos: number }[];
  totalCentavos: number;
}

export async function lerContasDoMes(): Promise<ContasDoMes> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("custos_fixos")
    .select("nome, valor")
    .order("valor", { ascending: false });
  const itens = (data ?? []).map((c) => ({
    nome: c.nome,
    valorCentavos: c.valor,
  }));
  return {
    itens,
    totalCentavos: itens.reduce((s, i) => s + i.valorCentavos, 0),
  };
}

export interface CustoFixo {
  id: string;
  nome: string;
  valorCentavos: number;
}

/** Custos fixos com id, para a tela de editar custos (listar/editar/excluir). */
export async function listarCustosFixos(): Promise<CustoFixo[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("custos_fixos")
    .select("id, nome, valor")
    .order("valor", { ascending: false });
  return (data ?? []).map((c) => ({
    id: c.id,
    nome: c.nome,
    valorCentavos: c.valor,
  }));
}

// ----- Fechamento do dia -----
export interface LinhaFechamento {
  forma: FormaPagamento;
  sistemaCentavos: number;
}

export type { OsFechada };

export interface Fechamento {
  porForma: LinhaFechamento[];
  osFechadas: OsFechada[];
  totalCentavos: number;
}

export async function lerFechamentoHoje(): Promise<Fechamento> {
  const sb = await criarClienteServidor();
  const autores = await mapaAutores(sb);
  const { data } = await sb
    .from("ordens_servico")
    .select(
      "id, total, forma_pagamento, parcelas, criado_em, autor_id, autor_nome, veiculos(placa, modelo), clientes(nome)",
    )
    .eq("status", "entregue");

  const hoje = ((data ?? []) as unknown as LinhaFechamentoOS[]).filter(
    (o) => o.forma_pagamento !== null && diasDesde(o.criado_em) === 0,
  );

  const formas: FormaPagamento[] = ["dinheiro", "pix", "debito", "credito"];
  const porForma = formas
    .map((forma) => ({
      forma,
      sistemaCentavos: hoje
        .filter((o) => o.forma_pagamento === forma)
        .reduce((s, o) => s + o.total, 0),
    }))
    .filter((l) => l.sistemaCentavos > 0);

  return {
    porForma,
    osFechadas: montarOsFechadas(hoje, autores),
    totalCentavos: hoje.reduce((s, o) => s + o.total, 0),
  };
}

/**
 * OS entregues de um dia específico (YYYY-MM-DD, fuso SP), com placa, modelo,
 * autor, forma de pagamento e valor — para o detalhe do dia no Histórico
 * (PLAN-5 Fase 3b). Mesma lógica de dia de `fecharCaixa` (intervalo de criado_em
 * em -03:00). Tela só do patrão, então lê sob a RLS dele (não precisa service
 * role). `data` deve vir validada (YYYY-MM-DD) de quem chama.
 */
export async function lerOsDoDia(data: string): Promise<OsFechada[]> {
  const sb = await criarClienteServidor();
  const autores = await mapaAutores(sb);
  const { data: linhas } = await sb
    .from("ordens_servico")
    .select(
      "id, total, forma_pagamento, parcelas, criado_em, autor_id, autor_nome, veiculos(placa, modelo), clientes(nome)",
    )
    .eq("status", "entregue")
    .gte("criado_em", `${data}T00:00:00-03:00`)
    .lte("criado_em", `${data}T23:59:59-03:00`);
  const doDia = ((linhas ?? []) as unknown as LinhaFechamentoOS[]).filter(
    (o) => o.forma_pagamento !== null,
  );
  return montarOsFechadas(doDia, autores);
}

// ----- Histórico de fechamentos (PLAN-2 Fase 7b) -----
export interface FechamentoHistorico {
  /** Data do fechamento no formato YYYY-MM-DD (fuso America/Sao_Paulo). */
  data: string;
  /** Quanto entrou por forma de pagamento (centavos), o que o patrão fechou. */
  valores: Partial<Record<FormaPagamento, number>>;
  totalCentavos: number;
}

const FORMAS_FECHAMENTO: FormaPagamento[] = [
  "dinheiro",
  "pix",
  "credito",
  "debito",
];

/**
 * Histórico de todos os fechamentos da oficina, do mais novo pro mais antigo.
 * O histórico nunca é apagado (a tabela só recebe upsert por dia). A RLS
 * (`fechamentos_select`) já limita à empresa do usuário.
 */
export async function listarFechamentos(): Promise<FechamentoHistorico[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("fechamentos")
    .select("data, valores_informados")
    .order("data", { ascending: false });
  return (data ?? []).map((f) => {
    const valores = (f.valores_informados ?? {}) as Partial<
      Record<FormaPagamento, number>
    >;
    const totalCentavos = FORMAS_FECHAMENTO.reduce(
      (s, forma) => s + (valores[forma] ?? 0),
      0,
    );
    return { data: f.data, valores, totalCentavos };
  });
}

// ----- Conta -----
export interface EmpresaConta {
  nome: string;
  cidade: string;
  segmento: Segmento;
  /** Texto livre do segmento quando `segmento = 'outro'` (senão null). */
  segmentoLivre: string | null;
  telefone: string | null;
  garantiaDias: number | null;
  garantiaTexto: string | null;
  orcamentoValidadeDias: number | null;
  plano: string;
  statusAssinatura: string;
  proximaCobranca: string;
  valorPlanoCentavos: number;
}

export interface DadosConta {
  empresa: EmpresaConta;
}

export interface AssinaturaInfo {
  plano: "Básico" | "PRO";
  status: StatusAssinatura;
  jaAssinou: boolean;
  valorCentavos: number;
}

/** Estado da assinatura da empresa para a tela Conta. */
export async function lerAssinatura(): Promise<AssinaturaInfo> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("empresas")
    .select("plano, status_assinatura, stripe_subscription_id")
    .limit(1)
    .maybeSingle();
  const pro = data?.plano === "pro";
  return {
    plano: pro ? "PRO" : "Básico",
    status: (data?.status_assinatura ?? "pendente") as StatusAssinatura,
    jaAssinou: Boolean(data?.stripe_subscription_id),
    valorCentavos: pro ? 17990 : 12990,
  };
}

export async function lerDadosConta(): Promise<DadosConta> {
  const sb = await criarClienteServidor();
  const { data: emp } = await sb
    .from("empresas")
    .select(
      "nome, cidade, segmento, segmento_livre, telefone, garantia_dias, garantia_texto, orcamento_validade_dias, plano, status_assinatura",
    )
    .limit(1)
    .maybeSingle();

  const planoRotulo = emp?.plano === "pro" ? "PRO" : "Básico";
  const valorPlanoCentavos = emp?.plano === "pro" ? 17990 : 12990;

  const empresa: EmpresaConta = {
    nome: emp?.nome ?? "",
    cidade: emp?.cidade ?? "",
    segmento: emp?.segmento ?? "oficina_moto",
    segmentoLivre: emp?.segmento_livre ?? null,
    telefone: emp?.telefone ?? null,
    garantiaDias: emp?.garantia_dias ?? null,
    garantiaTexto: emp?.garantia_texto ?? null,
    orcamentoValidadeDias: emp?.orcamento_validade_dias ?? null,
    plano: planoRotulo,
    statusAssinatura: emp?.status_assinatura ?? "ativa",
    proximaCobranca: "—",
    valorPlanoCentavos,
  };

  return { empresa };
}

// ----- Histórico de edições de OS/orçamento (Pátio — PLAN-5 Fase 5) -----
export interface EdicaoOS {
  id: string;
  osId: string;
  acao: "criada" | "alterada" | "excluida";
  dataISO: string;
  autor: string;
  /** true quando quem editou é funcionário (badge "editado por funcionário"). */
  autorFuncionario: boolean;
  placa: string | null;
  modelo: string | null;
  statusAntes: StatusOS | null;
  statusDepois: StatusOS | null;
  /** Dinheiro só vem preenchido para o patrão; funcionário recebe null. */
  totalAntes: number | null;
  totalDepois: number | null;
  custoAntes: number | null;
  custoDepois: number | null;
  /** Edição feita depois de o serviço começar (status anterior ≠ orçamento). */
  depoisDoServico: boolean;
}

/**
 * Histórico de edições de OS/orçamento (os DOIS perfis) via RPC `historico_os`
 * (SECURITY DEFINER, migração 0029): escopo por empresa no banco e DINHEIRO só
 * para o patrão — o funcionário recebe valor/custo = null (nunca vaza). Devolve
 * até 200 edições recentes; os filtros (autor/dia/placa) rodam no cliente.
 */
export async function lerHistoricoOs(): Promise<EdicaoOS[]> {
  const sb = await criarClienteServidor();
  const { data, error } = await sb.rpc("historico_os");
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id,
    osId: r.registro_id,
    acao: (r.acao as EdicaoOS["acao"]) ?? "alterada",
    dataISO: r.data,
    autor: r.autor_nome ?? "—",
    autorFuncionario: r.autor_papel === "funcionario",
    placa: r.placa,
    modelo: r.modelo,
    statusAntes: (r.status_antes as StatusOS | null) ?? null,
    statusDepois: (r.status_depois as StatusOS | null) ?? null,
    totalAntes: r.total_antes,
    totalDepois: r.total_depois,
    custoAntes: r.custo_antes,
    custoDepois: r.custo_depois,
    depoisDoServico: r.depois_do_servico,
  }));
}

// ----- Histórico por placa -----
export async function buscarVeiculo(
  placa: string,
): Promise<VeiculoMock | null> {
  const sb = await criarClienteServidor();
  const alvo = placa.trim().toUpperCase();
  const { data } = await sb
    .from("veiculos")
    .select("id, placa, modelo, ano, cor, clientes(nome, telefone)")
    .ilike("placa", alvo)
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    placa: data.placa,
    modelo: data.modelo ?? "",
    ano: data.ano ?? 0,
    cor: data.cor ?? "",
    dono: data.clientes?.nome ?? "",
    telefone: data.clientes?.telefone ?? "",
  };
}

export async function listarOrdensDoVeiculo(
  placa: string,
): Promise<OrdemMock[]> {
  const sb = await criarClienteServidor();
  const alvo = placa.trim().toUpperCase();
  const { data: v } = await sb
    .from("veiculos")
    .select("id")
    .ilike("placa", alvo)
    .limit(1)
    .maybeSingle();
  if (!v) return [];
  const [{ data }, autores] = await Promise.all([
    sb
      .from("ordens_servico")
      .select(SELECT_OS)
      .eq("veiculo_id", v.id)
      .order("criado_em", { ascending: false }),
    mapaAutores(sb),
  ]);
  return ((data ?? []) as unknown as LinhaOS[]).map((o) =>
    paraOrdem(o, autores),
  );
}

/** Uma OS pelo id (tela de detalhe do patrão). */
export async function buscarOrdem(id: string): Promise<OrdemMock | null> {
  const sb = await criarClienteServidor();
  const [{ data }, autores] = await Promise.all([
    sb.from("ordens_servico").select(SELECT_OS).eq("id", id).maybeSingle(),
    mapaAutores(sb),
  ]);
  if (!data) return null;
  return paraOrdem(data as unknown as LinhaOS, autores);
}

/** A OS no formato editável (intent) para o modal — patrão (lê a base). */
interface LinhaIntent {
  status: StatusOS;
  forma_pagamento: FormaPagamento | null;
  parcelas: number | null;
  total: number | null;
  transcricao: string | null;
  veiculos: {
    placa: string;
    modelo: string | null;
    marca: string | null;
    ano: number | null;
    km: number | null;
    clientes: { nome: string } | null;
  } | null;
  os_itens: {
    item_id: string | null;
    variante_id: string | null;
    descricao: string;
    quantidade: number;
    preco: number;
    custo: number;
    tipo: TipoItem | null;
  }[];
}

export async function buscarIntentOrdem(
  id: string,
): Promise<OrdemEditavel | null> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("ordens_servico")
    .select(
      "id, status, forma_pagamento, parcelas, total, transcricao, " +
        "veiculos(placa, modelo, marca, ano, km, clientes(nome)), " +
        "os_itens(item_id, variante_id, descricao, quantidade, preco, custo, tipo)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const linha = data as unknown as LinhaIntent;

  const itens = (linha.os_itens ?? []).map((it) => ({
    itemId: it.item_id,
    descricao: it.descricao,
    quantidade: it.quantidade,
    // Avulso (sem item do catálogo) guarda preço/custo próprios; do catálogo o
    // servidor resolve pelo catálogo (null).
    custoAvulsoReais: it.item_id ? null : it.custo / 100,
    precoAvulsoReais: it.item_id ? null : it.preco / 100,
    // Preserva a variante que a OS já usa (PLAN-4 Fase 2b).
    varianteId: it.variante_id,
    tipo: it.tipo,
  }));

  return {
    intent: {
      placa: linha.veiculos?.placa ?? null,
      modelo: linha.veiculos?.modelo ?? null,
      marca: linha.veiculos?.marca ?? null,
      ano: linha.veiculos?.ano ?? null,
      km: linha.veiculos?.km ?? null,
      clienteNome: linha.veiculos?.clientes?.nome ?? null,
      itens,
      forma: linha.forma_pagamento,
      parcelas: linha.parcelas ?? 1,
      // Total VAZIO na edição: recalcula pela soma dos itens (senão o total
      // antigo sobrescreveria a conta ao adicionar/mudar item). O patrão pode
      // digitar um total manual no modal se quiser. — PLAN-3 Fase 4.
      totalFaladoReais: null,
      status: linha.status,
      transcricao: linha.transcricao ?? "",
    },
    rotulos: itens.map((i) => i.descricao),
  };
}

// ===== Visões do FUNCIONÁRIO (sem dinheiro) =====
//
// O funcionário nunca lê custo, custo_total, taxa nem lucro (CLAUDE.md §4 e §11).
// No banco são VIEWS sem essas colunas; aqui as funções devolvem tipos que nem
// carregam esses campos. Só o preço de venda chega ao funcionário.

export interface ItemCatalogoFuncionario {
  id: string;
  nome: string;
  tipo: TipoItem;
  precoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
}

export async function listarCatalogoFuncionario(): Promise<
  ItemCatalogoFuncionario[]
> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("vw_catalogo_funcionario")
    .select("id, nome, tipo, preco, estoque, estoque_minimo")
    .order("nome");
  return (data ?? []).map((i) => ({
    id: i.id ?? "",
    nome: i.nome ?? "",
    tipo: (i.tipo ?? "produto") as TipoItem,
    precoCentavos: i.preco ?? 0,
    estoque: i.estoque ?? 0,
    estoqueMinimo: i.estoque_minimo ?? 0,
  }));
}

export interface ItemOrdemFuncionario {
  nome: string;
  tipo: TipoItem;
  quantidade: number;
}

export interface OrdemFuncionario {
  id: string;
  numero: number | null;
  placa: string;
  modelo: string;
  status: StatusOS;
  autor: string;
  diasAtras: number;
  criadoEmRotulo: string;
  itens: ItemOrdemFuncionario[];
}

interface LinhaOSFunc {
  id: string | null;
  numero: number | null;
  status: StatusOS | null;
  veiculo_id: string | null;
  criado_em: string | null;
  autor_id: string | null;
  autor_nome: string | null;
}

type ClienteServidor = Awaited<ReturnType<typeof criarClienteServidor>>;

// Monta as OS do funcionário SEM embutir relações em views (o PostgREST não faz
// isso de forma confiável): busca veículos e itens em consultas separadas, em
// lote (por IN), evitando N+1.
async function montarOrdensFuncionario(
  sb: ClienteServidor,
  linhas: LinhaOSFunc[],
): Promise<OrdemFuncionario[]> {
  if (linhas.length === 0) return [];

  const veiculoIds = [
    ...new Set(
      linhas.map((l) => l.veiculo_id).filter((v): v is string => v !== null),
    ),
  ];
  const osIds = linhas.map((l) => l.id).filter((v): v is string => v !== null);

  const [{ data: veics }, { data: itens }, autores] = await Promise.all([
    veiculoIds.length > 0
      ? sb.from("veiculos").select("id, placa, modelo").in("id", veiculoIds)
      : Promise.resolve({ data: [] as { id: string; placa: string; modelo: string | null }[] }),
    osIds.length > 0
      ? sb
          .from("vw_os_itens_funcionario")
          .select("os_id, descricao, quantidade")
          .in("os_id", osIds)
      : Promise.resolve({
          data: [] as { os_id: string | null; descricao: string | null; quantidade: number | null }[],
        }),
    mapaAutores(sb),
  ]);

  const mapaVeic = new Map((veics ?? []).map((v) => [v.id, v]));
  const mapaItens = new Map<string, ItemOrdemFuncionario[]>();
  for (const it of itens ?? []) {
    if (!it.os_id) continue;
    const arr = mapaItens.get(it.os_id) ?? [];
    arr.push({
      nome: it.descricao ?? "",
      tipo: "produto",
      quantidade: it.quantidade ?? 1,
    });
    mapaItens.set(it.os_id, arr);
  }

  return linhas.map((o) => {
    const v = o.veiculo_id ? mapaVeic.get(o.veiculo_id) : undefined;
    return {
      id: o.id ?? "",
      numero: o.numero,
      placa: v?.placa ?? "—",
      modelo: v?.modelo ?? "",
      status: o.status ?? "orcamento",
      autor: o.autor_nome ?? (o.autor_id ? autores.get(o.autor_id) : null) ?? "—",
      diasAtras: o.criado_em ? diasDesde(o.criado_em) : 0,
      criadoEmRotulo: o.criado_em ? dataRotulo(o.criado_em) : "",
      itens: o.id ? (mapaItens.get(o.id) ?? []) : [],
    };
  });
}

const SELECT_OS_FUNC =
  "id, numero, status, veiculo_id, criado_em, autor_id, autor_nome";

/** OS do Pátio do funcionário (PLAN-3 Fase 3): todas, com teto, pro filtro. */
export async function listarOrdensPatioFuncionario(): Promise<
  OrdemFuncionario[]
> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("vw_ordens_funcionario")
    .select(SELECT_OS_FUNC)
    .order("criado_em", { ascending: false })
    .limit(200);
  return montarOrdensFuncionario(sb, (data ?? []) as LinhaOSFunc[]);
}

export async function listarMeusLancamentos(): Promise<OrdemFuncionario[]> {
  const sb = await criarClienteServidor();
  const {
    data: { user },
  } = await sb.auth.getUser();
  const { data } = await sb
    .from("vw_ordens_funcionario")
    .select(SELECT_OS_FUNC)
    .eq("autor_id", user?.id ?? "")
    .order("criado_em", { ascending: false });
  return montarOrdensFuncionario(sb, (data ?? []) as LinhaOSFunc[]);
}

export async function listarOrdensDoVeiculoFuncionario(
  placa: string,
): Promise<OrdemFuncionario[]> {
  const sb = await criarClienteServidor();
  const alvo = placa.trim().toUpperCase();
  const { data: v } = await sb
    .from("veiculos")
    .select("id")
    .ilike("placa", alvo)
    .limit(1)
    .maybeSingle();
  if (!v) return [];
  const { data } = await sb
    .from("vw_ordens_funcionario")
    .select(SELECT_OS_FUNC)
    .eq("veiculo_id", v.id)
    .order("criado_em", { ascending: false });
  return montarOrdensFuncionario(sb, (data ?? []) as LinhaOSFunc[]);
}

export interface OrdemFuncionarioDetalhe {
  id: string;
  numero: number | null;
  entregueEmRotulo: string | null;
  relato: string | null;
  observacoes: string | null;
  placa: string;
  modelo: string;
  km: number | null;
  status: StatusOS;
  autor: string;
  criadoEmRotulo: string;
  /** Se foi este funcionário que registrou (só aí ele pode editar). */
  ehMinha: boolean;
  itens: {
    nome: string;
    quantidade: number;
    precoCentavos: number;
    codigo?: string | null;
    aplicacaoRotulo?: string | null;
  }[];
  totalCentavos: number;
}

/** Detalhe da OS para o funcionário (SEM custo/taxa/lucro — só venda). */
export async function buscarOrdemFuncionario(
  id: string,
): Promise<OrdemFuncionarioDetalhe | null> {
  const sb = await criarClienteServidor();
  const [{ data: os }, { data: userData }] = await Promise.all([
    sb
      .from("vw_ordens_funcionario")
      .select(
        "id, numero, status, veiculo_id, criado_em, entregue_em, relato, observacoes, autor_id, autor_nome",
      )
      .eq("id", id)
      .maybeSingle(),
    sb.auth.getUser(),
  ]);
  if (!os) return null;

  let placa = "—";
  let modelo = "";
  let km: number | null = null;
  if (os.veiculo_id) {
    const { data: v } = await sb
      .from("veiculos")
      .select("placa, modelo, km")
      .eq("id", os.veiculo_id)
      .maybeSingle();
    placa = v?.placa ?? "—";
    modelo = v?.modelo ?? "";
    km = v?.km ?? null;
  }

  const [{ data: itensData }, autores] = await Promise.all([
    sb
      .from("vw_os_itens_funcionario")
      .select("descricao, quantidade, preco, variante_id")
      .eq("os_id", id),
    mapaAutores(sb),
  ]);
  // Busca a aplicação/código das variantes usadas (view sem custo) — Fase 2b.
  const varIds = (itensData ?? [])
    .map((it) => it.variante_id)
    .filter((v): v is string => Boolean(v));
  const mapaVar = new Map<
    string,
    { codigo: string | null; aplicacaoRotulo: string | null }
  >();
  if (varIds.length > 0) {
    const { data: vars } = await sb
      .from("vw_catalogo_variantes_funcionario")
      .select("id, marca, modelo, ano_de, ano_ate, motor_versao, codigo")
      .in("id", varIds);
    for (const v of vars ?? []) {
      if (!v.id) continue;
      mapaVar.set(v.id, {
        codigo: v.codigo,
        aplicacaoRotulo: rotuloAplicacaoVar({
          marca: v.marca ?? "",
          modelo: v.modelo ?? "",
          ano_de: v.ano_de,
          ano_ate: v.ano_ate,
          motor_versao: v.motor_versao,
        }),
      });
    }
  }
  const itens = (itensData ?? []).map((it) => {
    const v = it.variante_id ? mapaVar.get(it.variante_id) : undefined;
    return {
      nome: it.descricao ?? "",
      quantidade: it.quantidade ?? 1,
      precoCentavos: it.preco ?? 0,
      codigo: v?.codigo ?? null,
      aplicacaoRotulo: v?.aplicacaoRotulo ?? null,
    };
  });

  return {
    id: os.id ?? id,
    numero: os.numero,
    entregueEmRotulo: os.entregue_em ? dataRotulo(os.entregue_em) : null,
    relato: os.relato,
    observacoes: os.observacoes,
    placa,
    modelo,
    km,
    status: os.status ?? "orcamento",
    autor: os.autor_nome ?? (os.autor_id ? autores.get(os.autor_id) : null) ?? "—",
    criadoEmRotulo: os.criado_em ? dataRotulo(os.criado_em) : "",
    ehMinha: Boolean(userData.user && os.autor_id === userData.user.id),
    itens,
    totalCentavos: itens.reduce(
      (s, i) => s + i.precoCentavos * i.quantidade,
      0,
    ),
  };
}

/** A OS no formato editável (intent) para o funcionário — via views, sem custo. */
export async function buscarIntentOrdemFuncionario(
  id: string,
): Promise<OrdemEditavel | null> {
  const sb = await criarClienteServidor();
  const { data: os } = await sb
    .from("vw_ordens_funcionario")
    .select("id, status, forma_pagamento, parcelas, veiculo_id")
    .eq("id", id)
    .maybeSingle();
  if (!os) return null;

  let placa: string | null = null;
  let modelo: string | null = null;
  let marca: string | null = null;
  let ano: number | null = null;
  let km: number | null = null;
  if (os.veiculo_id) {
    const { data: v } = await sb
      .from("veiculos")
      .select("placa, modelo, marca, ano, km")
      .eq("id", os.veiculo_id)
      .maybeSingle();
    placa = v?.placa ?? null;
    modelo = v?.modelo ?? null;
    marca = v?.marca ?? null;
    ano = v?.ano ?? null;
    km = v?.km ?? null;
  }

  const { data: itensData } = await sb
    .from("vw_os_itens_funcionario")
    .select("item_id, variante_id, descricao, quantidade, tipo")
    .eq("os_id", id);
  const itens = (itensData ?? []).map((it) => ({
    itemId: it.item_id,
    descricao: it.descricao ?? "",
    quantidade: it.quantidade ?? 1,
    custoAvulsoReais: null,
    precoAvulsoReais: null,
    varianteId: it.variante_id,
    tipo: it.tipo,
  }));

  return {
    intent: {
      placa,
      modelo,
      marca,
      ano,
      km,
      clienteNome: null,
      itens,
      forma: os.forma_pagamento,
      parcelas: os.parcelas ?? 1,
      totalFaladoReais: null,
      status: os.status ?? "orcamento",
      transcricao: "",
    },
    rotulos: itens.map((i) => i.descricao),
  };
}

export interface ContaFuncionario {
  nome: string;
  empresaNome: string;
}

export async function lerDadosContaFuncionario(): Promise<ContaFuncionario> {
  const sb = await criarClienteServidor();
  const [{ data: user }, { data: emp }] = await Promise.all([
    sb.auth.getUser(),
    sb.from("empresas").select("nome").limit(1).maybeSingle(),
  ]);
  const nome =
    (user.user?.user_metadata?.nome as string | undefined) ?? "Funcionário";
  return { nome, empresaNome: emp?.nome ?? "" };
}
