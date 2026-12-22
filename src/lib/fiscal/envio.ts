// PLAN-9 Fase 4 — Envio ao sistema fiscal da oficina (server).
//
// Monta o pacote (só venda) da OS, assina com HMAC e faz POST no webhook da
// oficina (modo push); grava o evento em fiscal_eventos. No modo só-pull, grava
// como "pendente" e o sistema externo busca. Nada de custo/taxa/lucro sai daqui
// (montarPayloadFiscal nem recebe). Usa service role (precisa do segredo).

import "server-only";

import { buscarIntentOrdem, buscarIntentOrdemFuncionario } from "@/lib/dados";
import { assinarHmac, CABECALHO_ASSINATURA } from "@/lib/fiscal/assinatura";
import { despacharBling } from "@/lib/fiscal/bling/emitir";
import { decifrar } from "@/lib/fiscal/cripto";
import {
  montarPayloadFiscal,
  type EmitenteFiscal,
  type ItemFiscalEntrada,
} from "@/lib/fiscal/payload";
import { normalizarProvedor } from "@/lib/fiscal/provedor";
import { criarClienteServico } from "@/lib/supabase/service";
import { carregarContexto, processar } from "@/server/voz-core";
import type { Json } from "@/types/supabase";
import type { Papel } from "@/types";

type ClienteServico = ReturnType<typeof criarClienteServico>;

interface ConfigRow {
  ativo: boolean;
  modo: "push" | "pull" | "ambos";
  provedor: string | null;
  webhook_url: string | null;
  cnpj: string | null;
  inscricao_estadual: string | null;
  inscricao_municipal: string | null;
  regime_tributario: string | null;
  endereco_cep: string | null;
  endereco_logradouro: string | null;
  endereco_numero: string | null;
  endereco_bairro: string | null;
  endereco_municipio: string | null;
  endereco_uf: string | null;
}

export type ResultadoEnvio =
  | { ok: true; status: "enviado" | "pendente" }
  | { ok: false; erro: string };

async function lerConfig(
  sb: ClienteServico,
  empresaId: string,
): Promise<ConfigRow | null> {
  const { data } = await sb
    .from("fiscal_config")
    .select(
      "ativo, modo, provedor, webhook_url, cnpj, inscricao_estadual, inscricao_municipal, regime_tributario, endereco_cep, endereco_logradouro, endereco_numero, endereco_bairro, endereco_municipio, endereco_uf",
    )
    .eq("empresa_id", empresaId)
    .maybeSingle();
  return data ?? null;
}

