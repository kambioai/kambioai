import "server-only";

import { z } from "zod";

import {
  buscarPercentualTaxa,
  calcularOS,
  reaisParaCentavos,
  type ItemCalculo,
  type TaxaCalculo,
  type TotaisOS,
} from "@/lib/dinheiro/calculo";
import { formatarQuando } from "@/lib/datas";
import { placaMaiuscula } from "@/lib/placa";
import { rotuloPagamento } from "@/lib/rotulos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteServico } from "@/lib/supabase/service";
import type { ItemContexto, VeiculoContexto } from "@/lib/ia/prompt";
import type { RespostaIa } from "@/lib/ia/schema";
import type { TipoItem } from "@/types";

// Núcleo do pipeline de voz (servidor). A IA só interpreta; AQUI o servidor
// resolve preços pelo catálogo, calcula dinheiro e monta o cartão. O mesmo
// cálculo é usado na interpretação e na confirmação (nunca confia no cliente).

export interface ItemIntent {
  itemId: string | null;
  descricao: string;
  quantidade: number;
  custoAvulsoReais: number | null;
  precoAvulsoReais: number | null;
  /** Variante (peça por carro/ano) escolhida — PLAN-4 Fase 2. A IA NÃO devolve
   * isto; o servidor resolve pelo veículo, ou o usuário escolhe no cartão. */
  varianteId: string | null;
  /** Peça ou serviço do item AVULSO (PLAN-11). Null = a definir. Item do
   * catálogo ignora isto: o tipo é sempre o do catálogo. */
  tipo: TipoItem | null;
}

export const intentSchema = z.object({
  placa: z.string().nullable(),
  modelo: z.string().nullable(),
  marca: z.string().nullable(),
  ano: z.number().int().nullable(),
  km: z.number().int().nullable(),
  clienteNome: z.string().nullable(),
  itens: z.array(
    z.object({
      itemId: z.string().uuid().nullable(),
      descricao: z.string(),
      quantidade: z.number().int().positive(),
      custoAvulsoReais: z.number().nonnegative().nullable(),
      precoAvulsoReais: z.number().nonnegative().nullable(),
      // Variante escolhida (SKU). Opcional: a IA nunca manda; o servidor resolve.
      varianteId: z.string().uuid().nullable().default(null),
      // Só vale pra avulso (o do catálogo usa o tipo do catálogo).
      tipo: z.enum(["produto", "servico"]).nullable().default(null),
    }),
  ),
  forma: z.enum(["pix", "dinheiro", "debito", "credito"]).nullable(),
  parcelas: z.number().int().positive(),
  totalFaladoReais: z.number().nonnegative().nullable(),
  status: z.enum([
    "orcamento",
    "em_servico",
    "aguardando_peca",
    "pronto",
    "entregue",
    "cancelado",
  ]),
  transcricao: z.string(),
});

export type IntentOS = z.infer<typeof intentSchema>;
export type ItemIntentValidado = IntentOS["itens"][number];

interface CatalogoRow {
  id: string;
  nome: string;
  tipo: TipoItem;
  custo: number;
  preco: number;
}

/** Variante (peça por carro/ano) carregada para a resolução no servidor. */
export interface VarianteCtx {
  id: string;
  itemId: string;
  marca: string;
  modelo: string;
  anoDe: number | null;
  anoAte: number | null;
  motorVersao: string | null;
  codigo: string | null;
  custo: number;
  preco: number;
}

export interface Contexto {
  papel: "patrao" | "funcionario";
  empresaId: string;
  userId: string;
  catalogo: CatalogoRow[];
  itensContexto: ItemContexto[];
  veiculos: VeiculoContexto[];
  taxas: TaxaCalculo[];
  /** SKU ligado na oficina (PLAN-4 Fase 2). Com desligado, nada muda na voz. */
  skuAtivo: boolean;
  /** Variantes por item do catálogo (vazio quando SKU desligado). */
  variantesPorItem: Record<string, VarianteCtx[]>;
}

