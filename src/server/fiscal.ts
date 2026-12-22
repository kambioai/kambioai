"use server";

import { revalidatePath } from "next/cache";

import {
  gerarApiKey,
  gerarSegredoWebhook,
  hashChave,
  prefixoVisivel,
} from "@/lib/fiscal/credenciais";
import { cifrar } from "@/lib/fiscal/cripto";
import {
  despacharEmissao,
  enviarTeste,
  type ResultadoEnvio,
} from "@/lib/fiscal/envio";
import { membroAtual } from "@/lib/permissoes";
import { criarClienteServico } from "@/lib/supabase/service";
import {
  configFiscalSchema,
  type ConfigFiscalInput,
} from "@/lib/validacao/fiscal";

// PLAN-9 Fase 3 — Config da integração fiscal. Escrita sensível (CLAUDE.md §3):
// roda no SERVIDOR, só GESTOR (patrão OU gerente). A barreira é dupla — aqui no
// servidor E na RLS (fiscal_config escreve = e_gestor; fiscal_segredos só
// service-role). Usa a service role porque grava o HASH das chaves.

type Resultado = { ok: true } | { ok: false; erro: string };

async function gestorAtual(): Promise<
  { ok: true; empresaId: string } | { ok: false; erro: string }
> {
  const membro = await membroAtual();
  if (!membro) return { ok: false, erro: "Faça login de novo." };
  if (membro.papel !== "patrao" && membro.papel !== "gerente") {
    return { ok: false, erro: "Só o dono ou o gerente mexe na nota fiscal." };
  }
  return { ok: true, empresaId: membro.empresaId };
}