/** POST assinado (HMAC) no webhook. Nunca lança — devolve ok + detalhe. */
async function postar(
  url: string,
  segredo: string,
  corpoStr: string,
): Promise<{ ok: boolean; detalhe: string }> {
  try {
    const assinatura = assinarHmac(corpoStr, segredo);
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [CABECALHO_ASSINATURA]: assinatura,
      },
      body: corpoStr,
      signal: AbortSignal.timeout(10_000),
    });
    return { ok: res.ok, detalhe: `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, detalhe: e instanceof Error ? e.message : "falha no envio" };
  }
}

/** Decifra o segredo do webhook, ou null se ainda não há chaves. */
async function lerSegredo(
  sb: ClienteServico,
  empresaId: string,
): Promise<string | null> {
  const { data } = await sb
    .from("fiscal_segredos")
    .select("webhook_secret_cifrado")
    .eq("empresa_id", empresaId)
    .maybeSingle();
  const cif = data?.webhook_secret_cifrado ?? null;
  if (!cif) return null;
  try {
    return decifrar(cif);
  } catch {
    return null;
  }
}

/** Envelopa, (talvez) envia e grava o evento. */
async function despachar(
  sb: ClienteServico,
  empresaId: string,
  osId: string,
  evento: "emissao" | "cancelamento",
  dados: Json,
  config: ConfigRow,
): Promise<ResultadoEnvio> {
  const corpo = { evento, enviadoEm: new Date().toISOString(), dados };
  const corpoStr = JSON.stringify(corpo);
  const usaPush =
    (config.modo === "push" || config.modo === "ambos") && !!config.webhook_url;

  let status: "enviado" | "pendente" | "erro" = "pendente";
  let ultima: string | null = null;

  if (usaPush && config.webhook_url) {
    const segredo = await lerSegredo(sb, empresaId);
    if (!segredo) {
      status = "erro";
      ultima = "Gere as chaves (segredo do webhook ausente).";
    } else {
      const r = await postar(config.webhook_url, segredo, corpoStr);
      status = r.ok ? "enviado" : "erro";
      ultima = r.detalhe;
    }
  }

  await sb.from("fiscal_eventos").insert({
    empresa_id: empresaId,
    os_id: osId,
    tipo: evento,
    status,
    payload: corpo as unknown as Json,
    tentativas: 1,
    ultima_resposta: ultima,
  });

  if (status === "erro") {
    return { ok: false, erro: ultima ?? "Não consegui enviar." };
  }
  return { ok: true, status };
}

/** Envia a OS pronta pro sistema fiscal. Qualquer membro (o pacote não tem custo). */
export async function despacharEmissao(
  osId: string,
  papel: Papel,
): Promise<ResultadoEnvio> {
  const ctx = await carregarContexto();
  if (!ctx) return { ok: false, erro: "Faça login de novo." };

  const sb = criarClienteServico();
  const config = await lerConfig(sb, ctx.empresaId);
  if (!config || !config.ativo) {
    return {
      ok: false,
      erro: "Integração de nota fiscal desligada. Ligue em Conta → Nota fiscal.",
    };
  }

  const editavel =
    papel === "funcionario"
      ? await buscarIntentOrdemFuncionario(osId)
      : await buscarIntentOrdem(osId);
  if (!editavel) return { ok: false, erro: "OS não encontrada." };

  const { resolvidos } = processar(ctx, editavel.intent);
  const intent = editavel.intent;

  const itens: ItemFiscalEntrada[] = resolvidos.map((r) => ({
    descricao: r.descricao,
    tipo: r.itemId
      ? (ctx.catalogo.find((c) => c.id === r.itemId)?.tipo ?? "produto")
      : "produto",
    quantidade: r.quantidade,
    precoUnitarioCentavos: r.precoCentavos,
    codigo: r.codigo,
  }));

  const { data: emp } = await sb
    .from("empresas")
    .select("nome")
    .eq("id", ctx.empresaId)
    .maybeSingle();

  // CPF/CNPJ + nome do destinatário (a NF-e exige). Via service role, independe
  // do papel — mesmo a OS lançada por funcionário carrega o cliente do veículo.
  const { data: osCli } = await sb
    .from("ordens_servico")
    .select("veiculos(clientes(nome, cpf))")
    .eq("id", osId)
    .maybeSingle();
  const cli =
    (
      osCli as {
        veiculos?: {
          clientes?: { nome?: string | null; cpf?: string | null } | null;
        } | null;
      } | null
    )?.veiculos?.clientes ?? null;

  const emitente: EmitenteFiscal = {
    nome: emp?.nome ?? "Oficina",
    cnpj: config.cnpj,
    inscricaoEstadual: config.inscricao_estadual,
    inscricaoMunicipal: config.inscricao_municipal,
    regimeTributario: config.regime_tributario,
    endereco: {
      cep: config.endereco_cep,
      logradouro: config.endereco_logradouro,
      numero: config.endereco_numero,
      bairro: config.endereco_bairro,
      municipio: config.endereco_municipio,
      uf: config.endereco_uf,
    },
  };

  const payload = montarPayloadFiscal({
    emitente,
    os: {
      id: osId,
      placa: intent.placa,
      marca: intent.marca,
      modelo: intent.modelo,
      ano: intent.ano,
      km: intent.km,
      dataIso: new Date().toISOString(),
    },
    cliente: cli
      ? { nome: cli.nome ?? null, telefone: null, documento: cli.cpf ?? null }
      : null,
    pagamento: {
      forma: intent.forma ?? "indefinido",
      parcelas: intent.forma === "credito" ? intent.parcelas : null,
    },
    itens,
  });

  // PLAN-10: ramo por provedor. bling = conector nativo (emite na Bling);
  // aberto = integração webhook/API (PLAN-9).
  if (normalizarProvedor(config.provedor) === "bling") {
    return despacharBling(ctx.empresaId, osId, payload);
  }

  return despachar(
    sb,
    ctx.empresaId,
    osId,
    "emissao",
    payload as unknown as Json,
    config,
  );
}

/**
 * Avisa o sistema externo que a OS foi cancelada — SÓ se já houve emissão antes.
 * Best-effort: nunca lança (não pode derrubar o cancelamento da OS).
 */
export async function enviarCancelamento(osId: string): Promise<void> {
  try {
    const ctx = await carregarContexto();
    if (!ctx) return;
    const sb = criarClienteServico();
    const config = await lerConfig(sb, ctx.empresaId);
    if (!config || !config.ativo) return;

    const { data: ev } = await sb
      .from("fiscal_eventos")
      .select("id")
      .eq("os_id", osId)
      .eq("tipo", "emissao")
      .in("status", ["enviado", "confirmado", "pendente"])
      .limit(1)
      .maybeSingle();
    if (!ev) return;

    // PLAN-10: no conector nativo, quem emitiu foi a Bling — cancelar a nota é
    // ação fiscal (prazo legal) que o dono faz lá. O Kambio só registra o aviso.
    if (normalizarProvedor(config.provedor) === "bling") {
      await sb.from("fiscal_eventos").insert({
        empresa_id: ctx.empresaId,
        os_id: osId,
        tipo: "cancelamento",
        status: "cancelado",
        tentativas: 1,
        ultima_resposta:
          "OS cancelada no Kambio. Cancele a nota na Bling (ação fiscal com prazo legal).",
      });
      return;
    }

    await despachar(
      sb,
      ctx.empresaId,
      osId,
      "cancelamento",
      { osId, motivo: "OS cancelada no Kambio" } as unknown as Json,
      config,
    );
  } catch {
    // best-effort
  }
}

/** Teste de integração: POST assinado SEM gravar evento (não há OS). */
export async function enviarTeste(
  empresaId: string,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const sb = criarClienteServico();
  const config = await lerConfig(sb, empresaId);
  if (!config || !config.ativo) {
    return { ok: false, erro: "Ligue a integração antes de testar." };
  }
  if (
    !(config.modo === "push" || config.modo === "ambos") ||
    !config.webhook_url
  ) {
    return {
      ok: false,
      erro: "Configure a URL do webhook (modo push) pra testar o envio.",
    };
  }
  const segredo = await lerSegredo(sb, empresaId);
  if (!segredo) return { ok: false, erro: "Gere as chaves antes de testar." };

  const corpoStr = JSON.stringify({
    evento: "teste",
    enviadoEm: new Date().toISOString(),
    dados: { mensagem: "Teste de integração do Kambio." },
  });
  const r = await postar(config.webhook_url, segredo, corpoStr);
  return r.ok ? { ok: true } : { ok: false, erro: `Seu sistema respondeu ${r.detalhe}.` };
}