/**
 * Carrega o contexto da oficina do usuário logado. Verifica a associação com a
 * chave do usuário (RLS) e lê catálogo/taxas com a service role (para o
 * funcionário também — o resultado financeiro é filtrado antes de ir pra tela).
 */
export async function carregarContexto(): Promise<Contexto | null> {
  const sbUser = await criarClienteServidor();
  const {
    data: { user },
  } = await sbUser.auth.getUser();
  if (!user) return null;

  // SEMPRE filtrar pelo usuário logado: sem isso, se a RLS deixar ver outros
  // membros da empresa, o .limit(1) pegava um qualquer (ex.: o patrão) e o
  // funcionário herdava o papel errado (via dinheiro). — PLAN-2 Fase 10.
  const { data: membro } = await sbUser
    .from("membros")
    .select("papel, empresa_id")
    .eq("usuario_id", user.id)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();
  if (!membro) return null;

  const svc = criarClienteServico();
  const [cat, tax, vei, emp] = await Promise.all([
    svc
      .from("catalogo_itens")
      .select("id, nome, tipo, custo, preco, sinonimos")
      .eq("empresa_id", membro.empresa_id),
    svc
      .from("taxas_pagamento")
      .select("forma, parcelas, percentual")
      .eq("empresa_id", membro.empresa_id),
    svc
      .from("veiculos")
      .select("placa, modelo, clientes(nome)")
      .eq("empresa_id", membro.empresa_id)
      .order("atualizado_em", { ascending: false })
      .limit(20),
    svc
      .from("empresas")
      .select("sku_ativo")
      .eq("id", membro.empresa_id)
      .maybeSingle(),
  ]);

  const catalogo: CatalogoRow[] = (cat.data ?? []).map((c) => ({
    id: c.id,
    nome: c.nome,
    tipo: c.tipo,
    custo: c.custo,
    preco: c.preco,
  }));

  // SKU: só carrega variantes quando a oficina ligou o controle (senão fica
  // vazio e a voz se comporta exatamente como antes). A IA NUNCA recebe isto.
  const skuAtivo = emp.data?.sku_ativo ?? false;
  const variantesPorItem: Record<string, VarianteCtx[]> = {};
  if (skuAtivo) {
    const { data: vars } = await svc
      .from("catalogo_variantes")
      .select(
        "id, item_id, marca, modelo, ano_de, ano_ate, motor_versao, codigo, custo, preco",
      )
      .eq("empresa_id", membro.empresa_id);
    for (const v of vars ?? []) {
      (variantesPorItem[v.item_id] ??= []).push({
        id: v.id,
        itemId: v.item_id,
        marca: v.marca,
        modelo: v.modelo,
        anoDe: v.ano_de,
        anoAte: v.ano_ate,
        motorVersao: v.motor_versao,
        codigo: v.codigo,
        custo: v.custo,
        preco: v.preco,
      });
    }
  }

  return {
    // O gerente usa o pipeline COMO patrão (vê dinheiro, usa o valor falado).
    // Só o funcionário tem o tratamento restrito (PLAN-5 Fase 6).
    papel: membro.papel === "funcionario" ? "funcionario" : "patrao",
    empresaId: membro.empresa_id,
    userId: user.id,
    catalogo,
    itensContexto: (cat.data ?? []).map((c) => ({
      id: c.id,
      nome: c.nome,
      tipo: c.tipo,
      sinonimos: c.sinonimos ?? [],
    })),
    veiculos: (vei.data ?? []).map((v) => ({
      placa: v.placa,
      modelo: v.modelo,
      cliente: v.clientes?.nome ?? null,
    })),
    taxas: (tax.data ?? []).map((t) => ({
      forma: t.forma,
      parcelas: t.parcelas,
      percentual: Number(t.percentual),
    })),
    skuAtivo,
    variantesPorItem,
  };
}