/** Salva a config NÃO-secreta (ativo, modo, webhook, dados do emitente). */
export async function salvarConfigFiscal(
  entrada: ConfigFiscalInput,
): Promise<Resultado> {
  const parsed = configFiscalSchema.safeParse(entrada);
  if (!parsed.success) {
    return {
      ok: false,
      erro: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const g = await gestorAtual();
  if (!g.ok) return g;

  const d = parsed.data;
  const sb = criarClienteServico();
  // Upsert por empresa_id (único). Não mexe em api_key_prefix: a geração de
  // chaves é outra ação; omitir a coluna no upsert preserva o valor atual.
  const { error } = await sb.from("fiscal_config").upsert(
    {
      empresa_id: g.empresaId,
      ativo: d.ativo,
      modo: d.modo,
      webhook_url: d.webhookUrl,
      cnpj: d.cnpj,
      inscricao_estadual: d.inscricaoEstadual,
      inscricao_municipal: d.inscricaoMunicipal,
      regime_tributario: d.regimeTributario,
      endereco_cep: d.enderecoCep,
      endereco_logradouro: d.enderecoLogradouro,
      endereco_numero: d.enderecoNumero,
      endereco_bairro: d.enderecoBairro,
      endereco_municipio: d.enderecoMunicipio,
      endereco_uf: d.enderecoUf,
    },
    { onConflict: "empresa_id" },
  );

  if (error) return { ok: false, erro: "Não consegui salvar. Tente de novo." };

  revalidatePath("/patrao/conta/nota-fiscal");
  revalidatePath("/patrao/conta");
  return { ok: true };
}

type ResultadoChaves =
  | { ok: true; apiKey: string; segredoWebhook: string }
  | { ok: false; erro: string };

/**
 * Gera (ou troca) a API key + segredo do webhook. Devolve as chaves em claro
 * UMA vez — a tela mostra pro dono copiar; no banco fica só o hash. Gerar de
 * novo invalida as anteriores.
 */
export async function gerarChavesFiscais(): Promise<ResultadoChaves> {
  const g = await gestorAtual();
  if (!g.ok) return g;

  const apiKey = gerarApiKey();
  const segredoWebhook = gerarSegredoWebhook();
  const sb = criarClienteServico();

  const { error: erroSegredo } = await sb.from("fiscal_segredos").upsert(
    {
      empresa_id: g.empresaId,
      api_key_hash: hashChave(apiKey),
      // Segredo do webhook: CIFRADO (reversível) — o servidor precisa dele pra
      // assinar (HMAC) os envios. A API key fica como HASH (só comparação).
      webhook_secret_cifrado: cifrar(segredoWebhook),
    },
    { onConflict: "empresa_id" },
  );
  if (erroSegredo) {
    return { ok: false, erro: "Não consegui gerar as chaves. Tente de novo." };
  }

  // Garante a linha de config e grava só o prefixo visível da API key.
  const { error: erroConfig } = await sb.from("fiscal_config").upsert(
    { empresa_id: g.empresaId, api_key_prefix: prefixoVisivel(apiKey) },
    { onConflict: "empresa_id" },
  );
  if (erroConfig) {
    return { ok: false, erro: "Não consegui gerar as chaves. Tente de novo." };
  }

  revalidatePath("/patrao/conta/nota-fiscal");
  return { ok: true, apiKey, segredoWebhook };
}

/** Botão "Enviar para nota fiscal" na OS entregue. Qualquer membro da empresa. */
export async function enviarParaNotaFiscal(
  osId: string,
): Promise<ResultadoEnvio> {
  const membro = await membroAtual();
  if (!membro) return { ok: false, erro: "Faça login de novo." };
  if (typeof osId !== "string" || osId.length === 0) {
    return { ok: false, erro: "OS inválida." };
  }
  return despacharEmissao(osId, membro.papel);
}

/** Botão "Enviar teste" na config — POST assinado sem gravar evento. Só gestor. */
export async function enviarTesteFiscal(): Promise<
  { ok: true } | { ok: false; erro: string }
> {
  const g = await gestorAtual();
  if (!g.ok) return g;
  return enviarTeste(g.empresaId);
}

// PLAN-10 Fase 4b — CPF/CNPJ do cliente (destinatário da NF-e). Qualquer membro
// pode ver/definir (é cadastral, não é dinheiro; o funcionário também emite).
// Via service role, escopado à empresa da sessão.

/** Lê o CPF do cliente de uma OS (e se a OS tem cliente). */
export async function lerCpfClienteOS(
  osId: string,
): Promise<{ temCliente: boolean; cpf: string | null }> {
  const membro = await membroAtual();
  if (!membro) return { temCliente: false, cpf: null };

  const sb = criarClienteServico();
  const { data } = await sb
    .from("ordens_servico")
    .select("empresa_id, veiculos(cliente_id, clientes(cpf))")
    .eq("id", osId)
    .maybeSingle();

  const linha = data as {
    empresa_id?: string;
    veiculos?: {
      cliente_id?: string | null;
      clientes?: { cpf?: string | null } | null;
    } | null;
  } | null;

  if (!linha || linha.empresa_id !== membro.empresaId) {
    return { temCliente: false, cpf: null };
  }
  return {
    temCliente: !!linha.veiculos?.cliente_id,
    cpf: linha.veiculos?.clientes?.cpf ?? null,
  };
}

/** Grava o CPF/CNPJ do cliente da OS (vazio limpa). Qualquer membro da empresa. */
export async function salvarCpfCliente(
  osId: string,
  cpf: string,
): Promise<Resultado> {
  const membro = await membroAtual();
  if (!membro) return { ok: false, erro: "Faça login de novo." };

  const limpo = cpf.replace(/\D/g, "");
  if (limpo.length !== 0 && limpo.length !== 11 && limpo.length !== 14) {
    return { ok: false, erro: "CPF (11 dígitos) ou CNPJ (14 dígitos)." };
  }

  const sb = criarClienteServico();
  const { data } = await sb
    .from("ordens_servico")
    .select("empresa_id, veiculos(cliente_id)")
    .eq("id", osId)
    .maybeSingle();
  const linha = data as {
    empresa_id?: string;
    veiculos?: { cliente_id?: string | null } | null;
  } | null;

  if (!linha || linha.empresa_id !== membro.empresaId) {
    return { ok: false, erro: "OS não encontrada." };
  }
  const clienteId = linha.veiculos?.cliente_id ?? null;
  if (!clienteId) {
    return { ok: false, erro: "Venda de balcão não tem cliente pra identificar." };
  }

  const { error } = await sb
    .from("clientes")
    .update({ cpf: limpo || null })
    .eq("id", clienteId)
    .eq("empresa_id", membro.empresaId);
  if (error) return { ok: false, erro: "Não consegui salvar o CPF. Tente de novo." };

  revalidatePath(`/patrao/os/${osId}`);
  revalidatePath(`/funcionario/os/${osId}`);
  return { ok: true };
}

/**
 * Desconecta a Bling (PLAN-10): limpa o token OAuth e volta o provedor pra
 * "aberto", desligando a integração (o gestor reativa o canal que quiser). Só gestor.
 */
export async function desconectarBling(): Promise<Resultado> {
  const g = await gestorAtual();
  if (!g.ok) return g;

  const sb = criarClienteServico();
  await sb
    .from("fiscal_segredos")
    .update({
      bling_access_cifrado: null,
      bling_refresh_cifrado: null,
      bling_expira_em: null,
    })
    .eq("empresa_id", g.empresaId);

  const { error } = await sb
    .from("fiscal_config")
    .update({ provedor: "aberto", ativo: false })
    .eq("empresa_id", g.empresaId);
  if (error) return { ok: false, erro: "Não consegui desconectar. Tente de novo." };

  revalidatePath("/patrao/conta/nota-fiscal");
  revalidatePath("/patrao/conta");
  return { ok: true };
}