/** Converte a resposta da IA em uma intenção de OS (estrutura estável). */
export function intentDaResposta(r: RespostaIa): IntentOS {
  const itensCatalogo: ItemIntent[] = r.itens.map((i) => ({
    itemId: i.item_id,
    descricao: "",
    quantidade: i.quantidade,
    custoAvulsoReais: i.custo_avulso,
    precoAvulsoReais: null,
    varianteId: null, // a IA não escolhe variante; o servidor resolve
    tipo: null, // vem do catálogo
  }));
  const itensFora: ItemIntent[] = r.itens_fora_do_catalogo.map((i) => ({
    itemId: null,
    descricao: i.descricao,
    quantidade: 1,
    custoAvulsoReais: i.custo,
    precoAvulsoReais: i.preco,
    varianteId: null,
    tipo: i.tipo,
  }));
  return {
    placa: r.veiculo?.placa ?? null,
    modelo: r.veiculo?.modelo ?? null,
    marca: r.veiculo?.marca ?? null,
    ano: r.veiculo?.ano ?? null,
    km: r.veiculo?.km ?? null,
    clienteNome: r.cliente?.nome ?? null,
    itens: [...itensCatalogo, ...itensFora],
    forma: r.pagamento?.forma ?? null,
    parcelas: r.pagamento?.parcelas ?? 1,
    totalFaladoReais: r.total_falado,
    // Sem forma de pagamento = ORÇAMENTO (a pessoa não disse como pagou). Com
    // pagamento = entregue (paga). "os_atualizar" mantém o status falado
    // (ex.: "ficou pronto"). — PLAN-2 Fase 8.
    status:
      r.intencao === "os_atualizar"
        ? (r.status ?? "em_servico")
        : r.pagamento?.forma
          ? "entregue"
          : "orcamento",
    transcricao: r.transcricao,
  };
}

/** Campos do veículo DITOS (só os não-nulos) — não sobrescreve o cadastro com
 *  null. Usado por confirmar e editar ao criar/atualizar o veículo. */
export function dadosVeiculo(intent: IntentOS): {
  modelo?: string;
  marca?: string;
  ano?: number;
  km?: number;
} {
  const c: { modelo?: string; marca?: string; ano?: number; km?: number } = {};
  if (intent.modelo?.trim()) c.modelo = intent.modelo.trim();
  if (intent.marca?.trim()) c.marca = intent.marca.trim();
  if (intent.ano != null) c.ano = intent.ano;
  if (intent.km != null) c.km = intent.km;
  return c;
}

export interface OpcaoVariante {
  varianteId: string;
  rotulo: string;
  precoCentavos: number;
}

export interface ItemResolvido {
  itemId: string | null;
  /** Peça ou serviço; null = avulso ainda sem definição. */
  tipo: TipoItem | null;
  descricao: string;
  quantidade: number;
  precoCentavos: number;
  custoCentavos: number;
  // SKU (PLAN-4 Fase 2):
  varianteId: string | null;
  codigo: string | null;
  aplicacaoRotulo: string | null;
  /** Quando há mais de uma variante pro carro: o usuário escolhe no cartão. */
  opcoes: OpcaoVariante[] | null;
  /** SKU ligado, produto, mas sem variante pro veículo (usa preço padrão). */
  semVariante: boolean;
}

/** Tira acento, caixa e espaços — pra comparar nome de modelo/marca. */
function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "");
}

/** Distância de edição (Levenshtein) — pra tolerar erro de transcrição. */
function distanciaLev(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  let linha: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const nova: number[] = [i];
    for (let j = 1; j <= n; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      nova[j] = Math.min(
        (linha[j] ?? 0) + 1, // remoção
        (nova[j - 1] ?? 0) + 1, // inserção
        (linha[j - 1] ?? 0) + custo, // substituição
      );
    }
    linha = nova;
  }
  return linha[n] ?? 0;
}

/**
 * Casa dois nomes (modelo/marca) tolerando erro de transcrição do Whisper
 * (ex.: "Onyx" vs "Onix", "Gol" vs "Góu"). Normaliza e aceita 1 letra de
 * diferença em nomes curtos, 2 em nomes de 6+ letras.
 */
function textosBatem(a: string, b: string): boolean {
  const na = normalizarTexto(a);
  const nb = normalizarTexto(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const tol = Math.max(na.length, nb.length) >= 6 ? 2 : 1;
  return distanciaLev(na, nb) <= tol;
}

/**
 * Variantes que servem ao veículo. O mecânico costuma falar só "Onix 2012"
 * (modelo + ano, sem a marca) — então casamos por **modelo + ano**, e a marca
 * só RESTRINGE quando o veículo informou a marca (desempate). O modelo/marca
 * casam de forma tolerante (o Whisper erra "Onix"/"Onyx").
 */
function variantesDoVeiculo(
  variantes: VarianteCtx[],
  marca: string | null,
  modelo: string | null,
  ano: number | null,
): VarianteCtx[] {
  if (!modelo?.trim()) return [];
  const marcaVeic = marca?.trim() || null;
  return variantes.filter((v) => {
    if (!textosBatem(v.modelo, modelo)) return false;
    // Marca só exclui quando o veículo TEM marca e a variante TEM marca e diferem.
    if (marcaVeic && v.marca.trim() && !textosBatem(v.marca, marcaVeic)) {
      return false;
    }
    if (v.anoDe == null && v.anoAte == null) return true; // serve qualquer ano
    if (ano == null) return false; // tem faixa, mas não sei o ano → não casa sozinho
    const de = v.anoDe ?? -Infinity;
    const ate = v.anoAte ?? Infinity;
    return ano >= de && ano <= ate;
  });
}

function rotuloAplicacaoCtx(v: VarianteCtx): string {
  const anos =
    v.anoDe && v.anoAte
      ? v.anoDe === v.anoAte
        ? `${v.anoDe}`
        : `${v.anoDe}–${v.anoAte}`
      : null;
  return [`${v.marca} ${v.modelo}`, anos, v.motorVersao]
    .filter(Boolean)
    .join(" · ");
}

/** Rótulo curto da variante no seletor de ambiguidade (motor/versão ou ano). */
function rotuloVersao(v: VarianteCtx): string {
  if (v.motorVersao?.trim()) return v.motorVersao.trim();
  if (v.anoDe) return v.anoDe === v.anoAte ? `${v.anoDe}` : `${v.anoDe}–${v.anoAte}`;
  if (v.codigo?.trim()) return v.codigo.trim();
  return "Opção";
}

export interface CartaoVoz {
  placa: string | null;
  modelo: string | null;
  marca: string | null;
  ano: number | null;
  km: number | null;
  cliente: string | null;
  pagamentoRotulo: string;
  itens: {
    descricao: string;
    quantidade: number;
    precoCentavos: number;
    /** true = não casou com o catálogo (M4.7: botão "Cadastrar item"). */
    foraDoCatalogo: boolean;
    /** Peça ou serviço; null = avulso a definir (o usuário escolhe no cartão). */
    tipo: TipoItem | null;
    // SKU (PLAN-4 Fase 2) — a resolução é do servidor, a IA não participa:
    codigo: string | null;
    aplicacaoRotulo: string | null;
    opcoes: OpcaoVariante[] | null;
    semVariante: boolean;
  }[];
  totalCentavos: number;
  custoTotalCentavos: number;
  taxaCentavos: number;
  lucroCentavos: number;
  mostrarDinheiro: boolean;
  transcricao: string;
  avisos: string[];
  intent: IntentOS;
}

/** Resolve preços pelo catálogo e calcula os totais (o coração do servidor). */
export function processar(
  ctx: Contexto,
  intent: IntentOS,
): { resolvidos: ItemResolvido[]; cartao: CartaoVoz; totais: TotaisOS } {
  const ehFuncionario = ctx.papel === "funcionario";
  const avisos: string[] = [];

  const resolvidos: ItemResolvido[] = intent.itens.map((it) => {
    if (it.itemId) {
      const cat = ctx.catalogo.find((c) => c.id === it.itemId);
      if (cat) {
        // Base = item genérico (comportamento de sempre; vale com SKU desligado).
        let precoCentavos = cat.preco;
        let custoCentavos =
          it.custoAvulsoReais != null
            ? reaisParaCentavos(it.custoAvulsoReais)
            : cat.custo;
        let varianteId: string | null = null;
        let codigo: string | null = null;
        let aplicacaoRotulo: string | null = null;
        let opcoes: OpcaoVariante[] | null = null;
        let semVariante = false;

        // SKU: resolve a peça por carro/ano — SÓ no servidor, a IA não participa.
        if (ctx.skuAtivo && cat.tipo === "produto") {
          const variantes = ctx.variantesPorItem[cat.id] ?? [];
          if (variantes.length > 0) {
            const candidatos = variantesDoVeiculo(
              variantes,
              intent.marca,
              intent.modelo,
              intent.ano,
            );
            // Se o usuário já escolheu uma versão no cartão, respeita.
            const escolhida = it.varianteId
              ? (variantes.find((v) => v.id === it.varianteId) ?? null)
              : candidatos.length === 1
                ? (candidatos[0] ?? null)
                : null;
            if (escolhida) {
              precoCentavos = escolhida.preco;
              custoCentavos = escolhida.custo;
              varianteId = escolhida.id;
              codigo = escolhida.codigo;
              aplicacaoRotulo = rotuloAplicacaoCtx(escolhida);
            } else if (candidatos.length > 1) {
              // Ambíguo (ex.: 1.0 vs 1.4): pede a versão no cartão.
              opcoes = candidatos.map((v) => ({
                varianteId: v.id,
                rotulo: rotuloVersao(v),
                precoCentavos: v.preco,
              }));
              avisos.push(`"${cat.nome}": escolha a versão do veículo.`);
            } else {
              // Tem variantes, mas nenhuma pro carro: usa o preço padrão, avisa.
              semVariante = true;
              avisos.push(
                `"${cat.nome}" não tem peça cadastrada pro veículo — usando o preço padrão.`,
              );
            }
          }
        }

        return {
          itemId: cat.id,
          tipo: cat.tipo,
          descricao: cat.nome,
          quantidade: it.quantidade,
          precoCentavos,
          custoCentavos,
          varianteId,
          codigo,
          aplicacaoRotulo,
          opcoes,
          semVariante,
        };
      }
    }
    // avulso / fora do catálogo
    avisos.push(`"${it.descricao || "item"}" não está no catálogo.`);
    return {
      itemId: null,
      tipo: it.tipo,
      descricao: it.descricao || "Item avulso",
      quantidade: it.quantidade,
      // funcionário não define preço; patrão pode informar um preço avulso
      precoCentavos:
        !ehFuncionario && it.precoAvulsoReais != null
          ? reaisParaCentavos(it.precoAvulsoReais)
          : 0,
      custoCentavos:
        it.custoAvulsoReais != null
          ? reaisParaCentavos(it.custoAvulsoReais)
          : 0,
      varianteId: null,
      codigo: null,
      aplicacaoRotulo: null,
      opcoes: null,
      semVariante: false,
    };
  });

  const itensCalc: ItemCalculo[] = resolvidos.map((r) => ({
    precoCentavos: r.precoCentavos,
    custoCentavos: r.custoCentavos,
    quantidade: r.quantidade,
  }));
  const percentual = buscarPercentualTaxa(
    ctx.taxas,
    intent.forma,
    intent.parcelas,
  );
  const totais = calcularOS({
    itens: itensCalc,
    percentualTaxa: percentual,
    totalFaladoCentavos:
      intent.totalFaladoReais != null
        ? reaisParaCentavos(intent.totalFaladoReais)
        : null,
    usarTotalFalado: !ehFuncionario, // funcionário NÃO usa valor falado
  });

  // avisos de campos duvidosos / faltando
  // (Placa não é mais validada por formato — sobe como foi dita, em maiúsculas,
  // e o usuário corrige no cartão se precisar — PLAN-2 Fase 8.)
  if (!intent.forma && intent.status === "entregue") {
    avisos.push("Como foi o pagamento?");
  }
  if (resolvidos.length === 0) {
    avisos.push("Não reconheci nenhum item — confira.");
  }

  // Sem forma de pagamento, a tag mostra "Orçamento" (não um traço): é uma OS
  // sem pagamento ainda. — PLAN-2 Fase 8.
  const pagamentoRotulo = intent.forma
    ? `${rotuloPagamento[intent.forma]}${intent.parcelas > 1 ? ` ${intent.parcelas}×` : ""}`
    : "Orçamento";

  // Grava de volta no intent a variante que o servidor RESOLVEU (automática,
  // quando há uma só pro carro) — pro editor "Corrigir" já abrir com a peça
  // selecionada, e o recalcular/confirmar partirem da mesma escolha. Itens sem
  // variante ficam como estavam (null). `resolvidos` é 1:1 com `intent.itens`.
  const intentResolvido: IntentOS = {
    ...intent,
    itens: intent.itens.map((it, i) => ({
      ...it,
      varianteId: resolvidos[i]?.varianteId ?? it.varianteId,
    })),
  };

  return {
    resolvidos,
    totais,
    cartao: {
      placa: intent.placa ? placaMaiuscula(intent.placa) : null,
      modelo: intent.modelo,
      marca: intent.marca,
      ano: intent.ano,
      km: intent.km,
      cliente: intent.clienteNome,
      pagamentoRotulo,
      itens: resolvidos.map((r) => ({
        descricao: r.descricao,
        quantidade: r.quantidade,
        precoCentavos: r.precoCentavos,
        foraDoCatalogo: r.itemId === null,
        tipo: r.tipo,
        codigo: r.codigo,
        aplicacaoRotulo: r.aplicacaoRotulo,
        opcoes: r.opcoes,
        semVariante: r.semVariante,
      })),
      totalCentavos: totais.totalCentavos,
      // esconde custo/lucro do funcionário (não vão nem no JSON)
      custoTotalCentavos: ehFuncionario ? 0 : totais.custoTotalCentavos,
      taxaCentavos: ehFuncionario ? 0 : totais.taxaCentavos,
      lucroCentavos: ehFuncionario ? 0 : totais.lucroCentavos,
      mostrarDinheiro: !ehFuncionario,
      transcricao: intent.transcricao,
      avisos,
      intent: intentResolvido,
    },
  };
}

// ===== Lembrete por voz (CLAUDE.md §6/§8) =====

export interface CartaoLembrete {
  texto: string;
  quandoISO: string;
  quandoRotulo: string;
  placa: string | null;
  avisos: string[];
}

/** São Paulo é fixo em UTC−3 (sem horário de verão desde 2019). */
function localSpParaISO(quando: string): Date | null {
  // Aceita "YYYY-MM-DDTHH:mm" (ou com segundos). Trata como hora de São Paulo.
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(quando.trim());
  if (!m) return null;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Monta o cartão de confirmação de um lembrete (sem dinheiro, qualquer papel). */
export function montarCartaoLembrete(r: RespostaIa): CartaoLembrete {
  const avisos: string[] = [];
  const texto = (r.lembrete?.texto || r.transcricao || "Lembrete").trim();

  const parsed = r.lembrete?.quando ? localSpParaISO(r.lembrete.quando) : null;
  let quandoISO: string;
  if (parsed) {
    quandoISO = parsed.toISOString();
    if (parsed.getTime() < Date.now() - 60_000) {
      avisos.push("Esse horário já passou — confira a data.");
    }
  } else {
    quandoISO = new Date(Date.now() + 3_600_000).toISOString();
    avisos.push(
      "Não peguei o horário — deixei pra daqui a 1 hora. Corrija se precisar.",
    );
  }

  return {
    texto,
    quandoISO,
    quandoRotulo: formatarQuando(quandoISO),
    placa: r.veiculo?.placa ? placaMaiuscula(r.veiculo.placa) : null,
    avisos,
  };
}
